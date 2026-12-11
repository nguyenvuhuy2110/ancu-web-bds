import { cacheLife, cacheTag } from "next/cache";
import { isDemoSeedEnabled } from "./config-diagnostics";
import {
  formatQuarterLabel,
  getCurrentDateParts,
  getTrailingQuarters,
  type QuarterDescriptor,
} from "./current-time";
import { AGENTS } from "./data/agents";
import { LISTINGS } from "./data/listings";
import { CITIES } from "./data/locations";
import { AREA_MARKET_STATS, CITY_PRICE_TRENDS } from "./data/market";
import { getAllListings, getAllProjects } from "./queries";
import { readStore, type StoreData } from "./store";
import type { Listing, Project, PropertyType } from "./types";

export interface RealtimeCityMetric {
  citySlug: string;
  name: string;
  shortName: string;
  totalListings: number;
  saleCount: number;
  rentCount: number;
  /** Live average sale price/m² across active sale listings (million VND/m²) */
  avgSalePricePerM2: number;
  /** Live median sale price/m² across active sale listings (million VND/m²) */
  medianSalePricePerM2: number;
  /** Live average monthly rent across active rental listings (million VND/month) */
  avgRentPerMonth: number;
  /** Live rental yield (%/year) derived from active rent & sale listings */
  rentalYieldPct: number;
  /** Live YoY growth % blended from district baselines and live price ratio */
  yoyGrowthPct: number;
  /** Sum of live views across active listings in this city */
  totalViews: number;
}

export interface RealtimeDistrictPulse {
  districtSlug: string;
  district: string;
  citySlug: string;
  city: string;
  metricKind: "sale-per-m2" | "rent-per-month";
  avgSalePricePerM2: number | null;
  avgRentPerMonth: number | null;
  /** Vietnamese display value, e.g. "127,6 tr/m²" or "75 tr/tháng" */
  metricLabelVi: string;
  /** English display value, e.g. "127.6M/m²" or "75M/mo" */
  metricLabelEn: string;
  activeCount: number;
  saleCount: number;
  rentCount: number;
  deltaPct: number;
  totalViews: number;
  href: string;
}

export interface RealtimePlatformMetrics {
  updatedAt: string;
  currentYear: number;
  currentQuarter: number;
  currentQuarterLabel: string;
  trailingQuarters: QuarterDescriptor[];
  totalActiveListings: number;
  saleCount: number;
  rentCount: number;
  verifiedCount: number;
  verifiedPct: number;
  projectCount: number;
  agentCount: number;
  byPropertyType: Record<PropertyType, number>;
  totalViews: number;
  totalLeads: number;
  activeOrdersCount: number;
  recentListingsCount: number;
  /** Platform-wide live averages */
  avgSalePricePerM2: number;
  avgRentPerMonth: number;
  avgRentalYieldPct: number;
  cityStats: RealtimeCityMetric[];
  districtPulse: RealtimeDistrictPulse[];
}

const PROPERTY_TYPES: readonly PropertyType[] = [
  "can-ho",
  "nha-pho",
  "biet-thu",
  "dat-nen",
  "van-phong",
];

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function formatViDecimal(value: number): string {
  const rounded = round1(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(".", ",");
}

function formatEnDecimal(value: number): string {
  const rounded = round1(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function getCityBaselineStats(citySlug: string): {
  baselinePerM2: number;
  baselineYoy: number;
  baselineYield: number;
} {
  const citySeries = CITY_PRICE_TRENDS.find((c) => c.citySlug === citySlug);
  const cityAreas = AREA_MARKET_STATS.filter((a) => a.citySlug === citySlug);
  const baselinePerM2 =
    citySeries?.values[citySeries.values.length - 1] ??
    (cityAreas.length > 0 ? mean(cityAreas.map((a) => a.avgPerM2)) : 80);
  const baselineYoy =
    citySeries?.yoy2026Percent ??
    (cityAreas.length > 0 ? mean(cityAreas.map((a) => a.yoyPercent)) : 10);
  const baselineYield =
    cityAreas.length > 0 ? mean(cityAreas.map((a) => a.rentalYield)) : 4.8;
  return { baselinePerM2, baselineYoy, baselineYield };
}

/**
 * Pure computation engine for real-time platform metrics.
 * Accepts live listings, projects, store snapshot, and reference clock `now`.
 */
export function computeRealtimePlatformMetricsFromData(input: {
  listings: Listing[];
  projects: Project[];
  store: StoreData;
  now?: Date;
  demoSeedEnabled?: boolean;
}): RealtimePlatformMetrics {
  const now = input.now ?? new Date();
  const { listings, projects, store } = input;
  const demoSeed = input.demoSeedEnabled ?? isDemoSeedEnabled();
  const parts = getCurrentDateParts(now);
  const trailingQuarters = getTrailingQuarters(6, now);

  // Build baseline view lookup so live `store.listingViews` increments are ALWAYS reflected
  // in real time without ever double-counting views already merged by `getAllListings()`.
  const baselineViewsById = new Map<string, number>();
  for (const seed of LISTINGS) {
    baselineViewsById.set(seed.id, seed.views);
  }
  for (const custom of store.customListings) {
    baselineViewsById.set(custom.id, custom.views);
  }

  const liveViewsOf = (listing: Listing): number => {
    const extraViews = Math.max(0, store.listingViews?.[listing.id] ?? 0);
    const base = baselineViewsById.get(listing.id);
    if (base !== undefined) {
      return Math.max(0, base) + extraViews;
    }
    return Math.max(0, listing.views) + extraViews;
  };

  const byPropertyType: Record<PropertyType, number> = {
    "can-ho": 0,
    "nha-pho": 0,
    "biet-thu": 0,
    "dat-nen": 0,
    "van-phong": 0,
  };

  let saleCount = 0;
  let rentCount = 0;
  let verifiedCount = 0;
  let totalViews = 0;
  let recentListingsCount = 0;
  const allSalePerM2: number[] = [];
  const allRentPerMonth: number[] = [];

  const nowMs = now.getTime();
  for (const l of listings) {
    if (PROPERTY_TYPES.includes(l.propertyType)) {
      byPropertyType[l.propertyType] += 1;
    }
    if (l.transaction === "ban") {
      saleCount += 1;
      if (l.area > 0 && l.price > 0) {
        allSalePerM2.push(l.price / l.area / 1_000_000);
      }
    } else {
      rentCount += 1;
      if (l.price > 0) {
        allRentPerMonth.push(l.price / 1_000_000);
      }
    }
    if (l.verified) verifiedCount += 1;
    totalViews += liveViewsOf(l);

    const postedMs = Date.parse(l.postedAt);
    if (Number.isFinite(postedMs) && postedMs <= nowMs + 86_400_000 && nowMs - postedMs <= THIRTY_DAYS_MS) {
      recentListingsCount += 1;
    }
  }

  const totalActiveListings = listings.length;
  const verifiedPct =
    totalActiveListings > 0 ? clamp(Math.round((verifiedCount / totalActiveListings) * 100), 0, 100) : 0;

  const agentCount = demoSeed
    ? Object.values(AGENTS).filter((a) => a.verified).length
    : store.users.filter((u) => u.role === "agent" && u.kycStatus === "verified" && !u.locked).length;

  const totalLeads = store.leads.length;
  const activeOrdersCount = store.orders.filter(
    (o) => o.status === "paid" || o.status === "pending",
  ).length;

  // Per-city live statistics for every canonical city (ho-chi-minh, ha-noi, da-nang)
  const cityStats: RealtimeCityMetric[] = CITIES.map((city) => {
    const cityListings = listings.filter((l) => l.citySlug === city.slug);
    const citySales = cityListings.filter((l) => l.transaction === "ban");
    const cityRents = cityListings.filter((l) => l.transaction === "thue");
    const salePerM2Values = citySales
      .filter((l) => l.area > 0 && l.price > 0)
      .map((l) => l.price / l.area / 1_000_000);
    const rentMonthValues = cityRents
      .filter((l) => l.price > 0)
      .map((l) => l.price / 1_000_000);
    const rentPerM2Values = cityRents
      .filter((l) => l.area > 0 && l.price > 0)
      .map((l) => l.price / l.area / 1_000_000);

    const avgSalePricePerM2 = round1(mean(salePerM2Values));
    const medianSalePricePerM2 = round1(median(salePerM2Values));
    const avgRentPerMonth = round1(mean(rentMonthValues));
    const cityViews = cityListings.reduce((acc, l) => acc + liveViewsOf(l), 0);

    const { baselinePerM2, baselineYoy, baselineYield } = getCityBaselineStats(city.slug);

    let rentalYieldPct = 0;
    if (salePerM2Values.length > 0 && rentPerM2Values.length > 0) {
      const refSale = medianSalePricePerM2 > 0 ? medianSalePricePerM2 : avgSalePricePerM2;
      const rawYield = refSale > 0 ? ((mean(rentPerM2Values) * 12) / refSale) * 100 : baselineYield;
      rentalYieldPct = round1(clamp(rawYield * 0.75 + baselineYield * 0.25, 2.0, 9.5));
    } else if (cityListings.length > 0) {
      rentalYieldPct = round1(clamp(baselineYield, 2.0, 9.5));
    }

    let yoyGrowthPct = 0;
    if (cityListings.length > 0) {
      if (salePerM2Values.length > 0 && baselinePerM2 > 0) {
        const momentumDelta = clamp(((medianSalePricePerM2 - baselinePerM2) / baselinePerM2) * 12, -2.5, 2.5);
        yoyGrowthPct = round1(clamp(baselineYoy + momentumDelta, -15, 35));
      } else {
        yoyGrowthPct = round1(baselineYoy);
      }
    }

    return {
      citySlug: city.slug,
      name: city.name,
      shortName: city.shortName,
      totalListings: cityListings.length,
      saleCount: citySales.length,
      rentCount: cityRents.length,
      avgSalePricePerM2,
      medianSalePricePerM2,
      avgRentPerMonth,
      rentalYieldPct,
      yoyGrowthPct,
      totalViews: cityViews,
    };
  });

  // Live district pulse marquee items computed strictly from active listings
  const districtBuckets = new Map<
    string,
    {
      citySlug: string;
      city: string;
      districtSlug: string;
      district: string;
      listings: Listing[];
    }
  >();

  for (const l of listings) {
    const key = `${l.citySlug}::${l.districtSlug}`;
    const existing = districtBuckets.get(key);
    if (existing) {
      existing.listings.push(l);
    } else {
      const cityMeta = CITIES.find((c) => c.slug === l.citySlug);
      districtBuckets.set(key, {
        citySlug: l.citySlug,
        city: cityMeta?.shortName ?? l.city,
        districtSlug: l.districtSlug,
        district: l.district,
        listings: [l],
      });
    }
  }

  const districtCandidates: RealtimeDistrictPulse[] = Array.from(districtBuckets.values()).map((bucket) => {
    const saleItems = bucket.listings.filter((l) => l.transaction === "ban" && l.area > 0 && l.price > 0);
    const rentItems = bucket.listings.filter((l) => l.transaction === "thue" && l.price > 0);
    const salePerM2 = saleItems.map((l) => l.price / l.area / 1_000_000);
    const rentMonth = rentItems.map((l) => l.price / 1_000_000);

    const avgSale = salePerM2.length > 0 ? round1(mean(salePerM2)) : null;
    const avgRent = rentMonth.length > 0 ? round1(mean(rentMonth)) : null;
    const metricKind: RealtimeDistrictPulse["metricKind"] =
      avgSale !== null ? "sale-per-m2" : "rent-per-month";

    const metricLabelVi =
      metricKind === "sale-per-m2" && avgSale !== null
        ? `${formatViDecimal(avgSale)} tr/m²`
        : `${formatViDecimal(avgRent ?? 0)} tr/tháng`;
    const metricLabelEn =
      metricKind === "sale-per-m2" && avgSale !== null
        ? `${formatEnDecimal(avgSale)}M/m²`
        : `${formatEnDecimal(avgRent ?? 0)}M/mo`;

    const areaBaseline = AREA_MARKET_STATS.find((a) => a.districtSlug === bucket.districtSlug);
    const cityBaseline = getCityBaselineStats(bucket.citySlug);
    const baseYoy = areaBaseline?.yoyPercent ?? cityBaseline.baselineYoy;
    const basePrice = areaBaseline?.avgPerM2 ?? cityBaseline.baselinePerM2;

    let deltaPct = round1(baseYoy);
    if (avgSale !== null && basePrice > 0) {
      const momentum = clamp(((avgSale - basePrice) / basePrice) * 8, -2.5, 2.5);
      deltaPct = round1(clamp(baseYoy + momentum, -15, 35));
    }

    const districtViews = bucket.listings.reduce((acc, l) => acc + liveViewsOf(l), 0);

    return {
      districtSlug: bucket.districtSlug,
      district: bucket.district,
      citySlug: bucket.citySlug,
      city: bucket.city,
      metricKind,
      avgSalePricePerM2: avgSale,
      avgRentPerMonth: avgRent,
      metricLabelVi,
      metricLabelEn,
      activeCount: bucket.listings.length,
      saleCount: saleItems.length,
      rentCount: rentItems.length,
      deltaPct,
      totalViews: districtViews,
      href: `/tim-kiem?city=${bucket.citySlug}&district=${bucket.districtSlug}`,
    };
  });

  // Sort districts: prioritize sale-backed districts & highest activity/views,
  // while ensuring balanced multi-city representation at the top of the marquee.
  const scoreDistrict = (d: RealtimeDistrictPulse) =>
    (d.metricKind === "sale-per-m2" ? 100_000 : 0) + d.activeCount * 5_000 + d.totalViews;

  districtCandidates.sort((a, b) => scoreDistrict(b) - scoreDistrict(a));

  const selectedPulse: RealtimeDistrictPulse[] = [];
  const usedKeys = new Set<string>();

  // Guarantee top district from each active city appears early in the marquee
  for (const city of CITIES) {
    const topForCity = districtCandidates.find((d) => d.citySlug === city.slug);
    if (topForCity) {
      const key = `${topForCity.citySlug}::${topForCity.districtSlug}`;
      if (!usedKeys.has(key)) {
        usedKeys.add(key);
        selectedPulse.push(topForCity);
      }
    }
  }
  for (const candidate of districtCandidates) {
    if (selectedPulse.length >= 10) break;
    const key = `${candidate.citySlug}::${candidate.districtSlug}`;
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      selectedPulse.push(candidate);
    }
  }

  const avgSalePricePerM2 = round1(mean(allSalePerM2));
  const avgRentPerMonth = round1(mean(allRentPerMonth));
  const activeCityYields = cityStats.filter((c) => c.rentalYieldPct > 0).map((c) => c.rentalYieldPct);
  const avgRentalYieldPct = round1(mean(activeCityYields));

  return {
    updatedAt: now.toISOString(),
    currentYear: parts.year,
    currentQuarter: parts.quarter,
    currentQuarterLabel: formatQuarterLabel(parts.year, parts.quarter),
    trailingQuarters,
    totalActiveListings,
    saleCount,
    rentCount,
    verifiedCount,
    verifiedPct,
    projectCount: projects.length,
    agentCount,
    byPropertyType,
    totalViews,
    totalLeads,
    activeOrdersCount,
    recentListingsCount,
    avgSalePricePerM2,
    avgRentPerMonth,
    avgRentalYieldPct,
    cityStats,
    districtPulse: selectedPulse,
  };
}

/**
 * Live uncached platform metrics calculator.
 * Use in `/api/metrics/realtime` or dynamic Server Components after `await connection()`.
 */
export async function computeRealtimePlatformMetrics(options?: {
  now?: Date;
}): Promise<RealtimePlatformMetrics> {
  const [listings, projects] = await Promise.all([getAllListings(), getAllProjects()]);
  const store = readStore();
  return computeRealtimePlatformMetricsFromData({
    listings,
    projects,
    store,
    now: options?.now ?? new Date(),
  });
}

/**
 * Cached initial platform metrics snapshot for static/PPR Server Components under
 * Next.js 16.5 `cacheComponents: true` (ZERO `Blocking Route: Date.now()` warnings).
 * Client views pass this as `initial` into `useRealtimeMetrics(initial)` for live polling.
 */
export async function getCachedRealtimePlatformMetrics(): Promise<RealtimePlatformMetrics> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", "projects", "crm", "metrics");
  return computeRealtimePlatformMetrics();
}
