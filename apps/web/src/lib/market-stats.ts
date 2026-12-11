import {
  formatQuarterLabel,
  getCurrentDateParts,
  getTrailingQuarters,
  type QuarterDescriptor,
} from "./current-time";
import { LISTINGS } from "./data/listings";
import {
  ACTUAL_LATEST_INDEX,
  AREA_MARKET_STATS,
  buildMarketMacroDrivers,
  CITY_PRICE_TRENDS,
  FORECAST_START_INDEX,
  getAreaMarketStat,
  MARKET_MACRO_DRIVERS,
  MARKET_MACRO_DRIVERS_2026_2027,
  QUARTERS,
  TRAILING_6_QUARTERS,
  type AreaMarketStat,
  type CityQuarterSeries,
  type MarketMacroDriver,
} from "./data/market";
import type { StoreData } from "./store";
import type { Listing } from "./types";

export {
  ACTUAL_LATEST_INDEX,
  AREA_MARKET_STATS,
  buildMarketMacroDrivers,
  CITY_PRICE_TRENDS,
  FORECAST_START_INDEX,
  getAreaMarketStat,
  MARKET_MACRO_DRIVERS,
  MARKET_MACRO_DRIVERS_2026_2027,
  QUARTERS,
  TRAILING_6_QUARTERS,
  type AreaMarketStat,
  type CityQuarterSeries,
  type MarketMacroDriver,
};

export interface LiveCityMarketStat extends CityQuarterSeries {
  activeCount: number;
  saleCount: number;
  rentCount: number;
  /** Live average sale price/m² from active sale listings (million VND/m², null if none) */
  liveAvgSalePricePerM2: number | null;
  /** Blended market price/m² anchored on live inventory + city baseline */
  blendedPricePerM2: number;
  /** Live average monthly rent (million VND/month, null if none) */
  liveAvgRentPerMonth: number | null;
  /** Live rental yield (%/year) */
  liveRentalYieldPct: number;
  liveViews: number;
  liveLeads: number;
}

export interface LiveDistrictMarketStat extends AreaMarketStat {
  activeCount: number;
  saleCount: number;
  rentCount: number;
  /** Live average sale price/m² across active listings in this district (million VND/m², null if none) */
  liveAvgSalePricePerM2: number | null;
  /** Live average monthly rent across active rental listings (million VND/month, null if none) */
  liveAvgRentPerMonth: number | null;
  liveViews: number;
  liveLeads: number;
  /** Demand momentum score (0–100) reflecting live views & leads */
  demandScore: number;
}

export interface LiveMarketOverview {
  updatedAt: string;
  currentYear: number;
  currentQuarter: number;
  currentQuarterLabel: string;
  /** 6 real trailing quarters ending at the current quarter (NO future `*` forecasts) */
  trailingQuarters: QuarterDescriptor[];
  quarterRangeLabel: string;
  cityMarkets: LiveCityMarketStat[];
  districtTrends: LiveDistrictMarketStat[];
  macroDrivers: MarketMacroDriver[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Anchors a 6-quarter trailing curve smoothly onto a live current-quarter value `latestPerM2`
 * while preserving the historical trajectory shape of `baselineCurve`.
 */
function anchorTrailingSeries(baselineCurve: number[], latestPerM2: number): number[] {
  if (baselineCurve.length === 0) return [Math.round(latestPerM2)];
  const baseLast = baselineCurve[baselineCurve.length - 1] || 1;
  const ratio = latestPerM2 / baseLast;
  return baselineCurve.map((val, idx) =>
    idx === baselineCurve.length - 1 ? Math.round(latestPerM2) : Math.max(1, Math.round(val * ratio)),
  );
}

/**
 * Computes a live market overview for `/thi-truong` and `/dinh-gia` by blending
 * real-time active listings, live `listingViews`, and live `leads` with baseline
 * Vietnamese district benchmarks across the trailing 6 real quarters.
 */
export function getLiveMarketOverview(
  listings: Listing[],
  store?: Pick<StoreData, "listingViews" | "leads" | "customListings">,
  now?: Date,
): LiveMarketOverview {
  const refDate = now ?? new Date();
  const parts = getCurrentDateParts(refDate);
  const trailingQuarters = getTrailingQuarters(6, refDate);
  const quarterRangeLabel =
    trailingQuarters.length >= 2
      ? `${trailingQuarters[0].shortLabel} – ${trailingQuarters[trailingQuarters.length - 1].shortLabel}`
      : (trailingQuarters[0]?.shortLabel ?? "");

  const baselineViewsById = new Map<string, number>();
  for (const seed of LISTINGS) baselineViewsById.set(seed.id, seed.views);
  for (const custom of store?.customListings ?? []) baselineViewsById.set(custom.id, custom.views);

  const liveViewsOf = (l: Listing): number => {
    const extra = Math.max(0, store?.listingViews?.[l.id] ?? 0);
    const base = baselineViewsById.get(l.id);
    return base !== undefined ? Math.max(0, base) + extra : Math.max(0, l.views) + extra;
  };

  const listingById = new Map(listings.map((l) => [l.id, l]));
  const leadsByCity = new Map<string, number>();
  const leadsByDistrict = new Map<string, number>();
  for (const lead of store?.leads ?? []) {
    const matched = listingById.get(lead.listingId);
    if (!matched) continue;
    leadsByCity.set(matched.citySlug, (leadsByCity.get(matched.citySlug) ?? 0) + 1);
    leadsByDistrict.set(matched.districtSlug, (leadsByDistrict.get(matched.districtSlug) ?? 0) + 1);
  }

  const districtTrends: LiveDistrictMarketStat[] = AREA_MARKET_STATS.map((area) => {
    const items = listings.filter((l) => l.districtSlug === area.districtSlug);
    const saleItems = items.filter((l) => l.transaction === "ban" && l.area > 0 && l.price > 0);
    const rentItems = items.filter((l) => l.transaction === "thue" && l.price > 0);
    const salePerM2 = saleItems.map((l) => l.price / l.area / 1_000_000);
    const rentMonth = rentItems.map((l) => l.price / 1_000_000);
    const rentPerM2 = rentItems
      .filter((l) => l.area > 0)
      .map((l) => l.price / l.area / 1_000_000);

    const liveAvgSalePricePerM2 = salePerM2.length > 0 ? round1(mean(salePerM2)) : null;
    const liveAvgRentPerMonth = rentMonth.length > 0 ? round1(mean(rentMonth)) : null;

    // Blend live sale average with benchmark so small sample sizes remain stable while responding live
    const liveWeight = salePerM2.length > 0 ? Math.min(0.45, 0.2 + salePerM2.length * 0.08) : 0;
    const blendedPerM2 =
      liveAvgSalePricePerM2 !== null
        ? Math.round(area.avgPerM2 * (1 - liveWeight) + liveAvgSalePricePerM2 * liveWeight)
        : area.avgPerM2;

    let liveYield = area.rentalYield;
    if (rentPerM2.length > 0 && blendedPerM2 > 0) {
      const rawYield = ((mean(rentPerM2) * 12) / blendedPerM2) * 100;
      liveYield = round1(clamp(rawYield * 0.4 + area.rentalYield * 0.6, 2.5, 9.0));
    }

    const liveViews = items.reduce((acc, l) => acc + liveViewsOf(l), 0);
    const liveLeads = leadsByDistrict.get(area.districtSlug) ?? 0;
    const demandScore = clamp(
      Math.round(45 + Math.min(35, liveViews / 220) + Math.min(20, liveLeads * 8) + items.length * 2),
      30,
      99,
    );

    const trend6Q = anchorTrailingSeries(area.trend6Q, blendedPerM2);
    const outlook12mPerM2 = Math.round(blendedPerM2 * (1 + area.outlook12mPercent / 100));

    return {
      ...area,
      avgPerM2: blendedPerM2,
      rentalYield: liveYield,
      outlook12mPerM2,
      forecast2027PerM2: outlook12mPerM2,
      trend6Q,
      activeCount: items.length,
      saleCount: saleItems.length,
      rentCount: rentItems.length,
      liveAvgSalePricePerM2,
      liveAvgRentPerMonth,
      liveViews,
      liveLeads,
      demandScore,
    };
  });

  const cityMarkets: LiveCityMarketStat[] = CITY_PRICE_TRENDS.map((city) => {
    const items = listings.filter((l) => l.citySlug === city.citySlug);
    const saleItems = items.filter((l) => l.transaction === "ban" && l.area > 0 && l.price > 0);
    const rentItems = items.filter((l) => l.transaction === "thue" && l.price > 0);
    const salePerM2 = saleItems.map((l) => l.price / l.area / 1_000_000);
    const rentMonth = rentItems.map((l) => l.price / 1_000_000);
    const rentPerM2 = rentItems
      .filter((l) => l.area > 0)
      .map((l) => l.price / l.area / 1_000_000);

    const liveAvgSalePricePerM2 = salePerM2.length > 0 ? round1(mean(salePerM2)) : null;
    const liveAvgRentPerMonth = rentMonth.length > 0 ? round1(mean(rentMonth)) : null;

    const liveWeight = salePerM2.length > 0 ? Math.min(0.4, 0.15 + salePerM2.length * 0.05) : 0;
    const blendedPricePerM2 =
      liveAvgSalePricePerM2 !== null
        ? Math.round(city.actualPerM2 * (1 - liveWeight) + liveAvgSalePricePerM2 * liveWeight)
        : city.actualPerM2;

    const cityDistricts = districtTrends.filter((d) => d.citySlug === city.citySlug);
    const fallbackYield = cityDistricts.length > 0 ? mean(cityDistricts.map((d) => d.rentalYield)) : 4.8;
    const liveRentalYieldPct =
      rentPerM2.length > 0 && blendedPricePerM2 > 0
        ? round1(clamp(((mean(rentPerM2) * 12) / blendedPricePerM2) * 100 * 0.55 + fallbackYield * 0.45, 2.5, 9.0))
        : round1(fallbackYield);

    const liveViews = items.reduce((acc, l) => acc + liveViewsOf(l), 0);
    const liveLeads = leadsByCity.get(city.citySlug) ?? 0;

    const trend6Q = anchorTrailingSeries(city.trend6Q, blendedPricePerM2);
    const values = anchorTrailingSeries(city.values, blendedPricePerM2);
    const outlook12mPerM2 = Math.round(blendedPricePerM2 * (1 + city.outlook12mPercent / 100));

    return {
      ...city,
      values,
      trend6Q,
      actualPerM2: blendedPricePerM2,
      actual2026PerM2: blendedPricePerM2,
      outlook12mPerM2,
      forecast2027PerM2: outlook12mPerM2,
      activeCount: items.length,
      saleCount: saleItems.length,
      rentCount: rentItems.length,
      liveAvgSalePricePerM2,
      blendedPricePerM2,
      liveAvgRentPerMonth,
      liveRentalYieldPct,
      liveViews,
      liveLeads,
    };
  });

  return {
    updatedAt: refDate.toISOString(),
    currentYear: parts.year,
    currentQuarter: parts.quarter,
    currentQuarterLabel: formatQuarterLabel(parts.year, parts.quarter),
    trailingQuarters,
    quarterRangeLabel,
    cityMarkets,
    districtTrends,
    macroDrivers: buildMarketMacroDrivers(parts.year),
  };
}
