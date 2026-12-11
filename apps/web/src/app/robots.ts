import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/tai-khoan",
          "/forbidden",
          "/dang-tin",
          "/da-luu",
          "/so-sanh",
          "/quan-ly",
          "/tin-nhan",
          "/thanh-toan",
          "/dang-nhap",
          "/bao-tri",
          "/api/",
        ],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
