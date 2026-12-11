import type { MetadataRoute } from "next";
import { CITIES } from "@/lib/data/locations";
import { getAllListings, getAllProjects, getPublishedArticles } from "@/lib/queries";
import { FEATURED_SEO_SLUGS } from "@/lib/seo-pages";
import { SITE, toAbsoluteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [listings, projects, articles] = await Promise.all([
    getAllListings(),
    getAllProjects(),
    getPublishedArticles(),
  ]);
  const base = SITE.url;
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/tim-kiem`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/du-an`, changeFrequency: "daily", priority: 0.85 },
    { url: `${base}/dinh-gia`, changeFrequency: "weekly", priority: 0.85 },
    { url: `${base}/thi-truong`, changeFrequency: "weekly", priority: 0.85 },
    { url: `${base}/moi-gioi`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/cong-cu`, changeFrequency: "monthly", priority: 0.75 },
    { url: `${base}/cam-nang`, changeFrequency: "weekly", priority: 0.8 },
    ...articles.map((g) => ({
      url: `${base}/cam-nang/${g.slug}`,
      lastModified: g.publishedAt,
      changeFrequency: "monthly" as const,
      priority: 0.75,
    })),
    { url: `${base}/bang-gia`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/gioi-thieu`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tro-giup`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/lien-he`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/quy-che-hoat-dong`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/chinh-sach-bao-mat`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/dieu-khoan-su-dung`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/giai-quyet-khieu-nai`, changeFrequency: "yearly", priority: 0.5 },
    ...projects.map((p) => ({
      url: `${base}/du-an/${p.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      images: p.coverImage ? [toAbsoluteUrl(p.coverImage)] : undefined,
    })),
    ...FEATURED_SEO_SLUGS.map((slug) => ({
      url: `${base}/nha-dat/${slug}`,
      changeFrequency: "daily" as const,
      priority: 0.82,
    })),
    ...CITIES.flatMap((c) => [
      { url: `${base}/tim-kiem?city=${c.slug}`, changeFrequency: "daily" as const, priority: 0.8 },
      ...c.districts.map((d) => ({
        url: `${base}/tim-kiem?city=${c.slug}&district=${d.slug}`,
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
    ]),
    ...listings.map((l) => ({
      url: `${base}/bat-dong-san/${l.slug}`,
      lastModified: l.postedAt,
      changeFrequency: "weekly" as const,
      priority: l.tier === "vip" ? 0.8 : 0.6,
      images: l.images[0] ? [toAbsoluteUrl(l.images[0])] : undefined,
    })),
  ];
}
