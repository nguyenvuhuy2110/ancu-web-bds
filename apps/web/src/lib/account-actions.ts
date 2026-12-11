"use server";

import { updateTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { dispatchPriceDropAlerts, dispatchSavedSearchAlerts } from "./alerts-engine";
import { encodeSession, SESSION_COOKIE, type SessionUser } from "./auth";
import { assertUser, can, shouldUseSecureCookie } from "./authz";
import { isDemoSeedEnabled } from "./config-diagnostics";
import { LISTINGS } from "./data/listings";
import { CITIES } from "./data/locations";
import {
  sanitizeCustomBlueprint,
  type ArchitecturalBlueprint,
} from "./floor-plan";
import {
  evaluateAutoModeration,
  isSafeLocalMediaUrl,
  parseUploadedMediaFormData,
} from "./listing-compliance";
import {
  appendAuditLog,
  pushNotification,
  readStore,
  writeStore,
  type KycSubmissionRecord,
  type ModerationStatus,
  type SavedSearchSyncItem,
  type StoredListing,
  type UserSyncedData,
} from "./store";
import type { LegalStatus, PropertyType, TransactionType } from "./types";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function refreshSessionCookie(user: SessionUser): Promise<void> {
  const cookieStore = await cookies();
  let reqHeaders: Headers | null = null;
  try {
    reqHeaders = await headers();
  } catch {
    reqHeaders = null;
  }
  const cleanUser: SessionUser = {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    verified: user.verified,
    passkeyEnabled: user.passkeyEnabled,
    company: user.company,
    licenseNo: user.licenseNo,
  };
  cookieStore.set(SESSION_COOKIE, encodeSession(cleanUser), {
    ...COOKIE_OPTS,
    secure: shouldUseSecureCookie(reqHeaders),
  });
}

export async function updateProfileAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await assertUser();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const company = String(formData.get("company") ?? "").trim() || undefined;
  const licenseNo = String(formData.get("licenseNo") ?? "").trim() || undefined;

  if (name.length < 2) {
    return { ok: false, error: "Họ tên cần có ít nhất 2 ký tự." };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Địa chỉ email không hợp lệ." };
  }

  const store = readStore();
  const idx = store.users.findIndex((u) => u.id === actor.id);
  if (idx >= 0) {
    store.users[idx] = {
      ...store.users[idx],
      name,
      email: email || undefined,
      company,
      licenseNo: licenseNo ?? store.users[idx].licenseNo,
    };
  } else {
    store.users = [
      {
        id: actor.id,
        name,
        phone: actor.phone,
        email: email || undefined,
        role: actor.role,
        kycStatus: actor.verified ? "verified" : "none",
        locked: false,
        company,
        licenseNo: licenseNo ?? actor.licenseNo,
        createdAt: new Date().toISOString(),
      },
      ...store.users,
    ];
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: name,
    actorRole: actor.role,
    action: "user.update_profile",
    targetType: "user",
    targetId: actor.id,
    detail: `Cập nhật hồ sơ cá nhân (${name}${company ? ` · ${company}` : ""})`,
  });

  writeStore(store);

  await refreshSessionCookie({
    ...actor,
    name,
    company,
    licenseNo: licenseNo ?? actor.licenseNo,
  });

  updateTag("auth");
  updateTag("admin");
  updateTag("account");
  return { ok: true };
}

export async function submitKycApplicationAction(
  formData: FormData,
): Promise<{ ok: boolean; submissionId?: string; error?: string }> {
  const actor = await assertUser();
  const cccd = String(formData.get("cccd") ?? "").replace(/\s+/g, "").trim();
  const licenseNo = String(formData.get("licenseNo") ?? "").trim() || undefined;
  const company = String(formData.get("company") ?? "").trim() || undefined;
  const note = String(formData.get("note") ?? "").trim() || undefined;

  if (!/^\d{12}$/.test(cccd)) {
    return { ok: false, error: "Số CCCD phải gồm đúng 12 chữ số." };
  }

  const cccdMasked = `${cccd.slice(0, 4)}****${cccd.slice(-4)}`;
  const store = readStore();

  const submission: KycSubmissionRecord = {
    id: `kyc-${Date.now().toString().slice(-6)}`,
    userId: actor.id,
    userName: actor.name,
    phone: actor.phone,
    cccdMasked,
    licenseNo,
    company: company ?? actor.company,
    status: "pending",
    note: note ?? "Hồ sơ gửi từ trang Tài khoản cá nhân chờ thẩm định eKYC / CCHN.",
    submittedAt: new Date().toISOString(),
  };

  store.kycSubmissions = [submission, ...store.kycSubmissions];

  const existingUserIdx = store.users.findIndex((u) => u.id === actor.id);
  if (existingUserIdx >= 0) {
    const existing = store.users[existingUserIdx];
    store.users[existingUserIdx] = {
      ...existing,
      kycStatus: existing.kycStatus === "verified" ? "verified" : "pending",
      company: company ?? existing.company,
      licenseNo: licenseNo ?? existing.licenseNo,
    };
  } else {
    store.users = [
      {
        id: actor.id,
        name: actor.name,
        phone: actor.phone,
        role: actor.role,
        kycStatus: "pending",
        locked: false,
        company: company ?? actor.company,
        licenseNo: licenseNo ?? actor.licenseNo,
        createdAt: new Date().toISOString(),
      },
      ...store.users,
    ];
  }

  const admins = store.users.filter((u) => u.role === "admin");
  const adminIds = admins.length > 0 ? admins.map((a) => a.id) : ["usr-admin"];
  for (const adminId of adminIds) {
    pushNotification(store, {
      userId: adminId,
      kind: "system",
      title: `Hồ sơ eKYC / CCHN mới (${submission.id})`,
      body: `${actor.name} (${actor.phone}) vừa nộp hồ sơ xác thực${licenseNo ? ` · ${licenseNo}` : ""}.`,
      href: "/admin/moi-gioi",
    });
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "kyc.submit",
    targetType: "kyc",
    targetId: submission.id,
    detail: `Nộp hồ sơ eKYC (${cccdMasked})${licenseNo ? ` và CCHN ${licenseNo}` : ""}`,
  });

  writeStore(store);
  updateTag("admin");
  updateTag("notifications");
  updateTag("account");
  return { ok: true, submissionId: submission.id };
}

export type MyListingActionKind =
  | "update"
  | "save_draft"
  | "submit_review"
  | "renew"
  | "hide"
  | "unhide"
  | "mark_sold"
  | "reopen"
  | "delete";

export interface MyListingPatch {
  action?: MyListingActionKind;
  title?: string;
  description?: string;
  transaction?: TransactionType;
  propertyType?: PropertyType;
  price?: number;
  area?: number;
  bedrooms?: number;
  bathrooms?: number;
  floors?: number | null;
  legal?: LegalStatus;
  amenities?: string[];
  address?: string;
  ward?: string;
  citySlug?: string;
  districtSlug?: string;
  images?: string[];
  uploadedHashes?: Array<{ url: string; pHash: string }>;
  blueprintImageUrl?: string | null;
  customBlueprint?: ArchitecturalBlueprint | null;
  wallHeightM?: number | null;
}

export async function updateMyListingAction(
  id: string,
  patch: MyListingPatch,
): Promise<{ ok: boolean; error?: string; slug?: string; moderationStatus?: ModerationStatus }> {
  const actor = await assertUser();
  const store = readStore();

  const customIndex = store.customListings.findIndex((l) => l.id === id);
  const custom = customIndex >= 0 ? store.customListings[customIndex] : undefined;
  const seeded = !custom && isDemoSeedEnabled() ? LISTINGS.find((l) => l.id === id) : undefined;

  if (!custom && !seeded) {
    return { ok: false, error: "Không tìm thấy tin đăng." };
  }

  const ownerId = custom ? (custom.ownerId ?? custom.agent.id) : seeded!.agent.id;
  if (!can(actor, "listing:edit", ownerId)) {
    throw new Error("FORBIDDEN");
  }

  const action: MyListingActionKind = patch.action ?? "update";
  const now = new Date();
  const nowIso = now.toISOString();
  const nextExpiry = new Date(now.getTime() + THIRTY_DAYS_MS).toISOString();

  if (action === "delete") {
    if (custom) {
      store.customListings = store.customListings.filter((l) => l.id !== id);
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        hidden: true,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.delete",
      targetType: "listing",
      targetId: id,
      detail: `Xoá tin đăng #${id} ("${(custom ?? seeded)!.title}")`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true };
  }

  if (action === "renew") {
    if (custom) {
      store.customListings[customIndex] = {
        ...custom,
        expiresAt: nextExpiry,
        postedAt: nowIso.slice(0, 10),
        sold: false,
      };
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        expiresAt: nextExpiry,
        sold: false,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.renew",
      targetType: "listing",
      targetId: id,
      detail: `Gia hạn tin #${id} thêm 30 ngày (đến ${nextExpiry.slice(0, 10)})`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true, slug: (custom ?? seeded)!.slug };
  }

  if (action === "hide") {
    if (custom) {
      store.customListings[customIndex] = {
        ...custom,
        archived: true,
        moderationStatus: "draft",
      };
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        hidden: true,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.hide",
      targetType: "listing",
      targetId: id,
      detail: `Ẩn tin đăng #${id} khỏi kết quả công khai`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true, slug: (custom ?? seeded)!.slug };
  }

  if (action === "unhide") {
    if (custom) {
      const nextStatus: ModerationStatus = actor.role === "admin" ? "active" : "pending";
      store.customListings[customIndex] = {
        ...custom,
        archived: false,
        sold: false,
        moderationStatus: nextStatus,
        rejectionReason: undefined,
      };
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        hidden: false,
        sold: false,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.unhide",
      targetType: "listing",
      targetId: id,
      detail: `Hiển thị lại tin đăng #${id}`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true, slug: (custom ?? seeded)!.slug };
  }

  if (action === "mark_sold") {
    if (custom) {
      store.customListings[customIndex] = {
        ...custom,
        sold: true,
        archived: true,
        moderationStatus: "draft",
      };
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        sold: true,
        hidden: true,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.mark_sold",
      targetType: "listing",
      targetId: id,
      detail: `Đánh dấu tin #${id} đã giao dịch / đã bán`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true, slug: (custom ?? seeded)!.slug };
  }

  if (action === "reopen") {
    if (custom) {
      store.customListings[customIndex] = {
        ...custom,
        sold: false,
        archived: false,
        moderationStatus: actor.role === "admin" ? "active" : "pending",
      };
    } else {
      store.listingOverrides[id] = {
        ...store.listingOverrides[id],
        sold: false,
        hidden: false,
      };
    }
    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "listing.reopen",
      targetType: "listing",
      targetId: id,
      detail: `Mở giao dịch lại cho tin #${id}`,
    });
    writeStore(store);
    updateTag("listings");
    updateTag("crm");
    updateTag("admin");
    updateTag("account");
    return { ok: true, slug: (custom ?? seeded)!.slug };
  }

  // Edit fields / save_draft / submit_review
  const base: StoredListing =
    custom ??
    ({
      ...seeded!,
      tier: store.listingOverrides[id]?.tier ?? seeded!.tier,
      ownerId,
      moderationStatus: "active",
      expiresAt: store.listingOverrides[id]?.expiresAt ?? nextExpiry,
      sold: store.listingOverrides[id]?.sold ?? false,
      archived: false,
    } satisfies StoredListing);

  const cityObj = patch.citySlug
    ? (CITIES.find((c) => c.slug === patch.citySlug) ?? CITIES.find((c) => c.slug === base.citySlug))
    : undefined;
  const districtObj =
    cityObj && patch.districtSlug
      ? (cityObj.districts.find((d) => d.slug === patch.districtSlug) ?? cityObj.districts[0])
      : undefined;

  const previousPrice = base.price;
  const wasActive = base.moderationStatus === "active" && !base.archived;
  const nextTitle = patch.title?.trim() || base.title;
  const nextDescription = patch.description?.trim() ?? base.description;
  const nextTransaction = patch.transaction ?? base.transaction;
  const nextPropertyType = patch.propertyType ?? base.propertyType;
  const nextPrice =
    typeof patch.price === "number" && patch.price > 0 ? Math.round(patch.price) : base.price;
  const nextArea = typeof patch.area === "number" && patch.area > 0 ? patch.area : base.area;
  const nextCitySlug = cityObj?.slug ?? base.citySlug;
  const nextDistrictSlug = districtObj?.slug ?? base.districtSlug;
  const safePatchImages = Array.isArray(patch.images)
    ? Array.from(
        new Set(
          patch.images
            .filter((u): u is string => typeof u === "string")
            .map((u) => u.trim())
            .filter((u) => isSafeLocalMediaUrl(u)),
        ),
      ).slice(0, 24)
    : [];
  const nextImages = safePatchImages.length > 0 ? safePatchImages : base.images;
  const isLand = nextPropertyType === "dat-nen";

  const nextWallHeightM = isLand
    ? undefined
    : patch.wallHeightM === null
      ? undefined
      : typeof patch.wallHeightM === "number" &&
          Number.isFinite(patch.wallHeightM) &&
          patch.wallHeightM >= 2.2 &&
          patch.wallHeightM <= 5.5
        ? Math.round(patch.wallHeightM * 100) / 100
        : base.wallHeightM;

  const rawPatchBlueprint =
    patch.customBlueprint === undefined || patch.customBlueprint === null
      ? undefined
      : sanitizeCustomBlueprint(patch.customBlueprint);
  const nextCustomBlueprint = isLand
    ? undefined
    : patch.customBlueprint === null
      ? undefined
      : patch.customBlueprint !== undefined
        ? rawPatchBlueprint
          ? {
              ...rawPatchBlueprint,
              ...(nextWallHeightM !== undefined ? { wallHeightM: nextWallHeightM } : {}),
              ...(rawPatchBlueprint.levels && rawPatchBlueprint.levels.length > 0
                ? {
                    levels: rawPatchBlueprint.levels.map((lvl) => ({
                      ...lvl,
                      ...(nextWallHeightM !== undefined ? { wallHeightM: nextWallHeightM } : {}),
                    })),
                    floorCount: rawPatchBlueprint.levels.length,
                  }
                : {}),
            }
          : undefined
        : base.customBlueprint
          ? nextWallHeightM !== undefined
            ? {
                ...base.customBlueprint,
                wallHeightM: nextWallHeightM,
                ...(base.customBlueprint.levels
                  ? {
                      levels: base.customBlueprint.levels.map((lvl) => ({
                        ...lvl,
                        wallHeightM: nextWallHeightM,
                      })),
                    }
                  : {}),
              }
            : base.customBlueprint
          : undefined;

  const inferredBpFloors =
    nextCustomBlueprint?.levels && nextCustomBlueprint.levels.length > 1
      ? nextCustomBlueprint.levels.length
      : nextCustomBlueprint?.floorCount && nextCustomBlueprint.floorCount > 1
        ? nextCustomBlueprint.floorCount
        : undefined;
  const nextFloors = isLand
    ? undefined
    : patch.floors === null
      ? undefined
      : typeof patch.floors === "number" && Number.isFinite(patch.floors) && patch.floors >= 1
        ? Math.min(60, Math.round(patch.floors))
        : base.floors ?? inferredBpFloors;

  const cleanPatchBlueprintUrl =
    typeof patch.blueprintImageUrl === "string" && isSafeLocalMediaUrl(patch.blueprintImageUrl.trim())
      ? patch.blueprintImageUrl.trim()
      : undefined;
  const nextBlueprintImageUrl = isLand
    ? undefined
    : patch.blueprintImageUrl === null
      ? undefined
      : patch.blueprintImageUrl !== undefined
        ? cleanPatchBlueprintUrl ?? nextCustomBlueprint?.sourceImageUrl
        : nextCustomBlueprint?.sourceImageUrl ?? base.blueprintImageUrl;

  const modDecision =
    action === "save_draft" || action === "submit_review"
      ? evaluateAutoModeration(
          {
            title: nextTitle,
            description: nextDescription,
            priceVnd: nextPrice,
            area: nextArea,
            transaction: nextTransaction,
            propertyType: nextPropertyType,
            citySlug: nextCitySlug,
            districtSlug: nextDistrictSlug,
            photoCount: nextImages.length,
          },
          store.settings,
          action === "save_draft",
        )
      : null;

  const nextStatus: ModerationStatus = modDecision
    ? modDecision.moderationStatus
    : base.moderationStatus;

  const updated: StoredListing = {
    ...base,
    title: nextTitle,
    description: nextDescription,
    transaction: nextTransaction,
    propertyType: nextPropertyType,
    price: nextPrice,
    area: nextArea,
    bedrooms: typeof patch.bedrooms === "number" && patch.bedrooms >= 0 ? patch.bedrooms : base.bedrooms,
    bathrooms:
      typeof patch.bathrooms === "number" && patch.bathrooms >= 1
        ? patch.bathrooms
        : base.bathrooms,
    floors: nextFloors,
    legal: patch.legal ?? base.legal,
    amenities: patch.amenities ?? base.amenities,
    furnished: patch.amenities ? patch.amenities.includes("Full nội thất") : base.furnished,
    images: nextImages,
    blueprintImageUrl: nextBlueprintImageUrl,
    customBlueprint: nextCustomBlueprint,
    wallHeightM: nextWallHeightM,
    verified: modDecision ? modDecision.verified : base.verified,
    address: patch.address?.trim() || base.address,
    ward: patch.ward?.trim() || base.ward,
    city: cityObj?.name ?? base.city,
    citySlug: nextCitySlug,
    district: districtObj?.name ?? base.district,
    districtSlug: nextDistrictSlug,
    moderationStatus: nextStatus,
    archived: nextStatus === "draft" ? true : false,
    sold: false,
    rejectionReason:
      nextStatus === "pending" || nextStatus === "active" ? undefined : base.rejectionReason,
    expiresAt: base.expiresAt ?? nextExpiry,
  };

  if (customIndex >= 0) {
    store.customListings[customIndex] = updated;
  } else {
    store.customListings = [updated, ...store.customListings];
    // Ẩn bản gốc tĩnh để không bị trùng trong activeListings()
    store.listingOverrides[id] = {
      ...store.listingOverrides[id],
      hidden: true,
    };
  }

  if (patch.uploadedHashes && patch.uploadedHashes.length > 0) {
    store.mediaHashes = store.mediaHashes ?? {};
    for (const h of patch.uploadedHashes) {
      const pHash = typeof h?.pHash === "string" ? h.pHash.trim().toLowerCase() : "";
      const url = typeof h?.url === "string" ? h.url.trim() : "";
      if (!pHash || !isSafeLocalMediaUrl(url)) continue;
      store.mediaHashes[pHash] = {
        listingId: id,
        url,
        createdAt: nowIso,
      };
    }
  }

  if (action !== "save_draft" && typeof patch.price === "number" && patch.price > 0 && nextPrice < previousPrice) {
    dispatchPriceDropAlerts(store, updated, previousPrice, nextPrice);
  }

  if (action === "submit_review" && nextStatus === "active") {
    pushNotification(store, {
      userId: actor.id,
      kind: "moderation",
      title: "Tin đăng đã được AI duyệt tự động & hiển thị công khai!",
      body: `Tin "${updated.title}" (#${id}) đạt ${modDecision?.complianceScore ?? 95}/100 điểm chất lượng AI và đã hiển thị công khai.`,
      href: `/bat-dong-san/${updated.slug}`,
    });
    if (!wasActive) {
      dispatchSavedSearchAlerts(store, updated);
    }
  } else if (nextStatus === "pending") {
    const reviewerIds = Array.from(
      new Set([
        "usr-admin",
        "usr-mod",
        ...store.users
          .filter((u) => u.role === "moderator" || u.role === "admin")
          .map((u) => u.id),
      ]),
    );
    for (const reviewerId of reviewerIds) {
      pushNotification(store, {
        userId: reviewerId,
        kind: "moderation",
        title: `Tin #${id} vừa được chỉnh sửa & gửi duyệt lại`,
        body: modDecision?.reason
          ? `"${updated.title}" tại ${updated.district}, ${updated.city} — ${modDecision.reason}.`
          : `"${updated.title}" tại ${updated.district}, ${updated.city} cần kiểm duyệt.`,
        href: "/admin/kiem-duyet",
      });
    }
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: nextStatus === "draft" ? "listing.save_draft" : "listing.update",
    targetType: "listing",
    targetId: id,
    detail:
      nextStatus === "draft"
        ? `Lưu nháp tin #${id} ("${updated.title}")`
        : nextStatus === "active"
          ? `Cập nhật và AI tự duyệt tin #${id} ("${updated.title}")`
          : `Cập nhật và gửi duyệt tin #${id} ("${updated.title}")`,
  });

  writeStore(store);
  updateTag("listings");
  updateTag("crm");
  updateTag("admin");
  updateTag("account");
  updateTag("notifications");
  return { ok: true, slug: updated.slug, moderationStatus: nextStatus };
}

export async function editMyListingFormAction(
  id: string,
  formData: FormData,
): Promise<{
  ok: boolean;
  error?: string;
  slug?: string;
  status?: "draft" | "pending" | "active";
  moderationStatus?: ModerationStatus;
}> {
  const transaction = (formData.get("transaction") === "thue" ? "thue" : "ban") as TransactionType;
  const propertyType = String(formData.get("propertyType") ?? "can-ho") as PropertyType;
  const citySlug = String(formData.get("city") ?? CITIES[0].slug);
  const districtSlug = String(formData.get("district") ?? CITIES[0].districts[0].slug);
  const streetAddress = String(formData.get("streetAddress") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const area = Math.max(1, Number(formData.get("area") ?? 0));
  const rawPrice = Math.max(0.1, Number(formData.get("price") ?? 0));
  const bedrooms = Math.max(0, Number(formData.get("bedrooms") ?? 0));
  const description = String(formData.get("description") ?? "").trim();
  const amenitiesRaw = String(formData.get("amenities") ?? "");
  const amenities = amenitiesRaw ? amenitiesRaw.split(",").filter(Boolean) : [];
  const saveAsDraft = String(formData.get("saveAsDraft") ?? "") === "1";
  const uploadedMedia = parseUploadedMediaFormData(formData);

  const hasBlueprintUrl = formData.has("blueprintImageUrl");
  const rawBlueprintUrl = String(formData.get("blueprintImageUrl") ?? "").trim();
  const hasCustomBlueprint = formData.has("customBlueprint");
  const rawCustomBlueprintStr = String(formData.get("customBlueprint") ?? "").trim();
  let parsedCustomBlueprint: ArchitecturalBlueprint | null | undefined;
  if (hasCustomBlueprint) {
    if (!rawCustomBlueprintStr) {
      parsedCustomBlueprint = null;
    } else if (rawCustomBlueprintStr.length <= 220_000) {
      try {
        parsedCustomBlueprint = sanitizeCustomBlueprint(JSON.parse(rawCustomBlueprintStr)) ?? null;
      } catch {
        parsedCustomBlueprint = undefined;
      }
    }
  }
  const hasWallHeight = formData.has("wallHeightM");
  const rawWallHeightVal = Number(String(formData.get("wallHeightM") ?? "").trim());
  const parsedWallHeight = hasWallHeight
    ? Number.isFinite(rawWallHeightVal) && rawWallHeightVal >= 2.2 && rawWallHeightVal <= 5.5
      ? Math.round(rawWallHeightVal * 100) / 100
      : null
    : undefined;

  if (title.length < 10) {
    return { ok: false, error: "Tiêu đề tin đăng cần có ít nhất 10 ký tự." };
  }
  if (!Number.isFinite(area) || area < 5) {
    return { ok: false, error: "Diện tích cần lớn hơn hoặc bằng 5 m²." };
  }

  const price = Math.round(rawPrice * (transaction === "ban" ? 1_000_000_000 : 1_000_000));
  const [addressPart, wardPart] = streetAddress.split(",").map((s) => s.trim());

  const res = await updateMyListingAction(id, {
    action: saveAsDraft ? "save_draft" : "submit_review",
    title,
    description,
    transaction,
    propertyType,
    price,
    area,
    bedrooms,
    bathrooms: Math.max(1, Math.min(bedrooms || 1, 5)),
    amenities,
    address: addressPart || undefined,
    ward: wardPart || undefined,
    citySlug,
    districtSlug,
    images: uploadedMedia.urls.length > 0 ? uploadedMedia.urls : undefined,
    uploadedHashes: uploadedMedia.hashes.length > 0 ? uploadedMedia.hashes : undefined,
    ...(hasBlueprintUrl ? { blueprintImageUrl: rawBlueprintUrl || null } : {}),
    ...(parsedCustomBlueprint !== undefined ? { customBlueprint: parsedCustomBlueprint } : {}),
    ...(parsedWallHeight !== undefined ? { wallHeightM: parsedWallHeight } : {}),
  });

  const resolvedStatus =
    res.moderationStatus === "active"
      ? "active"
      : res.moderationStatus === "draft" || saveAsDraft
        ? "draft"
        : "pending";

  return {
    ...res,
    status: resolvedStatus,
  };
}

export async function markNotificationReadAction(id: string): Promise<{ ok: boolean }> {
  const actor = await assertUser();
  const store = readStore();
  let changed = false;
  store.notifications = store.notifications.map((n) => {
    if (n.id === id && (n.userId === actor.id || n.userId === "all") && !n.read) {
      changed = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed) {
    writeStore(store);
    updateTag("notifications");
    updateTag("account");
  }
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<{ ok: boolean }> {
  const actor = await assertUser();
  const store = readStore();
  let changed = false;
  store.notifications = store.notifications.map((n) => {
    if ((n.userId === actor.id || n.userId === "all") && !n.read) {
      changed = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed) {
    writeStore(store);
    updateTag("notifications");
    updateTag("account");
  }
  return { ok: true };
}

export async function syncUserLocalDataAction(payload: {
  favorites: string[];
  priceWatches: string[];
  savedSearches: SavedSearchSyncItem[];
}): Promise<{ ok: boolean; syncedCount: number }> {
  const actor = await assertUser();
  const store = readStore();
  const prev = store.userSyncedData[actor.id];

  const favSet = new Set<string>([
    ...(prev?.favorites ?? []),
    ...(Array.isArray(payload.favorites) ? payload.favorites.filter((x) => typeof x === "string") : []),
  ]);
  const watchSet = new Set<string>([
    ...(prev?.priceWatches ?? []),
    ...(Array.isArray(payload.priceWatches)
      ? payload.priceWatches.filter((x) => typeof x === "string")
      : []),
  ]);

  const searchMap = new Map<string, SavedSearchSyncItem>();
  for (const item of prev?.savedSearches ?? []) {
    if (item?.href) searchMap.set(item.href, item);
  }
  for (const item of Array.isArray(payload.savedSearches) ? payload.savedSearches : []) {
    if (item?.href && item?.label) {
      searchMap.set(item.href, {
        id: String(item.id || `ss-${searchMap.size + 1}`),
        label: String(item.label).slice(0, 120),
        href: String(item.href).slice(0, 300),
        alert: Boolean(item.alert),
      });
    }
  }

  const next: UserSyncedData = {
    favorites: Array.from(favSet).slice(0, 200),
    priceWatches: Array.from(watchSet).slice(0, 200),
    savedSearches: Array.from(searchMap.values()).slice(0, 50),
    notificationPrefs: prev?.notificationPrefs ?? {
      lead: true,
      moderation: true,
      price: true,
      system: true,
    },
  };

  store.userSyncedData = {
    ...store.userSyncedData,
    [actor.id]: next,
  };
  writeStore(store);
  updateTag("account");

  return {
    ok: true,
    syncedCount: next.favorites.length + next.priceWatches.length + next.savedSearches.length,
  };
}

export async function updateNotificationPrefsAction(
  prefs: NonNullable<UserSyncedData["notificationPrefs"]>,
): Promise<{ ok: boolean }> {
  const actor = await assertUser();
  const store = readStore();
  const prev = store.userSyncedData[actor.id] ?? {
    favorites: [],
    priceWatches: [],
    savedSearches: [],
  };

  store.userSyncedData = {
    ...store.userSyncedData,
    [actor.id]: {
      ...prev,
      notificationPrefs: {
        lead: Boolean(prefs.lead),
        moderation: Boolean(prefs.moderation),
        price: Boolean(prefs.price),
        system: Boolean(prefs.system),
      },
    },
  };

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "user.update_notification_prefs",
    targetType: "user",
    targetId: actor.id,
    detail: "Cập nhật tuỳ chọn nhận thông báo cá nhân",
  });

  writeStore(store);
  updateTag("account");
  return { ok: true };
}

export async function exportPersonalDataAction(): Promise<{
  ok: boolean;
  filename: string;
  json: string;
}> {
  const actor = await assertUser();
  const store = readStore();

  const profile = store.users.find((u) => u.id === actor.id) ?? {
    id: actor.id,
    name: actor.name,
    phone: actor.phone,
    role: actor.role,
    kycStatus: actor.verified ? "verified" : "none",
    company: actor.company,
    licenseNo: actor.licenseNo,
  };

  const myListings = store.customListings.filter(
    (l) => l.ownerId === actor.id || l.agent.id === actor.id,
  );
  const myOrders = store.orders.filter(
    (o) => o.buyerId === actor.id || (!o.buyerId && o.buyerName === actor.name),
  );
  const myLeads = store.leads.filter((l) => l.agentId === actor.id);
  const myKyc = store.kycSubmissions.filter((k) => k.userId === actor.id);
  const myNotifications = store.notifications.filter(
    (n) => n.userId === actor.id || n.userId === "all",
  );
  const syncedData = store.userSyncedData[actor.id] ?? {
    favorites: [],
    priceWatches: [],
    savedSearches: [],
  };

  const snapshot = {
    exportedAt: new Date().toISOString(),
    legalBasis: "Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân (Quyền được cung cấp dữ liệu)",
    platform: "AnCư PropTech",
    profile,
    kycSubmissions: myKyc,
    listings: myListings,
    orders: myOrders,
    leads: myLeads,
    notifications: myNotifications,
    syncedData,
  };

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "user.export_personal_data",
    targetType: "user",
    targetId: actor.id,
    detail: "Trích xuất bản sao dữ liệu cá nhân (JSON) theo Nghị định 13/2023/NĐ-CP",
  });

  writeStore(store);
  updateTag("admin");

  return {
    ok: true,
    filename: `ancu-du-lieu-ca-nhan-${actor.id}.json`,
    json: JSON.stringify(snapshot, null, 2),
  };
}

export async function deleteMyAccountAction(): Promise<{ ok: boolean }> {
  const actor = await assertUser();
  const store = readStore();

  const idx = store.users.findIndex((u) => u.id === actor.id);
  if (idx >= 0) {
    store.users[idx] = {
      ...store.users[idx],
      locked: true,
    };
  } else {
    store.users = [
      {
        id: actor.id,
        name: actor.name,
        phone: actor.phone,
        role: actor.role,
        kycStatus: "none",
        locked: true,
        createdAt: new Date().toISOString(),
      },
      ...store.users,
    ];
  }

  if (actor.sid && !store.revokedSids.includes(actor.sid)) {
    store.revokedSids = [actor.sid, ...store.revokedSids].slice(0, 1000);
  }
  store.revokedBefore = {
    ...store.revokedBefore,
    [actor.id]: Date.now(),
  };

  store.customListings = store.customListings.map((l) =>
    l.ownerId === actor.id ? { ...l, archived: true, moderationStatus: "draft" } : l,
  );

  const nextSynced = { ...store.userSyncedData };
  delete nextSynced[actor.id];
  store.userSyncedData = nextSynced;

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "user.delete_account",
    targetType: "user",
    targetId: actor.id,
    detail: "Người dùng yêu cầu xoá & vô hiệu hoá tài khoản theo Nghị định 13/2023/NĐ-CP",
  });

  writeStore(store);

  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);

  updateTag("auth");
  updateTag("admin");
  updateTag("listings");
  updateTag("account");
  return { ok: true };
}
