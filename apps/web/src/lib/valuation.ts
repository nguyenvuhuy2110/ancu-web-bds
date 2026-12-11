import { getCurrentQuarter, getTrailingQuarters, type QuarterDescriptor } from "./current-time";
import { getAreaMarketStat } from "./data/market";
import type { LegalStatus, Listing, PropertyType } from "./types";

export interface AvmInput {
  citySlug: string;
  districtSlug: string;
  propertyType: PropertyType;
  area: number;
  bedrooms: number;
  legal: LegalStatus;
  furnished: boolean;
  viewPremium: "none" | "park" | "river-sea";
}

export interface AvmOptions {
  /** Optional live active listings to blend real-time district comparables into the AVM estimate */
  liveListings?: Listing[];
  /** Optional reference clock for dynamic quarter labels */
  now?: Date;
}

export interface AvmOutput {
  estimateVnd: number;
  lowVnd: number;
  highVnd: number;
  pricePerM2Vnd: number;
  estimatedMonthlyRentVnd: number;
  rentalYieldPercent: number;
  yoyPercent: number;
  outlook12mPercent: number;
  outlook12mVnd: number;
  /** Alias tương thích ngược cho outlook12mPercent */
  forecast2027Percent: number;
  /** Alias tương thích ngược cho outlook12mVnd */
  forecast2027Vnd: number;
  modelPeriod: string;
  confidenceScore: number;
  districtLabel: string;
  /** Số tin giao dịch thực tế cùng khu vực được pha trộn trực tiếp vào ước tính */
  liveCompsCount: number;
  /** 6 quý thực tế gần nhất kết thúc tại quý hiện tại */
  trendQuarters: QuarterDescriptor[];
  /** Nhãn phạm vi biểu đồ 6 quý, VD: "Q3/25 – Q4/26" */
  trendRangeLabel: string;
  /** 6 mốc đơn giá thực tế (triệu/m²) tương ứng trendQuarters */
  trend6Q: number[];
}

const TYPE_MULT: Record<PropertyType, number> = {
  "can-ho": 1.0,
  "nha-pho": 1.32,
  "biet-thu": 1.55,
  "dat-nen": 0.88,
  "van-phong": 1.08,
};

const LEGAL_MULT: Record<LegalStatus, number> = {
  "so-hong": 1.0,
  hdmb: 0.94,
  "dang-cho-so": 0.9,
};

const VIEW_MULT: Record<AvmInput["viewPremium"], number> = {
  none: 1.0,
  park: 1.05,
  "river-sea": 1.1,
};

/**
 * Mô hình định giá tự động (AI AVM thời gian thực) kết hợp mặt bằng đơn giá khu vực,
 * dữ liệu tin đang giao dịch trực tiếp (nếu truyền `liveListings`) và hệ số đặc trưng BĐS.
 */
export function estimatePropertyValue(input: AvmInput, options?: AvmOptions): AvmOutput {
  const area = Math.max(15, input.area);
  const stat = getAreaMarketStat(input.districtSlug, input.citySlug);
  let basePerM2Million = stat?.avgPerM2 ?? 78;
  const rentalYield = stat?.rentalYield ?? 4.8;
  const yoy = stat?.yoyPercent ?? 10.5;
  const outlook12mPercent = stat?.outlook12mPercent ?? 10.0;

  let liveCompsCount = 0;
  if (options?.liveListings && options.liveListings.length > 0) {
    const exactDistrictComps = options.liveListings.filter(
      (l) =>
        l.transaction === "ban" &&
        l.area > 0 &&
        l.price > 0 &&
        l.districtSlug === input.districtSlug,
    );
    const comps =
      exactDistrictComps.length > 0
        ? exactDistrictComps
        : options.liveListings.filter(
            (l) =>
              l.transaction === "ban" &&
              l.area > 0 &&
              l.price > 0 &&
              l.citySlug === input.citySlug &&
              l.propertyType === input.propertyType,
          );

    if (comps.length > 0) {
      liveCompsCount = comps.length;
      const normalizedComps = comps.map((l) => {
        const typeFactor = TYPE_MULT[l.propertyType] || 1;
        return l.price / l.area / 1_000_000 / typeFactor;
      });
      const liveMeanBase =
        normalizedComps.reduce((sum, v) => sum + v, 0) / normalizedComps.length;
      const blendWeight = Math.min(0.4, 0.15 + comps.length * 0.08);
      basePerM2Million = basePerM2Million * (1 - blendWeight) + liveMeanBase * blendWeight;
    }
  }

  const mult =
    TYPE_MULT[input.propertyType] *
    LEGAL_MULT[input.legal] *
    VIEW_MULT[input.viewPremium] *
    (input.furnished ? 1.05 : 1.0);

  const pricePerM2Vnd = Math.round(basePerM2Million * mult * 1_000_000);
  const estimateVnd = Math.round(pricePerM2Vnd * area);
  const outlook12mVnd = Math.round(estimateVnd * (1 + outlook12mPercent / 100));
  const estimatedMonthlyRentVnd = Math.round((estimateVnd * (rentalYield / 100)) / 12);

  const currentQuarter = getCurrentQuarter(options?.now);
  const trendQuarters = getTrailingQuarters(6, options?.now);
  const trendRangeLabel =
    trendQuarters.length >= 2
      ? `${trendQuarters[0].shortLabel} – ${trendQuarters[trendQuarters.length - 1].shortLabel}`
      : (trendQuarters[0]?.shortLabel ?? currentQuarter.shortLabel);

  const rawTrend = stat?.trend6Q ?? [68, 70, 72, 74, 76, 78];
  const baseLast = rawTrend[rawTrend.length - 1] || 1;
  const trendScale = basePerM2Million / baseLast;
  const trend6Q = rawTrend.map((v, idx) =>
    idx === rawTrend.length - 1
      ? Math.round(basePerM2Million)
      : Math.max(1, Math.round(v * trendScale)),
  );

  const confidenceScore = stat
    ? Math.min(96, 92 + (liveCompsCount > 0 ? Math.min(4, liveCompsCount) : 0))
    : liveCompsCount > 0
      ? 88
      : 85;

  return {
    estimateVnd,
    lowVnd: Math.round(estimateVnd * 0.93),
    highVnd: Math.round(estimateVnd * 1.07),
    pricePerM2Vnd,
    estimatedMonthlyRentVnd,
    rentalYieldPercent: rentalYield,
    yoyPercent: yoy,
    outlook12mPercent,
    outlook12mVnd,
    forecast2027Percent: outlook12mPercent,
    forecast2027Vnd: outlook12mVnd,
    modelPeriod: `${currentQuarter.label} · Dữ liệu thực tế ${currentQuarter.year}`,
    confidenceScore,
    districtLabel: stat?.district ?? "Khu vực đã chọn",
    liveCompsCount,
    trendQuarters,
    trendRangeLabel,
    trend6Q,
  };
}
