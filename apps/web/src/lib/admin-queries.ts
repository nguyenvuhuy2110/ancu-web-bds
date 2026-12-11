import { isDemoSeedEnabled } from "./config-diagnostics";
import { AGENTS } from "./data/agents";
import { LISTINGS } from "./data/listings";
import { checkListingCompliance, type ComplianceReport } from "./listing-compliance";
import {
  readStore,
  type AgentReviewRecord,
  type AuditLogRecord,
  type ContactMessageRecord,
  type KycSubmissionRecord,
  type LeadRecord,
  type ListingReportRecord,
  type ManagedUserRecord,
  type ModerationStatus,
  type OrderRecord,
  type PaymentProvider,
  type PlatformSettings,
  type PromoCodeRecord,
  type ServicePlanRecord,
  type StoreData,
  type StoredArticle,
} from "./store";
import type { Listing, Project } from "./types";
import { normalizeText } from "./utils";

export interface AdminListingItem extends Listing {
  source: "custom" | "seed";
  moderationStatus: ModerationStatus;
  hidden: boolean;
  sold: boolean;
  archived: boolean;
  ownerId?: string;
  rejectionReason?: string;
  expiresAt?: string;
}

export interface AdminNavBadges {
  pendingModeration: number;
  openReports: number;
  pendingKyc: number;
  openContacts: number;
}

export interface ActivityDayPoint {
  date: string;
  label: string;
  listings: number;
  leads: number;
  revenueK: number;
}

export interface AdminDashboardData {
  kpis: {
    activeListings: number;
    totalListings: number;
    pendingModeration: number;
    openReports: number;
    totalLeads: number;
    highQualityLeads: number;
    paidRevenueVnd: number;
    paidOrdersCount: number;
    pendingKyc: number;
    openContacts: number;
    totalUsers: number;
  };
  activity30d: ActivityDayPoint[];
  pendingListings: AdminListingItem[];
  openReports: ListingReportRecord[];
  pendingKycs: KycSubmissionRecord[];
  openContacts: ContactMessageRecord[];
  recentLogs: AuditLogRecord[];
  systemHealth: {
    storeStatus: "ok";
    totalProjects: number;
    publishedArticles: number;
    totalArticles: number;
    activePlans: number;
    activePromos: number;
    bannedKeywordsCount: number;
    autoApproveMinScore: number;
    maintenanceMode: boolean;
  };
}

export interface ModerationQueueItem {
  listing: AdminListingItem;
  compliance: ComplianceReport;
  bannedHits: string[];
}

export interface AdminProjectWithCount extends Project {
  listingCount: number;
}

export interface AdminUserWithStats extends ManagedUserRecord {
  listingsCount: number;
  leadsCount: number;
  ordersCount: number;
}

export interface AdminOrdersData {
  orders: OrderRecord[];
  stats: {
    totalPaidVnd: number;
    totalPendingVnd: number;
    totalRefundedVnd: number;
    paidCount: number;
    pendingCount: number;
    refundedCount: number;
    byProvider: Record<PaymentProvider, { count: number; amount: number }>;
  };
}

export function mergeAllAdminListings(store: StoreData): AdminListingItem[] {
  const customItems: AdminListingItem[] = store.customListings.map((l) => ({
    ...l,
    source: "custom",
    hidden: Boolean(l.archived),
    sold: Boolean(l.sold),
    archived: Boolean(l.archived),
  }));

  const customIds = new Set(customItems.map((l) => l.id));

  const seedItems: AdminListingItem[] = isDemoSeedEnabled()
    ? LISTINGS.filter((l) => !customIds.has(l.id)).map((l) => {
        const ov = store.listingOverrides[l.id];
        return {
          ...l,
          tier: ov?.tier ?? l.tier,
          source: "seed",
          moderationStatus: "active",
          hidden: Boolean(ov?.hidden),
          sold: Boolean(ov?.sold),
          archived: Boolean(ov?.hidden),
          expiresAt: ov?.expiresAt,
          ownerId: l.agent.id,
        };
      })
    : [];

  return [...customItems, ...seedItems].sort((a, b) => {
    const aPending = a.moderationStatus === "pending" ? 1 : 0;
    const bPending = b.moderationStatus === "pending" ? 1 : 0;
    if (aPending !== bPending) return bPending - aPending;
    return b.postedAt.localeCompare(a.postedAt) || b.id.localeCompare(a.id);
  });
}

export async function getAdminNavBadges(): Promise<AdminNavBadges> {
  const store = readStore();
  return {
    pendingModeration: store.customListings.filter((l) => l.moderationStatus === "pending").length,
    openReports: store.reports.filter((r) => r.status === "open").length,
    pendingKyc: store.kycSubmissions.filter((k) => k.status === "pending").length,
    openContacts: store.contactMessages.filter((c) => c.status === "open").length,
  };
}

function build30DayActivity(
  allListings: AdminListingItem[],
  leads: LeadRecord[],
  orders: OrderRecord[],
): ActivityDayPoint[] {
  // Neo mốc ngày theo dữ liệu mới nhất để biểu đồ luôn ổn định (không gọi Date.now() khi render)
  const timestamps: number[] = [];
  for (const l of allListings) {
    const t = Date.parse(l.postedAt);
    if (!Number.isNaN(t)) timestamps.push(t);
  }
  for (const lead of leads) {
    const t = Date.parse(lead.createdAt);
    if (!Number.isNaN(t)) timestamps.push(t);
  }
  for (const o of orders) {
    const t = Date.parse(o.createdAt);
    if (!Number.isNaN(t)) timestamps.push(t);
  }

  const anchorMs = timestamps.length > 0 ? Math.max(...timestamps) : Date.parse("2026-12-05T00:00:00.000Z");
  const anchorDate = new Date(anchorMs);
  anchorDate.setUTCHours(0, 0, 0, 0);

  const listingByDay = new Map<string, number>();
  for (const l of allListings) {
    const key = l.postedAt.slice(0, 10);
    listingByDay.set(key, (listingByDay.get(key) ?? 0) + 1);
  }

  const leadByDay = new Map<string, number>();
  for (const lead of leads) {
    const key = lead.createdAt.slice(0, 10);
    leadByDay.set(key, (leadByDay.get(key) ?? 0) + 1);
  }

  const revByDay = new Map<string, number>();
  for (const o of orders) {
    if (o.status !== "paid") continue;
    const key = o.createdAt.slice(0, 10);
    revByDay.set(key, (revByDay.get(key) ?? 0) + Math.round(o.amount / 1000));
  }

  const seedDemo = isDemoSeedEnabled();
  const points: ActivityDayPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(anchorDate.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    // Kết hợp dữ liệu thật trong store với đường nền vận hành mẫu ổn định khi bật chế độ demo
    const wave = (i * 7 + d.getUTCDate() * 3) % 5;
    const baseListings = seedDemo ? 2 + (wave % 4) : 0;
    const baseLeads = seedDemo ? 3 + ((i * 5 + 2) % 6) : 0;
    const baseRevenueK = seedDemo ? (wave >= 2 ? 199 : 0) + (i % 4 === 0 ? 499 : 0) : 0;

    points.push({
      date: iso,
      label,
      listings: baseListings + (listingByDay.get(iso) ?? 0),
      leads: baseLeads + (leadByDay.get(iso) ?? 0),
      revenueK: baseRevenueK + (revByDay.get(iso) ?? 0),
    });
  }

  return points;
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const store = readStore();
  const allListings = mergeAllAdminListings(store);
  const activeListings = allListings.filter(
    (l) => l.moderationStatus === "active" && !l.hidden && !l.sold,
  ).length;
  const pendingListings = allListings.filter((l) => l.moderationStatus === "pending");
  const openReports = store.reports.filter((r) => r.status === "open");
  const pendingKycs = store.kycSubmissions.filter((k) => k.status === "pending");
  const openContacts = store.contactMessages.filter((c) => c.status === "open");
  const paidOrders = store.orders.filter((o) => o.status === "paid");

  return {
    kpis: {
      activeListings,
      totalListings: allListings.length,
      pendingModeration: pendingListings.length,
      openReports: openReports.length,
      totalLeads: store.leads.length,
      highQualityLeads: store.leads.filter((l) => l.aiScore >= 80).length,
      paidRevenueVnd: paidOrders.reduce((sum, o) => sum + o.amount, 0),
      paidOrdersCount: paidOrders.length,
      pendingKyc: pendingKycs.length,
      openContacts: openContacts.length,
      totalUsers: store.users.length,
    },
    activity30d: build30DayActivity(allListings, store.leads, store.orders),
    pendingListings: pendingListings.slice(0, 6),
    openReports: openReports.slice(0, 6),
    pendingKycs: pendingKycs.slice(0, 6),
    openContacts: openContacts.slice(0, 6),
    recentLogs: store.auditLogs.slice(0, 8),
    systemHealth: {
      storeStatus: "ok",
      totalProjects: store.projects.length,
      publishedArticles: store.articles.filter((a) => (a.status ?? "published") === "published").length,
      totalArticles: store.articles.length,
      activePlans: store.servicePlans.filter((p) => p.active).length,
      activePromos: store.promoCodes.filter((p) => p.active).length,
      bannedKeywordsCount: store.settings.bannedKeywords.length,
      autoApproveMinScore: store.settings.autoApproveMinScore,
      maintenanceMode: store.settings.maintenanceMode,
    },
  };
}

export async function getAdminListings(): Promise<AdminListingItem[]> {
  const store = readStore();
  return mergeAllAdminListings(store);
}

function evaluateListingForModeration(
  listing: AdminListingItem,
  bannedKeywords: string[],
): ModerationQueueItem {
  const compliance = checkListingCompliance({
    title: listing.title,
    description: listing.description,
    priceVnd: listing.price,
    area: listing.area,
    transaction: listing.transaction,
    propertyType: listing.propertyType,
    citySlug: listing.citySlug,
    districtSlug: listing.districtSlug,
    photoCount: listing.images.length,
  });

  const normText = normalizeText(`${listing.title} ${listing.description}`);
  const bannedHits = bannedKeywords.filter((kw) => {
    const clean = normalizeText(kw);
    return clean.length > 0 && normText.includes(clean);
  });

  return {
    listing,
    compliance,
    bannedHits,
  };
}

export async function getAdminModerationQueue(): Promise<{
  pending: ModerationQueueItem[];
  rejected: ModerationQueueItem[];
  recentActive: ModerationQueueItem[];
  autoApproveMinScore: number;
  bannedKeywords: string[];
}> {
  const store = readStore();
  const all = mergeAllAdminListings(store);
  const bannedKeywords = store.settings.bannedKeywords;

  const pending = all
    .filter((l) => l.moderationStatus === "pending")
    .map((l) => evaluateListingForModeration(l, bannedKeywords));

  const rejected = all
    .filter((l) => l.moderationStatus === "rejected")
    .map((l) => evaluateListingForModeration(l, bannedKeywords));

  const recentActive = all
    .filter((l) => l.moderationStatus === "active")
    .slice(0, 12)
    .map((l) => evaluateListingForModeration(l, bannedKeywords));

  return {
    pending,
    rejected,
    recentActive,
    autoApproveMinScore: store.settings.autoApproveMinScore,
    bannedKeywords,
  };
}

export async function getAdminReports(): Promise<{
  reports: ListingReportRecord[];
  listingMeta: Record<
    string,
    { id: string; title: string; slug: string; hidden: boolean; moderationStatus: ModerationStatus }
  >;
}> {
  const store = readStore();
  const all = mergeAllAdminListings(store);
  const listingMeta: Record<
    string,
    { id: string; title: string; slug: string; hidden: boolean; moderationStatus: ModerationStatus }
  > = {};
  for (const item of all) {
    listingMeta[item.id] = {
      id: item.id,
      title: item.title,
      slug: item.slug,
      hidden: item.hidden,
      moderationStatus: item.moderationStatus,
    };
  }
  return {
    reports: store.reports,
    listingMeta,
  };
}

export async function getAdminProjects(): Promise<AdminProjectWithCount[]> {
  const store = readStore();
  const allListings = mergeAllAdminListings(store);
  return store.projects.map((p) => ({
    ...p,
    listingCount: allListings.filter((l) => l.projectSlug === p.slug).length,
  }));
}

export async function getAdminArticles(): Promise<StoredArticle[]> {
  const store = readStore();
  return store.articles;
}

export async function getAdminUsers(): Promise<AdminUserWithStats[]> {
  const store = readStore();
  const allListings = mergeAllAdminListings(store);

  return store.users.map((u) => ({
    ...u,
    listingsCount: allListings.filter((l) => l.ownerId === u.id || l.agent.id === u.id).length,
    leadsCount: store.leads.filter((l) => l.agentId === u.id).length,
    ordersCount: store.orders.filter((o) => o.buyerId === u.id).length,
  }));
}

export async function getAdminKycSubmissions(): Promise<KycSubmissionRecord[]> {
  const store = readStore();
  return [...store.kycSubmissions].sort((a, b) => {
    const aPending = a.status === "pending" ? 1 : 0;
    const bPending = b.status === "pending" ? 1 : 0;
    if (aPending !== bPending) return bPending - aPending;
    return b.submittedAt.localeCompare(a.submittedAt);
  });
}

export interface AdminAgentReviewItem extends AgentReviewRecord {
  agentName: string;
}

export async function getAdminAgentReviews(): Promise<AdminAgentReviewItem[]> {
  const store = readStore();
  const agentNameById = new Map<string, string>();
  if (isDemoSeedEnabled()) {
    for (const a of Object.values(AGENTS)) {
      agentNameById.set(a.id, a.name);
    }
  }
  for (const u of store.users) {
    agentNameById.set(u.id, u.name);
  }
  for (const l of store.customListings) {
    if (!agentNameById.has(l.agent.id)) {
      agentNameById.set(l.agent.id, l.agent.name);
    }
  }

  return [...(store.agentReviews ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((review) => ({
      ...review,
      agentName: agentNameById.get(review.agentId) ?? review.agentId,
    }));
}

export async function getAdminOrders(): Promise<AdminOrdersData> {
  const store = readStore();
  const byProvider: Record<PaymentProvider, { count: number; amount: number }> = {
    vietqr: { count: 0, amount: 0 },
    vnpay: { count: 0, amount: 0 },
    momo: { count: 0, amount: 0 },
    zalopay: { count: 0, amount: 0 },
  };

  let totalPaidVnd = 0;
  let totalPendingVnd = 0;
  let totalRefundedVnd = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let refundedCount = 0;

  for (const o of store.orders) {
    if (o.status === "paid") {
      totalPaidVnd += o.amount;
      paidCount += 1;
      byProvider[o.provider].count += 1;
      byProvider[o.provider].amount += o.amount;
    } else if (o.status === "pending") {
      totalPendingVnd += o.amount;
      pendingCount += 1;
    } else if (o.status === "refunded") {
      totalRefundedVnd += o.amount;
      refundedCount += 1;
    }
  }

  return {
    orders: store.orders,
    stats: {
      totalPaidVnd,
      totalPendingVnd,
      totalRefundedVnd,
      paidCount,
      pendingCount,
      refundedCount,
      byProvider,
    },
  };
}

export async function getAdminPlansAndPromos(): Promise<{
  plans: ServicePlanRecord[];
  promos: PromoCodeRecord[];
}> {
  const store = readStore();
  return {
    plans: store.servicePlans,
    promos: store.promoCodes,
  };
}

export async function getAdminContacts(): Promise<ContactMessageRecord[]> {
  const store = readStore();
  return [...store.contactMessages].sort((a, b) => {
    const order = { open: 0, replied: 1, closed: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function getAdminAuditLogs(): Promise<AuditLogRecord[]> {
  const store = readStore();
  return store.auditLogs;
}

export async function getAdminSettings(): Promise<PlatformSettings> {
  const store = readStore();
  return store.settings;
}
