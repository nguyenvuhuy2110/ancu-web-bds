"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles, TrendingUp } from "lucide-react";
import { useRealtimeMetrics } from "@/hooks/use-realtime-metrics";
import { CITIES } from "@/lib/data/locations";
import { formatListingPrice, formatPrice, LEGAL_LABEL, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { formatUsdApprox } from "@/lib/i18n";
import type { RealtimePlatformMetrics } from "@/lib/realtime-metrics";
import type { LegalStatus, Listing, PropertyType } from "@/lib/types";
import { estimatePropertyValue, type AvmInput } from "@/lib/valuation";
import { cn } from "@/lib/utils";

const field =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function AvmCalculator({
  listings,
  initialMetrics,
}: {
  listings: Listing[];
  initialMetrics: RealtimePlatformMetrics;
}) {
  const hydrated = useHydrated();
  const { metrics, isLive, lastSyncTime } = useRealtimeMetrics(initialMetrics);
  const [citySlug, setCitySlug] = useState(CITIES[0].slug);
  const [districtSlug, setDistrictSlug] = useState("thu-duc");
  const [propertyType, setPropertyType] = useState<PropertyType>("can-ho");
  const [area, setArea] = useState(88);
  const [bedrooms, setBedrooms] = useState(2);
  const [legal, setLegal] = useState<LegalStatus>("so-hong");
  const [furnished, setFurnished] = useState(true);
  const [viewPremium, setViewPremium] = useState<AvmInput["viewPremium"]>("river-sea");

  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  const selectedDistrict = city.districts.find((d) => d.slug === districtSlug) ?? city.districts[0];

  const result = useMemo(
    () =>
      estimatePropertyValue(
        {
          citySlug,
          districtSlug,
          propertyType,
          area,
          bedrooms,
          legal,
          furnished,
          viewPremium,
        },
        {
          liveListings: listings,
          now: new Date(metrics.updatedAt),
        },
      ),
    [citySlug, districtSlug, propertyType, area, bedrooms, legal, furnished, viewPremium, listings, metrics.updatedAt],
  );

  const comparables = useMemo(
    () =>
      listings
        .filter((l) => l.transaction === "ban" && (l.districtSlug === districtSlug || l.citySlug === citySlug))
        .sort(
          (a, b) =>
            Number(b.districtSlug === districtSlug) - Number(a.districtSlug === districtSlug) ||
            Math.abs(a.price - result.estimateVnd) - Math.abs(b.price - result.estimateVnd),
        )
        .slice(0, 3),
    [listings, districtSlug, citySlug, result.estimateVnd],
  );

  const quarters = result.trendQuarters;
  const trendRangeLabel =
    quarters.length >= 2
      ? `${quarters[0].shortLabel} – ${quarters[quarters.length - 1].shortLabel}`
      : (quarters[0]?.shortLabel ?? result.trendRangeLabel);

  return (
    <div className="mt-8 space-y-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Form nhập thông số */}
        <section className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <h2 className="text-lg font-bold">Thông số bất động sản</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="avm-city" className="block space-y-1.5">
              <span className="text-sm font-medium">Thành phố</span>
              <div suppressHydrationWarning className="relative">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    id="avm-city"
                    name="avmCity"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={citySlug}
                    onChange={(e) => {
                      const nextCity = CITIES.find((c) => c.slug === e.target.value) ?? CITIES[0];
                      setCitySlug(nextCity.slug);
                      setDistrictSlug(nextCity.districts[0].slug);
                    }}
                    className={field}
                  >
                    {CITIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div aria-hidden="true" className={cn(field, "flex items-center truncate")}>
                    {city.name}
                  </div>
                )}
              </div>
            </label>

            <label htmlFor="avm-district" className="block space-y-1.5">
              <span className="text-sm font-medium">Khu vực</span>
              <div suppressHydrationWarning className="relative">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    id="avm-district"
                    name="avmDistrict"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={districtSlug}
                    onChange={(e) => setDistrictSlug(e.target.value)}
                    className={field}
                  >
                    {city.districts.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div aria-hidden="true" className={cn(field, "flex items-center truncate")}>
                    {selectedDistrict?.name ?? ""}
                  </div>
                )}
              </div>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="avm-type" className="block space-y-1.5">
              <span className="text-sm font-medium">Loại hình</span>
              <div suppressHydrationWarning className="relative">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    id="avm-type"
                    name="avmType"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className={field}
                  >
                    {Object.entries(PROPERTY_TYPE_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div aria-hidden="true" className={cn(field, "flex items-center truncate")}>
                    {PROPERTY_TYPE_LABEL[propertyType]}
                  </div>
                )}
              </div>
            </label>

            <label htmlFor="avm-legal" className="block space-y-1.5">
              <span className="text-sm font-medium">Pháp lý</span>
              <div suppressHydrationWarning className="relative">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    id="avm-legal"
                    name="avmLegal"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={legal}
                    onChange={(e) => setLegal(e.target.value as LegalStatus)}
                    className={field}
                  >
                    {Object.entries(LEGAL_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div aria-hidden="true" className={cn(field, "flex items-center truncate")}>
                    {LEGAL_LABEL[legal]}
                  </div>
                )}
              </div>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="avm-area" className="block space-y-1.5">
              <span className="flex justify-between text-sm font-medium">
                <span>Diện tích sử dụng</span>
                <strong className="text-brand-strong">{area} m²</strong>
              </span>
              <div suppressHydrationWarning className="flex h-6 items-center">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    id="avm-area"
                    name="avmArea"
                    type="range"
                    min={30}
                    max={400}
                    step={2}
                    value={area}
                    onChange={(e) => setArea(Number(e.target.value))}
                    className="w-full accent-[var(--brand)]"
                  />
                ) : (
                  <div aria-hidden="true" className="h-2 w-full rounded-full bg-surface-2" />
                )}
              </div>
            </label>

            <label htmlFor="avm-bedrooms" className="block space-y-1.5">
              <span className="text-sm font-medium">Phòng ngủ</span>
              <div suppressHydrationWarning className="relative">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    id="avm-bedrooms"
                    name="avmBedrooms"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(Number(e.target.value))}
                    className={field}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} phòng ngủ
                      </option>
                    ))}
                  </select>
                ) : (
                  <div aria-hidden="true" className={cn(field, "flex items-center truncate")}>
                    {bedrooms} phòng ngủ
                  </div>
                )}
              </div>
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium">Tầm nhìn &amp; Vị trí ưu thế</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "none" as const, label: "Tiêu chuẩn" },
                { id: "park" as const, label: "View công viên (+5%)" },
                { id: "river-sea" as const, label: "View sông/biển (+10%)" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={viewPremium === opt.id}
                  onClick={() => setViewPremium(opt.id)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                    viewPremium === opt.id
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-border bg-background text-muted hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label
            htmlFor="avm-furnished"
            suppressHydrationWarning
            className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-surface-2/60 p-3 text-sm font-medium"
          >
            {hydrated ? (
              <input
                suppressHydrationWarning
                id="avm-furnished"
                name="avmFurnished"
                type="checkbox"
                checked={furnished}
                onChange={(e) => setFurnished(e.target.checked)}
                className="size-4 accent-[var(--brand)]"
              />
            ) : (
              <span
                aria-hidden="true"
                className="size-4 shrink-0 rounded border border-brand bg-brand"
              />
            )}
            Hoàn thiện đầy đủ nội thất cao cấp (+5%)
          </label>
        </section>

        {/* Kết quả định giá AI */}
        <section className="flex flex-col justify-between rounded-[var(--radius-card)] border border-brand/30 bg-gradient-to-br from-brand-soft/75 to-surface p-6 shadow-card">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-strong">
                <Sparkles className="size-4" aria-hidden /> Kết quả định giá tức thì
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    isLive
                      ? "border-emerald-700/25 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-950/70 dark:text-emerald-200"
                      : "border-border bg-surface text-muted",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      isLive ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted",
                    )}
                    aria-hidden="true"
                  />
                  Trực tiếp · {metrics.currentQuarterLabel}
                  {lastSyncTime ? ` · ${lastSyncTime}` : ""}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-xs font-semibold shadow-card tabular-nums">
                  <CheckCircle2 className="size-3.5 text-brand" aria-hidden /> Độ tin cậy {result.confidenceScore}%
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted">
                Giá thị trường ước tính · {result.districtLabel}
                {result.liveCompsCount > 0 ? ` · Đối chiếu ${result.liveCompsCount} tin đang giao dịch` : ""}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <p className="text-4xl font-bold tracking-tight text-brand-strong">
                  {formatPrice(result.estimateVnd)}
                </p>
                <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
                  {formatUsdApprox(result.estimateVnd)}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">
                Khoảng giao dịch hợp lý:{" "}
                <strong className="text-foreground">
                  {formatPrice(result.lowVnd)} – {formatPrice(result.highVnd)}
                </strong>
              </p>
            </div>

            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-surface p-4">
                <dt className="text-xs text-muted">Đơn giá ước tính</dt>
                <dd className="mt-1 text-base font-bold">{formatPrice(result.pricePerM2Vnd)}/m²</dd>
              </div>
              <div className="rounded-2xl bg-surface p-4">
                <dt className="text-xs text-muted">Giá thuê kỳ vọng</dt>
                <dd className="mt-1 text-base font-bold text-brand-strong">
                  {formatPrice(result.estimatedMonthlyRentVnd)}/tháng
                </dd>
              </div>
              <div className="rounded-2xl bg-surface p-4">
                <dt className="text-xs text-muted">Tăng trưởng &amp; Tỷ suất</dt>
                <dd className="mt-1 inline-flex items-center gap-1 text-base font-bold">
                  <TrendingUp className="size-4 text-brand" /> +{result.yoyPercent.toLocaleString("vi-VN")}% ·{" "}
                  {result.rentalYieldPercent.toLocaleString("vi-VN")}%
                </dd>
              </div>
            </dl>

            {/* Biểu đồ 6 quý */}
            <div className="rounded-2xl border border-border/70 bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">
                  Xu hướng đơn giá khu vực (triệu/m² · {trendRangeLabel})
                </p>
                <span className="text-[11px] font-medium text-muted">{result.modelPeriod}</span>
              </div>
              <div className="mt-3 grid grid-cols-6 items-end gap-2">
                {result.trend6Q.map((v, i) => {
                  const max = Math.max(...result.trend6Q);
                  const pct = Math.max(30, Math.round((v / max) * 100));
                  const quarterLabel = quarters[i]?.shortLabel ?? `Q${i + 1}`;
                  return (
                    <div key={quarters[i]?.key ?? quarterLabel} className="flex flex-col items-center gap-1">
                      <span className="text-[11px] font-bold tabular-nums">{v}tr</span>
                      <div className="flex h-16 w-full items-end rounded-lg bg-surface-2 p-1">
                        <div className="w-full rounded-md bg-brand transition-all" style={{ height: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] text-muted tabular-nums">{quarterLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/dang-tin"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
            >
              Đăng bán với giá gợi ý này <ArrowRight className="size-4" />
            </Link>
            <Link
              href={`/tim-kiem?city=${citySlug}&district=${districtSlug}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
            >
              Xem nhà đất cùng khu vực
            </Link>
          </div>
        </section>
      </div>

      {/* Bất động sản tương đồng đang giao dịch */}
      {comparables.length > 0 && (
        <section>
          <h2 className="text-xl font-bold">Bất động sản tương đồng đang giao dịch</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {comparables.map((l) => (
              <Link
                key={l.id}
                href={`/bat-dong-san/${l.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-card transition hover:border-brand"
              >
                <div className="relative size-20 shrink-0 overflow-hidden rounded-xl">
                  <Image src={l.images[0]} alt="" fill sizes="80px" className="object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-brand-strong">{formatListingPrice(l)}</p>
                  <p className="line-clamp-2 text-sm font-semibold">{l.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {l.area} m² · {l.district}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
