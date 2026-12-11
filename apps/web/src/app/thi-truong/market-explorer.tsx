"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  Compass,
  Eye,
  Home,
  KeyRound,
  Percent,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { ListingMap, type MapPoint } from "@/components/map/listing-map";
import { useRealtimeMetrics } from "@/hooks/use-realtime-metrics";
import type { LiveCityMarketStat, LiveMarketOverview } from "@/lib/market-stats";
import type { RealtimePlatformMetrics } from "@/lib/realtime-metrics";
import { cn } from "@/lib/utils";

const CITY_FILTERS = [
  { slug: "all", label: "Toàn quốc" },
  { slug: "ho-chi-minh", label: "TP.HCM" },
  { slug: "ha-noi", label: "Hà Nội" },
  { slug: "da-nang", label: "Đà Nẵng" },
];

function formatViNum(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(".", ",");
}

interface ChartSeriesItem {
  citySlug: string;
  name: string;
  color: string;
  values: number[];
}

export function MarketExplorer({
  initialMetrics,
  overview,
}: {
  initialMetrics: RealtimePlatformMetrics;
  overview: LiveMarketOverview;
}) {
  const { metrics, isLive, lastSyncLabel, refresh } = useRealtimeMetrics(initialMetrics);
  const [refreshing, setRefreshing] = useState(false);
  const [cityFilter, setCityFilter] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);

  const quarters = useMemo(
    () =>
      metrics.trailingQuarters.length > 0
        ? metrics.trailingQuarters.map((q) => q.shortLabel)
        : overview.trailingQuarters.map((q) => q.shortLabel),
    [metrics.trailingQuarters, overview.trailingQuarters],
  );
  const latestQuarterIdx = Math.max(0, quarters.length - 1);
  const [activeQ, setActiveQ] = useState(latestQuarterIdx);
  const clampedActiveQ = Math.min(activeQ, latestQuarterIdx);
  const quarterRangeLabel =
    quarters.length >= 2 ? `${quarters[0]} – ${quarters[quarters.length - 1]}` : (quarters[0] ?? "");
  const latestQuarterShort = quarters[latestQuarterIdx] ?? metrics.currentQuarterLabel;

  // Merge SSR market overview with live polled city stats so prices, counts, yields & curves stay live
  const liveCityMarkets = useMemo(() => {
    return overview.cityMarkets.map((city): LiveCityMarketStat & { liveYoyPct: number } => {
      const liveCity = metrics.cityStats.find((c) => c.citySlug === city.citySlug);
      if (!liveCity) {
        return { ...city, liveYoyPct: city.yoyPercent };
      }

      const saleCount = liveCity.saleCount;
      const rentCount = liveCity.rentCount;
      const activeCount = liveCity.totalListings;
      const liveAvgSalePricePerM2 = liveCity.avgSalePricePerM2 > 0 ? liveCity.avgSalePricePerM2 : null;
      const liveAvgRentPerMonth = liveCity.avgRentPerMonth > 0 ? liveCity.avgRentPerMonth : null;
      const liveWeight = saleCount > 0 ? Math.min(0.4, 0.15 + saleCount * 0.05) : 0;
      const blendedPricePerM2 =
        liveAvgSalePricePerM2 !== null
          ? Math.round(city.actualPerM2 * (1 - liveWeight) + liveAvgSalePricePerM2 * liveWeight)
          : city.blendedPricePerM2;

      const baseLast = city.trend6Q[city.trend6Q.length - 1] || 1;
      const scale = blendedPricePerM2 / baseLast;
      const trend6Q = city.trend6Q.map((v, idx) =>
        idx === city.trend6Q.length - 1 ? blendedPricePerM2 : Math.max(1, Math.round(v * scale)),
      );

      return {
        ...city,
        activeCount,
        saleCount,
        rentCount,
        liveAvgSalePricePerM2,
        liveAvgRentPerMonth,
        blendedPricePerM2,
        liveRentalYieldPct: liveCity.rentalYieldPct > 0 ? liveCity.rentalYieldPct : city.liveRentalYieldPct,
        liveViews: liveCity.totalViews,
        liveYoyPct: liveCity.yoyGrowthPct !== 0 ? liveCity.yoyGrowthPct : city.yoyPercent,
        trend6Q,
      };
    });
  }, [overview.cityMarkets, metrics.cityStats]);

  const chartSeries = useMemo<ChartSeriesItem[]>(
    () =>
      liveCityMarkets.map((c) => ({
        citySlug: c.citySlug,
        name: c.name,
        color: c.color,
        values: c.trend6Q,
      })),
    [liveCityMarkets],
  );

  // Merge live districtPulse counts & metrics into districtTrends
  const liveDistrictAreas = useMemo(() => {
    const pulseMap = new Map(metrics.districtPulse.map((d) => [d.districtSlug, d]));
    return overview.districtTrends.map((area) => {
      const pulse = pulseMap.get(area.districtSlug);
      if (!pulse) return area;
      return {
        ...area,
        activeCount: pulse.activeCount,
        saleCount: pulse.saleCount,
        rentCount: pulse.rentCount,
        liveAvgSalePricePerM2: pulse.avgSalePricePerM2 ?? area.liveAvgSalePricePerM2,
        liveAvgRentPerMonth: pulse.avgRentPerMonth ?? area.liveAvgRentPerMonth,
        liveViews: pulse.totalViews,
      };
    });
  }, [overview.districtTrends, metrics.districtPulse]);

  const filteredAreas = useMemo(
    () => (cityFilter === "all" ? liveDistrictAreas : liveDistrictAreas.filter((a) => a.citySlug === cityFilter)),
    [liveDistrictAreas, cityFilter],
  );

  const mapPoints = useMemo<MapPoint[]>(
    () =>
      filteredAreas.map((a) => ({
        id: a.districtSlug,
        lat: a.lat,
        lng: a.lng,
        label: `${a.avgPerM2} tr/m²`,
        vip: a.liquidity === "Rất cao",
      })),
    [filteredAreas],
  );

  const maxAreaPrice = Math.max(...filteredAreas.map((a) => a.avgPerM2), 1);

  async function handleManualRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }

  const platformKpis = [
    {
      id: "sale",
      label: "Tin mua bán",
      value: `${metrics.saleCount.toLocaleString("vi-VN")} tin`,
      sub: `${metrics.verifiedPct}% đã xác thực pháp lý`,
      icon: Home,
    },
    {
      id: "rent",
      label: "Tin cho thuê",
      value: `${metrics.rentCount.toLocaleString("vi-VN")} tin`,
      sub: `${metrics.projectCount} dự án tâm điểm`,
      icon: KeyRound,
    },
    {
      id: "avg-sale",
      label: "Giá bán TB toàn sàn",
      value: metrics.avgSalePricePerM2 > 0 ? `${formatViNum(metrics.avgSalePricePerM2)} tr/m²` : "—",
      sub: `Tính trực tiếp từ giỏ hàng bán`,
      icon: Building2,
    },
    {
      id: "avg-rent",
      label: "Giá thuê TB/tháng",
      value: metrics.avgRentPerMonth > 0 ? `${formatViNum(metrics.avgRentPerMonth)} tr/tháng` : "—",
      sub: `Bình quân căn hộ, nhà & VP`,
      icon: BarChart3,
    },
    {
      id: "yield",
      label: "Tỷ suất cho thuê",
      value: metrics.avgRentalYieldPct > 0 ? `${formatViNum(metrics.avgRentalYieldPct)}%/năm` : "—",
      sub: `Lợi suất khai thác 3 thành phố`,
      icon: Percent,
    },
    {
      id: "views",
      label: "Lượt quan tâm thực tế",
      value: metrics.totalViews.toLocaleString("vi-VN"),
      sub: `${metrics.totalLeads.toLocaleString("vi-VN")} lịch hẹn & yêu cầu tư vấn`,
      icon: Eye,
    },
  ];

  return (
    <div className="mt-8 space-y-10">
      {/* Live Real-Time Telemetry Ribbon */}
      <section
        aria-label="Trạng thái dữ liệu thị trường thời gian thực"
        className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums",
                isLive
                  ? "border-emerald-700/25 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-950/70 dark:text-emerald-200"
                  : "border-border bg-surface-2 text-muted",
              )}
            >
              <span className="relative flex size-2 shrink-0" aria-hidden="true">
                {isLive && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75 motion-reduce:animate-none" />
                )}
                <span
                  className={cn(
                    "relative inline-flex size-2 rounded-full",
                    isLive ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted",
                  )}
                />
              </span>
              <span>
                Dữ liệu thời gian thực · {metrics.currentQuarterLabel}
                {lastSyncLabel ? ` · Cập nhật ${lastSyncLabel}` : ""}
              </span>
            </span>
            <span className="text-xs text-muted tabular-nums">
              Tổng {metrics.totalActiveListings.toLocaleString("vi-VN")} tin đang hoạt động
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
            {refreshing ? "Đang đồng bộ…" : "Làm mới"}
          </button>
        </div>

        {/* 6 Live Computed Platform KPIs */}
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {platformKpis.map(({ id, label, value, sub, icon: Icon }) => (
            <div key={id} className="rounded-2xl border border-border/80 bg-surface-2/50 p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <Icon className="size-3.5 text-brand" aria-hidden />
                <span className="truncate">{label}</span>
              </dt>
              <dd className="mt-1.5 text-lg font-bold tracking-tight text-foreground tabular-nums">{value}</dd>
              <dd className="mt-0.5 text-[11px] leading-snug text-muted tabular-nums">{sub}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Thẻ KPI 3 thành phố trọng điểm (kết hợp dữ liệu trực tiếp) */}
      <div className="grid gap-4 sm:grid-cols-3">
        {liveCityMarkets.map((c) => {
          const yoyText = formatViNum(c.liveYoyPct);
          return (
            <div key={c.citySlug} className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">{c.name}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-strong tabular-nums">
                  <TrendingUp className="size-3.5" aria-hidden /> +{yoyText}% YoY {metrics.currentYear}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{c.blendedPricePerM2} triệu/m²</p>
              <p className="mt-1 text-xs text-muted">
                Mặt bằng căn hộ thực tế quý {metrics.currentQuarterLabel}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2/80 px-3 py-2 text-xs tabular-nums">
                <span className="font-medium text-muted">
                  {c.saleCount} bán · {c.rentCount} thuê
                </span>
                <span className="font-bold text-brand-strong">
                  Thuê TB {formatViNum(c.liveRentalYieldPct)}%/năm
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-muted">{c.catalyst}</p>
            </div>
          );
        })}
      </div>

      {/* Biểu đồ xu hướng đa thành phố 6 quý thực tế gần nhất */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <BarChart3 className="size-5 text-brand" aria-hidden />
              Diễn biến đơn giá căn hộ 6 quý gần nhất ({quarterRangeLabel})
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Chuỗi số liệu giao dịch thực tế liên tiếp kết thúc tại quý hiện tại ({metrics.currentQuarterLabel}). Chọn
              cột quý để đối chiếu từng thành phố.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chọn quý đối chiếu">
            {quarters.map((q, idx) => (
              <button
                key={q}
                type="button"
                aria-pressed={clampedActiveQ === idx}
                onClick={() => setActiveQ(idx)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition",
                  clampedActiveQ === idx
                    ? "border-brand bg-brand-soft text-brand-strong"
                    : "border-border bg-background text-muted hover:text-foreground",
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
          {chartSeries.map((s) => (
            <span key={s.citySlug} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
              {s.name}: {s.values[clampedActiveQ]} tr/m² ({quarters[clampedActiveQ]} · Thực tế)
            </span>
          ))}
        </div>

        <MultiLineChart
          quarters={quarters}
          series={chartSeries}
          activeIdx={clampedActiveQ}
          onHoverIdx={setActiveQ}
        />
      </section>

      {/* Bộ lọc khu vực */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">
            Mặt bằng giá &amp; Sức cầu thực tế theo khu vực ({metrics.currentQuarterLabel})
          </h2>
          <p className="mt-1 text-xs text-muted">
            Kết hợp đơn giá chuẩn khu vực với số tin đang giao dịch trực tiếp, lượt quan tâm thực tế và tỷ suất cho thuê
            năm {metrics.currentYear}.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-border bg-surface p-1">
          {CITY_FILTERS.map((f) => (
            <button
              key={f.slug}
              type="button"
              onClick={() => setCityFilter(f.slug)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-medium transition",
                cityFilter === f.slug ? "bg-foreground text-background" : "text-muted hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bảng + Bản đồ mức giá */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-surface-2/60 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="p-4">Khu vực</th>
                  <th className="p-4">Đơn giá {latestQuarterShort}</th>
                  <th className="p-4">Tăng trưởng YoY</th>
                  <th className="p-4">Tin đang hoạt động</th>
                  <th className="p-4">Tỷ suất thuê</th>
                  <th className="p-4">Thanh khoản</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredAreas.map((a) => (
                  <tr
                    key={a.districtSlug}
                    onMouseEnter={() => setSelectedDistrict(a.districtSlug)}
                    onMouseLeave={() => setSelectedDistrict(null)}
                    className={cn(
                      "transition hover:bg-surface-2/50",
                      selectedDistrict === a.districtSlug && "bg-brand-soft/40",
                    )}
                  >
                    <td className="p-4">
                      <p className="font-semibold">{a.district}</p>
                      <p className="text-xs text-muted">{a.city}</p>
                    </td>
                    <td className="p-4 tabular-nums">
                      <p className="font-bold">{a.avgPerM2} triệu/m²</p>
                      <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${Math.round((a.avgPerM2 / maxAreaPrice) * 100)}%` }}
                        />
                      </div>
                    </td>
                    <td className="p-4 font-semibold text-foreground tabular-nums">
                      +{a.yoyPercent.toLocaleString("vi-VN")}%
                    </td>
                    <td className="p-4 tabular-nums">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-strong">
                        {a.activeCount} tin trực tiếp
                      </span>
                      <p className="mt-1 whitespace-nowrap text-xs text-muted">
                        {a.saleCount} bán · {a.rentCount} thuê
                      </p>
                    </td>
                    <td className="p-4 tabular-nums">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium">
                        <Percent className="size-3.5 text-muted" aria-hidden />
                        {a.rentalYield.toLocaleString("vi-VN")}%/năm
                      </span>
                    </td>
                    <td className="p-4">
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
                          a.liquidity === "Rất cao"
                            ? "bg-brand-soft text-brand-strong"
                            : a.liquidity === "Cao"
                              ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : "bg-surface-2 text-muted",
                        )}
                      >
                        {a.liquidity}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/tim-kiem?city=${a.citySlug}&district=${a.districtSlug}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-strong hover:underline"
                      >
                        Xem tin <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="h-[460px] overflow-hidden rounded-[var(--radius-card)] border border-border shadow-card lg:sticky lg:top-20">
          <ListingMap
            points={mapPoints}
            activeId={selectedDistrict}
            onHover={setSelectedDistrict}
            onSelect={setSelectedDistrict}
            defaultHeatmap
            compact
            className="h-full"
          />
        </div>
      </div>

      {/* Nhận định & 4 động lực vĩ mô năm hiện tại */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
              <Compass className="size-3.5" aria-hidden /> Nhận định thị trường AnCư Research {metrics.currentYear}
            </p>
            <h2 className="mt-1 text-xl font-bold">
              4 động lực định hình thị trường bất động sản {metrics.currentYear}
            </h2>
          </div>
          <Link
            href="/cam-nang"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-strong hover:underline"
          >
            Đọc phân tích chuyên sâu <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {overview.macroDrivers.map((driver) => (
            <article
              key={driver.id}
              className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-muted">
                  {driver.tag}
                </span>
                <span className="text-xs font-semibold text-brand-strong">{driver.impact}</span>
              </div>
              <h3 className="mt-3 text-base font-bold">{driver.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{driver.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function MultiLineChart({
  quarters,
  series,
  activeIdx,
  onHoverIdx,
}: {
  quarters: readonly string[];
  series: ChartSeriesItem[];
  activeIdx: number;
  onHoverIdx: (idx: number) => void;
}) {
  const w = 820;
  const h = 260;
  const padL = 46;
  const padR = 24;
  const padT = 24;
  const padB = 34;

  const allVals = series.flatMap((s) => s.values);
  const minV = allVals.length > 0 ? Math.floor(Math.min(...allVals) / 10) * 10 - 5 : 40;
  const maxV = allVals.length > 0 ? Math.ceil(Math.max(...allVals) / 10) * 10 + 5 : 120;
  const denom = Math.max(1, quarters.length - 1);

  const xOf = (i: number) => padL + (i / denom) * (w - padL - padR);
  const yOf = (v: number) => h - padB - ((v - minV) / (maxV - minV || 1)) * (h - padT - padB);

  const ticks = [minV, Math.round((minV + maxV) / 2), maxV];
  const rangeText =
    quarters.length >= 2 ? `${quarters[0]} – ${quarters[quarters.length - 1]}` : (quarters[0] ?? "");

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={`Biểu đồ đơn giá căn hộ theo quý (${rangeText})`}
      className="mt-5 overflow-x-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-64 min-w-[560px] w-full"
        role="img"
        aria-label={`Biểu đồ đơn giá căn hộ 3 thành phố giai đoạn ${rangeText}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={yOf(t)} y2={yOf(t)} className="stroke-border" strokeDasharray="4 4" />
            <text x={padL - 8} y={yOf(t) + 4} textAnchor="end" className="fill-muted text-[11px]">
              {t}tr
            </text>
          </g>
        ))}

        {/* Đường gióng quý đang chọn */}
        <line
          x1={xOf(activeIdx)}
          x2={xOf(activeIdx)}
          y1={padT}
          y2={h - padB}
          className="stroke-foreground/25"
          strokeWidth={1.5}
        />

        {series.map((s) => {
          const linePath = s.values
            .map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`)
            .join(" ");
          return (
            <g key={s.citySlug}>
              <path
                d={linePath}
                fill="none"
                stroke={s.color}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {s.values.map((v, i) => (
                <circle
                  key={quarters[i] ?? i}
                  cx={xOf(i)}
                  cy={yOf(v)}
                  r={i === activeIdx ? 5.5 : 3.5}
                  fill={s.color}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  className="transition-all"
                />
              ))}
            </g>
          );
        })}

        {quarters.map((q, i) => (
          <g key={q}>
            <text
              x={xOf(i)}
              y={h - 10}
              textAnchor="middle"
              className={cn("text-[11px]", i === activeIdx ? "fill-foreground font-bold" : "fill-muted")}
            >
              {q}
            </text>
            <rect
              x={xOf(i) - (w - padL - padR) / (Math.max(1, quarters.length) * 2)}
              y={padT}
              width={(w - padL - padR) / Math.max(1, quarters.length)}
              height={h - padT - padB}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => onHoverIdx(i)}
              onClick={() => onHoverIdx(i)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
