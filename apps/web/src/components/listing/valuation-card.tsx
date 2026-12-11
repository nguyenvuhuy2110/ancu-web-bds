import Link from "next/link";
import { ArrowUpRight, Info, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { getAreaMarketStat, QUARTERS } from "@/lib/data/market";
import { formatPrice } from "@/lib/format";
import type { Valuation } from "@/lib/queries";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ValuationCard({ listing, valuation }: { listing: Listing; valuation: Valuation }) {
  const diff = valuation.diffPercent;
  const verdict =
    Math.abs(diff) < 5 ? "Giá hợp lý" : diff > 0 ? `Cao hơn ước tính ${diff.toFixed(0)}%` : `Thấp hơn ước tính ${Math.abs(diff).toFixed(0)}%`;
  const tone = Math.abs(diff) < 5 ? "ok" : diff > 0 ? "high" : "low";
  const span = valuation.high * 1.1 - valuation.low * 0.9;
  const pos = Math.min(100, Math.max(0, ((listing.price - valuation.low * 0.9) / span) * 100));
  const lowPos = ((valuation.low - valuation.low * 0.9) / span) * 100;
  const highPos = ((valuation.high - valuation.low * 0.9) / span) * 100;
  const areaStat = getAreaMarketStat(listing.districtSlug, listing.citySlug);

  return (
    <section className="rounded-[var(--radius-card)] border border-brand/30 bg-gradient-to-br from-brand-soft/70 to-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Sparkles className="size-5 text-brand" /> AI định giá &amp; lịch sử khu vực
          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold uppercase text-muted">Beta</span>
        </h2>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
            tone === "ok" && "bg-brand text-white",
            tone === "high" && "bg-accent text-black",
            tone === "low" && "bg-sky-600 text-white",
          )}
        >
          {tone === "high" ? <TrendingUp className="size-4" /> : tone === "low" ? <TrendingDown className="size-4" /> : null}
          {verdict}
        </span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Stat label="Giá ước tính" value={formatPrice(valuation.estimate)} strong />
        <Stat label="Khoảng giá hợp lý" value={`${formatPrice(valuation.low)} – ${formatPrice(valuation.high)}`} />
        <Stat label={`Đơn giá TB ${valuation.comps} tin tương tự (${valuation.scope})`} value={`${formatPrice(valuation.pricePerM2)}/m²`} />
      </div>

      <div className="mt-6">
        <div className="relative h-2 rounded-full bg-border">
          <div className="absolute inset-y-0 rounded-full bg-brand/40" style={{ left: `${lowPos}%`, right: `${100 - highPos}%` }} />
          <div
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-foreground shadow"
            style={{ left: `${pos}%` }}
            aria-hidden
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>Rẻ hơn thị trường</span>
          <span>Giá rao: {formatPrice(listing.price)}</span>
          <span>Đắt hơn thị trường</span>
        </div>
      </div>

      {areaStat && (
        <div className="mt-6 rounded-2xl border border-border/80 bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-muted">Biến động đơn giá {areaStat.district} (6 quý gần nhất)</p>
              <p className="mt-0.5 text-sm font-semibold">
                +{areaStat.yoyPercent.toLocaleString("vi-VN")}%/năm · Tỷ suất thuê TB {areaStat.rentalYield.toLocaleString("vi-VN")}%/năm
              </p>
            </div>
            <Link href="/thi-truong" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
              Báo cáo thị trường <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <MiniTrendChart values={areaStat.trend6Q} labels={QUARTERS.slice(2)} />
        </div>
      )}

      <p className="mt-4 flex items-start gap-1.5 text-xs text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Mô hình thử nghiệm dựa trên {valuation.comps} BĐS tương tự đang rao bán. Không thay thế thẩm định giá chính thức.
      </p>
    </section>
  );
}

function MiniTrendChart({ values, labels }: { values: number[]; labels: readonly string[] }) {
  const min = Math.min(...values) * 0.96;
  const max = Math.max(...values) * 1.03;
  const w = 480;
  const h = 76;
  const pts = values.map((v, i) => {
    const x = 20 + (i / (values.length - 1)) * (w - 40);
    const y = h - 18 - ((v - min) / (max - min || 1)) * (h - 32);
    return { x, y, v, label: labels[i] };
  });
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${h - 14} L${pts[0].x.toFixed(1)},${h - 14} Z`;

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full overflow-visible" role="img" aria-label="Biểu đồ xu hướng giá 6 quý">
        <path d={area} fill="currentColor" className="text-brand/12" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="text-brand" />
        {pts.map((p) => (
          <g key={p.label}>
            <circle cx={p.x} cy={p.y} r={3.5} className="fill-brand stroke-surface stroke-2" />
            <text x={p.x} y={p.y - 8} textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
              {p.v}tr
            </text>
            <text x={p.x} y={h - 2} textAnchor="middle" className="fill-muted text-[10px]">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-2xl bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn("mt-1 font-bold", strong ? "text-xl text-brand-strong" : "text-base")}>{value}</p>
    </div>
  );
}
