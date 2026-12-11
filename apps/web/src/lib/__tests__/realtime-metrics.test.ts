import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  io: async () => {},
  updateTag: () => {},
}));

import { GET as realtimeMetricsGet } from "@/app/api/metrics/realtime/route";
import {
  CURRENT_QUARTER,
  CURRENT_QUARTER_LABEL,
  CURRENT_YEAR,
  formatRealtimeClock,
  formatRealtimeTime,
  getCurrentDateParts,
  getCurrentQuarter,
  getCurrentYear,
  getTrailingQuarters,
} from "../current-time";
import { LISTINGS } from "../data/listings";
import { PROJECTS } from "../data/projects";
import { getLiveMarketOverview } from "../market-stats";
import { buildListingPriceHistory } from "../price-history";
import {
  computeRealtimePlatformMetrics,
  computeRealtimePlatformMetricsFromData,
  getCachedRealtimePlatformMetrics,
  type RealtimePlatformMetrics,
} from "../realtime-metrics";
import { mutateStore, readStore } from "../store";
import { estimatePropertyValue } from "../valuation";

describe("Dynamic Current-Time Engine (current-time.ts)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("extracts exact Asia/Ho_Chi_Minh date/time parts including UTC+7 midnight & year rollovers", () => {
    // 2026-12-31 17:30 UTC === 2027-01-01 00:30 Asia/Ho_Chi_Minh (never hour 24!)
    const rollover = getCurrentDateParts(new Date("2026-12-31T17:30:00.000Z"));
    expect(rollover).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      quarter: 1,
      hour: 0,
      minute: 30,
    });

    // 2026-06-15 16:45 UTC === 2026-06-15 23:45 Asia/Ho_Chi_Minh (Q2)
    const midYear = getCurrentDateParts(new Date("2026-06-15T16:45:00.000Z"));
    expect(midYear).toEqual({
      year: 2026,
      month: 6,
      day: 15,
      quarter: 2,
      hour: 23,
      minute: 45,
    });

    // 2026-12-09 12:31 UTC === 2026-12-09 19:31 Asia/Ho_Chi_Minh (Q4)
    expect(formatRealtimeClock("2026-12-09T12:31:58.000Z")).toBe("19:31 · 09/12/2026");
    expect(formatRealtimeTime("2026-12-09T12:31:58.000Z")).toBe("19:31");
    expect(formatRealtimeClock("not-a-date")).toBe("");
    expect(formatRealtimeTime("")).toBe("");
  });

  it("computes trailing real quarters ending at the current quarter with zero synthetic '*' forecasts", () => {
    const q42026 = getTrailingQuarters(6, new Date("2026-12-09T10:00:00.000Z"));
    expect(q42026.map((q) => q.shortLabel)).toEqual([
      "Q3/25",
      "Q4/25",
      "Q1/26",
      "Q2/26",
      "Q3/26",
      "Q4/26",
    ]);
    expect(q42026.map((q) => q.label)).toEqual([
      "Q3/2025",
      "Q4/2025",
      "Q1/2026",
      "Q2/2026",
      "Q3/2026",
      "Q4/2026",
    ]);
    expect(q42026.every((q) => !q.shortLabel.includes("*") && !q.label.includes("*"))).toBe(true);

    // Cross-year Q1 boundary rollover
    const q12027 = getTrailingQuarters(6, new Date("2027-02-15T08:00:00.000Z"));
    expect(q12027.map((q) => q.shortLabel)).toEqual([
      "Q4/25",
      "Q1/26",
      "Q2/26",
      "Q3/26",
      "Q4/26",
      "Q1/27",
    ]);
    expect(q12027[5]).toMatchObject({ key: "2027-Q1", year: 2027, quarter: 1 });
  });

  it("exposes static-safe CURRENT_YEAR / CURRENT_QUARTER and honors valid NEXT_PUBLIC_APP_YEAR overrides", () => {
    expect(CURRENT_YEAR).toBeGreaterThanOrEqual(2026);
    expect(CURRENT_QUARTER).toBeGreaterThanOrEqual(1);
    expect(CURRENT_QUARTER).toBeLessThanOrEqual(4);
    expect(CURRENT_QUARTER_LABEL).toBe(`Q${CURRENT_QUARTER}/${CURRENT_YEAR}`);
    expect(getCurrentYear()).toBe(CURRENT_YEAR);
    expect(getCurrentYear(new Date("2029-07-04T00:00:00.000Z"))).toBe(2029);
    expect(getCurrentQuarter(new Date("2028-08-20T05:00:00.000Z"))).toMatchObject({
      year: 2028,
      quarter: 3,
      label: "Q3/2028",
      shortLabel: "Q3/28",
    });

    vi.stubEnv("NEXT_PUBLIC_APP_YEAR", "2028");
    expect(getCurrentYear()).toBe(2028);

    // Invalid env value falls back safely
    vi.stubEnv("NEXT_PUBLIC_APP_YEAR", "2026-2027");
    expect(getCurrentYear()).toBe(CURRENT_YEAR);
  });
});

describe("Real-Time Platform Metrics Engine (realtime-metrics.ts & /api/metrics/realtime)", () => {
  let tempDir: string | undefined;

  function useTempDataDir() {
    tempDir = mkdtempSync(join(tmpdir(), "ancu-metrics-qa-"));
    vi.stubEnv("DATA_DIR", join(tempDir, "data"));
    vi.stubEnv("UPLOAD_DIR", join(tempDir, "uploads"));
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  it("computes accurate live platform metrics from active listings, projects, agents & store", async () => {
    useTempDataDir();
    vi.stubEnv("SEED_DEMO_DATA", "1");

    const refNow = new Date("2026-12-09T12:00:00.000Z");
    const metrics = await computeRealtimePlatformMetrics({ now: refNow });

    expect(metrics.currentYear).toBe(2026);
    expect(metrics.currentQuarter).toBe(4);
    expect(metrics.currentQuarterLabel).toBe("Q4/2026");
    expect(metrics.trailingQuarters.map((q) => q.shortLabel)).toEqual([
      "Q3/25",
      "Q4/25",
      "Q1/26",
      "Q2/26",
      "Q3/26",
      "Q4/26",
    ]);

    expect(metrics.totalActiveListings).toBe(LISTINGS.length);
    expect(metrics.saleCount + metrics.rentCount).toBe(metrics.totalActiveListings);
    expect(metrics.saleCount).toBeGreaterThan(0);
    expect(metrics.rentCount).toBeGreaterThan(0);
    expect(metrics.verifiedCount).toBeGreaterThan(0);
    expect(metrics.verifiedPct).toBeGreaterThanOrEqual(0);
    expect(metrics.verifiedPct).toBeLessThanOrEqual(100);
    expect(metrics.projectCount).toBe(PROJECTS.length);
    expect(metrics.agentCount).toBeGreaterThanOrEqual(4);

    const typeSum = Object.values(metrics.byPropertyType).reduce((acc, v) => acc + v, 0);
    expect(typeSum).toBe(metrics.totalActiveListings);

    expect(metrics.avgSalePricePerM2).toBeGreaterThan(40);
    expect(metrics.avgRentPerMonth).toBeGreaterThan(10);
    expect(metrics.avgRentalYieldPct).toBeGreaterThanOrEqual(2);
    expect(metrics.avgRentalYieldPct).toBeLessThanOrEqual(9.5);

    // Canonical 3 cities computed live
    expect(metrics.cityStats.map((c) => c.citySlug)).toEqual([
      "ho-chi-minh",
      "ha-noi",
      "da-nang",
    ]);
    for (const city of metrics.cityStats) {
      expect(city.totalListings).toBe(city.saleCount + city.rentCount);
      expect(city.totalListings).toBeGreaterThan(0);
      expect(city.avgSalePricePerM2).toBeGreaterThan(30);
      expect(city.medianSalePricePerM2).toBeGreaterThan(30);
      expect(city.avgRentPerMonth).toBeGreaterThan(5);
      expect(city.rentalYieldPct).toBeGreaterThanOrEqual(2);
      expect(city.rentalYieldPct).toBeLessThanOrEqual(9.5);
      expect(city.totalViews).toBeGreaterThan(0);
    }

    // Live district pulse covers all 3 cities with valid search deep-links
    expect(metrics.districtPulse.length).toBeGreaterThanOrEqual(6);
    const pulseCities = new Set(metrics.districtPulse.map((d) => d.citySlug));
    expect(pulseCities.has("ho-chi-minh")).toBe(true);
    expect(pulseCities.has("ha-noi")).toBe(true);
    expect(pulseCities.has("da-nang")).toBe(true);
    for (const item of metrics.districtPulse) {
      expect(item.activeCount).toBeGreaterThanOrEqual(1);
      expect(item.href).toBe(`/tim-kiem?city=${item.citySlug}&district=${item.districtSlug}`);
      expect(item.metricLabelVi.length).toBeGreaterThan(3);
      expect(item.metricLabelEn.length).toBeGreaterThan(3);
    }

    // Cached SSR snapshot returns the same structure cleanly
    const cached = await getCachedRealtimePlatformMetrics();
    expect(cached.totalActiveListings).toBe(metrics.totalActiveListings);
  });

  it("reflects live view increments, new leads, and new approved custom listings without double-counting", async () => {
    useTempDataDir();
    vi.stubEnv("SEED_DEMO_DATA", "1");

    const before = await computeRealtimePlatformMetrics();

    mutateStore((store) => {
      store.listingViews["1001"] = (store.listingViews["1001"] ?? 0) + 17;
      store.leads.unshift({
        id: "lead-live-rt-1",
        listingId: "1001",
        listingTitle: LISTINGS[0].title,
        listingSlug: LISTINGS[0].slug,
        agentId: LISTINGS[0].agent.id,
        name: "Khách Realtime",
        phone: "0909 777 888",
        viewingDate: "2026-12-15",
        aiScore: 92,
        aiSummary: "Quan tâm trực tiếp",
        status: "new",
        createdAt: new Date().toISOString(),
      });
      store.customListings.unshift({
        ...LISTINGS[0],
        id: "custom-rt-9001",
        slug: "custom-rt-9001-thu-duc",
        title: "Căn hộ mới đăng kiểm thử thời gian thực",
        views: 25,
        moderationStatus: "active",
        postedAt: new Date().toISOString(),
      });
    });

    const after = await computeRealtimePlatformMetrics();
    expect(after.totalActiveListings).toBe(before.totalActiveListings + 1);
    expect(after.saleCount).toBe(before.saleCount + 1);
    expect(after.totalLeads).toBe(before.totalLeads + 1);
    // Exact delta: +17 live view increments on #1001 + 25 baseline views on new listing (zero double-counting!)
    expect(after.totalViews).toBe(before.totalViews + 17 + 25);
  });

  it("handles Clean-Prod empty inventory (0 listings) with zero NaN/Infinity values", () => {
    const emptyStore = {
      ...readStore(),
      customListings: [],
      listingViews: {},
      leads: [],
      orders: [],
      users: [],
      projects: [],
    };
    const empty = computeRealtimePlatformMetricsFromData({
      listings: [],
      projects: [],
      store: emptyStore,
      now: new Date("2026-12-09T12:00:00.000Z"),
      demoSeedEnabled: false,
    });

    expect(empty.totalActiveListings).toBe(0);
    expect(empty.saleCount).toBe(0);
    expect(empty.rentCount).toBe(0);
    expect(empty.verifiedPct).toBe(0);
    expect(empty.avgSalePricePerM2).toBe(0);
    expect(empty.avgRentPerMonth).toBe(0);
    expect(empty.avgRentalYieldPct).toBe(0);
    expect(empty.districtPulse).toEqual([]);
    for (const c of empty.cityStats) {
      expect(Number.isFinite(c.avgSalePricePerM2)).toBe(true);
      expect(Number.isFinite(c.rentalYieldPct)).toBe(true);
      expect(c.totalListings).toBe(0);
      expect(c.avgSalePricePerM2).toBe(0);
    }
  });

  it("GET /api/metrics/realtime returns no-store live JSON and enforces 60/min per-IP rate limit", async () => {
    useTempDataDir();
    vi.stubEnv("TRUST_PROXY", "1");
    vi.stubEnv("SEED_DEMO_DATA", "1");

    const ipA = "203.0.113.71";
    const ipB = "203.0.113.72";

    const firstRes = await realtimeMetricsGet(
      new NextRequest("http://localhost:3000/api/metrics/realtime", {
        headers: { "x-forwarded-for": ipA },
      }),
    );
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(firstRes.headers.get("x-ratelimit-limit")).toBe("60");
    const firstBody = (await firstRes.json()) as { ok: boolean; metrics: RealtimePlatformMetrics };
    expect(firstBody.ok).toBe(true);
    expect(firstBody.metrics.totalActiveListings).toBe(LISTINGS.length);

    // Consume remaining 59 slots for ipA
    for (let i = 0; i < 59; i += 1) {
      const res = await realtimeMetricsGet(
        new NextRequest("http://localhost:3000/api/metrics/realtime", {
          headers: { "x-forwarded-for": ipA },
        }),
      );
      expect(res.status).toBe(200);
    }

    // 61st request from ipA is rate-limited (429)
    const blocked = await realtimeMetricsGet(
      new NextRequest("http://localhost:3000/api/metrics/realtime", {
        headers: { "x-forwarded-for": ipA },
      }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);

    // Distinct IP remains unaffected
    const otherIpRes = await realtimeMetricsGet(
      new NextRequest("http://localhost:3000/api/metrics/realtime", {
        headers: { "x-forwarded-for": ipB },
      }),
    );
    expect(otherIpRes.status).toBe(200);
  });
});

describe("Live Market Overview, Dynamic Price History & Live-Blended AVM", () => {
  it("blends live listings, views, and leads in getLiveMarketOverview with dynamic trailing quarters", () => {
    const store = readStore();
    const refNow = new Date("2027-08-15T10:00:00.000Z"); // Q3/2027
    const overview = getLiveMarketOverview(LISTINGS, store, refNow);

    expect(overview.currentYear).toBe(2027);
    expect(overview.currentQuarter).toBe(3);
    expect(overview.currentQuarterLabel).toBe("Q3/2027");
    expect(overview.trailingQuarters.map((q) => q.shortLabel)).toEqual([
      "Q2/26",
      "Q3/26",
      "Q4/26",
      "Q1/27",
      "Q2/27",
      "Q3/27",
    ]);
    expect(overview.quarterRangeLabel).toBe("Q2/26 – Q3/27");
    expect(overview.cityMarkets).toHaveLength(3);
    expect(overview.districtTrends.length).toBeGreaterThanOrEqual(10);

    for (const city of overview.cityMarkets) {
      expect(city.activeCount).toBeGreaterThan(0);
      expect(city.liveAvgSalePricePerM2).not.toBeNull();
      expect(city.trend6Q).toHaveLength(6);
      expect(city.trend6Q[5]).toBe(city.blendedPricePerM2);
    }

    const thuDuc = overview.districtTrends.find((d) => d.districtSlug === "thu-duc")!;
    expect(thuDuc.activeCount).toBeGreaterThanOrEqual(2);
    expect(thuDuc.liveViews).toBeGreaterThan(0);
    expect(thuDuc.demandScore).toBeGreaterThanOrEqual(50);

    for (const driver of overview.macroDrivers) {
      expect(`${driver.tag} ${driver.title} ${driver.summary}`).not.toMatch(/2026[–-]2027/);
    }
    expect(overview.macroDrivers.some((d) => d.title.includes("2027"))).toBe(true);
  });

  it("rolls listing price history periods & AVM quarters forward automatically for future dates", () => {
    const futureDate = new Date("2028-05-10T08:00:00.000Z"); // Q2/2028
    const ph = buildListingPriceHistory(LISTINGS[0], futureDate);
    expect(ph.points.map((p) => p.period)).toEqual([
      "Q3/2027",
      "Q4/2027",
      "Q1/2028",
      "Q2/2028",
      "Hiện tại",
    ]);
    expect(ph.periodRangeLabel).toBe("Q3/2027 – Hiện tại");
    expect(ph.points[0].event).toContain("Q3/2027");

    const avmBase = estimatePropertyValue(
      {
        citySlug: "ho-chi-minh",
        districtSlug: "thu-duc",
        propertyType: "can-ho",
        area: 98,
        bedrooms: 2,
        legal: "so-hong",
        furnished: true,
        viewPremium: "river-sea",
      },
      { now: futureDate },
    );
    const avmLive = estimatePropertyValue(
      {
        citySlug: "ho-chi-minh",
        districtSlug: "thu-duc",
        propertyType: "can-ho",
        area: 98,
        bedrooms: 2,
        legal: "so-hong",
        furnished: true,
        viewPremium: "river-sea",
      },
      { liveListings: LISTINGS, now: futureDate },
    );

    expect(avmLive.modelPeriod).toBe("Q2/2028 · Dữ liệu thực tế 2028");
    expect(avmLive.trendRangeLabel).toBe("Q1/27 – Q2/28");
    expect(avmLive.liveCompsCount).toBeGreaterThan(0);
    expect(avmLive.confidenceScore).toBeGreaterThanOrEqual(avmBase.confidenceScore);
    expect(avmLive.estimateVnd).not.toBe(avmBase.estimateVnd);
  });
});
