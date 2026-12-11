import { cacheLife, cacheTag } from "next/cache";
import { isDemoSeedEnabled } from "./config-diagnostics";
import { AGENTS } from "./data/agents";
import { LISTINGS } from "./data/listings";
import { getAreaMarketStat } from "./data/market";
import { hasStructure, interpretQuery } from "./nl-search";
import { estimatePropertyValue } from "./valuation";
import {
  readStore,
  type ConversationRecord,
  type LeadRecord,
  type ListingReportRecord,
  type ManagedUserRecord,
  type OrderRecord,
  type PromoCodeRecord,
  type ServicePlanRecord,
  type StoredArticle,
  type StoredListing,
} from "./store";
import type { Agent, Listing, Project, SearchFilters, SearchResult } from "./types";
import { normalizeText } from "./utils";

function activeListings(): Listing[] {
  const store = readStore();
  const approvedCustom: Listing[] = store.customListings
    .filter((l) => l.moderationStatus === "active" && !l.archived && !store.listingOverrides[l.id]?.hidden)
    .map((l) => ({
      ...l,
      views: l.views + (store.listingViews?.[l.id] ?? 0),
    }));
  if (!isDemoSeedEnabled()) {
    return approvedCustom;
  }
  const mergedSeeds = LISTINGS.filter((l) => !store.listingOverrides[l.id]?.hidden).map((l) => {
    const ov = store.listingOverrides[l.id];
    const extraViews = store.listingViews?.[l.id] ?? 0;
    return {
      ...l,
      ...(ov?.tier ? { tier: ov.tier } : {}),
      views: l.views + extraViews,
    };
  });
  return [...approvedCustom, ...mergedSeeds];
}

/**
 * Lớp truy cập dữ liệu. UI chỉ gọi các hàm ở đây.
 * Hiện đọc từ dữ liệu mẫu; sau này thay thân hàm bằng truy vấn
 * PostgreSQL (PostGIS) / Typesense mà không phải sửa component.
 */

function haystack(l: Listing): string {
  return normalizeText(
    [l.title, l.description, l.address, l.ward, l.district, l.city, l.project ?? "", ...l.amenities].join(" "),
  );
}

const SALE_PRICE_THRESHOLD = 300_000_000;

export function applyFilters(items: Listing[], f: SearchFilters): Listing[] {
  // Khoảng giá tính bằng tỷ ngầm hiểu là mua bán, bằng triệu là cho thuê
  const impliedTx: SearchFilters["transaction"] =
    f.transaction ??
    ((f.minPrice ?? 0) >= SALE_PRICE_THRESHOLD || (f.maxPrice ?? 0) >= SALE_PRICE_THRESHOLD
      ? "ban"
      : f.maxPrice || f.minPrice
        ? "thue"
        : undefined);
  return items.filter((l) => {
    if (impliedTx && l.transaction !== impliedTx) return false;
    if (f.propertyType && l.propertyType !== f.propertyType) return false;
    if (f.city && l.citySlug !== f.city) return false;
    if (f.district && l.districtSlug !== f.district) return false;
    if (f.minPrice && l.price < f.minPrice) return false;
    if (f.maxPrice && l.price > f.maxPrice) return false;
    if (f.minArea && l.area < f.minArea) return false;
    if (f.maxArea && l.area > f.maxArea) return false;
    if (f.bedrooms && l.bedrooms < f.bedrooms) return false;
    return true;
  });
}

export function sortListings(
  items: Listing[],
  sort: SearchFilters["sort"],
  transaction?: SearchFilters["transaction"],
): Listing[] {
  const sorted = [...items];
  const groupByTx = !transaction;
  const txRank = (l: Listing) => (l.transaction === "ban" ? 0 : 1);

  switch (sort) {
    case "gia-tang":
      return sorted.sort(
        (a, b) => (groupByTx ? txRank(a) - txRank(b) : 0) || a.price - b.price,
      );
    case "gia-giam":
      return sorted.sort(
        (a, b) => (groupByTx ? txRank(a) - txRank(b) : 0) || b.price - a.price,
      );
    case "dien-tich":
      return sorted.sort((a, b) => b.area - a.area);
    default:
      // Mới nhất, ưu tiên tin VIP
      return sorted.sort(
        (a, b) =>
          Number(b.tier === "vip") - Number(a.tier === "vip") || b.postedAt.localeCompare(a.postedAt),
      );
  }
}

export async function searchListings(input: SearchFilters): Promise<SearchResult> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const { q, ...explicit } = input;
  let interpreted: SearchFilters | undefined;
  let filters: SearchFilters = explicit;
  let freeText: string[] = [];

  if (q?.trim()) {
    const parsed = interpretQuery(q);
    if (hasStructure(parsed)) {
      interpreted = parsed;
      // Bộ lọc người dùng chọn tay luôn được ưu tiên hơn phần AI suy luận
      filters = { ...parsed, ...stripEmpty(explicit) };
    } else {
      freeText = normalizeText(q)
        .split(" ")
        .filter((t) => t.length >= 2);
    }
  }

  let items = applyFilters(activeListings(), filters);

  if (freeText.length) {
    items = items.filter((l) => {
      const h = haystack(l);
      return freeText.every((t) => h.includes(t));
    });
  }

  const keywords = filters.keywords ?? [];
  if (keywords.length) {
    const scored = items.map((l) => {
      const h = haystack(l);
      return { l, score: keywords.filter((k) => h.includes(k)).length };
    });
    const all = scored.filter((s) => s.score === keywords.length);
    // Nếu không tin nào khớp đủ mọi mong muốn, nới lỏng: khớp ít nhất 1, xếp theo độ phù hợp
    items = (all.length ? all : scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score)).map(
      (s) => s.l,
    );
    if (!all.length) return { items, total: items.length, interpreted };
  }

  items = sortListings(items, filters.sort, filters.transaction);
  return { items, total: items.length, interpreted };
}

function stripEmpty(f: SearchFilters): SearchFilters {
  return Object.fromEntries(
    Object.entries(f).filter(([, v]) => v !== undefined && v !== "" && v !== null),
  ) as SearchFilters;
}

export async function getListingBySlug(slug: string): Promise<Listing | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings", `listing-${slug}`);
  // Chỉ tin đã duyệt (active, không lưu trữ, không bị admin ẩn) mới được hiển thị công khai.
  return activeListings().find((l) => l.slug === slug);
}

export type ListingPreviewState = "pending" | "draft" | "rejected" | "archived" | "hidden";

export interface ListingPreview {
  listing: Listing;
  state: ListingPreviewState;
  ownerId?: string;
  rejectionReason?: string;
}

/**
 * Tin chưa công khai (chờ duyệt, nháp, bị từ chối, đã lưu trữ hoặc bị admin ẩn).
 * Chỉ dùng cho chế độ xem trước của chủ tin / kiểm duyệt viên / admin — trang gọi hàm này
 * BẮT BUỘC kiểm tra quyền trước khi hiển thị, và phải đặt noindex.
 */
export async function getListingPreviewBySlug(slug: string): Promise<ListingPreview | undefined> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", `listing-${slug}`);
  const store = readStore();
  const found = store.customListings.find((l) => l.slug === slug);
  if (found) {
    const state: ListingPreviewState | null = store.listingOverrides[found.id]?.hidden
      ? "hidden"
      : found.archived
        ? "archived"
        : found.moderationStatus === "active"
          ? null
          : found.moderationStatus;
    if (!state) return undefined;
    return {
      listing: { ...found, views: found.views + (store.listingViews?.[found.id] ?? 0) },
      state,
      ownerId: found.ownerId ?? found.agent.id,
      rejectionReason: found.rejectionReason,
    };
  }
  if (isDemoSeedEnabled()) {
    const hiddenSeed = LISTINGS.find((l) => l.slug === slug && store.listingOverrides[l.id]?.hidden);
    if (hiddenSeed) {
      const ov = store.listingOverrides[hiddenSeed.id];
      return {
        listing: {
          ...hiddenSeed,
          ...(ov?.tier ? { tier: ov.tier } : {}),
          views: hiddenSeed.views + (store.listingViews?.[hiddenSeed.id] ?? 0),
        },
        state: "hidden",
        ownerId: hiddenSeed.agent.id,
      };
    }
  }
  return undefined;
}

/** Kiểm tra tồn tại tin công khai theo id (dùng cho API ghi nhận lượt xem). */
export function isPublicListingId(id: string): boolean {
  return activeListings().some((l) => l.id === id);
}

export async function getAllListingSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  return activeListings().map((l) => l.slug);
}

export async function getAllListings(): Promise<Listing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  return activeListings();
}

export async function getFeaturedListings(limit = 8): Promise<Listing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  return sortListings(
    activeListings().filter((l) => l.tier === "vip"),
    "moi-nhat",
  ).slice(0, limit);
}

export async function getSimilarListings(listing: Listing, limit = 4): Promise<Listing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  return activeListings()
    .filter((l) => l.id !== listing.id && l.transaction === listing.transaction)
    .map((l) => {
      const ratio = listing.price > 0 && l.price > 0 ? l.price / listing.price : 1;
      return {
        l,
        score:
          // Ưu tiên tầm giá tương đương (0,5x – 2x) trước mọi tiêu chí khác
          (ratio >= 0.5 && ratio <= 2 ? 10 : 0) +
          (l.propertyType === listing.propertyType ? 3 : 0) +
          (l.districtSlug === listing.districtSlug ? 2 : 0) +
          (l.citySlug === listing.citySlug ? 2 : 0) -
          Math.abs(Math.log(ratio)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.l);
}

export interface CityStat {
  citySlug: string;
  count: number;
  avgPricePerM2: number;
}

export async function getCityStats(): Promise<CityStat[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  const map = new Map<string, { count: number; sum: number; n: number }>();
  for (const l of activeListings()) {
    const s = map.get(l.citySlug) ?? { count: 0, sum: 0, n: 0 };
    s.count += 1;
    if (l.transaction === "ban" && l.propertyType === "can-ho" && l.area > 0) {
      s.sum += l.price / l.area;
      s.n += 1;
    }
    map.set(l.citySlug, s);
  }
  return [...map.entries()].map(([citySlug, s]) => ({
    citySlug,
    count: s.count,
    avgPricePerM2: s.n ? s.sum / s.n : 0,
  }));
}

export interface Valuation {
  estimate: number;
  low: number;
  high: number;
  pricePerM2: number;
  diffPercent: number;
  comps: number;
  scope: string;
}

export function computeValuationFromListings(
  listing: Listing,
  allActive: Listing[],
): Valuation | null {
  if (listing.transaction !== "ban" || listing.area <= 0) return null;

  const base = allActive.filter(
    (l) =>
      l.id !== listing.id &&
      l.transaction === "ban" &&
      l.propertyType === listing.propertyType &&
      l.area > 0,
  );
  const scopes: [string, Listing[]][] = [
    [listing.district, base.filter((l) => l.districtSlug === listing.districtSlug)],
    [listing.city, base.filter((l) => l.citySlug === listing.citySlug)],
  ];
  const found = scopes.find(([, comps]) => comps.length >= 1);
  if (!found) {
    const viewText = normalizeText([listing.title, listing.description, ...listing.amenities].join(" "));
    const viewPremium = /song|bien|ho tay|view ho/.test(viewText)
      ? "river-sea"
      : /cong vien|park/.test(viewText)
        ? "park"
        : "none";
    const avm = estimatePropertyValue(
      {
        citySlug: listing.citySlug,
        districtSlug: listing.districtSlug,
        propertyType: listing.propertyType,
        area: listing.area,
        bedrooms: listing.bedrooms,
        legal: listing.legal,
        furnished: listing.furnished,
        viewPremium,
      },
      { liveListings: allActive.filter((l) => l.id !== listing.id) },
    );
    const areaStat = getAreaMarketStat(listing.districtSlug, listing.citySlug);
    const perM2 = avm.pricePerM2Vnd;
    const blended = perM2 * 0.6 + (listing.price / listing.area) * 0.4;
    const estimate = Math.round(blended * listing.area);
    const peerCount = allActive.filter(
      (l) =>
        l.id !== listing.id &&
        l.transaction === "ban" &&
        l.area > 0 &&
        (l.districtSlug === listing.districtSlug || l.citySlug === listing.citySlug),
    ).length;

    return {
      estimate,
      low: Math.round(estimate * 0.92),
      high: Math.round(estimate * 1.08),
      pricePerM2: perM2,
      diffPercent: ((listing.price - estimate) / estimate) * 100,
      comps: Math.max(1, avm.liveCompsCount || peerCount),
      scope: areaStat?.district ?? listing.district,
    };
  }

  const [scope, comps] = found;
  const perM2 = comps.reduce((sum, l) => sum + l.price / l.area, 0) / comps.length;
  // Kết hợp đơn giá khu vực với chính giá rao để giảm nhiễu khi ít dữ liệu
  const blended = perM2 * 0.6 + (listing.price / listing.area) * 0.4;
  const estimate = blended * listing.area;
  return {
    estimate,
    low: estimate * 0.92,
    high: estimate * 1.08,
    pricePerM2: perM2,
    diffPercent: ((listing.price - estimate) / estimate) * 100,
    comps: comps.length,
    scope,
  };
}

/**
 * AI định giá (MVP): so sánh đơn giá/m² với các BĐS tương đồng.
 * Giai đoạn 3: thay bằng mô hình AVM huấn luyện trên dữ liệu giao dịch thực.
 */
export async function getValuation(listing: Listing): Promise<Valuation | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings");
  return computeValuationFromListings(listing, activeListings());
}

export interface ProjectWithCount extends Project {
  listingCount: number;
}

export async function getAllProjects(): Promise<ProjectWithCount[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("projects", "listings");
  const allListings = activeListings();
  return readStore().projects.map((p) => ({
    ...p,
    listingCount: allListings.filter((l) => l.projectSlug === p.slug).length,
  }));
}

export async function getAllProjectSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("projects");
  return readStore().projects.map((p) => p.slug);
}

export async function getProjectBySlug(slug: string): Promise<Project | undefined> {
  "use cache";
  cacheLife("minutes");
  cacheTag("projects", `project-${slug}`);
  return readStore().projects.find((p) => p.slug === slug);
}

export async function getPublishedArticles(): Promise<StoredArticle[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("articles");
  return readStore().articles.filter((a) => (a.status ?? "published") === "published");
}

export async function getPublishedArticleSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("articles");
  return readStore()
    .articles.filter((a) => (a.status ?? "published") === "published")
    .map((a) => a.slug);
}

export async function getPublishedArticleBySlug(slug: string): Promise<StoredArticle | undefined> {
  "use cache";
  cacheLife("minutes");
  cacheTag("articles", `article-${slug}`);
  return readStore().articles.find((a) => a.slug === slug && (a.status ?? "published") === "published");
}

export async function getPublicServicePlans(): Promise<ServicePlanRecord[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("plans");
  return readStore().servicePlans.filter((p) => p.active);
}

export async function getActivePromoCodes(): Promise<PromoCodeRecord[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("plans");
  return readStore().promoCodes.filter((c) => c.active && c.uses < c.maxUses);
}

export async function getListingsByProject(projectSlug: string): Promise<Listing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings", `project-listings-${projectSlug}`);
  return sortListings(
    activeListings().filter((l) => l.projectSlug === projectSlug),
    "moi-nhat",
  );
}

export interface AgentWithStats extends Agent {
  listingCount: number;
  areas: string[];
}

function toAgentProfile(user: ManagedUserRecord): Agent {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    company: user.company,
    verified: user.kycStatus === "verified",
    licenseNo: user.licenseNo,
    responseRate: 95,
  };
}

export async function getAllAgents(): Promise<AgentWithStats[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings", "admin");
  const all = activeListings();
  const verifiedAgents: Agent[] = isDemoSeedEnabled()
    ? Object.values(AGENTS).filter((a) => a.verified)
    : readStore()
        .users.filter((u) => u.role === "agent" && u.kycStatus === "verified" && !u.locked)
        .map(toAgentProfile);

  return verifiedAgents.map((a) => {
    const mine = all.filter((l) => l.agent.id === a.id);
    return {
      ...a,
      listingCount: mine.length,
      areas: Array.from(new Set(mine.map((l) => `${l.district}, ${l.city}`))),
    };
  });
}

export async function getAgentById(id: string): Promise<{ agent: Agent; listings: Listing[] } | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("listings", "admin");
  const agent: Agent | undefined = isDemoSeedEnabled()
    ? Object.values(AGENTS).find((a) => a.id === id)
    : (() => {
        const matched = readStore().users.find(
          (u) => u.id === id && u.role === "agent" && u.kycStatus === "verified" && !u.locked,
        );
        return matched ? toAgentProfile(matched) : undefined;
      })();
  if (!agent) return undefined;
  const listings = sortListings(
    activeListings().filter((l) => l.agent.id === id),
    "moi-nhat",
  );
  return { agent, listings };
}

export async function getConversations(): Promise<ConversationRecord[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("chat");
  return readStore().conversations;
}

export async function getCrmDashboardData(): Promise<{
  leads: LeadRecord[];
  customListings: StoredListing[];
  managedListings: Listing[];
  orders: OrderRecord[];
  reports: ListingReportRecord[];
}> {
  "use cache";
  cacheLife("minutes");
  cacheTag("crm", "listings");
  const store = readStore();
  return {
    leads: store.leads,
    customListings: store.customListings,
    managedListings: activeListings().slice(0, 10),
    orders: store.orders,
    reports: store.reports,
  };
}
