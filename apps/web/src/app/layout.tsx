import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "./globals.css";
import { AiAssistant } from "@/components/ai-assistant";
import { AnnouncementBar } from "@/components/announcement-bar";
import { AuthorSignature } from "@/components/author-signature";
import { CommandPalette } from "@/components/command-palette";
import { CompareBar } from "@/components/compare-bar";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceGate } from "@/components/maintenance-gate";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { OfflineBanner } from "@/components/offline-banner";
import { PublicOnly } from "@/components/public-chrome";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SkipToContentLink } from "@/components/site-header-links";
import { SwRegister } from "@/components/sw-register";
import { isDemoSeedEnabled } from "@/lib/config-diagnostics";
import { formatListingPrice } from "@/lib/format";
import { getAllListings } from "@/lib/queries";
import { buildSiteJsonLd, SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} – Mua bán, cho thuê nhà đất bằng AI`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.author }],
  creator: SITE.author,
  publisher: `${SITE.name} ${SITE.signature}`,
  keywords: ["bất động sản", "mua bán nhà đất", "cho thuê căn hộ", "định giá nhà AI", "nhà đất TP.HCM", "nhà đất Hà Nội"],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: SITE.name,
    images: ["/images/listings/hero-skyline.jpg"],
  },
  alternates: { canonical: "/" },
  other: {
    "crafted-by": SITE.author,
    "x-signature": "AnCu-Spatial-Realty-by-NguyenVuHuy",
  },
};

/**
 * Script chặn (blocking) chạy trong <head> trước khi trình duyệt vẽ trang:
 * - luôn gán `data-theme` từ lựa chọn đã lưu (`ancu:theme`) hoặc `prefers-color-scheme` → không nhấp nháy giao diện Sáng;
 * - theo dõi thay đổi giao diện hệ điều hành khi người dùng chưa chọn thủ công;
 * - đặt `<html lang>` theo ngôn ngữ đã lưu (`ancu:locale`).
 */
const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement,k="ancu:theme",m=window.matchMedia("(prefers-color-scheme: dark)"),s=localStorage.getItem(k);d.dataset.theme=s==="dark"||s==="light"?s:m.matches?"dark":"light";d.lang=localStorage.getItem("ancu:locale")==="en"?"en":"vi";var f=function(e){var v=localStorage.getItem(k);if(v!=="dark"&&v!=="light")d.dataset.theme=e.matches?"dark":"light"};m.addEventListener?m.addEventListener("change",f):m.addListener(f)}catch(e){}})();`;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1115" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const siteJsonLd = buildSiteJsonLd();

  return (
    <html
      lang="vi"
      className="h-full"
      data-scroll-behavior="smooth"
      data-author={SITE.author}
      suppressHydrationWarning
    >
      <head>
        <link rel="author" href="/humans.txt" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              prerender: [
                {
                  where: {
                    or: [{ href_matches: "/bat-dong-san/*" }, { href_matches: "/du-an/*" }],
                  },
                  eagerness: "moderate",
                },
              ],
            }),
          }}
        />
        <SkipToContentLink />
        <OfflineBanner />
        <Suspense fallback={null}>
          <MaintenanceGate />
        </Suspense>
        <Suspense fallback={null}>
          <PublicOnly>
            <Suspense fallback={null}>
              <AnnouncementBar />
            </Suspense>
            <SiteHeader />
          </PublicOnly>
        </Suspense>
        <main id="main" className="flex-1">
          {children}
        </main>
        <Suspense fallback={null}>
          <PublicOnly>
            <Suspense fallback={null}>
              <CompareDock />
            </Suspense>
            <AiAssistant />
            <SiteFooter showDemoNotice={isDemoSeedEnabled()} />
            <Suspense fallback={null}>
              <MobileTabBar />
            </Suspense>
          </PublicOnly>
        </Suspense>
        <CookieBanner />
        <CommandPalette />
        <SwRegister />
        <AuthorSignature />
      </body>
    </html>
  );
}

async function CompareDock() {
  const all = await getAllListings();
  const catalog = all.map((l) => ({
    id: l.id,
    title: l.title,
    image: l.images[0],
    priceLabel: formatListingPrice(l),
  }));
  return <CompareBar catalog={catalog} />;
}
