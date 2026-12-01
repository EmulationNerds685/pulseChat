import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_THUMBNAIL_WIDTHS,
  ATTACHMENT_STREAM_MAX_BYTES,
  ATTACHMENT_STREAM_TIMEOUT_MS,
  DEFAULT_THUMBNAIL_WIDTH,
  type AllowedImageMime,
} from "../types/constants";
import { sanitizeAsciiDownloadFileName, type StorageProvider } from "./storage";

export interface AttachmentDeliveryRecord {
  id: string;
  key: string;
  fileName: string;
  mime: string;
  size: number;
  status: "PENDING" | "READY" | "DELETED";
  messageDeletedAt: Date | string | null;
  messageId: string | null;
  room: {
    slug: string;
    isPrivate: boolean;
    isDirect?: boolean;
  };
}

export interface AttachmentDeliveryDeps {
  getSessionUserId: () => Promise<string | null>;
  loadAttachment: (id: string) => Promise<AttachmentDeliveryRecord | null>;
  canAccessRoom: (roomSlug: string, userId: string) => Promise<boolean>;
  consumeRateLimit: (userId: string) => Promise<{ allowed: boolean; retryAfterMs?: number }>;
  getStorageProvider: () => StorageProvider | null;
  fetchImpl?: typeof fetch;
  streamTimeoutMs?: number;
  maxStreamBytes?: number;
}

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_IMAGE_MIMES);
const ALLOWED_WIDTH_SET = new Set<number>(ALLOWED_THUMBNAIL_WIDTHS);

/**
 * Parses ?w= against the fixed whitelist (320, 640, 1280).
 * - Omitted -> null (full size)
 * - Valid whitelisted value -> that number
 * - Any other value -> falls back to 640 (protects Cloudinary transformation credits)
 */
export function resolveThumbnailWidth(rawWidth: string | null): number | null {
  if (rawWidth === null || rawWidth.trim() === "") return null;
  const parsed = Number(rawWidth);
  if (Number.isInteger(parsed) && ALLOWED_WIDTH_SET.has(parsed)) {
    return parsed;
  }
  return DEFAULT_THUMBNAIL_WIDTH;
}

function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return ALLOWED_MIME_SET.has(mime);
}

function buildEtag(
  attachmentId: string,
  size: number,
  width: number | null,
  download: boolean
): string {
  const variant = download ? "dl" : width ? `w${width}` : "full";
  return `"att-${attachmentId}-${size}-${variant}"`;
}

function etagMatches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch
    .split(",")
    .map((part) => part.trim().replace(/^W\//, ""))
    .some((candidate) => candidate === "*" || candidate === etag);
}

function notFoundResponse(): Response {
  return new Response(JSON.stringify({ error: "Not found" }), {
    status: 404,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function badGatewayResponse(): Response {
  return new Response(JSON.stringify({ error: "Upstream media error" }), {
    status: 502,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Streams an upstream ReadableStream while enforcing a strict maximum byte limit
 * without buffering the entire file in memory.
 */
function createSizeLimitedStream(
  upstreamBody: ReadableStream<Uint8Array>,
  maxBytes: number,
  onLimitExceeded: () => void
): ReadableStream<Uint8Array> {
  const reader = upstreamBody.getReader();
  let totalBytes = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            onLimitExceeded();
            await reader.cancel().catch(() => {});
            controller.error(new Error("Upstream response exceeded size limit."));
            return;
          }
          controller.enqueue(value);
        }
      } catch (err) {
        controller.error(err);
      }
    },
    cancel(reason) {
      return reader.cancel(reason).catch(() => {});
    },
  });
}

export async function handleAttachmentDelivery(
  request: Request,
  attachmentId: string,
  deps: AttachmentDeliveryDeps
): Promise<Response> {
  if (!attachmentId || attachmentId.length > 100) {
    return notFoundResponse();
  }

  const userId = await deps.getSessionUserId();
  if (!userId) {
    return notFoundResponse();
  }

  const rl = await deps.consumeRateLimit(userId);
  if (!rl.allowed) {
    const retrySec = Math.max(1, Math.ceil((rl.retryAfterMs ?? 60_000) / 1000));
    return new Response(JSON.stringify({ error: "Too many requests" }), {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retrySec),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const storage = deps.getStorageProvider();
  if (!storage?.isConfigured) {
    return notFoundResponse();
  }

  const attachment = await deps.loadAttachment(attachmentId);
  if (
    !attachment ||
    attachment.status !== "READY" ||
    !attachment.messageId ||
    attachment.messageDeletedAt !== null
  ) {
    return notFoundResponse();
  }

  if (!isAllowedImageMime(attachment.mime)) {
    return notFoundResponse();
  }

  const canAccess = await deps.canAccessRoom(attachment.room.slug, userId);
  if (!canAccess) {
    return notFoundResponse();
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const width = download ? null : resolveThumbnailWidth(url.searchParams.get("w"));
  const etag = buildEtag(attachment.id, attachment.size, width, download);

  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const isRestrictedRoom = Boolean(
    attachment.room.isPrivate || attachment.room.isDirect
  );

  // PUBLIC ROOMS: 302 redirect to signed CDN URL (zero server bandwidth)
  if (!isRestrictedRoom) {
    const targetUrl = storage.getDeliveryUrl(attachment.key, {
      mime: attachment.mime,
      width,
      download,
      fileName: attachment.fileName,
    });
    return new Response(null, {
      status: 302,
      headers: {
        Location: targetUrl,
        "Cache-Control": "private, max-age=300",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // PRIVATE ROOMS (and future DMs): stream through our server; never expose upstream URL
  const upstreamUrl = storage.getDeliveryUrl(attachment.key, {
    mime: attachment.mime,
    width,
    download: false,
  });

  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.streamTimeoutMs ?? ATTACHMENT_STREAM_TIMEOUT_MS;
  const maxBytes = deps.maxStreamBytes ?? ATTACHMENT_STREAM_MAX_BYTES;

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort(new Error("Upstream fetch timed out"));
  }, timeoutMs);

  const onClientAbort = () => {
    controller.abort(new Error("Client disconnected"));
  };
  if (request.signal.aborted) {
    clearTimeout(timeoutTimer);
    return new Response(null, { status: 499 });
  }
  request.signal.addEventListener("abort", onClientAbort, { once: true });

  let upstreamRes: Response;
  try {
    upstreamRes = await fetchImpl(upstreamUrl, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
    });
  } catch {
    clearTimeout(timeoutTimer);
    request.signal.removeEventListener("abort", onClientAbort);
    return badGatewayResponse();
  }

  if (!upstreamRes.ok || !upstreamRes.body) {
    clearTimeout(timeoutTimer);
    request.signal.removeEventListener("abort", onClientAbort);
    await upstreamRes.body?.cancel().catch(() => {});
    return badGatewayResponse();
  }

  const rawContentLength = upstreamRes.headers.get("content-length");
  if (rawContentLength !== null) {
    const declaredLength = Number(rawContentLength);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      clearTimeout(timeoutTimer);
      request.signal.removeEventListener("abort", onClientAbort);
      controller.abort(new Error("Upstream response exceeds maximum allowed size"));
      await upstreamRes.body.cancel().catch(() => {});
      return badGatewayResponse();
    }
  }

  const limitedBody = createSizeLimitedStream(
    upstreamRes.body,
    maxBytes,
    () => {
      controller.abort(new Error("Upstream stream exceeded maximum allowed size"));
    }
  );

  // Clear timeout once response headers arrive; client abort still aborts the stream
  clearTimeout(timeoutTimer);

  const safeAsciiName = sanitizeAsciiDownloadFileName(attachment.fileName);
  const contentDisposition = download
    ? `attachment; filename="${safeAsciiName}"`
    : "inline";

  return new Response(limitedBody, {
    status: 200,
    headers: {
      "Content-Type": attachment.mime,
      "Content-Disposition": contentDisposition,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
      ETag: etag,
    },
  });
}
