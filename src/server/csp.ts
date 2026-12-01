import { resolveStorageProviderFromEnv } from "./storage";

function parseOrigin(urlValue: string | undefined): string | null {
  if (!urlValue) return null;
  try {
    const parsed = new URL(urlValue);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export interface DerivedCspResult {
  activeProvider: "cloudinary" | "r2" | null;
  imgSrc: string;
  connectSrc: string;
  cspHeader: string;
}

/**
 * Derives strict CSP directives from environment variables.
 * - Cloudinary active: connect-src adds https://api.cloudinary.com (uploads),
 *   img-src adds https://res.cloudinary.com (public-room redirects only).
 * - R2 active: img-src adds R2_PUBLIC_BASE_URL origin, connect-src adds R2_PUBLIC_BASE_URL
 *   and https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com.
 * - Neither active: no external storage origins added.
 */
export function buildCspDirectives(
  env: Record<string, string | undefined> = process.env
): DerivedCspResult {
  const isDev = env.NODE_ENV !== "production";
  const { selectedName } = resolveStorageProviderFromEnv(env);

  const extraImgOrigins: string[] = [];
  const extraConnectOrigins: string[] = [];

  if (selectedName === "cloudinary") {
    extraImgOrigins.push("https://res.cloudinary.com");
    extraConnectOrigins.push("https://api.cloudinary.com");
  } else if (selectedName === "r2") {
    const r2PublicOrigin = parseOrigin(env.R2_PUBLIC_BASE_URL);
    const r2UploadOrigin = env.R2_ACCOUNT_ID
      ? parseOrigin(
          `https://${env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`
        )
      : null;
    if (r2PublicOrigin) {
      extraImgOrigins.push(r2PublicOrigin);
      extraConnectOrigins.push(r2PublicOrigin);
    }
    if (r2UploadOrigin && r2UploadOrigin !== r2PublicOrigin) {
      extraConnectOrigins.push(r2UploadOrigin);
    }
  }

  const imgSrc = [
    "'self'",
    "data:",
    "blob:",
    "https://lh3.googleusercontent.com",
    "https://avatars.githubusercontent.com",
    ...extraImgOrigins,
  ].join(" ");

  const connectSrc = ["'self'", "ws:", "wss:", ...extraConnectOrigins].join(
    " "
  );

  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://github.com https://accounts.google.com",
  ].join("; ");

  return {
    activeProvider: selectedName,
    imgSrc,
    connectSrc,
    cspHeader,
  };
}
