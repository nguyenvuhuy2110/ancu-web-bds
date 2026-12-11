import { CURRENT_YEAR } from "./current-time";

const ABSOLUTE_URL_RE = /^https?:\/\//i;
const DEFAULT_SITE_URL = "http://localhost:3000";

let hasWarnedMissingSiteUrl = false;

/**
 * Trả về URL gốc công khai của website từ `NEXT_PUBLIC_SITE_URL`.
 * Trong môi trường Production (runtime), ghi cảnh báo 1 lần nếu biến môi trường chưa đặt hoặc trỏ về localhost.
 */
export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  const isProdRuntime =
    typeof window === "undefined" &&
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build";

  if (!raw) {
    if (isProdRuntime && !hasWarnedMissingSiteUrl) {
      hasWarnedMissingSiteUrl = true;
      console.warn(
        "[AnCư] NEXT_PUBLIC_SITE_URL is not set in production; falling back to http://localhost:3000. Canonical, Open Graph, sitemap.xml and robots.txt will point to localhost.",
      );
    }
    return DEFAULT_SITE_URL;
  }

  if (isProdRuntime && !hasWarnedMissingSiteUrl && /localhost|127\.0\.0\.1/i.test(raw)) {
    hasWarnedMissingSiteUrl = true;
    console.warn(
      `[AnCư] NEXT_PUBLIC_SITE_URL is set to "${raw}" in production. Set it to your public HTTPS domain.`,
    );
  }

  return raw;
}

/**
 * Chuẩn hoá đường dẫn ảnh/tài nguyên thành URL tuyệt đối:
 * - Giữ nguyên URL tuyệt đối (ví dụ ảnh lưu trên S3 / Cloudflare R2 `https://...`).
 * - Chỉ ghép `SITE.url` khi đường dẫn là tương đối (`/images/...`, `/api/media/...`).
 */
export function toAbsoluteUrl(pathOrUrl: string): string {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return getSiteUrl();
  if (ABSOLUTE_URL_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${getSiteUrl()}${path}`;
}

/** Reset trạng thái cảnh báo 1 lần (chỉ dùng cho unit test). */
export function resetSiteUrlWarningForTests(): void {
  hasWarnedMissingSiteUrl = false;
}

export const SITE = {
  name: "AnCư",
  brandTitle: "AnCư Spatial Realty",
  author: "NguyenVuHuy",
  signature: "by NguyenVuHuy",
  get url(): string {
    return getSiteUrl();
  },
  description: `Nền tảng bất động sản AI-first ${CURRENT_YEAR}: tìm nhà bằng ngôn ngữ tự nhiên, trải nghiệm 3D WebGL & Tour 360°, định giá AI, dữ liệu thị trường thời gian thực và tin đăng đã xác thực tại TP.HCM, Hà Nội, Đà Nẵng.`,
};

/** Dữ liệu cấu trúc JSON-LD gốc (Organization & WebSite) gắn nhận diện tác giả NguyenVuHuy. */
export function buildSiteJsonLd() {
  const siteUrl = getSiteUrl();
  const creator = {
    "@type": "Person",
    name: SITE.author,
    url: `${siteUrl}/gioi-thieu#tac-gia`,
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: SITE.brandTitle,
        alternateName: SITE.name,
        url: siteUrl,
        logo: toAbsoluteUrl("/images/icons/icon-512.png"),
        creator,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: SITE.brandTitle,
        url: siteUrl,
        description: SITE.description,
        inLanguage: ["vi", "en"],
        publisher: { "@id": `${siteUrl}/#organization` },
        creator,
        author: creator,
      },
    ],
  };
}
