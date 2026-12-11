"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpRight, Calculator, CheckCircle2, Compass, ShieldAlert, TrendingUp } from "lucide-react";
import { formatListingPrice, formatPrice, formatVnd, PROPERTY_TYPE_LABEL } from "@/lib/format";
import type { Listing, PropertyType } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  calculateTransferCosts,
  evaluateFengShui,
  matchListingDirection,
  simulateInvestment5Y,
  type Gender,
} from "@/lib/vietnam-tools";

const inputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function TaxAndInvestmentTool({ listings }: { listings: Listing[] }) {
  const hydrated = useHydrated();
  const first = listings[0];
  const [selectedId, setSelectedId] = useState(first?.id ?? "custom");
  const [priceBillion, setPriceBillion] = useState(() => String(Number(((first?.price ?? 8_500_000_000) / 1e9).toFixed(2))));
  const [propertyType, setPropertyType] = useState<PropertyType>(first?.propertyType ?? "can-ho");
  const [isNewFromDeveloper, setIsNewFromDeveloper] = useState(false);
  const [isOnlyProperty, setIsOnlyProperty] = useState(false);

  // Tham số mô phỏng đầu tư 5 năm
  const [equityPercent, setEquityPercent] = useState(40);
  const [loanRate, setLoanRate] = useState(8.5);
  const [loanYears, setLoanYears] = useState(20);
  const [monthlyRentMillion, setMonthlyRentMillion] = useState(32);
  const [occupancyPercent, setOccupancyPercent] = useState(90);
  const [appreciationPercent, setAppreciationPercent] = useState(7.5);

  const priceVnd = Math.max(500_000_000, Math.round((Number(priceBillion) || 0) * 1_000_000_000));

  function handleSelectListing(id: string) {
    setSelectedId(id);
    const found = listings.find((l) => l.id === id);
    if (!found) return;
    setPriceBillion(String(Number((found.price / 1e9).toFixed(2))));
    setPropertyType(found.propertyType);
    // Ước tính tiền thuê ~ 0.35%/tháng với căn hộ, 0.28% với nhà phố/biệt thự
    const rentRate = found.propertyType === "can-ho" ? 0.0036 : 0.0028;
    setMonthlyRentMillion(Math.max(8, Math.round((found.price * rentRate) / 1_000_000)));
  }

  const costs = useMemo(
    () =>
      calculateTransferCosts({
        price: priceVnd,
        propertyType,
        isNewFromDeveloper,
        isOnlyProperty,
      }),
    [priceVnd, propertyType, isNewFromDeveloper, isOnlyProperty],
  );

  const sim = useMemo(
    () =>
      simulateInvestment5Y({
        purchasePrice: priceVnd,
        closingCosts: costs.buyerTotal,
        equityPercent,
        loanRatePercent: loanRate,
        loanYears,
        monthlyRent: Math.max(0, monthlyRentMillion) * 1_000_000,
        occupancyPercent,
        operatingExpensePercent: 12,
        annualAppreciationPercent: appreciationPercent,
      }),
    [priceVnd, costs.buyerTotal, equityPercent, loanRate, loanYears, monthlyRentMillion, occupancyPercent, appreciationPercent],
  );

  const selectedListing = listings.find((l) => l.id === selectedId) ?? first;
  const maxEquity = Math.max(...sim.years.map((y) => y.propertyValue), priceVnd);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Cột 1: Cấu hình giao dịch & Thuế phí */}
        <section className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex items-center gap-2">
            <Calculator className="size-5 text-brand" />
            <h2 className="text-lg font-bold">1. Tính thuế phí sang tên (Luật Đất đai &amp; TT 257)</h2>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Lấy nhanh từ tin đăng trên AnCư</span>
            <span suppressHydrationWarning className="relative block">
              {hydrated ? (
                <select
                  suppressHydrationWarning
                  name="financeListing"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={selectedId}
                  onChange={(e) => handleSelectListing(e.target.value)}
                  className={inputCls}
                >
                  {listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {formatPrice(l.price)} – {l.title}
                    </option>
                  ))}
                </select>
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(inputCls, "flex items-center truncate text-foreground")}
                >
                  {selectedListing ? `${formatPrice(selectedListing.price)} – ${selectedListing.title}` : ""}
                </span>
              )}
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Giá trị giao dịch (tỷ VND)</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    name="priceBillion"
                    type="number"
                    min={0.5}
                    max={500}
                    step={0.1}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={priceBillion}
                    onChange={(e) => setPriceBillion(e.target.value)}
                    className={inputCls}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {priceBillion}
                  </span>
                )}
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Loại bất động sản</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <select
                    suppressHydrationWarning
                    name="financePropertyType"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className={inputCls}
                  >
                    {Object.entries(PROPERTY_TYPE_LABEL).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {PROPERTY_TYPE_LABEL[propertyType]}
                  </span>
                )}
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl bg-surface-2/60 p-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                suppressHydrationWarning
                type="checkbox"
                data-lpignore="true"
                data-1p-ignore="true"
                checked={isNewFromDeveloper}
                onChange={(e) => setIsNewFromDeveloper(e.target.checked)}
                className="size-4 accent-[var(--brand)]"
              />
              <span>Mua mới trực tiếp từ Chủ đầu tư (đóng quỹ bảo trì 2% nếu là căn hộ)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                suppressHydrationWarning
                type="checkbox"
                data-lpignore="true"
                data-1p-ignore="true"
                checked={isOnlyProperty}
                onChange={(e) => setIsOnlyProperty(e.target.checked)}
                className="size-4 accent-[var(--brand)]"
              />
              <span>Bên bán được miễn thuế TNCN 2% (nhà ở duy nhất tại Việt Nam)</span>
            </label>
          </div>

          <div className="space-y-3 rounded-2xl border border-border p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Lệ phí trước bạ (0,5% · trần 500 tr)</span>
              <span className="font-semibold">{formatVnd(costs.registrationFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Phí công chứng hợp đồng (TT 257/2016)</span>
              <span className="font-semibold">{formatVnd(costs.notaryFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Phí thẩm định hồ sơ &amp; cấp đổi sổ</span>
              <span className="font-semibold">{formatVnd(costs.appraisalAndCertFee)}</span>
            </div>
            {costs.maintenanceFund > 0 && (
              <div className="flex justify-between">
                <span className="text-muted">Kinh phí bảo trì chung cư (2%)</span>
                <span className="font-semibold">{formatVnd(costs.maintenanceFund)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-border pt-2.5">
              <span className="font-semibold">Tổng thuế phí Bên mua</span>
              <span className="font-bold text-brand-strong">{formatVnd(costs.buyerTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Thuế TNCN Bên bán (2%)</span>
              <span className="font-semibold">{formatVnd(costs.personalIncomeTax)}</span>
            </div>
            <div className="flex justify-between rounded-xl bg-brand-soft/60 px-3 py-2.5 font-bold text-brand-strong">
              <span>Tổng vốn mua đứt trọn gói</span>
              <span>{formatPrice(costs.buyerTotalCashNeeded)}</span>
            </div>
          </div>
        </section>

        {/* Cột 2: Mô phỏng đầu tư & Dòng tiền 5 năm */}
        <section className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-5 text-brand" />
            <h2 className="text-lg font-bold">2. Mô phỏng dòng tiền &amp; ROI 5 năm</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Vốn tự có ({equityPercent}%)</span>
              <input
                suppressHydrationWarning
                type="range"
                data-lpignore="true"
                data-1p-ignore="true"
                min={20}
                max={100}
                step={5}
                value={equityPercent}
                onChange={(e) => setEquityPercent(Number(e.target.value))}
                className="w-full accent-[var(--brand)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Lãi vay ({loanRate}%/năm)</span>
              <input
                suppressHydrationWarning
                type="range"
                data-lpignore="true"
                data-1p-ignore="true"
                min={5.5}
                max={13}
                step={0.5}
                value={loanRate}
                onChange={(e) => setLoanRate(Number(e.target.value))}
                className="w-full accent-[var(--brand)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Tăng giá ({appreciationPercent}%/năm)</span>
              <input
                suppressHydrationWarning
                type="range"
                data-lpignore="true"
                data-1p-ignore="true"
                min={0}
                max={15}
                step={0.5}
                value={appreciationPercent}
                onChange={(e) => setAppreciationPercent(Number(e.target.value))}
                className="w-full accent-[var(--brand)]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Giá thuê (tr/tháng)</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    name="monthlyRentMillion"
                    type="number"
                    min={0}
                    max={500}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={monthlyRentMillion}
                    onChange={(e) => setMonthlyRentMillion(Number(e.target.value) || 0)}
                    className={inputCls}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {monthlyRentMillion}
                  </span>
                )}
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Tỷ lệ lấp đầy (%)</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    name="occupancyPercent"
                    type="number"
                    min={40}
                    max={100}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={occupancyPercent}
                    onChange={(e) => setOccupancyPercent(Number(e.target.value) || 85)}
                    className={inputCls}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {occupancyPercent}
                  </span>
                )}
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Thời hạn vay (năm)</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    name="loanYears"
                    type="number"
                    min={5}
                    max={35}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={loanYears}
                    onChange={(e) => setLoanYears(Number(e.target.value) || 20)}
                    className={inputCls}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {loanYears}
                  </span>
                )}
              </span>
            </label>
          </div>

          {/* 4 KPI đầu tư */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-surface-2/70 p-3">
              <dt className="text-[11px] text-muted">Vốn bỏ ra ban đầu</dt>
              <dd className="mt-0.5 text-base font-bold">{formatPrice(sim.initialCashInvested)}</dd>
            </div>
            <div className="rounded-2xl bg-surface-2/70 p-3">
              <dt className="text-[11px] text-muted">Tỷ suất thuê ròng</dt>
              <dd className="mt-0.5 text-base font-bold text-brand-strong">{sim.netYieldPercent}%/năm</dd>
            </div>
            <div className="rounded-2xl bg-surface-2/70 p-3">
              <dt className="text-[11px] text-muted">Lợi nhuận ròng 5 năm</dt>
              <dd className={cn("mt-0.5 text-base font-bold", sim.year5TotalProfit >= 0 ? "text-brand-strong" : "text-danger")}>
                {sim.year5TotalProfit >= 0 ? "+" : "-"}
                {formatPrice(Math.abs(sim.year5TotalProfit))}
              </dd>
            </div>
            <div className="rounded-2xl bg-brand-soft/70 p-3">
              <dt className="text-[11px] text-brand-strong">Tổng ROI 5 năm</dt>
              <dd className="mt-0.5 text-base font-bold text-brand-strong">
                {sim.fiveYearRoiPercent >= 0 ? "+" : ""}
                {sim.fiveYearRoiPercent}%
              </dd>
            </div>
          </dl>

          {/* Biểu đồ cột tăng trưởng giá trị BĐS vs Dư nợ vay 5 năm */}
          <div className="rounded-2xl border border-border p-4">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-semibold">Tăng trưởng giá trị tài sản &amp; Vốn chủ sở hữu (5 năm)</span>
              <span className="text-muted">CAGR: ~{sim.annualizedRoiPercent}%/năm</span>
            </div>
            <div className="grid grid-cols-5 items-end gap-2.5 pt-2" style={{ height: 148 }}>
              {sim.years.map((y) => {
                const valH = Math.max(18, Math.round((y.propertyValue / maxEquity) * 110));
                const eqH = Math.max(10, Math.round((y.netEquity / maxEquity) * 110));
                return (
                  <div key={y.year} className="flex flex-col items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted">{formatPrice(y.propertyValue)}</span>
                    <div className="relative flex w-full max-w-[44px] items-end justify-center rounded-t-lg bg-surface-2" style={{ height: valH }}>
                      <div
                        className="w-full rounded-t-lg bg-brand transition-all"
                        style={{ height: Math.min(valH, eqH) }}
                        title={`Năm ${y.year}: Giá trị ${formatPrice(y.propertyValue)} · Vốn chủ ${formatPrice(y.netEquity)}`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-muted">Năm {y.year}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-surface-2 border border-border" /> Giá trị BĐS ước tính
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-brand" /> Tài sản ròng sau trừ dư nợ vay
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export function FengShuiTool({ listings }: { listings: Listing[] }) {
  const hydrated = useHydrated();
  const [birthYear, setBirthYear] = useState(1990);
  const [gender, setGender] = useState<Gender>("nam");

  const profile = useMemo(() => evaluateFengShui(birthYear, gender), [birthYear, gender]);

  const matchedListings = useMemo(() => {
    return listings
      .map((l) => ({ listing: l, verdict: matchListingDirection(profile, l.direction) }))
      .filter((x): x is { listing: Listing; verdict: NonNullable<ReturnType<typeof matchListingDirection>> } =>
        Boolean(x.verdict?.auspicious),
      )
      .sort((a, b) => b.verdict.score - a.verdict.score)
      .slice(0, 6);
  }, [listings, profile]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        {/* Cột nhập năm sinh & Quái mệnh */}
        <section className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex items-center gap-2">
            <Compass className="size-5 text-brand" />
            <h2 className="text-lg font-bold">Tra cứu Hướng nhà Phong thủy Bát Trạch</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Năm sinh gia chủ (Dương lịch)</span>
              <span suppressHydrationWarning className="relative block">
                {hydrated ? (
                  <input
                    suppressHydrationWarning
                    name="birthYear"
                    type="number"
                    min={1940}
                    max={2020}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value) || 1990)}
                    className={inputCls}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(inputCls, "flex items-center truncate text-foreground")}
                  >
                    {birthYear}
                  </span>
                )}
              </span>
            </label>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Giới tính</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["nam", "nu"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={cn(
                      "h-11 rounded-xl border text-sm font-semibold transition",
                      gender === g
                        ? "border-brand bg-brand text-white"
                        : "border-border bg-background text-muted hover:text-foreground",
                    )}
                  >
                    {g === "nam" ? "Nam" : "Nữ"}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Cung mệnh Bát Trạch</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              Cung {profile.trigram} · Hành {profile.element}
            </p>
            <p className="mt-1 inline-flex items-center rounded-full bg-surface px-3 py-1 text-xs font-bold text-brand-strong shadow-card">
              Thuộc {profile.group} (Quái số {profile.kuaNumber})
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-brand-strong">4 Hướng Đại Cát nên chọn</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {profile.goodDirections.map((d) => (
                <li key={d.direction} className="rounded-xl border border-brand/25 bg-surface-2/50 p-3 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="size-3.5 text-brand" /> {d.direction}
                    </span>
                    <span className="text-brand-strong">{d.star}</span>
                  </div>
                  <p className="mt-1 text-muted">{d.meaning}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">4 Hướng cần lưu ý / hóa giải</h3>
            <div className="flex flex-wrap gap-2 text-xs">
              {profile.badDirections.map((d) => (
                <span key={d.direction} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-muted">
                  <ShieldAlert className="size-3 text-amber-500" /> {d.direction} ({d.star})
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Cột gợi ý bất động sản hợp mệnh trên AnCư */}
        <section className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div>
            <h2 className="text-lg font-bold">
              Bất động sản hợp mệnh {profile.group} ({matchedListings.length} gợi ý)
            </h2>
            <p className="mt-1 text-xs text-muted">
              Tự động đối chiếu hướng nhà của tin đăng trên AnCư với 4 hướng cát của tuổi {birthYear} ({gender === "nam" ? "Nam" : "Nữ"}).
            </p>
          </div>

          <ul className="space-y-3">
            {matchedListings.map(({ listing, verdict }) => (
              <li
                key={listing.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-border p-3.5 transition hover:border-brand/50 hover:bg-surface-2/40"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-brand-strong">
                      Hướng {verdict.direction} · {verdict.star}
                    </span>
                    <span className="text-muted">
                      {listing.district}, {listing.city}
                    </span>
                  </div>
                  <Link
                    href={`/bat-dong-san/${listing.slug}`}
                    className="mt-1 block truncate text-sm font-semibold hover:text-brand-strong hover:underline"
                  >
                    {listing.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted">
                    <strong className="text-brand-strong">{formatListingPrice(listing)}</strong> · {listing.area} m²
                  </p>
                </div>
                <Link
                  href={`/bat-dong-san/${listing.slug}`}
                  aria-label={`Xem ${listing.title}`}
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-muted hover:border-brand hover:text-brand-strong"
                >
                  <ArrowUpRight className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
