import { createHash, randomUUID } from "node:crypto";
import {
  IMAGE_MIME_TO_EXT,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_IMAGE_DIMENSION,
  UPLOAD_PRESIGN_TTL_SECONDS,
  type AllowedImageMime,
} from "../../types/constants";
import type {
  CreateUploadInput,
  CreateUploadResult,
  DeliveryUrlOptions,
  StorageProvider,
  VerifyUploadInput,
  VerifyUploadResult,
} from "./types";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

const CLOUDINARY_ENV_KEYS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
] as const;

const ALLOWED_CLOUDINARY_FORMATS = "gif,jpeg,jpg,png,webp";

const FORMAT_TO_MIME: Record<string, AllowedImageMime> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export function loadCloudinaryConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): { config: CloudinaryConfig | null; missingKeys: string[] } {
  const present = CLOUDINARY_ENV_KEYS.filter((k) => Boolean(env[k]?.trim()));
  const missing = CLOUDINARY_ENV_KEYS.filter((k) => !env[k]?.trim());

  if (present.length === 0) {
    return { config: null, missingKeys: [] };
  }
  if (missing.length > 0) {
    return { config: null, missingKeys: [...missing] };
  }

  return {
    config: {
      cloudName: env.CLOUDINARY_CLOUD_NAME!.trim(),
      apiKey: env.CLOUDINARY_API_KEY!.trim(),
      apiSecret: env.CLOUDINARY_API_SECRET!.trim(),
    },
    missingKeys: [],
  };
}

/**
 * Generates a server-controlled Cloudinary public_id. Never incorporates the client file name.
 */
export function buildCloudinaryPublicId(roomId: string, userId: string): string {
  const safeRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `pulsechat/${safeRoom}/${safeUser}/${randomUUID()}`;
}

/**
 * Signs Cloudinary Upload / Destroy API parameters using SHA-1 hex digest.
 * Excludes file, cloud_name, resource_type, api_key per Cloudinary spec.
 */
export function signCloudinaryApiParams(
  params: Record<string, string | number | boolean | undefined>,
  apiSecret: string
): string {
  const toSign = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return createHash("sha1")
    .update(`${toSign}${apiSecret}`, "utf8")
    .digest("hex");
}

/**
 * Computes Cloudinary's 8-character URL-safe Base64 SHA-1 delivery signature (`s--<sig>--`).
 */
export function signCloudinaryDeliveryPath(
  pathToSign: string,
  apiSecret: string
): string {
  const digest = createHash("sha1")
    .update(`${pathToSign}${apiSecret}`, "utf8")
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
    .slice(0, 8);
  return `s--${digest}--`;
}

function formatExtensionForMime(mime?: string): string {
  if (mime && mime in IMAGE_MIME_TO_EXT) {
    return IMAGE_MIME_TO_EXT[mime as AllowedImageMime];
  }
  return "png";
}

export class CloudinaryStorageProvider implements StorageProvider {
  readonly name = "cloudinary" as const;
  readonly isConfigured = true;
  private readonly config: CloudinaryConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: CloudinaryConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async createUpload(input: CreateUploadInput): Promise<CreateUploadResult> {
    const publicId = buildCloudinaryPublicId(input.roomId, input.userId);
    const timestamp = Math.floor(Date.now() / 1000);
    const signedParams = {
      allowed_formats: ALLOWED_CLOUDINARY_FORMATS,
      public_id: publicId,
      timestamp,
      type: "authenticated",
    };
    const signature = signCloudinaryApiParams(
      signedParams,
      this.config.apiSecret
    );
    const expiresAt = new Date(
      Date.now() + UPLOAD_PRESIGN_TTL_SECONDS * 1000
    ).toISOString();

    return {
      key: publicId,
      upload: {
        kind: "cloudinary-post",
        uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(
          this.config.cloudName
        )}/image/upload`,
        fields: {
          api_key: this.config.apiKey,
          timestamp: String(timestamp),
          signature,
          public_id: publicId,
          type: "authenticated",
          allowed_formats: ALLOWED_CLOUDINARY_FORMATS,
        },
        expiresAt,
      },
    };
  }

  async verifyUpload(input: VerifyUploadInput): Promise<VerifyUploadResult> {
    const encodedPublicId = input.key
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      this.config.cloudName
    )}/resources/image/authenticated/${encodedPublicId}`;
    const basicAuth = Buffer.from(
      `${this.config.apiKey}:${this.config.apiSecret}`,
      "utf8"
    ).toString("base64");

    const res = await this.fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: "application/json",
      },
    });

    if (res.status === 429 || res.status === 420) {
      return {
        ok: false,
        retryable: true,
        error:
          "Upload verification is temporarily rate-limited. Please retry in a moment.",
      };
    }

    if (res.status === 404) {
      return {
        ok: false,
        error: "Uploaded file was not found in storage.",
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        retryable: res.status >= 500,
        error: "Could not verify uploaded image.",
      };
    }

    const data = (await res.json()) as {
      public_id?: string;
      type?: string;
      format?: string;
      bytes?: number;
      width?: number;
      height?: number;
    };

    if (data.public_id !== input.key || data.type !== "authenticated") {
      return {
        ok: false,
        error: "Uploaded asset metadata does not match expected target.",
      };
    }

    const normalizedFormat = data.format?.toLowerCase() ?? "";
    const detectedMime = FORMAT_TO_MIME[normalizedFormat];
    if (!detectedMime) {
      return {
        ok: false,
        error: "Unsupported image format (expected PNG, JPEG, WebP, or GIF).",
      };
    }

    const bytes = typeof data.bytes === "number" ? data.bytes : 0;
    if (bytes < 1 || bytes > MAX_ATTACHMENT_SIZE_BYTES) {
      return {
        ok: false,
        error: "Uploaded file size exceeds the 5 MB limit.",
      };
    }

    const width = typeof data.width === "number" ? data.width : 0;
    const height = typeof data.height === "number" ? data.height : 0;
    if (
      width < 1 ||
      height < 1 ||
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION
    ) {
      return {
        ok: false,
        error: `Image dimensions (${width}x${height}) exceed the ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION} limit.`,
      };
    }

    return {
      ok: true,
      mime: detectedMime,
      size: bytes,
      width,
      height,
    };
  }

  getDeliveryUrl(key: string, options: DeliveryUrlOptions = {}): string {
    const ext = formatExtensionForMime(options.mime);
    const transforms: string[] = [];

    if (options.download) {
      transforms.push("fl_attachment");
    } else {
      transforms.push("f_auto", "q_auto");
      if (options.width && options.width > 0) {
        transforms.push(`c_limit,w_${Math.round(options.width)}`);
      }
    }

    const transformPart = transforms.join(",");
    const assetPart = `${key}.${ext}`;
    const toSign = transformPart
      ? `${transformPart}/${assetPart}`
      : assetPart;
    const sig = signCloudinaryDeliveryPath(toSign, this.config.apiSecret);

    const encodedAsset = assetPart
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");

    return `https://res.cloudinary.com/${encodeURIComponent(
      this.config.cloudName
    )}/image/authenticated/${sig}/${transformPart}/${encodedAsset}`;
  }

  async delete(key: string): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const params = {
      invalidate: true,
      public_id: key,
      timestamp,
      type: "authenticated",
    };
    const signature = signCloudinaryApiParams(params, this.config.apiSecret);

    const body = new URLSearchParams({
      public_id: key,
      type: "authenticated",
      invalidate: "true",
      timestamp: String(timestamp),
      api_key: this.config.apiKey,
      signature,
    });

    const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      this.config.cloudName
    )}/image/destroy`;
    const res = await this.fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Cloudinary destroy failed with HTTP ${res.status}`);
    }
  }
}
