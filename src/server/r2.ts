import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  IMAGE_MIME_TO_EXT,
  UPLOAD_PRESIGN_TTL_SECONDS,
  type AllowedImageMime,
} from "../types/constants";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

export interface HeadObjectResult {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
}

export interface AttachmentStorage {
  readonly isConfigured: boolean;
  getPublicUrl(key: string): string;
  createPresignedPut(params: {
    key: string;
    contentType: AllowedImageMime;
    contentLength: number;
    expiresInSeconds?: number;
  }): Promise<{ uploadUrl: string; expiresAt: string }>;
  headObject(key: string): Promise<HeadObjectResult>;
  readObjectPrefix(key: string, maxBytes?: number): Promise<Uint8Array | null>;
  deleteObject(key: string): Promise<void>;
}

const R2_ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_BASE_URL",
] as const;

export function loadR2ConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): { config: R2Config | null; missingKeys: string[] } {
  const present = R2_ENV_KEYS.filter((k) => Boolean(env[k]?.trim()));
  const missing = R2_ENV_KEYS.filter((k) => !env[k]?.trim());

  if (present.length === 0) {
    return { config: null, missingKeys: [] };
  }
  if (missing.length > 0) {
    return { config: null, missingKeys: [...missing] };
  }

  const publicBaseUrl = env.R2_PUBLIC_BASE_URL!.trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(publicBaseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { config: null, missingKeys: ["R2_PUBLIC_BASE_URL (invalid URL)"] };
    }
  } catch {
    return { config: null, missingKeys: ["R2_PUBLIC_BASE_URL (invalid URL)"] };
  }

  return {
    config: {
      accountId: env.R2_ACCOUNT_ID!.trim(),
      accessKeyId: env.R2_ACCESS_KEY_ID!.trim(),
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!.trim(),
      bucket: env.R2_BUCKET!.trim(),
      publicBaseUrl,
    },
    missingKeys: [],
  };
}

/**
 * Generates a server-controlled R2 object key. Never incorporates the client file name.
 */
export function buildAttachmentKey(
  roomId: string,
  userId: string,
  mime: AllowedImageMime
): string {
  const safeRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = IMAGE_MIME_TO_EXT[mime];
  return `uploads/${safeRoom}/${safeUser}/${randomUUID()}.${ext}`;
}

/**
 * Sanitizes a client-supplied filename for display/alt-text only (never used in object keys).
 */
export function sanitizeDisplayFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "image";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "image";
  return cleaned.slice(0, 120);
}

export class R2AttachmentStorage implements AttachmentStorage {
  readonly isConfigured = true;
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor(config: R2Config, client?: S3Client) {
    this.bucket = config.bucket;
    this.publicBaseUrl = config.publicBaseUrl.replace(/\/+$/, "");
    this.client =
      client ??
      new S3Client({
        region: "auto",
        endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
  }

  getPublicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key.replace(/^\/+/, "")}`;
  }

  async createPresignedPut(params: {
    key: string;
    contentType: AllowedImageMime;
    contentLength: number;
    expiresInSeconds?: number;
  }): Promise<{ uploadUrl: string; expiresAt: string }> {
    const expiresIn = params.expiresInSeconds ?? UPLOAD_PRESIGN_TTL_SECONDS;
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn });
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
    return { uploadUrl, expiresAt };
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return {
        exists: true,
        contentLength: res.ContentLength,
        contentType: res.ContentType,
      };
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "$metadata" in err
          ? (err as { $metadata?: { httpStatusCode?: number } }).$metadata
              ?.httpStatusCode
          : undefined;
      if (code === 404) {
        return { exists: false };
      }
      throw err;
    }
  }

  async readObjectPrefix(
    key: string,
    maxBytes = 65_536
  ): Promise<Uint8Array | null> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: `bytes=0-${Math.max(0, maxBytes - 1)}`,
      })
    );
    if (!res.Body) return null;
    if (typeof res.Body.transformToByteArray === "function") {
      return res.Body.transformToByteArray();
    }
    const chunks: Uint8Array[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk instanceof Uint8Array ? chunk : Buffer.from(chunk));
    }
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "$metadata" in err
          ? (err as { $metadata?: { httpStatusCode?: number } }).$metadata
              ?.httpStatusCode
          : undefined;
      if (code === 404) return;
      throw err;
    }
  }
}

export function createR2StorageFromEnv(
  env: NodeJS.ProcessEnv = process.env
): AttachmentStorage | null {
  const { config, missingKeys } = loadR2ConfigFromEnv(env);
  if (missingKeys.length > 0) {
    console.error(
      `> Cloudflare R2 upload configuration is incomplete. Missing: ${missingKeys.join(", ")}. Image uploads are disabled.`
    );
    return null;
  }
  if (!config) {
    return null;
  }
  return new R2AttachmentStorage(config);
}
