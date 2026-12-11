"use client";

import { Bell, BellRing, TrendingDown, TrendingUp } from "lucide-react";
import { formatPrice } from "@/lib/format";
import type { ListingPriceHistory } from "@/lib/price-history";
import { usePriceWatches } from "@/lib/price-watch";
import type { TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PriceHistoryCard({
  listingId,
  transaction,
  history,
}: {
  listingId: string;
  transaction: TransactionType;
  history: ListingPriceHistory;
}) {
  const { has, toggle } = usePriceWatches();
  const watching = has(listingId);

  const values = history.points.map((p) => p.priceVnd);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);

  const w = 440;
  const h = 104;
  const padX = 24;
  const padY = 18;
  const coords = history.points.map((p, i) => ({
    x: padX + (i / (history.points.length - 1)) * (w - padX * 2),
    y: h - padY - ((p.priceVnd - min) / span) * (h - padY * 2),
    ...p,
  }));
  const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const suffix = transaction === "thue" ? "/tháng" : "";

  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Lịch sử biến động giá</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            {history.isPriceDroppedRecently ? (
              <span className="inline-flex items-center gap-1 font-semibold text-brand-strong">
                <TrendingDown className="size-3.5" /> Chủ nhà vừa điều chỉnh giảm nhẹ gần đây
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <TrendingUp className="size-3.5 text-brand" /> +{history.changeFromFirstPercent}% so với{" "}
                {history.points[0]?.period ?? "Q1/2026"}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => toggle(listingId)}
          aria-pressed={watching}
          data-print-hide
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition",
            watching
              ? "border-brand bg-brand text-white"
              : "border-border bg-background text-foreground hover:border-brand hover:text-brand-strong",
          )}
        >
          {watching ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
          {watching ? "Đang theo dõi giảm giá" : "Nhận cảnh báo giảm giá"}
        </button>
      </div>

      {/* Đường biểu diễn giá */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Biểu đồ lịch sử giá niêm yết"
        className="mt-4 overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <svg viewBox={`0 0 ${w} ${h + 18}`} className="h-32 w-full min-w-[280px]" role="img" aria-label="Biểu đồ lịch sử giá niêm yết">
          <path d={lineD} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {coords.map((c) => (
            <g key={c.period}>
              <circle cx={c.x} cy={c.y} r="4.5" fill="var(--surface)" stroke="var(--brand)" strokeWidth="2.5" />
              <text x={c.x} y={h + 12} textAnchor="middle" className="fill-[var(--muted)] text-[10px]">
                {c.period}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <ul className="mt-3 divide-y divide-border text-xs">
        {history.points
          .slice()
          .reverse()
          .slice(0, 3)
          .map((p) => (
            <li key={p.period} className="flex items-center justify-between gap-3 py-2">
              <div>
                <span className="font-semibold">{p.period}</span>
                <span className="ml-2 text-muted">{p.event}</span>
              </div>
              <span className="shrink-0 font-bold text-brand-strong">
                {formatPrice(p.priceVnd)}
                {suffix}
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}
