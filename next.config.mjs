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

const r2PublicOrigin = parseOrigin(process.env.R2_PUBLIC_BASE_URL);
const r2UploadOrigin = process.env.R2_ACCOUNT_ID
  ? parseOrigin(`https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`)
  : null;

const imgSrcOrigins = [
  "'self'",
  "data:",
  "blob:",
  "https://lh3.googleusercontent.com",
  "https://avatars.githubusercontent.com",
  ...(r2PublicOrigin ? [r2PublicOrigin] : []),
].join(" ");

const connectSrcOrigins = [
  "'self'",
  "ws:",
  "wss:",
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

const r2RemotePattern = (() => {
  if (!r2PublicOrigin) return [];
  const u = new URL(r2PublicOrigin);
  return [
    {
      protocol: u.protocol.replace(":", ""),
      hostname: u.hostname,
    },
  ];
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
      ...r2RemotePattern,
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
