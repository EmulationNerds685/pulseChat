import type { UploadInstruction } from "../../types/chat";
import type { AllowedImageMime } from "../../types/constants";

export type StorageProviderName = "cloudinary" | "r2";

export interface CreateUploadInput {
  roomId: string;
  userId: string;
  fileName: string;
  mime: AllowedImageMime;
  size: number;
}

export interface CreateUploadResult {
  key: string;
  upload: UploadInstruction;
}

export interface VerifyUploadInput {
  key: string;
  expectedMime: AllowedImageMime;
  expectedSize: number;
}

export type VerifyUploadResult =
  | {
      ok: true;
      mime: AllowedImageMime;
      size: number;
      width: number;
      height: number;
    }
  | {
      ok: false;
      error: string;
      /**
       * True for transient upstream errors (e.g. Cloudinary Admin API 429).
       * When true, the caller MUST NOT delete the uploaded object so confirm_upload can be retried.
       */
      retryable?: boolean;
    };

export interface DeliveryUrlOptions {
  mime?: string;
  width?: number | null;
  download?: boolean;
  fileName?: string;
}

export interface StorageProvider {
  readonly name: StorageProviderName;
  readonly isConfigured: boolean;
  createUpload(input: CreateUploadInput): Promise<CreateUploadResult>;
  verifyUpload(input: VerifyUploadInput): Promise<VerifyUploadResult>;
  getDeliveryUrl(key: string, options?: DeliveryUrlOptions): string;
  delete(key: string): Promise<void>;
}
