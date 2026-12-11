import { NextResponse } from "next/server";
import { CITIES } from "@/lib/data/locations";
import { formatListingPrice } from "@/lib/format";
import { getAllListings, getAllProjects } from "@/lib/queries";
import { normalizeText } from "@/lib/utils";

export interface SuggestionItem {
  kind: "project" | "location" | "listing";
  label: string;
  sublabel: string;
  href: string;
}

/** API Autocomplete gợi ý tức thì Dự án, Khu vực và Tin đăng khi người dùng gõ */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = (searchParams.get("q") ?? "").trim();
  const q = normalizeText(raw);

  const suggestions: SuggestionItem[] = [];

  // 1. Gợi ý Dự án (đồng bộ trực tiếp từ store/CMS để tránh gợi ý 404 ở Clean-Prod)
  const projects = await getAllProjects();
  for (const p of projects) {
    const hay = normalizeText(`${p.name} ${p.developer} ${p.district} ${p.city}`);
    if (!q || hay.includes(q)) {
      suggestions.push({
        kind: "project",
        label: p.name,
        sublabel: `Dự án · ${p.district}, ${p.city}`,
        href: `/du-an/${p.slug}`,
      });
    }
  }

  // 2. Gợi ý Khu vực
  for (const c of CITIES) {
    for (const d of c.districts) {
      const hay = normalizeText(`${d.name} ${d.aliases.join(" ")} ${c.name}`);
      if (!q || hay.includes(q)) {
        suggestions.push({
          kind: "location",
          label: `${d.name}, ${c.shortName}`,
          sublabel: "Khu vực tìm kiếm",
          href: `/tim-kiem?city=${c.slug}&district=${d.slug}`,
        });
      }
    }
  }

  // 3. Gợi ý Tin đăng khớp tiêu đề (khi người dùng đã gõ >= 2 ký tự)
  if (q.length >= 2) {
    const listings = await getAllListings();
    for (const l of listings) {
      if (normalizeText(`${l.title} ${l.address} ${l.district}`).includes(q)) {
        suggestions.push({
          kind: "listing",
          label: l.title,
          sublabel: `${formatListingPrice(l)} · ${l.area} m² · ${l.district}`,
          href: `/bat-dong-san/${l.slug}`,
        });
        if (suggestions.filter((s) => s.kind === "listing").length >= 3) break;
      }
    }
  }

  return NextResponse.json({
    items: suggestions.slice(0, 7),
  });
}
