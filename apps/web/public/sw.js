/*! AnCư Spatial Realty — Designed & Built by NguyenVuHuy */
const CACHE_NAME = "ancu-static-v3";
const PRECACHE_URLS = ["/", "/manifest.webmanifest", "/icon.svg"];
const PROTECTED_PREFIXES = [
  "/dang-nhap",
  "/tai-khoan",
  "/admin",
  "/tin-nhan",
  "/quan-ly",
  "/dang-tin",
  "/thanh-toan",
  "/api",
];

function isProtectedPath(pathname) {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Tuyệt đối không cache API động, Server Actions hoặc các trang riêng tư/đã đăng nhập
  if (isProtectedPath(url.pathname)) return;

  // Stale-While-Revalidate cho ảnh, icon, map worker và font
  if (
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/vendor/") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".woff2")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const fetched = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      }),
    );
    return;
  }

  // Network-First cho điều hướng HTML công khai (không lưu trang private/no-store)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const cacheControl = (res.headers.get("cache-control") || "").toLowerCase();
          if (res.ok && !cacheControl.includes("no-store") && !cacheControl.includes("private")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("/"))),
    );
  }
});
