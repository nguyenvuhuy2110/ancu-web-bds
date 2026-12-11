"use client";

import { useMemo } from "react";
import { History, Sparkles } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { useRecentlyViewed } from "@/lib/recently-viewed";

export interface PersonalizeMeta {
  id: string;
  citySlug: string;
  propertyType: string;
  transaction: string;
}

/** Hiển thị dải gợi ý cá nhân hoá dựa trên lịch sử tin người dùng đã xem */
export function PersonalizedRail({
  meta,
  cards,
  excludeIds = [],
}: {
  meta: PersonalizeMeta[];
  cards: React.ReactNode[];
  excludeIds?: string[];
}) {
  const recentIds = useRecentlyViewed();
  const { locale } = useLocale();
  const isVi = locale === "vi";

  const pickedIndices = useMemo(() => {
    if (!recentIds.length) return [];
    const uniqueRecentIds = Array.from(new Set(recentIds));
    const viewed = uniqueRecentIds
      .map((id) => meta.find((m) => m.id === id))
      .filter((m): m is PersonalizeMeta => Boolean(m));
    if (!viewed.length) return [];

    const excludedSet = new Set(excludeIds);
    const favCity = viewed[0].citySlug;
    const favType = viewed[0].propertyType;
    const favTx = viewed[0].transaction;

    // Ưu tiên tin vừa xem chưa xuất hiện ở mục Nổi bật ngay bên dưới, tránh lặp thẻ trên cùng trang
    const recentIdx = uniqueRecentIds
      .filter((id) => !excludedSet.has(id))
      .slice(0, 2)
      .map((id) => meta.findIndex((m) => m.id === id))
      .filter((i) => i >= 0);

    const usedIndices = new Set(recentIdx);

    const recommendedIdx = meta
      .map((m, i) => ({
        i,
        id: m.id,
        score:
          (excludedSet.has(m.id) || usedIndices.has(i) ? -100 : 0) +
          (uniqueRecentIds.includes(m.id) ? -10 : 0) +
          (m.citySlug === favCity ? 3 : 0) +
          (m.propertyType === favType ? 3 : 0) +
          (m.transaction === favTx ? 2 : 0),
      }))
      .filter((x) => x.score > 0 && !usedIndices.has(x.i) && !excludedSet.has(x.id))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, 4 - recentIdx.length))
      .map((x) => x.i);

    return Array.from(new Set([...recentIdx, ...recommendedIdx])).slice(0, 4);
  }, [recentIds, meta, excludeIds]);

  if (!pickedIndices.length) return null;

  return (
    <section className="container-page mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-brand">
            <Sparkles className="size-4" aria-hidden />
            <span>{isVi ? "Cá nhân hoá theo hành vi" : "Personalized for You"}</span>
          </p>
          <h2 className="mt-1.5 flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
            <History className="size-6 shrink-0 text-muted" aria-hidden />
            <span>
              {isVi
                ? "Tiếp tục xem & Gợi ý dành riêng cho bạn"
                : "Continue Viewing & Tailored Picks"}
            </span>
          </h2>
        </div>
      </div>
      <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {pickedIndices.map((idx) => (
          <div key={meta[idx].id} className="h-full">
            {cards[idx]}
          </div>
        ))}
      </div>
    </section>
  );
}
