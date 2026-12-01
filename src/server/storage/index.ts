import {
  CloudinaryStorageProvider,
  loadCloudinaryConfigFromEnv,
} from "./cloudinaryProvider";
import { loadR2ConfigFromEnv, R2StorageProvider } from "./r2Provider";
import type { StorageProvider, StorageProviderName } from "./types";

export * from "./types";
export * from "./cloudinaryProvider";
export * from "./r2Provider";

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

/**
 * Sanitizes a filename into a strictly ASCII-safe Content-Disposition filename value.
 */
export function sanitizeAsciiDownloadFileName(raw: string): string {
  const base = sanitizeDisplayFileName(raw);
  const ascii = base
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\/;]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+/, "")
    .trim();
  return (ascii || "image").slice(0, 100);
}

export interface ResolvedStorageProvider {
  provider: StorageProvider | null;
  selectedName: StorageProviderName | null;
  warning?: string;
}

/**
 * Selects the active StorageProvider from environment variables:
 * - STORAGE_PROVIDER=cloudinary -> requires all 3 CLOUDINARY_* vars
 * - STORAGE_PROVIDER=r2 -> requires all 5 R2_* vars
 * - STORAGE_PROVIDER unset -> uses whichever is fully configured (Cloudinary wins if both)
 */
export function resolveStorageProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
  fetchImpl?: typeof fetch
): ResolvedStorageProvider {
  const explicit = env.STORAGE_PROVIDER?.trim().toLowerCase();
  const cloudinary = loadCloudinaryConfigFromEnv(env);
  const r2 = loadR2ConfigFromEnv(env);

  if (explicit && explicit !== "cloudinary" && explicit !== "r2") {
    return {
      provider: null,
      selectedName: null,
      warning: `Unsupported STORAGE_PROVIDER="${explicit}" (expected "cloudinary" or "r2"). Image uploads are disabled.`,
    };
  }

  if (explicit === "cloudinary") {
    if (!cloudinary.config) {
      const missing =
        cloudinary.missingKeys.length > 0
          ? cloudinary.missingKeys.join(", ")
          : "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET";
      return {
        provider: null,
        selectedName: null,
        warning: `STORAGE_PROVIDER=cloudinary is set, but required env vars are missing: ${missing}. Image uploads are disabled.`,
      };
    }
    return {
      provider: new CloudinaryStorageProvider(cloudinary.config, fetchImpl),
      selectedName: "cloudinary",
    };
  }

  if (explicit === "r2") {
    if (!r2.config) {
      const missing =
        r2.missingKeys.length > 0
          ? r2.missingKeys.join(", ")
          : "R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE_URL";
      return {
        provider: null,
        selectedName: null,
        warning: `STORAGE_PROVIDER=r2 is set, but required env vars are missing: ${missing}. Image uploads are disabled.`,
      };
    }
    return {
      provider: new R2StorageProvider(r2.config),
      selectedName: "r2",
    };
  }

  // Auto-select: Cloudinary wins when both are fully configured
  if (cloudinary.config) {
    return {
      provider: new CloudinaryStorageProvider(cloudinary.config, fetchImpl),
      selectedName: "cloudinary",
    };
  }
  if (r2.config) {
    return {
      provider: new R2StorageProvider(r2.config),
      selectedName: "r2",
    };
  }

  const warnings: string[] = [];
  if (cloudinary.missingKeys.length > 0) {
    warnings.push(
      `Incomplete Cloudinary config (missing: ${cloudinary.missingKeys.join(", ")})`
    );
  }
  if (r2.missingKeys.length > 0) {
    warnings.push(`Incomplete R2 config (missing: ${r2.missingKeys.join(", ")})`);
  }

  return {
    provider: null,
    selectedName: null,
    warning:
      warnings.length > 0
        ? `${warnings.join("; ")}. Image uploads are disabled.`
        : undefined,
  };
}

let cachedStorageProvider: StorageProvider | null | undefined;

export function getStorageProviderFromEnv(
  env: Record<string, string | undefined> = process.env
): StorageProvider | null {
  if (env === process.env && cachedStorageProvider !== undefined) {
    return cachedStorageProvider;
  }
  const resolved = resolveStorageProviderFromEnv(env);
  if (resolved.warning) {
    console.error(`> ${resolved.warning}`);
  }
  if (env === process.env) {
    cachedStorageProvider = resolved.provider;
  }
  return resolved.provider;
}

export function resetCachedStorageProvider(): void {
  cachedStorageProvider = undefined;
}
