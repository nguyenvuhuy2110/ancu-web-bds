import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** PWA manifest – cho phép "cài" web app lên màn hình chính điện thoại */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE.name} – Bất động sản AI · by ${SITE.author}`,
    short_name: SITE.name,
    description: `${SITE.description} Thiết kế & phát triển bởi ${SITE.author}.`,
    start_url: "/",
    display: "standalone",
    background_color: "#0e1115",
    theme_color: "#855818",
    lang: "vi",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/images/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/images/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/images/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
