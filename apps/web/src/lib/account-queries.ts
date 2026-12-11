import { cacheLife, cacheTag, io } from "next/cache";
import type { SessionUser } from "./auth";
import { can } from "./authz";
import { isDemoSeedEnabled } from "./config-diagnostics";
import { LISTINGS } from "./data/listings";
import {
  readStore,
  type KycSubmissionRecord,
  type LeadRecord,
  type ManagedUserRecord,
  type ModerationStatus,
  type NotificationRecord,
  type OrderRecord,
  type StoredListing,
  type UserSyncedData,
} from "./store";
import type { Listing } from "./types";

export type UserListingStatus = "draft" | "pending" | "active" | "rejected" | "sold" | "expired";

export interface UserListingItem extends Listing {
  moderationStatus: ModerationStatus;
  effectiveStatus: UserListingStatus;
  ownerId?: string;
  rejectionReason?: string;
  expiresAt?: string;
  sold: boolean;
  hidden: boolean;
  isCustom: boolean;
  leadCount: number;
  realViews: number;
}

export interface UserProfileBundle {
  user: SessionUser;
  record: ManagedUserRecord;
  latestKyc: KycSubmissionRecord | null;
  syncedData: UserSyncedData;
  stats: {
    listingsCount: number;
    activeListingsCount: number;
    unreadNotificationsCount: number;
    ordersCount: number;
    leadsCount: number;
  };
}

const DEFAULT_NOTIFICATION_PREFS: NonNullable<UserSyncedData["notificationPrefs"]> = {
  lead: true,
  moderation: true,
  price: true,
  system: true,
};

export function resolveEffectiveStatus(input: {
  moderationStatus: ModerationStatus;
  sold?: boolean;
  hidden?: boolean;
  archived?: boolean;
  expiresAt?: string;
  nowMs?: number;
}): UserListingStatus {
  if (input.sold) return "sold";
  if (input.moderationStatus === "rejected") return "rejected";
  if (input.moderationStatus === "pending") return "pending";
  if (input.moderationStatus === "draft" || input.hidden || input.archived) return "draft";
  if (input.expiresAt) {
    const expMs = Date.parse(input.expiresAt);
    const now = input.nowMs ?? Date.now();
    if (!Number.isNaN(expMs) && expMs < now) {
      return "expired";
    }
  }
  return "active";
}

export async function getUserSyncedData(userId: string): Promise<UserSyncedData> {
  const store = readStore();
  const existing = store.userSyncedData[userId];
  return {
    favorites: existing?.favorites ?? [],
    priceWatches: existing?.priceWatches ?? [],
    savedSearches: existing?.savedSearches ?? [],
    notificationPrefs: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(existing?.notificationPrefs ?? {}),
    },
  };
}

export async function getUserListings(userId: string): Promise<UserListingItem[]> {
  if (typeof io === "function") {
    await io();
  }
  const store = readStore();
  const nowMs = Date.now();

  const leadCountByListing = new Map<string, number>();
  for (const lead of store.leads) {
    leadCountByListing.set(lead.listingId, (leadCountByListing.get(lead.listingId) ?? 0) + 1);
  }

  const customIds = new Set(store.customListings.map((l) => l.id));

  const customItems: UserListingItem[] = store.customListings
    .filter((l) => l.ownerId === userId || l.agent.id === userId)
    .map((l) => {
      const sold = Boolean(l.sold);
      const hidden = Boolean(l.archived);
      const effectiveStatus = resolveEffectiveStatus({
        moderationStatus: l.moderationStatus,
        sold,
        hidden,
        archived: l.archived,
        expiresAt: l.expiresAt,
        nowMs,
      });
      const realViews = store.listingViews?.[l.id] ?? 0;
      return {
        ...l,
        views: l.views + realViews,
        realViews,
        sold,
        hidden,
        isCustom: true,
        effectiveStatus,
        leadCount: leadCountByListing.get(l.id) ?? 0,
      };
    });

  const seededItems: UserListingItem[] = isDemoSeedEnabled()
    ? LISTINGS.filter((l) => !customIds.has(l.id) && l.agent.id === userId).map((l) => {
        const ov = store.listingOverrides[l.id];
        const sold = Boolean(ov?.sold);
        const hidden = Boolean(ov?.hidden);
        const expiresAt = ov?.expiresAt;
        const moderationStatus: ModerationStatus = hidden && !sold ? "draft" : "active";
        const effectiveStatus = resolveEffectiveStatus({
          moderationStatus,
          sold,
          hidden,
          expiresAt,
          nowMs,
        });
        const realViews = store.listingViews?.[l.id] ?? 0;
        return {
          ...l,
          views: l.views + realViews,
          realViews,
          tier: ov?.tier ?? l.tier,
          ownerId: l.agent.id,
          moderationStatus,
          effectiveStatus,
          expiresAt,
          sold,
          hidden,
          isCustom: false,
          leadCount: leadCountByListing.get(l.id) ?? 0,
        };
      })
    : [];

  return [...customItems, ...seededItems].sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

export async function getEditableListingById(
  id: string,
  user: SessionUser,
): Promise<
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "ok"; listing: StoredListing; isCustom: boolean }
> {
  const store = readStore();
  const custom = store.customListings.find((l) => l.id === id);
  if (custom) {
    const ownerId = custom.ownerId ?? custom.agent.id;
    if (!can(user, "listing:edit", ownerId)) {
      return { status: "forbidden" };
    }
    return { status: "ok", listing: custom, isCustom: true };
  }

  if (!isDemoSeedEnabled()) return { status: "not_found" };

  const seeded = LISTINGS.find((l) => l.id === id);
  if (!seeded) return { status: "not_found" };

  const ownerId = seeded.agent.id;
  if (!can(user, "listing:edit", ownerId)) {
    return { status: "forbidden" };
  }

  const ov = store.listingOverrides[seeded.id];
  const listing: StoredListing = {
    ...seeded,
    tier: ov?.tier ?? seeded.tier,
    ownerId,
    moderationStatus: ov?.hidden ? "draft" : "active",
    expiresAt: ov?.expiresAt,
    sold: ov?.sold,
    archived: ov?.hidden,
  };
  return { status: "ok", listing, isCustom: false };
}

export async function getUserOrders(user: SessionUser): Promise<OrderRecord[]> {
  const store = readStore();
  return store.orders
    .filter((o) => o.buyerId === user.id || (!o.buyerId && o.buyerName === user.name))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getUserNotifications(userId: string): Promise<NotificationRecord[]> {
  const store = readStore();
  return store.notifications
    .filter((n) => n.userId === userId || n.userId === "all")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAgentScopedLeads(user: SessionUser): Promise<LeadRecord[]> {
  const store = readStore();
  const filtered =
    user.role === "admin" ? store.leads : store.leads.filter((l) => l.agentId === user.id);
  return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getUserProfileData(user: SessionUser): Promise<UserProfileBundle> {
  if (typeof io === "function") {
    await io();
  }
  const store = readStore();
  const existingUser = store.users.find((u) => u.id === user.id);
  const record: ManagedUserRecord = existingUser ?? {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    kycStatus: user.verified ? "verified" : "none",
    locked: false,
    company: user.company,
    licenseNo: user.licenseNo,
    createdAt: new Date().toISOString(),
  };

  const latestKyc =
    store.kycSubmissions
      .filter((k) => k.userId === user.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0] ?? null;

  const [listings, notifications, orders, leads, syncedData] = await Promise.all([
    getUserListings(user.id),
    getUserNotifications(user.id),
    getUserOrders(user),
    user.role === "agent" || user.role === "admin" ? getAgentScopedLeads(user) : Promise.resolve([]),
    getUserSyncedData(user.id),
  ]);

  return {
    user,
    record,
    latestKyc,
    syncedData,
    stats: {
      listingsCount: listings.length,
      activeListingsCount: listings.filter((l) => l.effectiveStatus === "active").length,
      unreadNotificationsCount: notifications.filter((n) => !n.read).length,
      ordersCount: orders.length,
      leadsCount: leads.length,
    },
  };
}

export async function getAnnouncementBanner(): Promise<string> {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings", "admin");
  const store = readStore();
  return store.settings.announcementBanner.trim();
}
