/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== "production";

function parseOrigin(urlValue) {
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

function resolveActiveStorageProvider(env) {
  const explicit = env.STORAGE_PROVIDER?.trim().toLowerCase();
  const hasCloudinary = Boolean(
    env.CLOUDINARY_CLOUD_NAME?.trim() &&
      env.CLOUDINARY_API_KEY?.trim() &&
      env.CLOUDINARY_API_SECRET?.trim()
  );
  const hasR2 = Boolean(
    env.R2_ACCOUNT_ID?.trim() &&
      env.R2_ACCESS_KEY_ID?.trim() &&
      env.R2_SECRET_ACCESS_KEY?.trim() &&
      env.R2_BUCKET?.trim() &&
      parseOrigin(env.R2_PUBLIC_BASE_URL)
  );

  if (explicit === "cloudinary") return hasCloudinary ? "cloudinary" : null;
  if (explicit === "r2") return hasR2 ? "r2" : null;
  if (explicit) return null;
  if (hasCloudinary) return "cloudinary";
  if (hasR2) return "r2";
  return null;
}

const activeProvider = resolveActiveStorageProvider(process.env);
const r2PublicOrigin =
  activeProvider === "r2" ? parseOrigin(process.env.R2_PUBLIC_BASE_URL) : null;
const r2UploadOrigin =
  activeProvider === "r2" && process.env.R2_ACCOUNT_ID
    ? parseOrigin(
        `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`
      )
    : null;

const imgSrcOrigins = [
  "'self'",
  "data:",
  "blob:",
  "https://lh3.googleusercontent.com",
  "https://avatars.githubusercontent.com",
  ...(activeProvider === "cloudinary" ? ["https://res.cloudinary.com"] : []),
  ...(r2PublicOrigin ? [r2PublicOrigin] : []),
].join(" ");

const connectSrcOrigins = [
  "'self'",
  "ws:",
  "wss:",
  ...(activeProvider === "cloudinary" ? ["https://api.cloudinary.com"] : []),
  ...(r2PublicOrigin ? [r2PublicOrigin] : []),
  ...(r2UploadOrigin && r2UploadOrigin !== r2PublicOrigin
    ? [r2UploadOrigin]
    : []),
].join(" ");

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imgSrcOrigins}`,
  "font-src 'self' data:",
  `connect-src ${connectSrcOrigins}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com https://accounts.google.com",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const extraRemotePatterns = (() => {
  if (activeProvider === "cloudinary") {
    return [{ protocol: "https", hostname: "res.cloudinary.com" }];
  }
  if (r2PublicOrigin) {
    const u = new URL(r2PublicOrigin);
    return [{ protocol: u.protocol.replace(":", ""), hostname: u.hostname }];
  }
  return [];
})();

const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      ...extraRemotePatterns,
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
