import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import type { Map as MLMap } from "maplibre-gl";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  buildServiced3DGeoJSON,
  buildServiced3DSpecs,
  buildServicedShadowGeoJSON,
  computeServicedRoofHeight,
  flattenNonServicedBuildings,
  SERVICED_IDS,
  SERVICED_SHADOW_LAYER_ID,
  SERVICED_WEBGL_3D_LAYER_ID,
  syncServiced3DLayers,
} from "@/components/map/serviced-3d-layer";
import {
  dispatchPriceDropAlerts,
  dispatchSavedSearchAlerts,
  matchesSavedSearchHref,
} from "../alerts-engine";
import { buildAgentAiReply } from "../agent-ai";
import { decodeSession, encodeSession, type SessionUser } from "../auth";
import { buildSafeCsv, escapeCsvCell } from "../csv";
import { GUIDES } from "../data/guides";
import {
  ARCHETYPE_PANORAMAS,
  IMAGES,
  PANORAMA_ATLAS,
  PANORAMA_SCENES,
  PROJECT_MEDIA,
  UNIT_GALLERIES,
  UNIT_PANORAMAS,
  UNIT_VIDEO_TOURS,
  VIDEO_TOURS,
} from "../data/images";
import { LISTINGS } from "../data/listings";
import { CURRENT_QUARTER_LABEL, CURRENT_YEAR, getTrailingQuarters } from "../current-time";
import {
  ACTUAL_LATEST_INDEX,
  AREA_MARKET_STATS,
  CITY_PRICE_TRENDS,
  FORECAST_START_INDEX,
  getAreaMarketStat,
  MARKET_MACRO_DRIVERS,
  MARKET_MACRO_DRIVERS_2026_2027,
  QUARTERS,
  TRAILING_6_QUARTERS,
} from "../data/market";
import {
  buildServicedParcelPolygon,
  buildSolarShadowPolygon,
  getBuildableSetbackEnvelope,
  PARCEL_FOOTPRINTS,
  resolveParcelFootprint,
} from "../data/parcel-footprints";
import { PROJECTS } from "../data/projects";
import {
  getListingPropertySet,
  getProjectUnitSets,
  getPropertySetsByType,
  PROJECT_UNIT_SETS,
  PROPERTY_IMAGE_SETS,
  STANDALONE_PROPERTY_SETS,
} from "../data/property-sets";
import { generateArchitecturalBlueprint, generateFloorPlan } from "../floor-plan";
import { formatListingPrice, formatPrice, formatPricePerM2, formatShortPrice } from "../format";
import { createCirclePolygon, getNearbyPois, haversineKm, isInBounds, isInRadius } from "../geo";
import { formatUsdApprox, UI_COPY } from "../i18n";
import { buildIcsFilename, buildViewingIcs } from "../ics";
import {
  ImageUploadError,
  computeServerImageAHash,
  findDuplicateMedia,
  hammingDistanceHex,
  processAndSaveUploadedImage,
} from "../image-upload";
import { crossCheckTitleDeed, validateDepositRule } from "../legal-tools";
import {
  checkListingCompliance,
  evaluateAutoModeration,
  isSafeLocalMediaUrl,
  parseUploadedMediaFormData,
  suggestListingTitle,
} from "../listing-compliance";
import { calculateMortgage, evaluatePreApproval } from "../mortgage";
import { hasStructure, interpretQuery } from "../nl-search";
import { buildListingPriceHistory } from "../price-history";
import { generateProjectUnits, getPaymentPlans } from "../project-units";
import { applyFilters, computeValuationFromListings, sortListings } from "../queries";
import { createRateLimiter } from "../rate-limit";
import { parseSeoSlug } from "../seo-pages";
import { getStoragePaths, pushNotification, readStore, scoreLead, type StoreData } from "../store";
import { estimatePropertyValue } from "../valuation";
import {
  calculateNotaryFee,
  calculateTransferCosts,
  computeKuaNumber,
  evaluateFengShui,
  matchListingDirection,
  simulateInvestment5Y,
} from "../vietnam-tools";

describe("AI Natural Language Search Parser (nl-search.ts)", () => {
  it("parses sale apartment query with bedrooms, district, and max price in tỷ", () => {
    const res = interpretQuery("căn hộ 2PN Quận 7 dưới 9 tỷ");
    expect(res.transaction).toBe("ban");
    expect(res.propertyType).toBe("can-ho");
    expect(res.bedrooms).toBe(2);
    expect(res.city).toBe("ho-chi-minh");
    expect(res.district).toBe("quan-7");
    expect(res.maxPrice).toBe(9_000_000_000);
    expect(hasStructure(res)).toBe(true);
  });

  it("parses rental studio query and infers rental transaction from million-VND price", () => {
    const res = interpretQuery("studio Bình Thạnh dưới 10 triệu");
    expect(res.transaction).toBe("thue");
    expect(res.propertyType).toBe("can-ho");
    expect(res.bedrooms).toBe(1);
    expect(res.district).toBe("binh-thanh");
    expect(res.maxPrice).toBe(10_000_000);
  });

  it("does not confuse 'ban công' with 'bán' or 'thang máy' with 'tháng'", () => {
    const res = interpretQuery("nhà phố Cầu Giấy có thang máy và ban công");
    expect(res.transaction).toBeUndefined();
    expect(res.propertyType).toBe("nha-pho");
    expect(res.district).toBe("cau-giay");
    expect(res.keywords).toEqual(expect.arrayContaining(["thang may", "ban cong"]));
  });

  it("parses price ranges and district aliases like Thảo Điền -> Thủ Đức", () => {
    const res = interpretQuery("biệt thự Thảo Điền có hồ bơi 30-50 tỷ");
    expect(res.transaction).toBe("ban");
    expect(res.propertyType).toBe("biet-thu");
    expect(res.district).toBe("thu-duc");
    expect(res.minPrice).toBe(30_000_000_000);
    expect(res.maxPrice).toBe(50_000_000_000);
    expect(res.keywords).toContain("ho boi");
    expect(res.keywords).not.toContain("ho");
  });

  it("parses rental price ranges with unit on first bound and infers thue from minPrice < 300M", () => {
    const rangeRent = interpretQuery("từ 10 triệu đến 30 triệu");
    expect(rangeRent.transaction).toBe("thue");
    expect(rangeRent.minPrice).toBe(10_000_000);
    expect(rangeRent.maxPrice).toBe(30_000_000);

    const minOnlyRent = interpretQuery("căn hộ trên 20 triệu");
    expect(minOnlyRent.transaction).toBe("thue");
    expect(minOnlyRent.propertyType).toBe("can-ho");
    expect(minOnlyRent.minPrice).toBe(20_000_000);
    expect(minOnlyRent.maxPrice).toBeUndefined();

    const mixedUnitSale = interpretQuery("từ 800 triệu đến 2 tỷ");
    expect(mixedUnitSale.transaction).toBe("ban");
    expect(mixedUnitSale.minPrice).toBe(800_000_000);
    expect(mixedUnitSale.maxPrice).toBe(2_000_000_000);
  });

  it("filters rental minPrice cleanly and groups ban before thue when sorting mixed results by price", () => {
    const rentOnly = applyFilters(LISTINGS, { minPrice: 20_000_000 });
    expect(rentOnly.length).toBeGreaterThan(0);
    expect(rentOnly.every((l) => l.transaction === "thue" && l.price >= 20_000_000)).toBe(true);

    const ascAll = sortListings(LISTINGS, "gia-tang");
    const firstRentAsc = ascAll.findIndex((l) => l.transaction === "thue");
    expect(firstRentAsc).toBeGreaterThan(0);
    const salesAsc = ascAll.slice(0, firstRentAsc);
    const rentsAsc = ascAll.slice(firstRentAsc);
    expect(salesAsc.every((l) => l.transaction === "ban")).toBe(true);
    expect(rentsAsc.every((l) => l.transaction === "thue")).toBe(true);
    for (let i = 1; i < salesAsc.length; i++) {
      expect(salesAsc[i].price).toBeGreaterThanOrEqual(salesAsc[i - 1].price);
    }
    for (let i = 1; i < rentsAsc.length; i++) {
      expect(rentsAsc[i].price).toBeGreaterThanOrEqual(rentsAsc[i - 1].price);
    }

    const descAll = sortListings(LISTINGS, "gia-giam");
    const firstRentDesc = descAll.findIndex((l) => l.transaction === "thue");
    expect(descAll.slice(0, firstRentDesc).every((l) => l.transaction === "ban")).toBe(true);
    expect(descAll.slice(firstRentDesc).every((l) => l.transaction === "thue")).toBe(true);
  });

  it("computes AVM fallback valuation for unique city+type listings (#1004 Villa HCM, #3003 Land DN)", () => {
    for (const id of ["1004", "3003"]) {
      const target = LISTINGS.find((l) => l.id === id)!;
      const val = computeValuationFromListings(target, LISTINGS);
      expect(val, `Expected non-null AVM valuation for listing #${id}`).not.toBeNull();
      expect(val!.estimate).toBeGreaterThan(0);
      expect(val!.low).toBeLessThan(val!.estimate);
      expect(val!.high).toBeGreaterThan(val!.estimate);
      expect(val!.pricePerM2).toBeGreaterThan(0);
      expect(val!.comps).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("VND Price & Map Marker Formatting (format.ts)", () => {
  it("preserves trailing integer zeros in map markers and appends /th for rentals (60 tr/th, 10 tr/th, 9,5 tr/th)", () => {
    expect(formatShortPrice({ price: 60_000_000, transaction: "thue" })).toBe("60 tr/th");
    expect(formatShortPrice({ price: 10_000_000, transaction: "thue" })).toBe("10 tr/th");
    expect(formatShortPrice({ price: 9_500_000, transaction: "thue" })).toBe("9,5 tr/th");
    expect(formatShortPrice({ price: 12_500_000_000, transaction: "ban" })).toBe("12,5 tỷ");
  });

  it("formats listing prices and unit price/m² consistently", () => {
    expect(formatPrice(4_500_000_000)).toBe("4,5 tỷ");
    expect(formatPrice(12_410_000_000)).toBe("12,4 tỷ");
    expect(formatListingPrice({ price: 28_000_000, transaction: "thue" })).toBe("28 triệu/tháng");
    expect(formatPricePerM2({ price: 9_000_000_000, area: 100, transaction: "ban" })).toBe("90 triệu/m²");
    expect(formatPricePerM2({ price: 28_000_000, area: 85, transaction: "thue" })).toBeNull();
  });
});

describe("AI Lead Scoring (store.ts)", () => {
  it("boosts lead score for Vietnamese cash/fast-closing notes with diacritics", () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const hot = scoreLead({ viewingDate: tomorrow, phone: "0901234567", note: "Thanh toán nhanh không vay" });
    const standard = scoreLead({ viewingDate: "2027-06-01", phone: "0901234567" });
    expect(hot.aiScore).toBeGreaterThanOrEqual(95);
    expect(hot.aiScore).toBeGreaterThan(standard.aiScore);
    expect(hot.aiScore).toBeLessThanOrEqual(99);
  });
});

describe("HMAC Session Signing (auth.ts)", () => {
  const sampleUser: SessionUser = {
    id: "usr-test",
    name: "Nguyễn Văn An",
    phone: "0909 111 222",
    role: "agent",
    verified: true,
    passkeyEnabled: true,
  };

  it("round-trips a signed session token cleanly with iat, exp (+7d), and sid", () => {
    const before = Date.now();
    const token = encodeSession(sampleUser);
    const decoded = decodeSession(token);
    expect(decoded).toMatchObject(sampleUser);
    expect(typeof decoded?.iat).toBe("number");
    expect(typeof decoded?.exp).toBe("number");
    expect(decoded!.exp! - decoded!.iat!).toBe(7 * 24 * 60 * 60 * 1000);
    expect(decoded!.iat!).toBeGreaterThanOrEqual(before);
    expect(decoded?.sid).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("rejects expired session tokens", () => {
    const expiredToken = encodeSession({
      ...sampleUser,
      iat: Date.now() - 10_000,
      exp: Date.now() - 1_000,
    });
    expect(decodeSession(expiredToken)).toBeNull();
  });

  it("rejects tampered or malformed session tokens", () => {
    const token = encodeSession(sampleUser);
    const [payload, sig] = token.split(".");
    const tampered = `${payload}.${sig.slice(0, -1)}${sig.endsWith("a") ? "b" : "a"}`;
    expect(decodeSession(tampered)).toBeNull();
    expect(decodeSession("not-a-valid-token")).toBeNull();
    expect(decodeSession(undefined)).toBeNull();
  });
});

describe("Geospatial POI & Map Viewport Filtering (geo.ts)", () => {
  it("computes realistic Haversine distance between Ben Thanh and Landmark 81 (~3.5 km)", () => {
    const km = haversineKm(10.7716, 106.698, 10.795, 106.7215);
    expect(km).toBeGreaterThan(3);
    expect(km).toBeLessThan(4.2);
  });

  it("filters coordinates strictly inside map viewport bounds", () => {
    const bounds = { north: 10.81, south: 10.72, east: 106.75, west: 106.69 };
    expect(isInBounds({ lat: 10.7745, lng: 106.7175 }, bounds)).toBe(true);
    expect(isInBounds({ lat: 21.03, lng: 105.82 }, bounds)).toBe(false);
  });

  it("returns sorted nearby POIs for Phu My Hung (FV Hospital & Crescent Mall closest)", () => {
    const pois = getNearbyPois(10.7295, 106.721, "ho-chi-minh", 3);
    expect(pois).toHaveLength(3);
    expect(pois[0].distanceKm).toBeLessThanOrEqual(pois[1].distanceKm);
    expect(pois.some((p) => p.name.includes("FV") || p.name.includes("Crescent Mall"))).toBe(true);
  });
});

describe("Vietnam Real Estate Legal Tools (legal-tools.ts)", () => {
  it("enforces the 5% deposit cap for off-plan housing (Law on Real Estate Business 2023)", () => {
    const illegal = validateDepositRule({ price: 5_000_000_000, deposit: 500_000_000, isOffPlan: true });
    expect(illegal.valid).toBe(false);
    expect(illegal.level).toBe("violation");
    expect(illegal.ratioPercent).toBe(10);

    const legal = validateDepositRule({ price: 5_000_000_000, deposit: 250_000_000, isOffPlan: true });
    expect(legal.valid).toBe(true);
    expect(legal.level).toBe("ok");
  });

  it("warns on unusually high deposit (>20%) for existing title-deed properties", () => {
    const high = validateDepositRule({ price: 4_000_000_000, deposit: 1_000_000_000, isOffPlan: false });
    expect(high.valid).toBe(true);
    expect(high.level).toBe("warning");
  });

  it("cross-checks OCR title deed fields against listing specs", () => {
    const sample = LISTINGS[0];
    const clean = crossCheckTitleDeed(
      {
        serialNo: "DI 821001",
        parcelNo: "120",
        mapSheet: "18",
        areaM2: sample.area,
        ownership: "Sử dụng riêng lâu dài",
        addressText: `${sample.address}, ${sample.ward}, ${sample.city}`,
        mortgaged: false,
      },
      sample,
    );
    expect(clean.passed).toBe(true);

    const flagged = crossCheckTitleDeed(
      {
        serialNo: "DI 821001",
        parcelNo: "120",
        mapSheet: "18",
        areaM2: sample.area - 6,
        ownership: "Sử dụng riêng",
        addressText: `${sample.address}, ${sample.ward}, ${sample.city}`,
        mortgaged: true,
      },
      sample,
    );
    expect(flagged.passed).toBe(false);
    expect(flagged.checks.filter((c) => c.status === "warn").length).toBeGreaterThanOrEqual(2);
  });
});

describe("24/7 AI Agent Auto-Responder (agent-ai.ts)", () => {
  it("grounds replies in actual listing legal status, price, and agent phone", () => {
    const sample = LISTINGS[0];
    const legalReply = buildAgentAiReply("Căn này có sổ hồng công chứng được không?", sample);
    expect(legalReply).toContain("Sổ hồng");

    const scheduleReply = buildAgentAiReply("Cuối tuần này xem nhà được không?", sample);
    expect(scheduleReply).toContain(sample.agent.phone);
  });
});

describe("Standalone AI Property Valuation AVM (valuation.ts)", () => {
  it("applies view, furnished, and legal status factors accurately", () => {
    const base = estimatePropertyValue({
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      propertyType: "can-ho",
      area: 100,
      bedrooms: 2,
      legal: "so-hong",
      furnished: false,
      viewPremium: "none",
    });
    const premium = estimatePropertyValue({
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      propertyType: "can-ho",
      area: 100,
      bedrooms: 2,
      legal: "so-hong",
      furnished: true,
      viewPremium: "river-sea",
    });
    const hdmb = estimatePropertyValue({
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      propertyType: "can-ho",
      area: 100,
      bedrooms: 2,
      legal: "hdmb",
      furnished: false,
      viewPremium: "none",
    });

    expect(premium.estimateVnd).toBeGreaterThan(base.estimateVnd);
    expect(hdmb.estimateVnd).toBeLessThan(base.estimateVnd);
    expect(base.lowVnd).toBeLessThan(base.estimateVnd);
    expect(base.highVnd).toBeGreaterThan(base.estimateVnd);
    expect(base.estimatedMonthlyRentVnd).toBeGreaterThan(20_000_000);
  });
});

describe("Bank Mortgage & DTI Pre-Approval (mortgage.ts)", () => {
  it("computes lower total interest for reducing balance than annuity", () => {
    const annuity = calculateMortgage({
      price: 10_000_000_000,
      loanPercent: 70,
      years: 20,
      annualRate: 8.0,
      method: "annuity",
    });
    const reducing = calculateMortgage({
      price: 10_000_000_000,
      loanPercent: 70,
      years: 20,
      annualRate: 8.0,
      method: "reducing",
    });

    expect(annuity.loanAmount).toBe(7_000_000_000);
    expect(annuity.firstMonthPayment).toBeCloseTo(annuity.lastMonthPayment, 1);
    expect(reducing.firstMonthPayment).toBeGreaterThan(annuity.firstMonthPayment);
    expect(reducing.lastMonthPayment).toBeLessThan(annuity.lastMonthPayment);
    expect(reducing.totalInterest).toBeLessThan(annuity.totalInterest);
  });

  it("evaluates DTI pre-approval thresholds accurately (<=50%, 50-65%, >65%)", () => {
    expect(evaluatePreApproval(40_000_000, 100_000_000)).toMatchObject({ approved: true, level: "good", dtiPercent: 40 });
    expect(evaluatePreApproval(60_000_000, 100_000_000)).toMatchObject({ approved: false, level: "tight", dtiPercent: 60 });
    expect(evaluatePreApproval(80_000_000, 100_000_000)).toMatchObject({ approved: false, level: "high", dtiPercent: 80 });
  });
});

describe("USD Currency Approximation (i18n.ts)", () => {
  it("formats VND prices into clean USD equivalents for international buyers", () => {
    expect(formatUsdApprox(12_500_000_000)).toBe("~$490K");
    expect(formatUsdApprox(30_000_000_000)).toBe("~$1.18M");
  });
});

describe("Programmatic SEO Landing Parser (seo-pages.ts)", () => {
  it("parses district + property type and city-wide Vietnamese SEO slugs", () => {
    const q7 = parseSeoSlug("ban-can-ho-quan-7");
    expect(q7).not.toBeNull();
    expect(q7?.filters).toEqual({
      transaction: "ban",
      propertyType: "can-ho",
      city: "ho-chi-minh",
      district: "quan-7",
    });
    expect(q7?.faqs.length).toBeGreaterThanOrEqual(3);

    const hn = parseSeoSlug("thue-nha-dat-ha-noi");
    expect(hn?.filters).toEqual({
      transaction: "thue",
      propertyType: undefined,
      city: "ha-noi",
      district: undefined,
    });

    const choThueQ1 = parseSeoSlug("cho-thue-can-ho-quan-1");
    expect(choThueQ1).not.toBeNull();
    expect(choThueQ1?.slug).toBe("thue-can-ho-quan-1");
    expect(choThueQ1?.filters).toEqual({
      transaction: "thue",
      propertyType: "can-ho",
      city: "ho-chi-minh",
      district: "quan-1",
    });
    expect(choThueQ1?.h1).toContain(String(CURRENT_YEAR));
    expect(choThueQ1?.description).not.toMatch(/2026[–-]2027|dự báo 2027/);
    expect(choThueQ1?.faqs.map((f) => `${f.q} ${f.a}`).join(" ")).not.toContain("đặt cọc mua");
    expect(choThueQ1?.faqs.map((f) => `${f.q} ${f.a}`).join(" ")).toContain("hợp đồng");

    const choThueVpQ3 = parseSeoSlug("cho-thue-van-phong-quan-3");
    expect(choThueVpQ3).not.toBeNull();
    expect(choThueVpQ3?.filters).toEqual({
      transaction: "thue",
      propertyType: "van-phong",
      city: "ho-chi-minh",
      district: "quan-3",
    });
    expect(choThueVpQ3?.description).not.toContain("185 triệu/m²");

    expect(parseSeoSlug("invalid-seo-slug")).toBeNull();
  });

  it("provides dedicated stats for all districts and city-average fallback instead of Quận 1 peak", () => {
    for (const slug of ["quan-3", "phu-nhuan", "go-vap", "ba-dinh", "hoan-kiem"]) {
      const stat = AREA_MARKET_STATS.find((a) => a.districtSlug === slug);
      expect(stat, `Missing AREA_MARKET_STATS entry for ${slug}`).toBeDefined();
    }
    const q3 = getAreaMarketStat("quan-3", "ho-chi-minh");
    expect(q3?.districtSlug).toBe("quan-3");
    expect(q3?.avgPerM2).toBeLessThan(185);

    const hcmAvg = getAreaMarketStat("", "ho-chi-minh");
    expect(hcmAvg?.district).toBe("TP. Hồ Chí Minh");
    expect(hcmAvg?.avgPerM2).toBeLessThan(185);
    expect(hcmAvg?.avgPerM2).toBeGreaterThan(80);
  });
});

describe("Interactive 2D Floor Plan Generator (floor-plan.ts)", () => {
  it("allocates room areas that sum accurately to total listing area", () => {
    for (const cfg of [
      { area: 55, bedrooms: 1, bathrooms: 1 },
      { area: 98, bedrooms: 2, bathrooms: 2 },
      { area: 145, bedrooms: 3, bathrooms: 2 },
    ]) {
      const rooms = generateFloorPlan(cfg);
      const sum = rooms.reduce((acc, r) => acc + r.areaM2, 0);
      expect(Math.abs(sum - cfg.area)).toBeLessThanOrEqual(0.2);
      expect(rooms.every((r) => r.widthM > 0 && r.lengthM > 0)).toBe(true);
    }
  });
});

describe("Listing Compliance & AI Title Suggestions (listing-compliance.ts)", () => {
  it("flags phone stuffing, ALL-CAPS titles, and prohibited profit claims", () => {
    const flagged = checkListingCompliance({
      title: "BÁN GẤP CĂN HỘ CAM KẾT LỢI NHUẬN 100%",
      description: "Liên hệ 0909123456 ngay để chốt lời chắc chắn tăng giá",
      priceVnd: 18_000_000_000,
      area: 80,
      transaction: "ban",
      propertyType: "can-ho",
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      photoCount: 0,
    });
    expect(flagged.warnings.length).toBeGreaterThanOrEqual(3);
    expect(flagged.priceVerdict?.level).toBe("high");
  });

  it("rewards clean listings with realistic pricing and suggests SEO titles", () => {
    const clean = checkListingCompliance({
      title: "Bán căn hộ 2PN 95m² tại Thủ Đức, view sông Sài Gòn thoáng mát",
      description:
        "Căn góc tầng cao ban công hướng Đông Nam, nội thất hoàn thiện hiện đại, pháp lý sổ hồng lâu dài sẵn sàng công chứng trong ngày.",
      priceVnd: 10_600_000_000,
      area: 95,
      transaction: "ban",
      propertyType: "can-ho",
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      photoCount: 5,
    });
    expect(clean.warnings).toHaveLength(0);
    expect(clean.score).toBeGreaterThanOrEqual(90);
    expect(clean.priceVerdict?.level).toBe("ok");

    const title = suggestListingTitle({
      transaction: "ban",
      propertyType: "can-ho",
      bedrooms: 2,
      area: 88,
      districtName: "Quận 7",
      amenities: ["View sông"],
    });
    expect(title).toContain("Quận 7");
    expect(title).toContain("88m²");
  });
});

describe("API Rate Limiter (rate-limit.ts)", () => {
  it("enforces request cap per window and resets after window expires", () => {
    const check = createRateLimiter(2, 10_000);
    expect(check("1.2.3.4:/api/mcp", 1000)).toMatchObject({ allowed: true, remaining: 1 });
    expect(check("1.2.3.4:/api/mcp", 2000)).toMatchObject({ allowed: true, remaining: 0 });
    expect(check("1.2.3.4:/api/mcp", 3000)).toMatchObject({ allowed: false, remaining: 0 });
    // After 10s window passes, bucket resets
    expect(check("1.2.3.4:/api/mcp", 11_001)).toMatchObject({ allowed: true, remaining: 1 });
  });
});

describe("Vietnam Real Estate Transfer Taxes, 5Y ROI & Bát Trạch Feng Shui (vietnam-tools.ts)", () => {
  it("calculates progressive notary fees (TT 257/2016) and registration fee 500M cap", () => {
    expect(calculateNotaryFee(10_000_000_000)).toBe(5_200_000);

    const standard = calculateTransferCosts({
      price: 10_000_000_000,
      propertyType: "can-ho",
    });
    expect(standard.registrationFee).toBe(50_000_000);
    expect(standard.personalIncomeTax).toBe(200_000_000);
    expect(standard.notaryFee).toBe(5_200_000);
    expect(standard.maintenanceFund).toBe(0);

    // Biệt thự 135 tỷ -> lệ phí trước bạ chạm trần 500 triệu
    const villa = calculateTransferCosts({
      price: 135_000_000_000,
      propertyType: "biet-thu",
      isOnlyProperty: true,
    });
    expect(villa.registrationFee).toBe(500_000_000);
    expect(villa.personalIncomeTax).toBe(0);

    // Chung cư mới bàn giao từ CĐT -> quỹ bảo trì 2%, không mất thuế TNCN chuyển nhượng
    const primaryApt = calculateTransferCosts({
      price: 8_000_000_000,
      propertyType: "can-ho",
      isNewFromDeveloper: true,
    });
    expect(primaryApt.maintenanceFund).toBe(160_000_000);
    expect(primaryApt.personalIncomeTax).toBe(0);
  });

  it("simulates 5-year investment cashflow, equity buildup, and ROI accurately", () => {
    const sim = simulateInvestment5Y({
      purchasePrice: 10_000_000_000,
      equityPercent: 40,
      loanRatePercent: 8.5,
      loanYears: 20,
      monthlyRent: 35_000_000,
      occupancyPercent: 90,
      operatingExpensePercent: 12,
      annualAppreciationPercent: 8,
    });
    expect(sim.years).toHaveLength(5);
    expect(sim.loanAmount).toBe(6_000_000_000);
    expect(sim.grossYieldPercent).toBe(4.2);
    expect(sim.year5PropertyValue).toBeGreaterThan(14_000_000_000);
    expect(sim.years[4].remainingDebt).toBeLessThan(sim.loanAmount);
    expect(sim.years[4].netEquity).toBeGreaterThan(sim.years[0].netEquity);
  });

  it("computes Bát Trạch Kua numbers accurately across <2000, >=2000, and Kua-5 rules", () => {
    // 1990: Nam Khảm (1, Đông Tứ Mệnh), Nữ Quái 5 -> Cấn (8, Tây Tứ Mệnh)
    expect(computeKuaNumber(1990, "nam")).toBe(1);
    expect(computeKuaNumber(1990, "nu")).toBe(8);
    // 1986: Nam Quái 5 -> Khôn (2), Nữ Khảm (1)
    expect(computeKuaNumber(1986, "nam")).toBe(2);
    expect(computeKuaNumber(1986, "nu")).toBe(1);
    // 2000: Nam Ly (9), Nữ Càn (6)
    expect(computeKuaNumber(2000, "nam")).toBe(9);
    expect(computeKuaNumber(2000, "nu")).toBe(6);
    // 2004: Nam Quái 5 -> Khôn (2), Nữ Khảm (1)
    expect(computeKuaNumber(2004, "nam")).toBe(2);
    expect(computeKuaNumber(2004, "nu")).toBe(1);
  });

  it("maps 4 auspicious and 4 inauspicious directions and evaluates listing directions", () => {
    const profile = evaluateFengShui(1990, "nam"); // Khảm - Đông Tứ Mệnh
    expect(profile.trigram).toBe("Khảm");
    expect(profile.group).toBe("Đông Tứ Mệnh");
    expect(profile.goodDirections).toHaveLength(4);
    expect(profile.badDirections).toHaveLength(4);

    const sinhKhi = matchListingDirection(profile, "Đông Nam");
    expect(sinhKhi).toMatchObject({ star: "Sinh Khí", auspicious: true, score: 100 });

    const tuyetMenh = matchListingDirection(profile, "Tây Nam");
    expect(tuyetMenh).toMatchObject({ star: "Tuyệt Mệnh", auspicious: false });
  });

  it("builds closed GeoJSON radius circles and filters listings inside commute radius", () => {
    const center = { lat: 10.7716, lng: 106.698 }; // Ga Metro Bến Thành
    const circle = createCirclePolygon(center.lat, center.lng, 5, 36);
    expect(circle.geometry.type).toBe("Polygon");
    const ring = circle.geometry.coordinates[0];
    expect(ring).toHaveLength(37);
    expect(ring[0]).toEqual(ring[ring.length - 1]);

    // Thủ Thiêm (~2.5km) nằm trong 5km; Phú Mỹ Hưng (~6.5km) nằm ngoài 5km
    expect(isInRadius({ lat: 10.7815, lng: 106.7105 }, { ...center, radiusKm: 5 })).toBe(true);
    expect(isInRadius({ lat: 10.7254, lng: 106.729 }, { ...center, radiusKm: 5 })).toBe(false);
  });
});

describe("Project Unit Matrix, Listing Price History & Safe CSV Export", () => {
  it("generates architecture-synced deterministic inventory across flagship & custom towers and 6% fast-payment discount", () => {
    // 1. The Metropole Thủ Thiêm: 3 towers (Tháp A 28T, Tháp B 24T, Tháp C 21T) × 6 floors × 6 units = 108 units
    const metropole = generateProjectUnits(PROJECTS[0]);
    expect(metropole.towers).toEqual([
      "Tháp A (Signature)",
      "Tháp B (Parkview)",
      "Tháp C (Opera)",
    ]);
    expect(metropole.floors).toHaveLength(6);
    expect(metropole.units).toHaveLength(108);
    expect(metropole.floorsByTower["Tháp A (Signature)"]?.[0]).toBe(28);
    expect(metropole.floorsByTower["Tháp B (Parkview)"]?.[0]).toBe(24);
    expect(metropole.floorsByTower["Tháp C (Opera)"]?.[0]).toBe(21);

    for (const towerName of metropole.towers) {
      const towerFloors = metropole.floorsByTower[towerName];
      expect(towerFloors).toHaveLength(6);
      const maxFloor = towerFloors[0];
      const towerUnits = metropole.units.filter((u) => u.tower === towerName);
      expect(towerUnits).toHaveLength(36);
      expect(towerUnits.every((u) => u.floor >= 1 && u.floor <= maxFloor)).toBe(true);

      // Đủ 4 loại căn (1PN, 2PN, 3PN, Sky Penthouse) và tầng đỉnh có Sky Penthouse
      for (const code of ["1pn", "2pn", "3pn", "penthouse"] as const) {
        expect(towerUnits.some((u) => u.unitTypeCode === code && u.status === "available")).toBe(true);
      }
      expect(
        towerUnits.some(
          (u) => u.floor === maxFloor && u.unitTypeCode === "penthouse" && u.unitTypeLabel === "Sky Penthouse",
        ),
      ).toBe(true);
    }

    // 2. Sun Cosmo Residence Đà Nẵng: 2 towers (Panoma 1 33T, Panoma 2 27T) × 6 floors × 6 units = 72 units
    const sunCosmoProj = PROJECTS.find((p) => p.slug === "sun-cosmo-residence-da-nang")!;
    const sunCosmo = generateProjectUnits(sunCosmoProj);
    expect(sunCosmo.towers).toHaveLength(2);
    expect(sunCosmo.units).toHaveLength(72);
    expect(sunCosmo.floorsByTower[sunCosmo.towers[0]]?.[0]).toBe(33);
    expect(sunCosmo.floorsByTower[sunCosmo.towers[1]]?.[0]).toBe(27);

    // 3. Admin-created project with customTowers (including low-rise 5-floor block)
    const custom = generateProjectUnits({
      slug: "custom-admin-project",
      name: "Custom Admin Residence",
      status: "sap-mo-ban",
      priceFromPerM2: 95_000_000,
      customTowers: [
        { name: "Block Alpha", floors: 12 },
        { name: "Block Beta", floors: 5 },
      ],
    });
    expect(custom.towers).toEqual(["Block Alpha", "Block Beta"]);
    expect(custom.floorsByTower["Block Alpha"]).toHaveLength(6);
    expect(custom.floorsByTower["Block Alpha"]?.[0]).toBe(12);
    expect(custom.floorsByTower["Block Beta"]).toEqual([5, 4, 3, 2, 1]);
    expect(custom.units).toHaveLength((6 + 5) * 6);

    // 4. Backwards-compatible minimal input
    const minimal = generateProjectUnits({
      slug: "the-metropole-thu-thiem",
      priceFromPerM2: 128_000_000,
      status: "da-ban-giao",
    });
    expect(minimal.towers).toHaveLength(3);
    expect(minimal.units).toHaveLength(108);

    // 5. 6% fast-payment discount
    const plans = getPaymentPlans(10_000_000_000);
    const std = plans.find((p) => p.id === "standard")!;
    const fast = plans.find((p) => p.id === "fast6")!;
    expect(fast.finalPriceVnd).toBe(9_400_000_000);
    expect(fast.finalPriceVnd).toBeLessThan(std.finalPriceVnd);
  });

  it("builds 5-point listing price history anchored at current asking price", () => {
    const history = buildListingPriceHistory(LISTINGS[0]);
    expect(history.points).toHaveLength(5);
    expect(history.points[4].priceVnd).toBe(LISTINGS[0].price);
    expect(history.points[4].period).toBe("Hiện tại");
  });

  it("exports UTF-8 BOM CSV and neutralizes Excel formula injection payloads", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell('Căn hộ "VIP", Quận 7')).toBe('"Căn hộ ""VIP"", Quận 7"');

    const csv = buildSafeCsv(["Tên", "Ghi chú"], [["Nguyễn An", "+SUM(A1:A5)"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'+SUM(A1:A5)");
  });
});

describe("AI Auto-Moderation, Banned Keywords & Safe Media Parsing (listing-compliance.ts)", () => {
  const highQualityInput = {
    title: "Bán căn hộ 2PN 95m² tại Thủ Đức, view sông Sài Gòn thoáng mát",
    description:
      "Căn góc tầng cao ban công hướng Đông Nam, nội thất hoàn thiện hiện đại, pháp lý sổ hồng lâu dài sẵn sàng công chứng trong ngày.",
    priceVnd: 10_600_000_000,
    area: 95,
    transaction: "ban" as const,
    propertyType: "can-ho" as const,
    citySlug: "ho-chi-minh",
    districtSlug: "thu-duc",
    photoCount: 4,
  };

  it("auto-approves clean listings above threshold, queues banned keywords or low scores, and preserves drafts", () => {
    const settings = {
      bannedKeywords: ["cam kết lợi nhuận", "bao lỗ"],
      autoApproveMinScore: 90,
    };

    const draft = evaluateAutoModeration(highQualityInput, settings, true);
    expect(draft).toMatchObject({ moderationStatus: "draft", verified: false });

    const autoApproved = evaluateAutoModeration(highQualityInput, settings, false);
    expect(autoApproved).toMatchObject({ moderationStatus: "active", verified: true, matchedBannedKeywords: [] });
    expect(autoApproved.complianceScore).toBeGreaterThanOrEqual(90);

    // Diacritic-insensitive banned keyword match forces pending even on high-score listing
    const banned = evaluateAutoModeration(
      { ...highQualityInput, description: `${highQualityInput.description} Chủ đầu tư BAO LỖ 3 năm đầu.` },
      settings,
      false,
    );
    expect(banned.moderationStatus).toBe("pending");
    expect(banned.verified).toBe(false);
    expect(banned.matchedBannedKeywords).toContain("bao lỗ");
    expect(banned.reason).toContain("bao lỗ");

    // Clean listing below strict threshold stays pending
    const strictPending = evaluateAutoModeration(
      { ...highQualityInput, photoCount: 0, description: "Căn hộ 2PN tầng trung sạch đẹp." },
      settings,
      false,
    );
    expect(strictPending.moderationStatus).toBe("pending");
    expect(strictPending.verified).toBe(false);
  });

  it("sanitizes uploadedUrls & uploadedHashes against path traversal and external URLs", () => {
    expect(isSafeLocalMediaUrl("/api/media/1700-abcd1234.webp")).toBe(true);
    expect(isSafeLocalMediaUrl("/uploads/1700-abcd1234.webp")).toBe(true);
    expect(isSafeLocalMediaUrl("/images/listings/apt-living.jpg")).toBe(true);
    expect(isSafeLocalMediaUrl("https://evil.com/shell.webp")).toBe(false);
    expect(isSafeLocalMediaUrl("/api/media/../.data/store.json")).toBe(false);
    expect(isSafeLocalMediaUrl("/uploads/../.data/store.json")).toBe(false);
    expect(isSafeLocalMediaUrl("/uploads\\bad.webp")).toBe(false);

    const prevS3Public = process.env.S3_PUBLIC_URL;
    try {
      process.env.S3_PUBLIC_URL = "https://cdn.ancu.vn/media";
      expect(isSafeLocalMediaUrl("https://cdn.ancu.vn/media/uploads/ok.webp")).toBe(true);
      expect(isSafeLocalMediaUrl("https://cdn.ancu.vn/other/ok.webp")).toBe(false);
      expect(isSafeLocalMediaUrl("https://evil.com/media/uploads/ok.webp")).toBe(false);
    } finally {
      if (prevS3Public === undefined) delete process.env.S3_PUBLIC_URL;
      else process.env.S3_PUBLIC_URL = prevS3Public;
    }

    const fd = new FormData();
    fd.set(
      "uploadedUrls",
      JSON.stringify(["/api/media/ok.webp", "/uploads/legacy.webp", "https://evil.com/a.jpg", "/uploads/../x.webp"]),
    );
    fd.set(
      "uploadedHashes",
      JSON.stringify([
        { url: "/api/media/ok.webp", pHash: "AABBCCDDEEFF0011" },
        { url: "https://evil.com/a.jpg", pHash: "1111111111111111" },
      ]),
    );
    const parsed = parseUploadedMediaFormData(fd);
    expect(parsed.urls).toEqual(["/api/media/ok.webp", "/uploads/legacy.webp"]);
    expect(parsed.hashes).toEqual([{ url: "/api/media/ok.webp", pHash: "aabbccddeeff0011" }]);
  });
});

describe("Notification Preferences Enforcement (store.ts pushNotification)", () => {
  it("skips notifications disabled in userSyncedData.notificationPrefs while delivering enabled & broadcast alerts", () => {
    const store: StoreData = {
      ...readStore(),
      notifications: [],
      userSyncedData: {
        "ag-minh": {
          favorites: [],
          priceWatches: [],
          savedSearches: [],
          notificationPrefs: {
            lead: false,
            moderation: true,
            price: false,
            system: false,
          },
        },
      },
    };

    expect(
      pushNotification(store, {
        userId: "ag-minh",
        kind: "lead",
        title: "Lead bị tắt",
        body: "Không gửi",
      }),
    ).toBeNull();
    expect(
      pushNotification(store, {
        userId: "ag-minh",
        kind: "price",
        title: "Giá bị tắt",
        body: "Không gửi",
      }),
    ).toBeNull();
    expect(
      pushNotification(store, {
        userId: "ag-minh",
        kind: "system",
        title: "System bị tắt",
        body: "Không gửi",
      }),
    ).toBeNull();
    expect(store.notifications).toHaveLength(0);

    // Enabled kind ("moderation") and global broadcast ("all") ARE delivered
    const modNotif = pushNotification(store, {
      userId: "ag-minh",
      kind: "moderation",
      title: "Tin được duyệt",
      body: "Hiển thị công khai",
    });
    expect(modNotif).not.toBeNull();

    const broadcast = pushNotification(store, {
      userId: "all",
      kind: "system",
      title: "Thông báo toàn sàn",
      body: "Bảo trì định kỳ",
    });
    expect(broadcast).not.toBeNull();
    expect(store.notifications).toHaveLength(2);
  });
});

describe("Server Image Upload Optimization, 64-bit aHash & Duplicate Detection (image-upload.ts)", () => {
  async function createSplitPatternPng(direction: "vertical" | "horizontal", size = 64): Promise<Buffer> {
    const raw = Buffer.alloc(size * size * 3);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const bright = direction === "vertical" ? x >= size / 2 : y >= size / 2;
        const val = bright ? 240 : 20;
        const idx = (y * size + x) * 3;
        raw[idx] = val;
        raw[idx + 1] = val;
        raw[idx + 2] = val;
      }
    }
    return sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
  }

  it("computes stable 16-char hex aHash across resizing and distinguishes distinct visual patterns", async () => {
    const imgSmall = await createSplitPatternPng("vertical", 64);
    const imgLarge = await createSplitPatternPng("vertical", 320);
    const imgDifferent = await createSplitPatternPng("horizontal", 64);

    const hashSmall = await computeServerImageAHash(imgSmall);
    const hashLarge = await computeServerImageAHash(imgLarge);
    const hashDifferent = await computeServerImageAHash(imgDifferent);

    expect(hashSmall).toMatch(/^[0-9a-f]{16}$/);
    expect(hammingDistanceHex(hashSmall, hashLarge)).toBeLessThanOrEqual(2);
    expect(hammingDistanceHex(hashSmall, hashDifferent)).toBeGreaterThanOrEqual(20);
    expect(hammingDistanceHex("invalid", hashSmall)).toBe(64);
  });

  it("validates MIME & 8MB limit, writes optimized WebP via Unicode-safe Buffer IO, and detects duplicates", async () => {
    const pngBuf = await createSplitPatternPng("vertical", 200);
    await expect(processAndSaveUploadedImage(pngBuf, "image/svg+xml")).rejects.toBeInstanceOf(ImageUploadError);
    await expect(processAndSaveUploadedImage(Buffer.alloc(0), "image/png")).rejects.toBeInstanceOf(ImageUploadError);
    await expect(
      processAndSaveUploadedImage(Buffer.alloc(8 * 1024 * 1024 + 16), "image/png"),
    ).rejects.toBeInstanceOf(ImageUploadError);

    let diskPath: string | undefined;
    try {
      const saved = await processAndSaveUploadedImage(pngBuf, "image/png");
      expect(saved.url).toMatch(/^\/api\/media\/\d+-[0-9a-f]{8}\.webp$/);
      expect(saved.pHash).toMatch(/^[0-9a-f]{16}$/);
      expect(saved.width).toBe(200);
      expect(saved.height).toBe(200);

      const filename = saved.url.replace(/^\/api\/media\//, "");
      diskPath = join(getStoragePaths().uploadDir, filename);
      expect(existsSync(diskPath)).toBe(true);

      const mediaHashes: StoreData["mediaHashes"] = {
        [saved.pHash]: { listingId: "4100", url: saved.url, createdAt: "2026-12-06T00:00:00.000Z" },
      };
      expect(findDuplicateMedia(saved.pHash, mediaHashes)).toMatchObject({
        listingId: "4100",
        distance: 0,
      });
      // Excluding same listing ignores self-match during listing edit
      expect(findDuplicateMedia(saved.pHash, mediaHashes, "4100")).toBeNull();
    } finally {
      if (diskPath && existsSync(diskPath)) unlinkSync(diskPath);
    }
  });
});

describe("P3.2 — Automated Saved-Search & Price-Drop Alerts Engine (alerts-engine.ts)", () => {
  it("matchesSavedSearchHref evaluates NL queries and explicit filter params accurately", () => {
    const q7Condo = LISTINGS.find(
      (l) => l.transaction === "ban" && l.propertyType === "can-ho" && l.districtSlug === "quan-7",
    )!;
    const thuDucVilla = LISTINGS.find(
      (l) => l.propertyType === "biet-thu" && l.districtSlug === "thu-duc",
    )!;

    expect(q7Condo).toBeDefined();
    expect(thuDucVilla).toBeDefined();

    // Natural-language saved search
    expect(
      matchesSavedSearchHref(
        q7Condo,
        "/tim-kiem?q=c%C4%83n+h%E1%BB%99+2PN+Qu%E1%BA%ADn+7+d%C6%B0%E1%BB%9Bi+9+t%E1%BB%B7",
      ),
    ).toBe(true);
    expect(
      matchesSavedSearchHref(
        thuDucVilla,
        "/tim-kiem?q=c%C4%83n+h%E1%BB%99+2PN+Qu%E1%BA%ADn+7+d%C6%B0%E1%BB%9Bi+9+t%E1%BB%B7",
      ),
    ).toBe(false);

    // Explicit filter parameters + price range + bedrooms
    expect(
      matchesSavedSearchHref(
        q7Condo,
        `/tim-kiem?transaction=ban&propertyType=can-ho&district=quan-7&price=5000000000-10000000000&bedrooms=${q7Condo.bedrooms}`,
      ),
    ).toBe(true);
    expect(
      matchesSavedSearchHref(
        q7Condo,
        "/tim-kiem?transaction=thue&district=quan-7",
      ),
    ).toBe(false);
    expect(
      matchesSavedSearchHref(
        q7Condo,
        "/tim-kiem?transaction=ban&district=quan-7&bedrooms=5",
      ),
    ).toBe(false);
    expect(matchesSavedSearchHref(q7Condo, "   ")).toBe(false);
  });

  it("dispatchSavedSearchAlerts deduplicates notifications, skips alert=false & disabled prefs", () => {
    const q7Condo = LISTINGS.find(
      (l) => l.transaction === "ban" && l.propertyType === "can-ho" && l.districtSlug === "quan-7",
    )!;
    const store: StoreData = {
      ...readStore(),
      notifications: [],
      users: [
        {
          id: "u-match",
          name: "Khách Khớp Lọc",
          phone: "0901 111 222",
          email: "match@ancu.vn",
          role: "user",
          kycStatus: "none",
          locked: false,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      userSyncedData: {
        "u-match": {
          favorites: [],
          priceWatches: [],
          savedSearches: [
            {
              id: "ss-1",
              label: "Căn hộ Q7 dưới 9 tỷ",
              href: "/tim-kiem?transaction=ban&propertyType=can-ho&district=quan-7&price=0-9000000000",
              alert: true,
            },
          ],
          notificationPrefs: { lead: true, moderation: true, price: true, system: true, savedSearchMatch: true },
        },
        "u-alert-off": {
          favorites: [],
          priceWatches: [],
          savedSearches: [
            {
              id: "ss-2",
              label: "Tắt chuông",
              href: "/tim-kiem?transaction=ban&district=quan-7",
              alert: false,
            },
          ],
        },
        "u-pref-off": {
          favorites: [],
          priceWatches: [],
          savedSearches: [
            {
              id: "ss-3",
              label: "Tắt pref",
              href: "/tim-kiem?transaction=ban&district=quan-7",
              alert: true,
            },
          ],
          notificationPrefs: { lead: true, moderation: true, price: true, system: true, savedSearchMatch: false },
        },
      },
    };

    const first = dispatchSavedSearchAlerts(store, q7Condo);
    expect(first.notifiedUsers).toEqual(["u-match"]);
    expect(store.notifications).toHaveLength(1);
    expect(store.notifications[0]).toMatchObject({
      userId: "u-match",
      kind: "system",
      href: `/bat-dong-san/${q7Condo.slug}`,
    });
    expect(store.notifications[0].title).toContain('Căn hộ Q7 dưới 9 tỷ');

    // Second dispatch for same listing is deduplicated
    const replay = dispatchSavedSearchAlerts(store, q7Condo);
    expect(replay.notifiedUsers).toEqual([]);
    expect(store.notifications).toHaveLength(1);
  });

  it("dispatchPriceDropAlerts computes dropPercent, skips non-decreases, and respects priceDrop pref", () => {
    const sample = LISTINGS[0];
    const store: StoreData = {
      ...readStore(),
      notifications: [],
      userSyncedData: {
        "u-watch-on": {
          favorites: [],
          priceWatches: [sample.id],
          savedSearches: [],
          notificationPrefs: { lead: true, moderation: true, price: true, system: true, priceDrop: true },
        },
        "u-watch-muted": {
          favorites: [],
          priceWatches: [sample.id],
          savedSearches: [],
          notificationPrefs: { lead: true, moderation: true, price: true, system: true, priceDrop: false },
        },
        "u-other": {
          favorites: [],
          priceWatches: ["9999"],
          savedSearches: [],
        },
      },
    };

    // Price increase or invalid price does nothing
    expect(dispatchPriceDropAlerts(store, sample, 10_000_000_000, 10_500_000_000)).toEqual({
      notifiedUsers: [],
      dropPercent: 0,
    });
    expect(dispatchPriceDropAlerts(store, sample, 10_000_000_000, 0)).toEqual({
      notifiedUsers: [],
      dropPercent: 0,
    });

    // 12% price drop (12.5 tỷ -> 11 tỷ)
    const res = dispatchPriceDropAlerts(store, sample, 12_500_000_000, 11_000_000_000);
    expect(res).toEqual({ notifiedUsers: ["u-watch-on"], dropPercent: 12 });
    expect(store.notifications).toHaveLength(1);
    expect(store.notifications[0]).toMatchObject({
      userId: "u-watch-on",
      kind: "price",
      href: `/bat-dong-san/${sample.slug}`,
    });
    expect(store.notifications[0].title).toContain("12%");
  });
});

describe("P3.5 — RFC 5545 .ics Calendar Export (ics.ts) & Bilingual Dictionary Completeness (i18n.ts)", () => {
  it("generates valid RFC 5545 VCALENDAR/VEVENT with CRLF, Asia/Ho_Chi_Minh TZID, and escaped text", () => {
    const ics = buildViewingIcs({
      uid: "lead 2026/01",
      title: "Xem nhà: Căn hộ 2PN, Quận 7; view sông",
      location: "Phú Mỹ Hưng, Quận 7; TP.HCM",
      dateIso: "2026-12-20",
      description: "Gặp lúc 10h\nMang theo CCCD, lưu ý; cổng B\\2",
      organizerName: 'Nguyễn "Minh" Hoàng',
    });

    // Must use CRLF line endings exclusively
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");

    const lines = ics.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("VERSION:2.0");
    expect(lines).toContain("X-WR-TIMEZONE:Asia/Ho_Chi_Minh");
    expect(lines).toContain("BEGIN:VTIMEZONE");
    expect(lines).toContain("TZID:Asia/Ho_Chi_Minh");
    expect(lines).toContain("BEGIN:VEVENT");
    expect(lines).toContain("UID:lead-202601@ancu.vn");
    expect(lines).toContain("DTSTART;TZID=Asia/Ho_Chi_Minh:20261220T100000");
    expect(lines).toContain("DTEND;TZID=Asia/Ho_Chi_Minh:20261220T110000");
    expect(lines).toContain("SUMMARY:Xem nhà: Căn hộ 2PN\\, Quận 7\\; view sông");
    expect(lines).toContain("LOCATION:Phú Mỹ Hưng\\, Quận 7\\; TP.HCM");
    expect(lines).toContain("DESCRIPTION:Gặp lúc 10h\\nMang theo CCCD\\, lưu ý\\; cổng B\\\\2");
    const organizerLine = lines.find((l) => l.startsWith("ORGANIZER;CN="));
    expect(organizerLine).toMatch(/^ORGANIZER;CN="[^"\r\n]+":mailto:lichhen@ancu\.vn$/);
    expect(organizerLine).toContain("Nguyễn");
    expect(organizerLine).toContain("Hoàng");
    expect(lines).toContain("END:VEVENT");
    expect(lines).toContain("END:VCALENDAR");

    // Custom start hour & duration
    const custom = buildViewingIcs({
      uid: "custom@ancu.vn",
      title: "Hẹn chiều",
      dateIso: "2026-12-25",
      startHour: 14.5,
      durationMinutes: 90,
    });
    expect(custom).toContain("DTSTART;TZID=Asia/Ho_Chi_Minh:20261225T143000");
    expect(custom).toContain("DTEND;TZID=Asia/Ho_Chi_Minh:20261225T160000");
    expect(custom).toContain("UID:custom@ancu.vn");

    expect(buildIcsFilename("AnCu Lead #42", "2026-12-20")).toBe("ancu-lead-42-2026-12-20.ics");
  });

  it("maintains symmetric non-empty VI and EN keys across UI_COPY", () => {
    function collectKeys(obj: unknown, prefix = ""): string[] {
      if (typeof obj === "string") {
        expect(obj.trim().length, `Empty UI_COPY string at ${prefix}`).toBeGreaterThan(0);
        return [prefix];
      }
      if (!obj || typeof obj !== "object") return [];
      return Object.entries(obj)
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([k, v]) => collectKeys(v, prefix ? `${prefix}.${k}` : k));
    }

    const viKeys = collectKeys(UI_COPY.vi);
    const enKeys = collectKeys(UI_COPY.en);
    expect(enKeys).toEqual(viKeys);
    expect(viKeys.length).toBeGreaterThanOrEqual(50);
    expect(`${UI_COPY.vi.home.heroHeadlinePrefix}${UI_COPY.vi.home.heroHeadlineHighlight}`).toBe(
      "Tìm tổ ấm chỉ bằng một câu nói",
    );
    expect(`${UI_COPY.en.home.heroHeadlinePrefix}${UI_COPY.en.home.heroHeadlineHighlight}`).toBe(
      "Find your dream home in one sentence",
    );

    // Zero "//" robotic numbering jargon across UI_COPY, LISTINGS, PROJECTS & GUIDES
    function assertNoSlashJargon(val: unknown, path = "root") {
      if (typeof val === "string") {
        expect(val, `Robotic '//' prefix found at ${path}: ${val}`).not.toMatch(/\b\d{1,2}\s*\/\//);
        expect(val, `Robotic '//' separator found at ${path}: ${val}`).not.toContain(" // ");
        expect(val, `Legacy 'SPATIAL REAL ESTATE' jargon at ${path}`).not.toContain("SPATIAL REAL ESTATE");
        return;
      }
      if (Array.isArray(val)) {
        val.forEach((item, idx) => assertNoSlashJargon(item, `${path}[${idx}]`));
        return;
      }
      if (val && typeof val === "object") {
        for (const [k, v] of Object.entries(val)) {
          assertNoSlashJargon(v, `${path}.${k}`);
        }
      }
    }

    assertNoSlashJargon(UI_COPY, "UI_COPY");
    for (const l of LISTINGS) {
      assertNoSlashJargon(l.title, `LISTINGS[${l.id}].title`);
      assertNoSlashJargon(l.description, `LISTINGS[${l.id}].description`);
      for (const r of l.linkedRooms ?? []) {
        assertNoSlashJargon(r.label, `LISTINGS[${l.id}].linkedRooms.${r.id}.label`);
        expect(r.label, `Numbered room label on listing ${l.id}: ${r.label}`).not.toMatch(/^\s*\d+\s*[·.]/);
        assertNoSlashJargon(r.caption, `LISTINGS[${l.id}].linkedRooms.${r.id}.caption`);
      }
    }
    for (const p of PROJECTS) {
      assertNoSlashJargon(p.name, `PROJECTS[${p.slug}].name`);
      assertNoSlashJargon(p.description, `PROJECTS[${p.slug}].description`);
      assertNoSlashJargon(p.highlights, `PROJECTS[${p.slug}].highlights`);
    }
    for (const g of GUIDES) {
      assertNoSlashJargon(g.title, `GUIDES[${g.slug}].title`);
      assertNoSlashJargon(g.excerpt, `GUIDES[${g.slug}].excerpt`);
    }
  });
});

describe("Dynamic Current-Year Market Data & Bespoke Media Manifest Integrity", () => {
  const publicDir = join(process.cwd(), "public");

  function assertPublicAssetExists(webPath: string, minBytes = 1_000) {
    expect(webPath.startsWith("/"), `Expected root-relative public asset path: ${webPath}`).toBe(true);
    const fullPath = join(publicDir, webPath.replace(/^\/+/, ""));
    expect(existsSync(fullPath), `Missing public asset on disk: ${webPath}`).toBe(true);
    const size = statSync(fullPath).size;
    expect(size, `Public asset too small (${size} bytes): ${webPath}`).toBeGreaterThanOrEqual(minBytes);
  }

  it("verifies dynamic trailing-quarter market series, district stats, macro drivers, guides & freshness", () => {
    const expectedTrailing8 = getTrailingQuarters(8).map((q) => q.shortLabel);
    const expectedTrailing6 = getTrailingQuarters(6).map((q) => q.shortLabel);
    expect(QUARTERS).toEqual(expectedTrailing8);
    expect(TRAILING_6_QUARTERS).toEqual(expectedTrailing6);
    expect(QUARTERS.every((q) => !q.includes("*"))).toBe(true);
    expect(ACTUAL_LATEST_INDEX).toBe(QUARTERS.length - 1);
    expect(FORECAST_START_INDEX).toBe(QUARTERS.length);
    expect(QUARTERS.slice(2)).toEqual(expectedTrailing6);

    expect(CITY_PRICE_TRENDS).toHaveLength(3);
    for (const city of CITY_PRICE_TRENDS) {
      expect(city.values).toHaveLength(QUARTERS.length);
      expect(city.trend6Q).toHaveLength(6);
      expect(city.values[ACTUAL_LATEST_INDEX]).toBe(city.actualPerM2);
      expect(city.trend6Q[city.trend6Q.length - 1]).toBe(city.actualPerM2);
      expect(city.outlook12mPercent).toBeGreaterThan(0);
      expect(city.outlook12mPerM2).toBeGreaterThan(city.actualPerM2);
      expect(city.catalyst.length).toBeGreaterThan(10);
    }

    expect(AREA_MARKET_STATS.length).toBeGreaterThanOrEqual(10);
    const thuDuc = AREA_MARKET_STATS.find((a) => a.districtSlug === "thu-duc");
    expect(thuDuc).toMatchObject({ avgPerM2: 112, outlook12mPercent: 12.5, outlook12mPerM2: 126 });
    for (const area of AREA_MARKET_STATS) {
      expect(area.trend6Q).toHaveLength(6);
      expect(area.trend6Q[area.trend6Q.length - 1]).toBe(area.avgPerM2);
      expect(area.outlook12mPercent).toBeGreaterThan(0);
      expect(area.outlook12mPerM2).toBeGreaterThan(area.avgPerM2);
      expect(area.growthDriver.length).toBeGreaterThan(10);
      expect(area.growthDriver).not.toContain("2026–2027");
    }

    expect(MARKET_MACRO_DRIVERS).toHaveLength(4);
    expect(MARKET_MACRO_DRIVERS_2026_2027).toBe(MARKET_MACRO_DRIVERS);
    expect(MARKET_MACRO_DRIVERS.some((d) => d.title.includes("Metro"))).toBe(true);
    expect(MARKET_MACRO_DRIVERS.some((d) => d.title.includes("Long Thành"))).toBe(true);
    expect(MARKET_MACRO_DRIVERS.some((d) => d.title.includes("Vành đai"))).toBe(true);
    expect(MARKET_MACRO_DRIVERS.some((d) => d.title.includes(String(CURRENT_YEAR)))).toBe(true);
    for (const driver of MARKET_MACRO_DRIVERS) {
      expect(`${driver.tag} ${driver.title} ${driver.impact} ${driver.summary}`).not.toMatch(/2026[–-]2027/);
    }

    // Guides, listings, price history & AVM anchored to current year/quarter
    expect(GUIDES.length).toBeGreaterThanOrEqual(3);
    for (const g of GUIDES) {
      expect(g.publishedAt).toMatch(/^2026-(11|12)-/);
    }
    expect(new Set(GUIDES.map((g) => g.coverImage)).size).toBe(GUIDES.length);

    for (const l of LISTINGS) {
      expect(l.postedAt).toMatch(/^2026-(11|12)-/);
    }

    const ph = buildListingPriceHistory(LISTINGS[0]);
    expect(ph.points[0].period).toBe(getTrailingQuarters(4)[0].label);
    expect(ph.points[ph.points.length - 1].period).toBe("Hiện tại");
    expect(ph.outlook12mPercent).toBeGreaterThan(0);
    expect(ph.outlook12mPriceVnd).toBeGreaterThan(LISTINGS[0].price);

    const avm = estimatePropertyValue({
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      propertyType: "can-ho",
      area: 100,
      bedrooms: 2,
      legal: "so-hong",
      furnished: true,
      viewPremium: "river-sea",
    });
    expect(avm.modelPeriod).toContain(CURRENT_QUARTER_LABEL);
    expect(avm.modelPeriod).toContain(String(CURRENT_YEAR));
    expect(avm.trendQuarters).toHaveLength(6);
    expect(avm.trendQuarters[5].shortLabel).toBe(expectedTrailing6[5]);
    expect(avm.outlook12mVnd).toBeGreaterThan(avm.estimateVnd);
  });

  it("verifies 84/84 distinct un-recycled AI photos (69 unit + 15 project) with pairwise perceptual aHash hammingDistance >= 6, linkedRooms, 9 panoramas & 8 MP4 videos", async () => {
    const bespokeKeys = [
      "metropoleExterior",
      "metropoleLiving",
      "metropolePool",
      "vinhomesSkyline",
      "vinhomesPark",
      "vinhomesBedroom",
      "masteriMetro",
      "masteriLiving",
      "tayhoVillaExt",
      "tayhoLiving",
      "caugiayTownhouse",
      "mykheTower",
      "mykheBalcony",
      "danangVilla",
      "phumyhungPark",
      "panoPenthouse",
      "panoVilla",
      "panoBeach",
    ] as const;
    expect(bespokeKeys).toHaveLength(18);
    for (const key of bespokeKeys) {
      assertPublicAssetExists(IMAGES[key], 20_000);
    }

    // All 34 legacy/shared image constants exist on disk
    const allImagePaths = Object.values(IMAGES);
    expect(allImagePaths).toHaveLength(34);
    for (const path of allImagePaths) {
      assertPublicAssetExists(path, 5_000);
    }

    // All 8 H.264 MP4 video tours exist and are non-empty (>50KB)
    const allVideos = Object.values(VIDEO_TOURS);
    expect(allVideos).toHaveLength(8);
    expect(new Set(allVideos).size).toBe(8);
    for (const videoPath of allVideos) {
      assertPublicAssetExists(videoPath, 50_000);
    }

    // All 9 seamless 2:1 equirectangular 360° panoramas exist on disk
    const allPanos = Object.values(PANORAMA_ATLAS);
    expect(allPanos).toHaveLength(9);
    expect(new Set(allPanos).size).toBe(9);
    for (const panoPath of allPanos) {
      assertPublicAssetExists(panoPath, 20_000);
    }

    // 100% Per-Listing Cohesive 3-Photo Uniqueness across all 23 LISTINGS (69 unique unit URLs)
    expect(LISTINGS).toHaveLength(23);
    expect(Object.keys(UNIT_GALLERIES)).toHaveLength(23);

    const allUnitUrls = LISTINGS.flatMap((l) => l.images);
    expect(allUnitUrls).toHaveLength(69);
    expect(new Set(allUnitUrls).size).toBe(69);

    const sha256OfPublic = (webPath: string) => {
      const buf = readFileSync(join(publicDir, webPath.replace(/^\/+/, "")));
      return createHash("sha256").update(buf).digest("hex");
    };

    for (const l of LISTINGS) {
      expect(l.images.length, `Listing ${l.id} must have >= 3 images`).toBeGreaterThanOrEqual(3);
      for (const img of l.images) {
        expect(img.startsWith(`/images/units/${l.id}/`), `Listing ${l.id} image not in dedicated unit dir: ${img}`).toBe(
          true,
        );
        assertPublicAssetExists(img, 5_000);
      }

      // Every listing has room-linked spatial gallery metadata matching listing.images & valid connectedTo IDs
      expect(l.linkedRooms, `Listing ${l.id} missing linkedRooms`).toBeDefined();
      const linked = l.linkedRooms!;
      expect(linked.length).toBeGreaterThanOrEqual(3);
      expect(linked.map((r) => r.image)).toEqual(l.images);

      const roomIds = new Set(linked.map((r) => r.id));
      expect(roomIds.size).toBe(linked.length);
      for (const room of linked) {
        expect(room.label.trim().length).toBeGreaterThan(0);
        expect((room.caption ?? "").trim().length).toBeGreaterThan(10);
        expect(room.connectedTo.length, `Room ${room.id} in listing ${l.id} must connect to >= 1 room`).toBeGreaterThan(
          0,
        );
        for (const targetId of room.connectedTo) {
          expect(targetId).not.toBe(room.id);
          expect(roomIds.has(targetId), `Invalid connectedTo '${targetId}' on listing ${l.id}`).toBe(true);
        }
      }

      if (l.videoUrl) assertPublicAssetExists(l.videoUrl, 50_000);
      if (l.tourScenes) {
        expect(l.tourScenes.length).toBeGreaterThanOrEqual(3);
        l.tourScenes.forEach((s, sIdx) => {
          assertPublicAssetExists(s.src, 5_000);
          expect(s.hotspots, `Listing ${l.id} scene ${sIdx} missing 3D portal hotspots`).toBeDefined();
          expect(s.hotspots!.length).toBeGreaterThan(0);
          for (const hs of s.hotspots!) {
            expect(hs.targetIndex).toBeGreaterThanOrEqual(0);
            expect(hs.targetIndex).toBeLessThan(l.tourScenes!.length);
            expect(hs.targetIndex).not.toBe(sIdx);
            expect(hs.label.trim().length).toBeGreaterThan(0);
          }
        });
      }
    }

    // Archetype cohesion checks: Land plot 3003 has no 3D house tour & zero "phòng" labels; Office 1011 has zero bedroom/kitchen labels
    const land3003 = LISTINGS.find((l) => l.id === "3003")!;
    expect(land3003.propertyType).toBe("dat-nen");
    expect(land3003.has3dTour).toBe(false);
    for (const r of land3003.linkedRooms ?? []) {
      expect(r.label.toLowerCase()).not.toContain("phòng");
    }

    const office1011 = LISTINGS.find((l) => l.id === "1011")!;
    expect(office1011.propertyType).toBe("van-phong");
    for (const r of office1011.linkedRooms ?? []) {
      expect(r.label.toLowerCase()).not.toMatch(/phòng ngủ|bếp/);
    }

    // Every project has a distinct cover image & disjoint 3-image suite on disk (15 unique project JPGs)
    expect(PROJECTS).toHaveLength(5);
    const projectCovers = PROJECTS.map((p) => p.coverImage);
    expect(new Set(projectCovers).size).toBe(PROJECTS.length);
    expect(Object.keys(PROJECT_MEDIA)).toHaveLength(5);

    const allProjectUrls = PROJECTS.flatMap((p) => p.images);
    expect(allProjectUrls).toHaveLength(15);
    expect(new Set(allProjectUrls).size).toBe(15);

    const unitUrlSet = new Set(allUnitUrls);
    for (const p of PROJECTS) {
      expect(p.coverImage.startsWith(`/images/projects/${p.slug}/`)).toBe(true);
      assertPublicAssetExists(p.coverImage, 5_000);
      expect(p.images.length).toBeGreaterThanOrEqual(3);
      for (const img of p.images) {
        expect(img.startsWith(`/images/projects/${p.slug}/`)).toBe(true);
        expect(unitUrlSet.has(img), `Project image ${img} must not collide with unit images`).toBe(false);
        assertPublicAssetExists(img, 5_000);
      }
      if (p.videoUrl) assertPublicAssetExists(p.videoUrl, 50_000);
    }

    // STRICT 84/84 DISJOINT SOURCE INTEGRITY: 69 unit URLs + 15 project URLs = 84 unique SHA-256 & 84 distinct perceptual aHashes (hammingDistance >= 6)
    const combined84Urls = [...allUnitUrls, ...allProjectUrls];
    expect(combined84Urls).toHaveLength(84);
    expect(new Set(combined84Urls).size).toBe(84);

    const combinedShaSet = new Set(combined84Urls.map(sha256OfPublic));
    expect(combinedShaSet.size, "Expected 84/84 byte-unique JPG files across units + projects").toBe(84);

    const aHashEntries = await Promise.all(
      combined84Urls.map(async (webPath) => {
        const buf = readFileSync(join(publicDir, webPath.replace(/^\/+/, "")));
        const aHash = await computeServerImageAHash(buf);
        return { webPath, aHash };
      }),
    );
    expect(new Set(aHashEntries.map((e) => e.aHash)).size, "Expected 84/84 distinct 64-bit perceptual aHashes").toBe(84);

    const nearDuplicatePairs: string[] = [];
    for (let i = 0; i < aHashEntries.length; i++) {
      for (let j = i + 1; j < aHashEntries.length; j++) {
        const dist = hammingDistanceHex(aHashEntries[i].aHash, aHashEntries[j].aHash);
        if (dist < 6) {
          nearDuplicatePairs.push(
            `${aHashEntries[i].webPath} (${aHashEntries[i].aHash}) <-> ${aHashEntries[j].webPath} (${aHashEntries[j].aHash}) [dist=${dist}]`,
          );
        }
      }
    }
    expect(
      nearDuplicatePairs,
      `Found cropped/tinted near-duplicate base photos with aHash hammingDistance < 6:\n${nearDuplicatePairs.join("\n")}`,
    ).toEqual([]);

    // All panorama suites start with a 2:1 seamless equirectangular pano image
    for (const scenes of Object.values(PANORAMA_SCENES)) {
      expect(scenes[0].src).toMatch(/\/pano-(penthouse|villa|beach)\.jpg$/);
    }

    // All guide covers exist on disk
    for (const g of GUIDES) {
      assertPublicAssetExists(g.coverImage, 5_000);
    }
  });

  it("verifies onshore GPS coordinate bounds (out of West Lake, Saigon River, Han River & East Sea water)", () => {
    const byId = new Map(LISTINGS.map((l) => [l.id, l]));

    // Hanoi West Lake onshore checks: 2001 (Quảng An peninsula, lng > 105.824) & 2002 (Lạc Long Quân west bank, lng < 105.811)
    const u2001 = byId.get("2001")!;
    const u2002 = byId.get("2002")!;
    expect(u2001.lng < 105.811 || u2001.lng > 105.824, `2001 floating in West Lake: ${u2001.lat},${u2001.lng}`).toBe(
      true,
    );
    expect(u2001.lng).toBeGreaterThan(105.824);
    expect(u2002.lng < 105.811 || u2002.lng > 105.824, `2002 floating in West Lake: ${u2002.lat},${u2002.lng}`).toBe(
      true,
    );
    expect(u2002.lng).toBeLessThan(105.811);

    // Ensure zero Hanoi listings sit inside West Lake main water basin ([21.045..21.074], [105.811..105.824])
    for (const l of LISTINGS.filter((x) => x.citySlug === "ha-noi")) {
      const inWestLakeWater = l.lat >= 21.045 && l.lat <= 21.074 && l.lng >= 105.811 && l.lng <= 105.824;
      expect(inWestLakeWater, `Hanoi listing ${l.id} (${l.lat}, ${l.lng}) sits inside West Lake water`).toBe(false);
    }

    // HCMC onshore checks: 1001 east of Saigon River on Thủ Thiêm land, 1002 west of river in District 1, 1004 onshore Thảo Điền
    const u1001 = byId.get("1001")!;
    const u1002 = byId.get("1002")!;
    const u1004 = byId.get("1004")!;
    expect(u1001.lat).toBeGreaterThan(10.77);
    expect(u1001.lng).toBeGreaterThanOrEqual(106.712); // East of Saigon River Ba Son channel (~106.708–106.711)
    expect(u1002.lng).toBeLessThanOrEqual(106.7065); // West of Saigon River channel on District 1 land
    expect(u1004.lat).toBeGreaterThanOrEqual(10.806);
    expect(u1004.lng).toBeGreaterThanOrEqual(106.726);
    expect(u1004.lng).toBeLessThanOrEqual(106.736);

    // Đà Nẵng onshore checks: 3001..3004 west of sloped East Sea shoreline (108.2465 at Mỹ Khê 16.064 -> ~108.2625 at Non Nước 16.018) and NOT mid-Han-River channel
    for (const id of ["3001", "3002", "3003", "3004"]) {
      const l = byId.get(id)!;
      const coastalLngCap = 108.2465 + Math.max(0, 16.064 - l.lat) * 0.34;
      expect(l.lng, `Đà Nẵng listing ${id} is offshore in East Sea (${l.lng})`).toBeLessThan(coastalLngCap);
      const inMidHanRiver = l.lat >= 16.055 && l.lat <= 16.085 && l.lng >= 108.2252 && l.lng <= 108.2292;
      expect(inMidHanRiver, `Đà Nẵng listing ${id} (${l.lat}, ${l.lng}) is mid-Han-River channel`).toBe(false);
    }
    expect(byId.get("3003")!.lng).toBeLessThanOrEqual(108.225); // Hải Châu west bank
    expect(byId.get("3004")!.lng).toBeGreaterThanOrEqual(108.2295); // Sơn Trà east bank

    // All 5 flagship PROJECTS sit on dry urban land
    const metropoleProj = PROJECTS.find((p) => p.slug === "the-metropole-thu-thiem")!;
    expect(metropoleProj.lng).toBeGreaterThanOrEqual(106.712);
    const starlakeProj = PROJECTS.find((p) => p.slug === "starlake-tay-ho-tay")!;
    expect(starlakeProj.lng).toBeLessThan(105.811);
    const sunCosmoProj = PROJECTS.find((p) => p.slug === "sun-cosmo-residence-da-nang")!;
    expect(sunCosmoProj.lng).toBeGreaterThanOrEqual(108.23);
    expect(sunCosmoProj.lng).toBeLessThan(108.2465);
  });
});

describe("Sa Bàn 3D Serviced-Only Map Layer Engine (serviced-3d-layer.ts)", () => {
  it("extrudes ONLY serviced points across all 5 property archetypes and flattens generic basemap 3D buildings", () => {
    expect(buildServiced3DGeoJSON([])).toEqual({
      parcels: { type: "FeatureCollection", features: [] },
      beacons: { type: "FeatureCollection", features: [] },
      extrusions: { type: "FeatureCollection", features: [] },
    });

    const samplePoints = [
      { id: "1001", lat: 10.7815, lng: 106.7105, label: "12,5 tỷ", vip: true, propertyType: "can-ho", floors: 28 },
      { id: "1004", lat: 10.805, lng: 106.735, label: "48 tỷ", vip: true, propertyType: "biet-thu", floors: 3 },
      { id: "1007", lat: 10.728, lng: 106.721, label: "26 tỷ", propertyType: "nha-pho", floors: 5 },
      { id: "1011", lat: 10.779, lng: 106.691, label: "85 tr", propertyType: "van-phong", floors: 22 },
      { id: "3003", lat: 16.059, lng: 108.232, label: "9,8 tỷ", propertyType: "dat-nen" },
    ];

    expect(computeServicedRoofHeight(samplePoints[0])).toBeGreaterThanOrEqual(85);
    expect(computeServicedRoofHeight(samplePoints[1])).toBeLessThan(30);
    expect(computeServicedRoofHeight(samplePoints[4])).toBeCloseTo(3.2, 1);

    const geo = buildServiced3DGeoJSON(samplePoints, "1001");
    const servicedIds = new Set(samplePoints.map((p) => p.id));

    // 5 parcel polygons + 2 sublot lines for dat-nen = 7 features; 5 * 4 = 20 corner beacons
    expect(geo.parcels.features.filter((f) => f.properties?.kind === "parcel")).toHaveLength(5);
    expect(geo.beacons.features).toHaveLength(20);
    expect(geo.extrusions.features.length).toBeGreaterThanOrEqual(15);

    for (const f of geo.extrusions.features) {
      expect(servicedIds.has(String(f.properties?.pointId))).toBe(true);
      expect(["podium", "tower", "crown"]).toContain(f.properties?.tierRole);
    }

    // Mock MapLibre instance with generic non-serviced OpenFreeMap 3D building layers
    const layers = new Map<
      string,
      { id: string; type: string; layout: Record<string, unknown>; paint: Record<string, unknown> }
    >([
      ["building-3d", { id: "building-3d", type: "fill-extrusion", layout: { visibility: "visible" }, paint: {} }],
      [
        "ancu-3d-buildings",
        { id: "ancu-3d-buildings", type: "fill-extrusion", layout: { visibility: "visible" }, paint: {} },
      ],
      ["road-label", { id: "road-label", type: "symbol", layout: { visibility: "visible" }, paint: {} }],
    ]);
    const sources = new Map<string, unknown>();

    const mockMap = {
      getStyle: () => ({ layers: Array.from(layers.values()) }),
      getSource: (id: string) => sources.get(id),
      addSource: (id: string, spec: unknown) => {
        const entry = {
          spec,
          setData: (next: unknown) => {
            entry.spec = next;
          },
        };
        sources.set(id, entry);
      },
      getLayer: (id: string) => layers.get(id),
      addLayer: (layer: { id: string; type: string; paint?: Record<string, unknown> }) => {
        layers.set(layer.id, {
          id: layer.id,
          type: layer.type,
          layout: { visibility: "visible" },
          paint: { ...(layer.paint ?? {}) },
        });
      },
      setLayoutProperty: (id: string, prop: string, val: unknown) => {
        const l = layers.get(id);
        if (l) l.layout[prop] = val;
      },
      setPaintProperty: (id: string, prop: string, val: unknown) => {
        const l = layers.get(id);
        if (l) l.paint[prop] = val;
      },
    } as unknown as MLMap;

    flattenNonServicedBuildings(mockMap);
    expect(layers.get("building-3d")?.layout.visibility).toBe("none");
    expect(layers.get("building-3d")?.paint["fill-extrusion-height"]).toBe(0);
    expect(layers.get("ancu-3d-buildings")?.layout.visibility).toBe("none");
    expect(layers.get("ancu-3d-buildings")?.paint["fill-extrusion-opacity"]).toBe(0);

    syncServiced3DLayers(mockMap, {
      points: samplePoints,
      activeId: "1001",
      is3d: true,
      darkAtmosphere: true,
      satelliteActive: true,
    });

    // Generic non-serviced extrusions remain hidden while Three.js custom WebGL 3D & GEOlayers parcel lines are active
    expect(layers.get("building-3d")?.layout.visibility).toBe("none");
    expect(layers.get("ancu-3d-buildings")?.layout.visibility).toBe("none");
    expect(layers.has("ancu-serviced-parcel-beacons")).toBe(false);
    expect(layers.has(SERVICED_IDS.podiumLayer)).toBe(false);
    expect(layers.has(SERVICED_IDS.towerLayer)).toBe(false);
    expect(layers.get(SERVICED_IDS.hitLayer)?.layout.visibility).toBe("visible");
    expect(layers.get(SERVICED_IDS.parcelGlow)?.layout.visibility).toBe("visible");
    expect(layers.get(SERVICED_IDS.parcelLine)?.layout.visibility).toBe("visible");
    expect(layers.get(SERVICED_WEBGL_3D_LAYER_ID)?.type).toBe("custom");
    expect(layers.get(SERVICED_WEBGL_3D_LAYER_ID)?.layout.visibility).toBe("visible");

    const specs = buildServiced3DSpecs(samplePoints, "1001");
    expect(specs).toHaveLength(5);
    expect(specs[0].isActive).toBe(true);
    expect(specs[0].mercatorX).toBeGreaterThan(0.7);
    expect(specs[0].meterScale).toBeGreaterThan(0);
    expect(layers.get(SERVICED_IDS.shadowLayer)?.layout.visibility).toBe("visible");
  });
});

describe("QA v4 — CAD 2D -> 3D Topological BIM Proof, GIS Satellite Parcels & Unified PropertyImageSets", () => {
  const publicDir = join(process.cwd(), "public");

  it("proves 100% BFS doorway connectivity, separate WCs/bedrooms, outer-envelope windows, complete fixtures & zero overlaps across all 7 archetypes + all real listings", () => {
    const canonicalCases = [
      {
        label: "studio",
        input: { area: 35, bedrooms: 1, bathrooms: 1, propertyType: "can-ho" as const },
        expectedArchetype: "studio",
      },
      {
        label: "can-ho-1pn",
        input: { area: 56, bedrooms: 1, bathrooms: 1, propertyType: "can-ho" as const },
        expectedArchetype: "can-ho-1pn",
      },
      {
        label: "can-ho-2pn",
        input: { area: 98, bedrooms: 2, bathrooms: 2, propertyType: "can-ho" as const },
        expectedArchetype: "can-ho-2pn",
      },
      {
        label: "can-ho-3pn",
        input: { area: 118, bedrooms: 3, bathrooms: 2, propertyType: "can-ho" as const },
        expectedArchetype: "can-ho-3pn",
      },
      {
        label: "penthouse-4pn",
        input: { area: 320, bedrooms: 4, bathrooms: 5, propertyType: "can-ho" as const },
        expectedArchetype: "penthouse-villa",
      },
      {
        label: "villa-5pn",
        input: { area: 520, bedrooms: 5, bathrooms: 6, propertyType: "biet-thu" as const, floors: 3 },
        expectedArchetype: "penthouse-villa",
      },
      {
        label: "nha-pho-L1",
        input: { area: 300, bedrooms: 5, bathrooms: 5, propertyType: "nha-pho" as const, floors: 4, floorLevel: 1 },
        expectedArchetype: "nha-pho",
      },
      {
        label: "nha-pho-L2",
        input: { area: 300, bedrooms: 5, bathrooms: 5, propertyType: "nha-pho" as const, floors: 4, floorLevel: 2 },
        expectedArchetype: "nha-pho",
      },
      {
        label: "van-phong",
        input: { area: 150, bedrooms: 0, bathrooms: 2, propertyType: "van-phong" as const },
        expectedArchetype: "van-phong",
      },
    ];

    const seenArchetypes = new Set<string>();

    for (const tc of canonicalCases) {
      const bp = generateArchitecturalBlueprint(tc.input);
      seenArchetypes.add(bp.archetype);
      expect(bp.archetype, `${tc.label}: unexpected archetype`).toBe(tc.expectedArchetype);
      expect(bp.svgWidth).toBe(600);
      expect(bp.svgHeight).toBe(380);
      expect(bp.widthM).toBeGreaterThan(4);
      expect(bp.depthM).toBeGreaterThan(4);
      expect(bp.pxPerMeter).toBeGreaterThan(10);

      // Area conservation (<= 0.5 m² tolerance against single-floor effective area)
      const areaSum = bp.rooms.reduce((acc, r) => acc + r.areaM2, 0);
      const expectedFloorArea = bp.floorAreaM2 ?? tc.input.area;
      expect(
        Math.abs(areaSum - expectedFloorArea),
        `${tc.label}: room area sum mismatch`,
      ).toBeLessThanOrEqual(0.5);

      const roomById = new Map(bp.rooms.map((r) => [r.id, r]));
      expect(roomById.size, `${tc.label}: duplicate room IDs`).toBe(bp.rooms.length);
      expect(roomById.has(bp.entranceRoomId), `${tc.label}: missing entranceRoomId '${bp.entranceRoomId}'`).toBe(true);

      // Foyer / Entrance presence
      if (bp.archetype !== "nha-pho") {
        expect(bp.entranceRoomId, `${tc.label}: expected foyer entrance`).toBe("foyer");
        expect(roomById.has("foyer")).toBe(true);
      } else if (bp.floorLevel === 1) {
        expect(roomById.has("garage")).toBe(true);
        expect(roomById.has("stair")).toBe(true);
      } else {
        expect(roomById.has("stair")).toBe(true);
      }

      // Zero merged bedrooms/WCs ("Phòng ngủ 2–3", "Khu 2 Phòng tắm")
      for (const r of bp.rooms) {
        expect(r.name, `${tc.label}: forbidden merged room name '${r.name}'`).not.toMatch(
          /Phòng ngủ\s*2\s*[–-]\s*3|Khu\s*2\s*Phòng tắm/i,
        );
        expect(r.shortLabel, `${tc.label}: forbidden merged shortLabel '${r.shortLabel}'`).not.toMatch(
          /PN\s*2\s*[–-]\s*3|2\s*WC/i,
        );
      }

      // Separate wc_master & wc_common when bathrooms >= 2 on multi-bedroom residential layouts
      if (
        tc.input.bathrooms >= 2 &&
        (bp.archetype === "can-ho-2pn" ||
          bp.archetype === "can-ho-3pn" ||
          bp.archetype === "penthouse-villa" ||
          (bp.archetype === "nha-pho" && bp.floorLevel === 2))
      ) {
        expect(roomById.has("wc_master"), `${tc.label}: missing separate wc_master`).toBe(true);
        expect(roomById.has("wc_common"), `${tc.label}: missing separate wc_common`).toBe(true);
      }

      // Separate bed2 & bed3 when bedrooms >= 3 on apartments/villas (+ bed4 when >= 4)
      if (bp.archetype === "can-ho-3pn" || bp.archetype === "penthouse-villa") {
        expect(roomById.has("master"), `${tc.label}: missing master`).toBe(true);
        expect(roomById.has("bed2"), `${tc.label}: missing separate bed2`).toBe(true);
        expect(roomById.has("bed3"), `${tc.label}: missing separate bed3`).toBe(true);
        if (bp.archetype === "penthouse-villa") {
          expect(roomById.has("bed4"), `${tc.label}: missing separate bed4`).toBe(true);
        }
      }

      // 1. DOORWAY GRAPH CONNECTIVITY (BFS): 100% of rooms reachable from entranceRoomId
      const adj = new Map<string, Set<string>>();
      const addEdge = (a: string, b: string) => {
        if (!adj.has(a)) adj.set(a, new Set());
        if (!adj.has(b)) adj.set(b, new Set());
        adj.get(a)!.add(b);
        adj.get(b)!.add(a);
      };
      for (const d of bp.doors) {
        expect(d.widthM, `${tc.label} door ${d.id} invalid widthM`).toBeGreaterThanOrEqual(0.7);
        const [a, b] = d.connects;
        for (const endpoint of [a, b]) {
          expect(
            endpoint === "exterior" || roomById.has(endpoint),
            `${tc.label}: door ${d.id} references unknown room '${endpoint}'`,
          ).toBe(true);
        }
        addEdge(a, b);
      }

      if (!(bp.archetype === "nha-pho" && bp.floorLevel === 2)) {
        expect(adj.get("exterior")?.has(bp.entranceRoomId), `${tc.label}: missing exterior entry door`).toBe(true);
      }

      const visited = new Set<string>([bp.entranceRoomId]);
      const queue: string[] = [bp.entranceRoomId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const nxt of adj.get(cur) ?? []) {
          if (nxt !== "exterior" && roomById.has(nxt) && !visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      const unreachable = bp.rooms.map((r) => r.id).filter((id) => !visited.has(id));
      expect(unreachable, `${tc.label}: sealed/unreachable rooms via doors: ${unreachable.join(", ")}`).toEqual([]);

      // Verify wc_common is reachable WITHOUT walking through any bedroom on 2PN/3PN/4PN
      if (bp.archetype === "can-ho-2pn" || bp.archetype === "can-ho-3pn" || bp.archetype === "penthouse-villa") {
        const bedroomIds = new Set(["master", "bed2", "bed3", "bed4"]);
        const nonBedVisited = new Set<string>([bp.entranceRoomId]);
        const q2 = [bp.entranceRoomId];
        while (q2.length > 0) {
          const cur = q2.shift()!;
          for (const nxt of adj.get(cur) ?? []) {
            if (nxt !== "exterior" && !bedroomIds.has(nxt) && roomById.has(nxt) && !nonBedVisited.has(nxt)) {
              nonBedVisited.add(nxt);
              q2.push(nxt);
            }
          }
        }
        expect(
          nonBedVisited.has("wc_common"),
          `${tc.label}: wc_common trapped behind a bedroom`,
        ).toBe(true);
      }

      // 2. EXTERIOR WINDOWS STRICTLY ON OUTER ENVELOPE BOUNDARY
      expect(bp.windows.length, `${tc.label}: expected exterior windows`).toBeGreaterThan(0);
      for (const win of bp.windows) {
        expect(roomById.has(win.roomId), `${tc.label}: window ${win.id} unknown room ${win.roomId}`).toBe(true);
        expect(win.lengthM).toBeGreaterThan(0.3);
        if (win.wallSide === "north") {
          expect(win.orientation).toBe("h");
          expect(Math.abs(win.my - 0), `${tc.label} window ${win.id} not on north boundary`).toBeLessThanOrEqual(0.05);
          expect(win.mx - win.lengthM / 2).toBeGreaterThanOrEqual(-0.05);
          expect(win.mx + win.lengthM / 2).toBeLessThanOrEqual(bp.widthM + 0.05);
        } else if (win.wallSide === "south") {
          expect(win.orientation).toBe("h");
          expect(
            Math.abs(win.my - bp.depthM),
            `${tc.label} window ${win.id} not on south boundary`,
          ).toBeLessThanOrEqual(0.05);
          expect(win.mx - win.lengthM / 2).toBeGreaterThanOrEqual(-0.05);
          expect(win.mx + win.lengthM / 2).toBeLessThanOrEqual(bp.widthM + 0.05);
        } else if (win.wallSide === "west") {
          expect(win.orientation).toBe("v");
          expect(Math.abs(win.mx - 0), `${tc.label} window ${win.id} not on west boundary`).toBeLessThanOrEqual(0.05);
          expect(win.my - win.lengthM / 2).toBeGreaterThanOrEqual(-0.05);
          expect(win.my + win.lengthM / 2).toBeLessThanOrEqual(bp.depthM + 0.05);
        } else {
          expect(win.wallSide).toBe("east");
          expect(win.orientation).toBe("v");
          expect(
            Math.abs(win.mx - bp.widthM),
            `${tc.label} window ${win.id} not on east boundary`,
          ).toBeLessThanOrEqual(0.05);
          expect(win.my - win.lengthM / 2).toBeGreaterThanOrEqual(-0.05);
          expect(win.my + win.lengthM / 2).toBeLessThanOrEqual(bp.depthM + 0.05);
        }
      }

      // 3. COMPLETE FUNCTIONAL FIXTURES PER ROOM + CONTAINMENT & ZERO FIXTURE OVERLAPS
      const fixtureCollisions: string[] = [];
      for (const room of bp.rooms) {
        const rFixtures = bp.fixtures.filter((f) => f.roomId === room.id);
        expect(rFixtures.length, `${tc.label}: room '${room.id}' has 0 fixtures`).toBeGreaterThan(0);

        const kinds = new Set(rFixtures.map((f) => f.kind));

        // Kitchen / Studio Kitchenette appliance triad: sink + induction_stove + fridge_double
        if ((room.id === "kitchen" && bp.archetype !== "van-phong") || (bp.archetype === "studio" && room.id === "foyer")) {
          expect(kinds.has("sink"), `${tc.label} ${room.id} missing sink`).toBe(true);
          expect(kinds.has("induction_stove"), `${tc.label} ${room.id} missing induction_stove`).toBe(true);
          expect(kinds.has("fridge_double"), `${tc.label} ${room.id} missing fridge_double`).toBe(true);
        }

        // Office Pantry has sink + fridge
        if (room.id === "kitchen" && bp.archetype === "van-phong") {
          expect(kinds.has("sink"), `${tc.label} office pantry missing sink`).toBe(true);
          expect(kinds.has("fridge_double"), `${tc.label} office pantry missing fridge_double`).toBe(true);
        }

        // Bathrooms: toilet + vanity_sink + shower_glass/bathtub
        if (room.id === "wc_master" || room.id === "wc_common") {
          expect(kinds.has("toilet"), `${tc.label} ${room.id} missing toilet`).toBe(true);
          expect(kinds.has("vanity_sink"), `${tc.label} ${room.id} missing vanity_sink`).toBe(true);
          if (bp.archetype !== "van-phong" && !(bp.archetype === "nha-pho" && bp.floorLevel === 1 && room.areaM2 < 6)) {
            expect(
              kinds.has("shower_glass") || kinds.has("bathtub"),
              `${tc.label} ${room.id} missing shower_glass/bathtub`,
            ).toBe(true);
          }
        }

        // Bedrooms: bed_king/bed_queen + wardrobe
        if (room.id === "master" || room.id === "bed2" || room.id === "bed3" || room.id === "bed4") {
          expect(
            kinds.has("bed_king") || kinds.has("bed_queen"),
            `${tc.label} ${room.id} missing bed`,
          ).toBe(true);
          expect(kinds.has("wardrobe"), `${tc.label} ${room.id} missing wardrobe`).toBe(true);
        }

        // Strict room-wall containment (0 wall clipping) & pairwise non-overlap inside room
        for (let i = 0; i < rFixtures.length; i++) {
          const f = rFixtures[i];
          if (
            f.mx < room.mx - 0.05 ||
            f.my < room.my - 0.05 ||
            f.mx + f.mw > room.mx + room.mw + 0.05 ||
            f.my + f.md > room.my + room.md + 0.05
          ) {
            fixtureCollisions.push(
              `${tc.label}: fixture '${f.id}' (${f.mx},${f.my} ${f.mw}×${f.md}) clips wall of ${room.id} (${room.mx},${room.my} ${room.mw}×${room.md})`,
            );
          }

          // Verify zero fixtures block any doorway threshold opening (0.22m clearance band)
          for (const d of bp.doors) {
            const dx1 = d.orientation === "h" ? d.mx - d.widthM / 2 + 0.04 : d.mx - 0.22;
            const dx2 = d.orientation === "h" ? d.mx + d.widthM / 2 - 0.04 : d.mx + 0.22;
            const dy1 = d.orientation === "h" ? d.my - 0.22 : d.my - d.widthM / 2 + 0.04;
            const dy2 = d.orientation === "h" ? d.my + 0.22 : d.my + d.widthM / 2 - 0.04;
            const dox = Math.min(f.mx + f.mw, dx2) - Math.max(f.mx, dx1);
            const doy = Math.min(f.my + f.md, dy2) - Math.max(f.my, dy1);
            if (dox > 0.02 && doy > 0.02) {
              fixtureCollisions.push(
                `${tc.label}: fixture '${f.id}' blocks doorway '${d.id}' in ${room.id} (overlap=${dox.toFixed(2)}m×${doy.toFixed(2)}m)`,
              );
            }
          }

          // Appliances sunk ON top of kitchen_counter (sink/induction_stove) intentionally share counter rect; all other pairs must not overlap
          for (let j = i + 1; j < rFixtures.length; j++) {
            const g = rFixtures[j];
            const counterMountedPair =
              (f.kind === "kitchen_counter" && (g.kind === "sink" || g.kind === "induction_stove")) ||
              (g.kind === "kitchen_counter" && (f.kind === "sink" || f.kind === "induction_stove"));
            if (counterMountedPair) continue;

            const overlapX = Math.min(f.mx + f.mw, g.mx + g.mw) - Math.max(f.mx, g.mx);
            const overlapY = Math.min(f.my + f.md, g.my + g.md) - Math.max(f.my, g.my);
            if (overlapX > 0.05 && overlapY > 0.05) {
              fixtureCollisions.push(
                `${tc.label}: fixtures '${f.id}' and '${g.id}' collide in ${room.id} (overlap=${overlapX.toFixed(2)}m×${overlapY.toFixed(2)}m)`,
              );
            }
          }
        }
      }
      expect.soft(fixtureCollisions, `${tc.label} fixture collisions:\n${fixtureCollisions.join("\n")}`).toEqual([]);

      // Deduplicated wallSpans have doorway gaps subtracted (non-empty exterior & interior spans)
      expect(bp.wallSpans.some((ws) => ws.isExterior)).toBe(true);
      expect(bp.wallSpans.some((ws) => !ws.isExterior)).toBe(true);
    }

    // All 7 distinct BlueprintArchetypes verified
    expect(seenArchetypes.size).toBe(7);

    // Also verify all 22 real non-land LISTINGS produce 100% BFS-connected blueprints
    for (const l of LISTINGS.filter((item) => item.propertyType !== "dat-nen")) {
      const bp = generateArchitecturalBlueprint({
        area: l.area,
        bedrooms: l.bedrooms,
        bathrooms: l.bathrooms,
        propertyType: l.propertyType,
        floors: l.floors,
      });
      const adj = new Map<string, Set<string>>();
      for (const [a, b] of bp.doors.map((d) => d.connects)) {
        if (!adj.has(a)) adj.set(a, new Set());
        if (!adj.has(b)) adj.set(b, new Set());
        adj.get(a)!.add(b);
        adj.get(b)!.add(a);
      }
      const seen = new Set<string>([bp.entranceRoomId]);
      const q = [bp.entranceRoomId];
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const nxt of adj.get(cur) ?? []) {
          if (nxt !== "exterior" && !seen.has(nxt)) {
            seen.add(nxt);
            q.push(nxt);
          }
        }
      }
      expect(seen.size, `Listing ${l.id} has unreachable rooms`).toBe(bp.rooms.length);
    }
  });

  it("verifies GIS parcel footprints cover all 23 listings & 5 projects with valid onshore polygons and projected solar shadows", () => {
    expect(SERVICED_SHADOW_LAYER_ID).toBe("ancu-serviced-shadow");

    // 1. Explicit coverage of all 23 listings & 5 projects in PARCEL_FOOTPRINTS
    for (const l of LISTINGS) {
      const fp = PARCEL_FOOTPRINTS[l.id];
      expect(fp, `Missing PARCEL_FOOTPRINTS entry for listing ${l.id}`).toBeDefined();
      expect(fp.lotWidthM).toBeGreaterThanOrEqual(4);
      expect(fp.lotDepthM).toBeGreaterThanOrEqual(12);
      expect(fp.setbackM).toBeGreaterThan(0);
      expect(Number.isFinite(fp.bearingDeg)).toBe(true);

      const env = getBuildableSetbackEnvelope(fp);
      expect(env.widthM).toBeLessThan(fp.lotWidthM);
      expect(env.depthM).toBeLessThan(fp.lotDepthM);

      const ring = buildServicedParcelPolygon(
        { id: l.id, lat: l.lat, lng: l.lng, propertyType: l.propertyType, area: l.area, floors: l.floors },
        fp,
      );
      expect(ring.length).toBeGreaterThanOrEqual(5);
      expect(ring[0]).toEqual(ring[ring.length - 1]);

      // Onshore polygon vertex checks for every single parcel vertex
      for (const [vLng, vLat] of ring) {
        if (l.citySlug === "ha-noi") {
          const inWestLake = vLat >= 21.045 && vLat <= 21.074 && vLng >= 105.811 && vLng <= 105.824;
          expect(inWestLake, `Listing ${l.id} parcel vertex (${vLat},${vLng}) enters West Lake`).toBe(false);
        }
        if (l.citySlug === "da-nang") {
          const coastalLngCap = 108.2465 + Math.max(0, 16.064 - vLat) * 0.34;
          expect(vLng, `Đà Nẵng listing ${l.id} parcel vertex offshore in East Sea`).toBeLessThan(coastalLngCap);
          const inHanRiver = vLat >= 16.055 && vLat <= 16.085 && vLng >= 108.2254 && vLng <= 108.229;
          expect(inHanRiver, `Đà Nẵng listing ${l.id} parcel vertex enters Han River`).toBe(false);
        }
      }
      if (l.id === "1001") {
        for (const [vLng] of ring) expect(vLng).toBeGreaterThanOrEqual(106.7112);
      }
      if (l.id === "1002") {
        for (const [vLng] of ring) expect(vLng).toBeLessThanOrEqual(106.7072);
      }
    }

    for (const p of PROJECTS) {
      const fp = PARCEL_FOOTPRINTS[p.slug];
      expect(fp, `Missing PARCEL_FOOTPRINTS entry for project ${p.slug}`).toBeDefined();
      expect(fp.lotWidthM).toBeGreaterThanOrEqual(60);
      expect(fp.lotDepthM).toBeGreaterThanOrEqual(50);

      const ring = buildServicedParcelPolygon({ lat: p.lat, lng: p.lng, projectSlug: p.slug }, fp);
      expect(ring.length).toBeGreaterThanOrEqual(5);
      expect(ring[0]).toEqual(ring[ring.length - 1]);

      const shadowRing = buildSolarShadowPolygon({ lat: p.lat, lng: p.lng, projectSlug: p.slug }, fp, 110, 132);
      expect(shadowRing.length).toBeGreaterThanOrEqual(5);
      expect(shadowRing[0]).toEqual(shadowRing[shadowRing.length - 1]);
    }

    // Fallback for dynamic user-created listings + solar shadow GeoJSON collection
    const fallbackFp = resolveParcelFootprint({ id: "user-9999", lat: 10.78, lng: 106.7, propertyType: "nha-pho" });
    expect(fallbackFp.lotWidthM).toBeGreaterThan(0);

    // Custom user/admin GIS parcel overrides (bearingDeg including 0°, lotWidthM, lotDepthM) take priority over defaults
    const customUserParcel = resolveParcelFootprint({
      id: "user-custom-4501",
      lat: 10.7872,
      lng: 106.7295,
      districtSlug: "thu-duc",
      propertyType: "nha-pho",
      area: 160,
      bearingDeg: -42,
      lotWidthM: 8,
      lotDepthM: 20,
    });
    expect(customUserParcel.bearingDeg).toBe(-42);
    expect(customUserParcel.lotWidthM).toBe(8);
    expect(customUserParcel.lotDepthM).toBe(20);
    expect(customUserParcel.parcelShape).toBe("rect");
    expect(customUserParcel.setbackM).toBeLessThanOrEqual(0.55);

    // Explicit bearingDeg: 0 (due North) overrides non-zero regional/seed street bearing instead of falling through falsy check
    const zeroBearingParcel = resolveParcelFootprint({
      id: "1001",
      lat: 10.778,
      lng: 106.713,
      propertyType: "can-ho",
      bearingDeg: 0,
      lotWidthM: 110,
      lotDepthM: 90,
    });
    expect(zeroBearingParcel.bearingDeg).toBe(0);
    expect(zeroBearingParcel.lotWidthM).toBe(110);
    expect(zeroBearingParcel.lotDepthM).toBe(90);

    // Providing only lotWidthM + area on low-rise lot (`dat-nen`) auto-derives lotDepthM = area / lotWidthM
    const derivedDepthParcel = resolveParcelFootprint({
      id: "user-land-4502",
      lat: 16.06,
      lng: 108.22,
      propertyType: "dat-nen",
      area: 126,
      bearingDeg: 18,
      lotWidthM: 6,
    });
    expect(derivedDepthParcel.bearingDeg).toBe(18);
    expect(derivedDepthParcel.lotWidthM).toBe(6);
    expect(derivedDepthParcel.lotDepthM).toBe(21);

    const shadowGeo = buildServicedShadowGeoJSON(
      LISTINGS.slice(0, 5).map((l) => ({
        id: l.id,
        lat: l.lat,
        lng: l.lng,
        label: "test",
        propertyType: l.propertyType,
        floors: l.floors,
      })),
      "1001",
    );
    expect(shadowGeo.features).toHaveLength(5);
    expect(shadowGeo.features[0].properties?.kind).toBe("shadow");
    expect(shadowGeo.features[0].properties?.shadowOffsetM).toBeGreaterThan(20);
  });

  it("verifies 20 Unified PropertyImageSets (3 per project + 5 standalone), 24 seamless 2048x1024 panoramas, 16 MP4 videos, zero cross-listing media sharing & 84/84 disjoint photos", async () => {
    expect(Object.keys(PROJECT_UNIT_SETS)).toHaveLength(5);
    expect(STANDALONE_PROPERTY_SETS).toHaveLength(5);
    expect(PROPERTY_IMAGE_SETS).toHaveLength(20);

    // 1. All 5 projects return exactly 3 cohesive unit sets with valid disk assets
    for (const p of PROJECTS) {
      const sets = getProjectUnitSets(p.slug);
      expect(sets, `Project ${p.slug} must return 3 unit PropertyImageSets`).toHaveLength(3);
      const codes = new Set(sets.map((s) => s.unitCode));
      expect(codes.size).toBe(3);

      for (const s of sets) {
        expect(s.projectSlug).toBe(p.slug);
        expect(s.typicalAreaM2).toBeGreaterThan(25);
        expect(s.materialSpecs.length).toBeGreaterThanOrEqual(3);
        expect(s.images.length).toBeGreaterThanOrEqual(3);
        for (const imgPath of s.images) {
          const full = join(publicDir, imgPath.replace(/^\/+/, ""));
          expect(existsSync(full), `Missing PropertyImageSet image ${imgPath} in ${s.id}`).toBe(true);
          expect(statSync(full).size).toBeGreaterThan(5_000);
        }
        const vidFull = join(publicDir, s.videoUrl.replace(/^\/+/, ""));
        expect(existsSync(vidFull), `Missing PropertyImageSet video ${s.videoUrl} in ${s.id}`).toBe(true);
        expect(statSync(vidFull).size).toBeGreaterThan(50_000);

        expect(s.tourScenes.length).toBeGreaterThanOrEqual(3);
        for (const scene of s.tourScenes) {
          const sFull = join(publicDir, scene.src.replace(/^\/+/, ""));
          expect(existsSync(sFull), `Missing tourScene asset ${scene.src} in ${s.id}`).toBe(true);
          expect(scene.hotspots?.length ?? 0).toBeGreaterThan(0);
        }
      }
    }

    // 2. Every standalone set & all 23 listings map to a valid PropertyImageSet
    for (const s of STANDALONE_PROPERTY_SETS) {
      for (const imgPath of s.images) {
        expect(existsSync(join(publicDir, imgPath.replace(/^\/+/, "")))).toBe(true);
      }
      expect(existsSync(join(publicDir, s.videoUrl.replace(/^\/+/, "")))).toBe(true);
    }
    for (const l of LISTINGS) {
      const mapped = getListingPropertySet(l.id);
      expect(mapped, `Listing ${l.id} missing getListingPropertySet mapping`).toBeDefined();
    }
    for (const pt of ["can-ho", "nha-pho", "biet-thu", "van-phong", "dat-nen"] as const) {
      expect(getPropertySetsByType(pt).length).toBeGreaterThan(0);
    }

    // 3. All 24 panoramas (9 PANORAMA_ATLAS + 3 ARCHETYPE_PANORAMAS + 12 UNIT_PANORAMAS) are distinct 2048x1024 2:1 panoramas
    const all24Panos = [
      ...Object.values(PANORAMA_ATLAS),
      ...Object.values(ARCHETYPE_PANORAMAS),
      ...Object.values(UNIT_PANORAMAS),
    ];
    expect(all24Panos).toHaveLength(24);
    expect(new Set(all24Panos).size).toBe(24);

    for (const webPath of all24Panos) {
      const full = join(publicDir, webPath.replace(/^\/+/, ""));
      expect(existsSync(full), `Missing panorama: ${webPath}`).toBe(true);
      const meta = await sharp(full).metadata();
      expect(meta.width, `${webPath} width must be 2048`).toBe(2048);
      expect(meta.height, `${webPath} height must be 1024`).toBe(1024);
    }

    // 4. All 16 H.264 MP4 videos (8 VIDEO_TOURS + 8 UNIT_VIDEO_TOURS) exist and are non-empty (>50KB)
    const all16Videos = [...Object.values(VIDEO_TOURS), ...Object.values(UNIT_VIDEO_TOURS)];
    expect(all16Videos).toHaveLength(16);
    expect(new Set(all16Videos).size).toBe(16);
    for (const vidPath of all16Videos) {
      const full = join(publicDir, vidPath.replace(/^\/+/, ""));
      expect(existsSync(full), `Missing video: ${vidPath}`).toBe(true);
      expect(statSync(full).size, `Video too small: ${vidPath}`).toBeGreaterThan(50_000);
    }

    // 5. ZERO media path (photo, panorama, tourScene, or video) shared between ANY two listings
    const listingById = new Map(LISTINGS.map((l) => [l.id, l]));
    const seenPanos = new Map<string, string>();
    const seenVideos = new Map<string, string>();
    const seenTourAssets = new Map<string, string>();

    for (const l of LISTINGS) {
      if (l.videoUrl) {
        expect(
          seenVideos.has(l.videoUrl),
          `Video ${l.videoUrl} shared between listing ${seenVideos.get(l.videoUrl)} and ${l.id}`,
        ).toBe(false);
        seenVideos.set(l.videoUrl, l.id);
      }
      if (l.tourScenes && l.tourScenes.length > 0) {
        const pano = l.tourScenes[0].src;
        expect(
          seenPanos.has(pano),
          `Panorama ${pano} shared between listing ${seenPanos.get(pano)} and ${l.id}`,
        ).toBe(false);
        seenPanos.set(pano, l.id);
        for (const sc of l.tourScenes) {
          expect(
            seenTourAssets.has(sc.src),
            `Tour asset ${sc.src} shared between listing ${seenTourAssets.get(sc.src)} and ${l.id}`,
          ).toBe(false);
          seenTourAssets.set(sc.src, l.id);
        }
      }
    }
    expect(seenPanos.size).toBe(22);
    expect(seenVideos.size).toBe(15);

    // Verify dedicated unit panorama & video assignments
    expect(listingById.get("1005")!.tourScenes![0].src).toBe(PANORAMA_ATLAS.masteri);
    expect(listingById.get("1011")!.tourScenes![0].src).toBe(ARCHETYPE_PANORAMAS.office);
    expect(listingById.get("2002")!.tourScenes![0].src).toBe(PANORAMA_ATLAS.tayhoCondo);
    for (const [id, expectedPano] of Object.entries(UNIT_PANORAMAS)) {
      expect(listingById.get(id)!.tourScenes![0].src, `Listing ${id} pano mismatch`).toBe(expectedPano);
    }
    for (const [id, expectedVideo] of Object.entries(UNIT_VIDEO_TOURS)) {
      expect(listingById.get(id)!.videoUrl, `Listing ${id} video mismatch`).toBe(expectedVideo);
    }
    expect(listingById.get("3003")!.has3dTour).toBe(false);
    expect(listingById.get("3003")!.tourScenes).toBeUndefined();

    // 6. Legacy unreferenced project files removed (only *-2027.jpg remain)
    for (const p of PROJECTS) {
      for (const legacy of ["cover.jpg", "masterplan.jpg", "amenity.jpg"]) {
        const legacyPath = join(publicDir, "images", "projects", p.slug, legacy);
        expect(existsSync(legacyPath), `Legacy project image still exists: ${legacyPath}`).toBe(false);
      }
    }

    // Re-confirm 84/84 unit + project URLs remain 100% disjoint
    const combined84 = [...LISTINGS.flatMap((l) => l.images), ...PROJECTS.flatMap((p) => p.images)];
    expect(combined84).toHaveLength(84);
    expect(new Set(combined84).size).toBe(84);
  });
});
