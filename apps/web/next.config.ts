import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

function parseOrigin(rawUrl: string | undefined): URL | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Suy ra `images.remotePatterns` từ cấu hình lưu trữ media S3/R2 (`S3_PUBLIC_URL`,
 * hoặc fallback `${S3_ENDPOINT}/${S3_BUCKET}` khớp với `src/lib/storage/media-storage.ts`)
 * để `next/image` không crash khi bật S3/R2.
 */
function buildImageRemotePatterns(): RemotePattern[] {
  const s3PublicRaw = process.env.S3_PUBLIC_URL?.trim().replace(/\/+$/, "");
  const s3EndpointRaw = process.env.S3_ENDPOINT?.trim().replace(/\/+$/, "");
  const s3BucketRaw = process.env.S3_BUCKET?.trim();

  const candidateUrl =
    s3PublicRaw || (s3EndpointRaw && s3BucketRaw ? `${s3EndpointRaw}/${s3BucketRaw}` : undefined);
  const parsed = parseOrigin(candidateUrl);
  if (!parsed) return [];

  const protocol: "http" | "https" = parsed.protocol === "http:" ? "http" : "https";
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  const pattern: RemotePattern = {
    protocol,
    hostname: parsed.hostname,
    pathname: cleanPath ? `${cleanPath}/**` : "/**",
    ...(parsed.port ? { port: parsed.port } : {}),
  };
  return [pattern];
}

function buildContentSecurityPolicy(isProduction: boolean): string {
  const s3Origin =
    parseOrigin(process.env.S3_PUBLIC_URL)?.origin ?? parseOrigin(process.env.S3_ENDPOINT)?.origin;
  const mapStyleOrigin = parseOrigin(process.env.NEXT_PUBLIC_MAP_STYLE_URL)?.origin;

  const extraImgOrigins = [s3Origin, mapStyleOrigin].filter((v): v is string => Boolean(v));
  const extraConnectOrigins = [s3Origin, mapStyleOrigin].filter((v): v is string => Boolean(v));

  const imgSrc = [
    "'self'",
    "data:",
    "blob:",
    "https://tiles.openfreemap.org",
    "https://*.openfreemap.org",
    "https://server.arcgisonline.com",
    "https://*.arcgisonline.com",
    ...extraImgOrigins,
  ];
  const connectSrc = [
    "'self'",
    "blob:",
    "data:",
    "https://tiles.openfreemap.org",
    "https://*.openfreemap.org",
    "https://server.arcgisonline.com",
    "https://*.arcgisonline.com",
    ...extraConnectOrigins,
    ...(isProduction ? [] : ["ws:", "wss:"]),
  ];
  const mediaSrc = ["'self'", "blob:", "data:", ...(s3Origin ? [s3Origin] : [])];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data: https://tiles.openfreemap.org https://*.openfreemap.org",
    `img-src ${imgSrc.join(" ")}`,
    `media-src ${mediaSrc.join(" ")}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    `connect-src ${connectSrc.join(" ")}`,
  ].join("; ");
}

const remotePatterns = buildImageRemotePatterns();

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  ...(remotePatterns.length > 0 ? { images: { remotePatterns } } : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === "production";
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
      { key: "X-Crafted-By", value: "NguyenVuHuy" },
      { key: "X-Author", value: "NguyenVuHuy" },
      // Report-Only để giám sát vi phạm mà không phá MapLibre tiles/Esri imagery/blob workers/WebGL
      { key: "Content-Security-Policy-Report-Only", value: buildContentSecurityPolicy(isProduction) },
      ...(isProduction
        ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
        : []),
    ];

    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
