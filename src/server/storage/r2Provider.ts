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
  MAX_ATTACHMENT_SIZE_BYTES,
  UPLOAD_PRESIGN_TTL_SECONDS,
  type AllowedImageMime,
} from "../../types/constants";
import { inspectImageHeader } from "../imageInspect";
import type {
  CreateUploadInput,
  CreateUploadResult,
  StorageProvider,
  VerifyUploadInput,
  VerifyUploadResult,
} from "./types";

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

export interface R2S3Adapter {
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
  env: Record<string, string | undefined> = process.env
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
export function buildR2AttachmentKey(
  roomId: string,
  userId: string,
  mime: AllowedImageMime
): string {
  const safeRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = IMAGE_MIME_TO_EXT[mime];
  return `uploads/${safeRoom}/${safeUser}/${randomUUID()}.${ext}`;
}

export class DefaultR2S3Adapter implements R2S3Adapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: R2Config, client?: S3Client) {
    this.bucket = config.bucket;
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

export class R2StorageProvider implements StorageProvider {
  readonly name = "r2" as const;
  readonly isConfigured = true;
  private readonly publicBaseUrl: string;
  private readonly adapter: R2S3Adapter;

  constructor(config: R2Config, adapter?: R2S3Adapter) {
    this.publicBaseUrl = config.publicBaseUrl.replace(/\/+$/, "");
    this.adapter = adapter ?? new DefaultR2S3Adapter(config);
  }

  async createUpload(input: CreateUploadInput): Promise<CreateUploadResult> {
    const key = buildR2AttachmentKey(input.roomId, input.userId, input.mime);
    const { uploadUrl, expiresAt } = await this.adapter.createPresignedPut({
      key,
      contentType: input.mime,
      contentLength: input.size,
    });
    return {
      key,
      upload: {
        kind: "r2-put",
        uploadUrl,
        expiresAt,
      },
    };
  }

  async verifyUpload(input: VerifyUploadInput): Promise<VerifyUploadResult> {
    const head = await this.adapter.headObject(input.key);
    if (!head.exists || typeof head.contentLength !== "number") {
      return {
        ok: false,
        error: "Uploaded file was not found in storage.",
      };
    }

    if (
      head.contentLength < 1 ||
      head.contentLength > MAX_ATTACHMENT_SIZE_BYTES ||
      head.contentLength !== input.expectedSize
    ) {
      return {
        ok: false,
        error: "Uploaded file size does not match the authorized upload.",
      };
    }

    const normalizedHeadMime = head.contentType
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();
    if (normalizedHeadMime && normalizedHeadMime !== input.expectedMime) {
      return {
        ok: false,
        error: "Uploaded content type does not match the authorized image type.",
      };
    }

    const prefix = await this.adapter.readObjectPrefix(input.key, 65_536);
    const inspected = inspectImageHeader(prefix ?? new Uint8Array());
    if (!inspected.ok) {
      return { ok: false, error: inspected.error };
    }
    if (inspected.mime !== input.expectedMime) {
      return {
        ok: false,
        error: "Uploaded image bytes do not match the declared MIME type.",
      };
    }

    return {
      ok: true,
      mime: inspected.mime,
      size: head.contentLength,
      width: inspected.width,
      height: inspected.height,
    };
  }

  getDeliveryUrl(key: string): string {
    return `${this.publicBaseUrl}/${key.replace(/^\/+/, "")}`;
  }

  async delete(key: string): Promise<void> {
    await this.adapter.deleteObject(key);
  }
}
