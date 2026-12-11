import { NextResponse, type NextRequest } from "next/server";
import { decodeSession, SESSION_COOKIE } from "./lib/auth";
import { extractClientIp } from "./lib/client-ip";
import { createRateLimiter } from "./lib/rate-limit";
import { parseSeoSlug } from "./lib/seo-pages";
import { readStore, type StoreData } from "./lib/store";

const PROTECTED_PREFIXES = ["/admin", "/tai-khoan", "/quan-ly", "/tin-nhan", "/dang-tin"];
const MAINTENANCE_PAGE_ALLOW_PREFIXES = ["/bao-tri", "/dang-nhap", "/admin", "/_next"];
const MAINTENANCE_API_ALLOW_PREFIXES = ["/api/health", "/api/auth", "/api/payments"];
const STATIC_ASSET_PREFIXES = ["/images/", "/videos/", "/vendor/", "/uploads/"];
const STATIC_ASSET_EXACT = new Set([
  "/favicon.ico",
  "/icon.svg",
  "/sw.js",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
  "/humans.txt",
  "/llms.txt",
]);

const AUTHOR_SIGNATURE_HEADERS = {
  "X-Crafted-By": "NguyenVuHuy",
  "X-Author": "NguyenVuHuy",
} as const;

function withAuthorHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Crafted-By", AUTHOR_SIGNATURE_HEADERS["X-Crafted-By"]);
  response.headers.set("X-Author", AUTHOR_SIGNATURE_HEADERS["X-Author"]);
  return response;
}

const checkApiLimit = createRateLimiter(120, 60_000);

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isProtectedPath(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_PREFIXES);
}

function isStaticAsset(pathname: string): boolean {
  if (STATIC_ASSET_EXACT.has(pathname)) return true;
  return STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isMaintenanceAllowedPage(pathname: string): boolean {
  return isStaticAsset(pathname) || matchesPrefix(pathname, MAINTENANCE_PAGE_ALLOW_PREFIXES);
}

function isMaintenanceAllowedApi(pathname: string): boolean {
  return matchesPrefix(pathname, MAINTENANCE_API_ALLOW_PREFIXES);
}

function isAdminSession(request: NextRequest, store: StoreData): boolean {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const user = decodeSession(token);
    if (!user || user.role !== "admin") return false;
    if (user.sid && store.revokedSids?.includes(user.sid)) return false;
    const revokedBefore = store.revokedBefore?.[user.id];
    if (typeof revokedBefore === "number" && (typeof user.iat !== "number" || user.iat < revokedBefore)) {
      return false;
    }
    const managed = store.users?.find((u) => u.id === user.id);
    if (managed?.locked) return false;
    if (managed && managed.role !== "admin") return false;
    return true;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BRANDED_STATUS_PAGE_STYLES = `
    :root {
      color-scheme: light dark;
      --bg: #f8f7f4;
      --fg: #0f172a;
      --surface: #ffffff;
      --surface-2: #f1efe9;
      --muted: #4b5563;
      --border: #e4e0d8;
      --brand: #855818;
      --brand-strong: #63400e;
      --brand-soft: #f7efe0;
      --gold-ink: #5c3b0d;
      --shadow: 0 20px 48px -18px rgba(15, 23, 42, 0.14);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #090c12;
        --fg: #f8fafc;
        --surface: #111620;
        --surface-2: #19202e;
        --muted: #9ca6b8;
        --border: #242d3f;
        --brand: #855818;
        --brand-strong: #6c4611;
        --brand-soft: #261e12;
        --gold-ink: #efd093;
        --shadow: 0 24px 60px -16px rgba(0, 0, 0, 0.6);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background:
        radial-gradient(640px 320px at 50% -10%, rgba(223, 181, 103, 0.18), transparent 70%),
        var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.5;
    }
    main {
      width: 100%;
      max-width: 560px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 40px 32px;
      text-align: center;
      box-shadow: var(--shadow);
    }
    .brand-mark {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 20px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
      color: var(--fg);
    }
    .emblem {
      width: 44px;
      height: 44px;
      border-radius: 14px;
      display: inline-grid;
      place-items: center;
      background: var(--brand-soft);
      border: 1px solid rgba(133, 88, 24, 0.25);
      color: var(--gold-ink);
    }
    .badge {
      display: inline-block;
      padding: 5px 14px;
      border-radius: 999px;
      background: var(--brand-soft);
      color: var(--gold-ink);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.01em;
    }
    .status-code {
      margin: 14px 0 0;
      font-size: 56px;
      font-weight: 700;
      letter-spacing: -0.04em;
      line-height: 1;
      color: var(--gold-ink);
    }
    h1 {
      margin: 14px 0 10px;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.25;
      color: var(--fg);
    }
    .lead {
      margin: 0 auto;
      max-width: 440px;
      font-size: 14px;
      color: var(--muted);
    }
    .contacts {
      margin-top: 26px;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      padding: 14px;
      border-radius: 18px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      text-align: left;
    }
    @media (max-width: 520px) {
      .card { padding: 32px 20px; }
      .contacts { grid-template-columns: 1fr; }
    }
    .contact-item {
      display: block;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      text-decoration: none;
      color: var(--fg);
      transition: border-color 0.15s ease;
    }
    .contact-item:hover { border-color: var(--brand); }
    .contact-label {
      display: block;
      font-size: 11px;
      color: var(--muted);
    }
    .contact-value {
      display: block;
      margin-top: 2px;
      font-size: 14px;
      font-weight: 700;
      color: var(--fg);
      word-break: break-word;
    }
    .actions {
      margin-top: 26px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 12px;
    }
    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 22px;
      border-radius: 999px;
      background: var(--brand);
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      transition: background 0.15s ease;
    }
    .btn-primary:hover { background: var(--brand-strong); }
    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 11px 18px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--fg);
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      transition: background 0.15s ease;
    }
    .btn-secondary:hover { background: var(--surface-2); }
`;

function buildMaintenanceHtml(settings?: StoreData["settings"]): string {
  const rawHotline = settings?.hotline?.trim();
  const hotline = !rawHotline || rawHotline === "1900 6868 26" ? "1900 6868" : rawHotline;
  const supportEmail = settings?.supportEmail?.trim() || "hotro@ancu.vn";
  const safeHotline = escapeHtml(hotline);
  const safeTelHref = escapeHtml(`tel:${hotline.replace(/\s+/g, "")}`);
  const safeEmail = escapeHtml(supportEmail);
  const safeMailtoHref = escapeHtml(`mailto:${supportEmail}`);

  return `<!DOCTYPE html>
<html lang="vi" data-author="NguyenVuHuy">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="author" content="NguyenVuHuy" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Hệ thống đang bảo trì | AnCư</title>
  <style>${BRANDED_STATUS_PAGE_STYLES}  </style>
</head>
<body>
  <main>
    <div
      class="card"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="maintenance-overlay-heading"
    >
      <div class="brand-mark">
        <span class="emblem" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
          </svg>
        </span>
        <span>AnCư PropTech</span>
      </div>
      <div>
        <span class="badge">Đang bảo trì hệ thống · HTTP 503</span>
      </div>
      <h1 id="maintenance-overlay-heading">Sàn AnCư đang nâng cấp định kỳ</h1>
      <p class="lead">
        Đội ngũ kỹ thuật AnCư đang bảo trì hạ tầng dữ liệu và đồng bộ công cụ định giá AI để phục vụ bạn tốt hơn.
        Hệ thống sẽ hoạt động trở lại trong ít phút nữa.
      </p>
      <div class="contacts">
        <a class="contact-item" href="${safeTelHref}">
          <span class="contact-label">Hotline hỗ trợ 24/7</span>
          <span class="contact-value">${safeHotline}</span>
        </a>
        <a class="contact-item" href="${safeMailtoHref}">
          <span class="contact-label">Email hỗ trợ</span>
          <span class="contact-value">${safeEmail}</span>
        </a>
      </div>
      <div class="actions">
        <a class="btn-primary" href="/dang-nhap?next=/admin">Đăng nhập Quản trị viên</a>
        <a class="btn-secondary" href="/bao-tri">Chi tiết bảo trì</a>
      </div>
    </div>
  </main>
</body>
</html>`;
}

function buildSeoNotFoundHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi" data-author="NguyenVuHuy">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="author" content="NguyenVuHuy" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Không tìm thấy trang | AnCư</title>
  <style>${BRANDED_STATUS_PAGE_STYLES}  </style>
</head>
<body>
  <main>
    <div class="card">
      <div class="brand-mark">
        <span class="emblem" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 10.5 12 3l9 7.5"/>
            <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>
          </svg>
        </span>
        <span>AnCư PropTech</span>
      </div>
      <div>
        <span class="badge">Không tìm thấy trang · HTTP 404</span>
      </div>
      <p class="status-code" aria-hidden="true">404</p>
      <h1>Không tìm thấy danh mục nhà đất</h1>
      <p class="lead">
        Đường dẫn bạn yêu cầu không tồn tại hoặc khu vực chưa được hỗ trợ. Bạn có thể quay về trang chủ hoặc tìm kiếm bất động sản trên toàn quốc.
      </p>
      <div class="actions">
        <a class="btn-primary" href="/">Về trang chủ</a>
        <a class="btn-secondary" href="/tim-kiem">Tìm bất động sản</a>
      </div>
    </div>
  </main>
</body>
</html>`;
}

/**
 * Next.js 16.5 Proxy (thay thế middleware):
 * 1. Thực thi chế độ bảo trì HTTP 503 + `Retry-After: 3600` ngay tại tầng proxy (chặn API & trang công khai cho non-admin).
 * 2. Giới hạn tần suất 120 req/phút trên `/api/*` bằng `extractClientIp` (chỉ tin forwarding header khi `TRUST_PROXY=1`).
 * 3. Chặn sớm các tuyến bảo vệ (`/admin/*`, `/tai-khoan/*`, `/quan-ly/*`, `/tin-nhan/*`, `/dang-tin/*`) khi thiếu cookie phiên.
 * 4. Xác thực sớm slug Programmatic SEO `/nha-dat/<slug>` bằng `parseSeoSlug` để trả HTTP 404 chuẩn ngay cả trên cold PPR miss.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/") || pathname === "/api";

  let store: StoreData | null = null;
  try {
    store = readStore();
  } catch {
    store = null;
  }

  if (store?.settings?.maintenanceMode === true) {
    const adminBypass = isAdminSession(request, store);
    if (!adminBypass) {
      if (isApi && !isMaintenanceAllowedApi(pathname)) {
        return NextResponse.json(
          { error: "Hệ thống đang bảo trì" },
          {
            status: 503,
            headers: {
              "Retry-After": "3600",
              "Cache-Control": "no-store",
              ...AUTHOR_SIGNATURE_HEADERS,
            },
          },
        );
      }

      if (!isApi && !isMaintenanceAllowedPage(pathname)) {
        return new NextResponse(buildMaintenanceHtml(store.settings), {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Retry-After": "3600",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "SAMEORIGIN",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            ...AUTHOR_SIGNATURE_HEADERS,
          },
        });
      }
    }
  }

  if (isApi) {
    const ip = extractClientIp(request.headers);
    const result = checkApiLimit(`${ip}:${pathname}`);

    if (!result.allowed) {
      const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Quá nhiều yêu cầu, vui lòng thử lại sau ít phút." },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
            "X-RateLimit-Limit": String(result.limit),
            "X-RateLimit-Remaining": "0",
            ...AUTHOR_SIGNATURE_HEADERS,
          },
        },
      );
    }

    const response = withAuthorHeaders(NextResponse.next());
    response.headers.set("X-RateLimit-Limit", String(result.limit));
    response.headers.set("X-RateLimit-Remaining", String(result.remaining));
    return response;
  }

  if (isProtectedPath(pathname)) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;
    if (!sessionCookie) {
      const loginUrl = new URL("/dang-nhap", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return withAuthorHeaders(NextResponse.redirect(loginUrl));
    }
  }

  const seoLandingMatch = /^\/nha-dat\/([^/]+)\/?$/.exec(pathname);
  if (seoLandingMatch) {
    let decodedSlug: string | null = null;
    try {
      decodedSlug = decodeURIComponent(seoLandingMatch[1]);
    } catch {
      decodedSlug = null;
    }

    if (!decodedSlug || !parseSeoSlug(decodedSlug)) {
      return new NextResponse(request.method === "HEAD" ? null : buildSeoNotFoundHtml(), {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "SAMEORIGIN",
          "Referrer-Policy": "strict-origin-when-cross-origin",
          ...AUTHOR_SIGNATURE_HEADERS,
        },
      });
    }
  }

  return withAuthorHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|images/|videos/|vendor/|uploads/|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|humans\\.txt|llms\\.txt).*)",
  ],
};
