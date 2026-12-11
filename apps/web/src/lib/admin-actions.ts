"use server";

import { updateTag } from "next/cache";
import { dispatchSavedSearchAlerts } from "./alerts-engine";
import type { UserRole } from "./auth";
import { assertRole } from "./authz";
import { IMAGES } from "./data/images";
import { CITIES } from "./data/locations";
import { settlePaidOrder } from "./integrations/payment-gateway";
import { isSafeLocalMediaUrl } from "./listing-compliance";
import {
  appendAuditLog,
  mutateStore,
  pushNotification,
  readStore,
  writeStore,
  type AgentReviewRecord,
  type OrderRecord,
  type PlatformSettings,
  type PromoCodeRecord,
  type ServicePlanRecord,
  type StoredArticle,
} from "./store";
import type {
  Project,
  ProjectStatus,
  ProjectTowerSpec,
  TourHotspotLink,
  TourScene,
} from "./types";
import { slugify } from "./utils";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

/* ─────────────────────────── Listings ─────────────────────────── */

export async function adminUpdateListingAction(
  id: string,
  patch: {
    hidden?: boolean;
    tier?: "vip" | "standard";
    sold?: boolean;
    expiresAt?: string;
  },
): Promise<ActionResult> {
  const actor = await assertRole(patch.tier !== undefined ? ["admin"] : ["moderator", "admin"]);
  const store = readStore();
  const custom = store.customListings.find((l) => l.id === id);

  if (custom) {
    store.customListings = store.customListings.map((l) => {
      if (l.id !== id) return l;
      return {
        ...l,
        ...(patch.hidden !== undefined ? { archived: patch.hidden } : {}),
        ...(patch.tier !== undefined ? { tier: patch.tier } : {}),
        ...(patch.sold !== undefined ? { sold: patch.sold } : {}),
        ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt || undefined } : {}),
      };
    });
  } else {
    const prev = store.listingOverrides[id] ?? {};
    store.listingOverrides[id] = {
      ...prev,
      ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
      ...(patch.tier !== undefined ? { tier: patch.tier } : {}),
      ...(patch.sold !== undefined ? { sold: patch.sold } : {}),
      ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt || undefined } : {}),
    };
  }

  const changes: string[] = [];
  if (patch.hidden !== undefined) changes.push(patch.hidden ? "ẩn tin" : "hiện tin");
  if (patch.tier !== undefined) changes.push(`gói ${patch.tier === "vip" ? "VIP" : "Tiêu chuẩn"}`);
  if (patch.sold !== undefined) changes.push(patch.sold ? "đánh dấu đã bán" : "mở giao dịch lại");
  if (patch.expiresAt !== undefined) changes.push(`hạn hiển thị ${patch.expiresAt || "mặc định"}`);

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "listing.admin_update",
    targetType: "listing",
    targetId: id,
    detail: `Cập nhật tin #${id}: ${changes.join(", ") || "thay đổi cấu hình"}`,
  });

  writeStore(store);
  updateTag("listings");
  updateTag("crm");
  updateTag("admin");
  return { ok: true };
}

export async function adminBulkListingAction(
  ids: string[],
  op: "approve" | "reject" | "vip" | "hide",
  reason?: string,
): Promise<ActionResult<{ count: number }>> {
  const actor = await assertRole(op === "vip" ? ["admin"] : ["moderator", "admin"]);
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, error: "Chưa chọn tin đăng nào." };
  }

  const store = readStore();
  const cleanReason = reason?.trim() || "Không đạt tiêu chuẩn kiểm duyệt nội dung AnCư";
  const customMap = new Map(store.customListings.map((l) => [l.id, l]));

  for (const id of uniqueIds) {
    const custom = customMap.get(id);
    if (custom) {
      if (op === "approve") {
        const wasActive = custom.moderationStatus === "active";
        custom.moderationStatus = "active";
        custom.verified = true;
        custom.archived = false;
        custom.rejectionReason = undefined;
        if (!wasActive) {
          dispatchSavedSearchAlerts(store, custom);
        }
      } else if (op === "reject") {
        custom.moderationStatus = "rejected";
        custom.verified = false;
        custom.rejectionReason = cleanReason;
      } else if (op === "vip") {
        custom.tier = "vip";
      } else if (op === "hide") {
        custom.archived = true;
      }

      const ownerId = custom.ownerId ?? custom.agent.id;
      if (ownerId && (op === "approve" || op === "reject")) {
        pushNotification(store, {
          userId: ownerId,
          kind: "moderation",
          title:
            op === "approve"
              ? `Tin #${id} đã được duyệt hiển thị`
              : `Tin #${id} chưa đạt kiểm duyệt`,
          body:
            op === "approve"
              ? `Tin "${custom.title}" đã được duyệt và hiển thị công khai trên AnCư.`
              : `Tin "${custom.title}" bị từ chối: ${cleanReason}`,
          href: op === "approve" ? `/bat-dong-san/${custom.slug}` : "/tai-khoan/tin-cua-toi",
        });
      }
    } else {
      const prev = store.listingOverrides[id] ?? {};
      if (op === "approve") {
        store.listingOverrides[id] = { ...prev, hidden: false };
      } else if (op === "reject" || op === "hide") {
        store.listingOverrides[id] = { ...prev, hidden: true };
      } else if (op === "vip") {
        store.listingOverrides[id] = { ...prev, tier: "vip" };
      }
    }
  }

  store.customListings = store.customListings.map((l) => customMap.get(l.id) ?? l);

  const opLabel: Record<typeof op, string> = {
    approve: "duyệt hàng loạt",
    reject: "từ chối hàng loạt",
    vip: "nâng gói VIP hàng loạt",
    hide: "ẩn hàng loạt",
  };

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: `listing.bulk_${op}`,
    targetType: "listing",
    targetId: uniqueIds.slice(0, 5).join(",") + (uniqueIds.length > 5 ? ` (+${uniqueIds.length - 5})` : ""),
    detail: `Thực hiện ${opLabel[op]} cho ${uniqueIds.length} tin đăng${op === "reject" ? ` — Lý do: ${cleanReason}` : ""}`,
  });

  writeStore(store);
  updateTag("listings");
  updateTag("crm");
  updateTag("admin");
  updateTag("notifications");
  return { ok: true, data: { count: uniqueIds.length } };
}

/* ─────────────────────────── Projects CRUD ─────────────────────────── */

export interface AdminProjectInput {
  id?: string;
  slug?: string;
  name: string;
  developer: string;
  status: ProjectStatus;
  handover: string;
  scale: string;
  priceFromPerM2: number;
  address: string;
  ward: string;
  citySlug: string;
  districtSlug: string;
  lat?: number;
  lng?: number;
  bearingDeg?: number;
  lotWidthM?: number;
  lotDepthM?: number;
  customTowers?: ProjectTowerSpec[];
  coverImage?: string;
  images?: string[];
  videoUrl?: string;
  tourScenes?: TourScene[];
  highlights: string[];
  description: string;
}

function sanitizeProjectVideoUrl(raw: string | undefined): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\\")) return undefined;
  if (
    trimmed.startsWith("/videos/") ||
    trimmed.startsWith("/api/media/") ||
    trimmed.startsWith("/uploads/")
  ) {
    return !trimmed.includes("://") ? trimmed : undefined;
  }
  if (trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" ? trimmed : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function sanitizeProjectTourScenes(raw: TourScene[] | undefined): TourScene[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const scenes: TourScene[] = [];
  for (const item of raw.slice(0, 16)) {
    if (!item || typeof item !== "object") continue;
    const label = String(item.label ?? "").trim().slice(0, 140);
    const src = String(item.src ?? "").trim();
    if (!label || !isSafeLocalMediaUrl(src)) continue;
    const hint = item.hint?.trim().slice(0, 240) || undefined;
    const roomId = item.roomId?.trim().slice(0, 64) || undefined;
    const hotspots: TourHotspotLink[] = Array.isArray(item.hotspots)
      ? item.hotspots
          .filter(
            (h) =>
              h &&
              Number.isInteger(h.targetIndex) &&
              h.targetIndex >= 0 &&
              typeof h.label === "string" &&
              h.label.trim().length > 0 &&
              Number.isFinite(h.yaw) &&
              Number.isFinite(h.pitch),
          )
          .slice(0, 8)
          .map((h) => ({
            targetIndex: h.targetIndex,
            label: h.label.trim().slice(0, 100),
            yaw: h.yaw,
            pitch: h.pitch,
          }))
      : [];
    scenes.push({
      label,
      src,
      ...(hint ? { hint } : {}),
      ...(roomId ? { roomId } : {}),
      ...(hotspots.length > 0 ? { hotspots } : {}),
    });
  }
  return scenes.length > 0 ? scenes : undefined;
}

function sanitizeCustomTowers(raw: ProjectTowerSpec[] | undefined): ProjectTowerSpec[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const towers: ProjectTowerSpec[] = [];
  for (const [idx, item] of raw.slice(0, 6).entries()) {
    if (!item || typeof item !== "object") continue;
    const name = String(item.name ?? "").trim().slice(0, 60) || `Tháp ${String.fromCharCode(65 + idx)}`;
    const floorsNum = Math.round(Number(item.floors) || 24);
    const floors = Math.max(3, Math.min(90, floorsNum));
    towers.push({ name, floors });
  }
  return towers.length > 0 ? towers : undefined;
}

export async function adminSaveProjectAction(input: AdminProjectInput): Promise<ActionResult<Project>> {
  const actor = await assertRole(["moderator", "admin"]);
  const name = input.name.trim();
  const developer = input.developer.trim();
  if (!name || !developer) {
    return { ok: false, error: "Vui lòng nhập đầy đủ tên dự án và chủ đầu tư." };
  }

  const city = CITIES.find((c) => c.slug === input.citySlug) ?? CITIES[0];
  const district = city.districts.find((d) => d.slug === input.districtSlug) ?? city.districts[0];

  const store = readStore();
  const existing = input.id ? store.projects.find((p) => p.id === input.id) : undefined;
  const generatedSlug = (input.slug?.trim() ? slugify(input.slug) : slugify(name)) || `du-an-${Date.now()}`;

  const cleanInputImages = Array.isArray(input.images)
    ? Array.from(
        new Set(
          input.images
            .filter((u): u is string => typeof u === "string")
            .map((u) => u.trim())
            .filter((u) => isSafeLocalMediaUrl(u)),
        ),
      ).slice(0, 24)
    : undefined;

  const rawCover = input.coverImage?.trim();
  const coverImage =
    (rawCover && isSafeLocalMediaUrl(rawCover) ? rawCover : undefined) ||
    cleanInputImages?.[0] ||
    existing?.coverImage ||
    IMAGES.aptTower;

  const images =
    cleanInputImages && cleanInputImages.length > 0
      ? [coverImage, ...cleanInputImages.filter((img) => img !== coverImage)]
      : existing?.images.length
        ? [coverImage, ...existing.images.filter((img) => img !== coverImage)]
        : [coverImage, IMAGES.aptLiving, IMAGES.panoramaLiving];

  const highlights = input.highlights.map((h) => h.trim()).filter(Boolean);
  const priceFromPerM2 = Math.max(1_000_000, Math.round(Number(input.priceFromPerM2) || 65_000_000));

  const lat =
    typeof input.lat === "number" &&
    Number.isFinite(input.lat) &&
    input.lat >= -90 &&
    input.lat <= 90 &&
    Math.abs(input.lat) > 0.01
      ? Number(input.lat.toFixed(6))
      : existing && existing.citySlug === city.slug
        ? existing.lat
        : city.center[1];

  const lng =
    typeof input.lng === "number" &&
    Number.isFinite(input.lng) &&
    input.lng >= -180 &&
    input.lng <= 180 &&
    Math.abs(input.lng) > 0.01
      ? Number(input.lng.toFixed(6))
      : existing && existing.citySlug === city.slug
        ? existing.lng
        : city.center[0];

  const bearingDeg =
    typeof input.bearingDeg === "number" && Number.isFinite(input.bearingDeg)
      ? Math.max(-180, Math.min(180, Math.round(input.bearingDeg * 10) / 10))
      : existing?.bearingDeg;

  const lotWidthM =
    typeof input.lotWidthM === "number" && Number.isFinite(input.lotWidthM) && input.lotWidthM > 0
      ? Math.max(5, Math.min(2000, Math.round(input.lotWidthM * 10) / 10))
      : existing?.lotWidthM;

  const lotDepthM =
    typeof input.lotDepthM === "number" && Number.isFinite(input.lotDepthM) && input.lotDepthM > 0
      ? Math.max(5, Math.min(2000, Math.round(input.lotDepthM * 10) / 10))
      : existing?.lotDepthM;

  const customTowers =
    input.customTowers !== undefined
      ? sanitizeCustomTowers(input.customTowers)
      : existing?.customTowers;

  const videoUrl =
    input.videoUrl !== undefined
      ? sanitizeProjectVideoUrl(input.videoUrl)
      : existing?.videoUrl;

  const tourScenes =
    input.tourScenes !== undefined
      ? sanitizeProjectTourScenes(input.tourScenes)
      : existing?.tourScenes;

  const project: Project = {
    id: existing?.id ?? `prj-${generatedSlug.slice(0, 18)}-${Date.now().toString(36).slice(-4)}`,
    slug: generatedSlug,
    name,
    developer,
    status: input.status,
    handover: input.handover.trim() || "Đang cập nhật",
    scale: input.scale.trim() || "Đang cập nhật",
    priceFromPerM2,
    address: input.address.trim() || "Đang cập nhật",
    ward: input.ward.trim() || `Khu vực ${district.name}`,
    district: district.name,
    districtSlug: district.slug,
    city: city.name,
    citySlug: city.slug,
    lat,
    lng,
    ...(bearingDeg !== undefined ? { bearingDeg } : {}),
    ...(lotWidthM !== undefined ? { lotWidthM } : {}),
    ...(lotDepthM !== undefined ? { lotDepthM } : {}),
    ...(customTowers ? { customTowers } : {}),
    coverImage,
    images,
    ...(videoUrl ? { videoUrl } : {}),
    ...(tourScenes ? { tourScenes } : {}),
    highlights: highlights.length > 0 ? highlights : ["Pháp lý minh bạch", "Vị trí kết nối trung tâm"],
    description: input.description.trim() || `${name} do ${developer} phát triển tại ${district.name}, ${city.name}.`,
  };

  if (existing) {
    store.projects = store.projects.map((p) => (p.id === existing.id ? project : p));
  } else {
    store.projects = [project, ...store.projects];
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: existing ? "project.update" : "project.create",
    targetType: "project",
    targetId: project.id,
    detail: `${existing ? "Cập nhật" : "Thêm mới"} dự án "${project.name}" (${project.developer})`,
  });

  writeStore(store);
  updateTag("projects");
  updateTag("admin");
  return { ok: true, data: project };
}

export async function adminDeleteProjectAction(id: string): Promise<ActionResult> {
  const actor = await assertRole(["moderator", "admin"]);
  const store = readStore();
  const target = store.projects.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: "Không tìm thấy dự án cần xoá." };
  }

  store.projects = store.projects.filter((p) => p.id !== id);

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "project.delete",
    targetType: "project",
    targetId: id,
    detail: `Xoá dự án "${target.name}" (${target.slug}) khỏi danh mục`,
  });

  writeStore(store);
  updateTag("projects");
  updateTag("admin");
  return { ok: true };
}

/* ─────────────────────────── Articles CMS CRUD ─────────────────────────── */

export interface AdminArticleInput extends StoredArticle {
  originalSlug?: string;
}

export async function adminSaveArticleAction(input: AdminArticleInput): Promise<ActionResult<StoredArticle>> {
  const actor = await assertRole(["moderator", "admin"]);
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "Tiêu đề bài viết không được để trống." };
  }

  const slug = (input.slug.trim() ? slugify(input.slug) : slugify(title)) || `bai-viet-${Date.now()}`;
  const store = readStore();
  const matchSlug = input.originalSlug || slug;
  const existing = store.articles.find((a) => a.slug === matchSlug);

  const sections = input.sections
    .map((s) => ({ heading: s.heading.trim(), body: s.body.trim() }))
    .filter((s) => s.heading || s.body);

  const rawCoverImage = typeof input.coverImage === "string" ? input.coverImage.trim() : "";
  if (rawCoverImage && !isSafeLocalMediaUrl(rawCoverImage)) {
    return {
      ok: false,
      error: "Ảnh bìa không hợp lệ. Chỉ chấp nhận đường dẫn ảnh nội bộ hoặc CDN đã cấu hình.",
    };
  }
  const safeExistingCover =
    existing?.coverImage && isSafeLocalMediaUrl(existing.coverImage) ? existing.coverImage : undefined;
  const coverImage = rawCoverImage || safeExistingCover || IMAGES.aptLiving;

  const article: StoredArticle = {
    slug,
    title,
    category: input.category.trim() || "Pháp lý",
    readMinutes: Math.max(1, Math.min(60, Math.round(Number(input.readMinutes) || 5))),
    publishedAt: input.publishedAt.trim() || new Date().toISOString().slice(0, 10),
    author: input.author.trim() || actor.name,
    coverImage,
    excerpt: input.excerpt.trim() || title,
    status: input.status === "draft" ? "draft" : "published",
    sections: sections.length > 0 ? sections : [{ heading: "Nội dung chính", body: input.excerpt.trim() || title }],
  };

  if (existing) {
    store.articles = store.articles.map((a) => (a.slug === matchSlug ? article : a));
  } else {
    store.articles = [article, ...store.articles.filter((a) => a.slug !== slug)];
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: existing ? "article.update" : "article.create",
    targetType: "article",
    targetId: article.slug,
    detail: `${existing ? "Cập nhật" : "Tạo mới"} bài viết "${article.title}" (${article.status === "published" ? "Xuất bản" : "Nháp"})`,
  });

  writeStore(store);
  updateTag("articles");
  updateTag("admin");
  return { ok: true, data: article };
}

export async function adminDeleteArticleAction(slug: string): Promise<ActionResult> {
  const actor = await assertRole(["moderator", "admin"]);
  const store = readStore();
  const target = store.articles.find((a) => a.slug === slug);
  if (!target) {
    return { ok: false, error: "Không tìm thấy bài viết cần xoá." };
  }

  store.articles = store.articles.filter((a) => a.slug !== slug);

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "article.delete",
    targetType: "article",
    targetId: slug,
    detail: `Xoá bài cẩm nang "${target.title}"`,
  });

  writeStore(store);
  updateTag("articles");
  updateTag("admin");
  return { ok: true };
}

/* ─────────────────────────── Users (Admin Only) ─────────────────────────── */

export async function adminUpdateUserRoleAction(userId: string, role: UserRole): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  if (userId === actor.id && role !== "admin") {
    return { ok: false, error: "Không thể tự hạ quyền của tài khoản Quản trị viên đang đăng nhập." };
  }

  const store = readStore();
  const target = store.users.find((u) => u.id === userId);
  if (!target) {
    return { ok: false, error: "Không tìm thấy tài khoản người dùng." };
  }

  const prevRole = target.role;
  if (prevRole === role) return { ok: true };

  store.users = store.users.map((u) => (u.id === userId ? { ...u, role } : u));
  if (userId !== actor.id) {
    store.revokedBefore = { ...store.revokedBefore, [userId]: Date.now() };
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "user.update_role",
    targetType: "user",
    targetId: userId,
    detail: `Đổi vai trò của ${target.name} (${target.phone}) từ "${prevRole}" sang "${role}"`,
  });

  pushNotification(store, {
    userId,
    kind: "system",
    title: "Vai trò tài khoản của bạn đã được cập nhật",
    body: `Quản trị viên đã thay đổi vai trò tài khoản của bạn sang "${role}". Vui lòng đăng nhập lại nếu cần làm mới quyền.`,
    href: "/tai-khoan",
  });

  writeStore(store);
  updateTag("auth");
  updateTag("admin");
  updateTag("notifications");
  return { ok: true };
}

export async function adminToggleUserLockAction(userId: string): Promise<ActionResult<{ locked: boolean }>> {
  const actor = await assertRole(["admin"]);
  if (userId === actor.id) {
    return { ok: false, error: "Không thể tự khoá tài khoản của chính bạn." };
  }

  const store = readStore();
  const target = store.users.find((u) => u.id === userId);
  if (!target) {
    return { ok: false, error: "Không tìm thấy tài khoản người dùng." };
  }

  const nextLocked = !target.locked;
  store.users = store.users.map((u) => (u.id === userId ? { ...u, locked: nextLocked } : u));
  if (nextLocked) {
    store.revokedBefore = { ...store.revokedBefore, [userId]: Date.now() };
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: nextLocked ? "user.lock" : "user.unlock",
    targetType: "user",
    targetId: userId,
    detail: `${nextLocked ? "Khoá" : "Mở khoá"} tài khoản ${target.name} (${target.phone})`,
  });

  writeStore(store);
  updateTag("auth");
  updateTag("admin");
  return { ok: true, data: { locked: nextLocked } };
}

/* ─────────────────────────── Agent KYC / CCHN (Admin Only) ─────────────────────────── */

export async function adminReviewKycAction(
  id: string,
  status: "approved" | "rejected",
  note?: string,
): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  const store = readStore();
  const target = store.kycSubmissions.find((k) => k.id === id);
  if (!target) {
    return { ok: false, error: "Không tìm thấy hồ sơ xác thực CCHN/eKYC." };
  }

  const cleanNote = note?.trim() || undefined;
  const now = new Date().toISOString();

  store.kycSubmissions = store.kycSubmissions.map((k) =>
    k.id === id
      ? {
          ...k,
          status,
          note: cleanNote ?? k.note,
          reviewedAt: now,
        }
      : k,
  );

  store.users = store.users.map((u) =>
    u.id === target.userId
      ? {
          ...u,
          kycStatus: status === "approved" ? "verified" : "rejected",
          role: status === "approved" && u.role === "user" ? "agent" : u.role,
          licenseNo: status === "approved" && target.licenseNo ? target.licenseNo : u.licenseNo,
          company: status === "approved" && target.company ? target.company : u.company,
        }
      : u,
  );

  pushNotification(store, {
    userId: target.userId,
    kind: "system",
    title:
      status === "approved"
        ? "Hồ sơ CCHN & eKYC của bạn đã được phê duyệt"
        : "Hồ sơ CCHN & eKYC cần bổ sung thông tin",
    body:
      status === "approved"
        ? `Chúc mừng ${target.userName}! Huy hiệu Môi giới xác thực${target.licenseNo ? ` (${target.licenseNo})` : ""} đã được kích hoạt trên hồ sơ của bạn.`
        : `Hồ sơ xác thực chưa được duyệt${cleanNote ? `: ${cleanNote}` : ". Vui lòng kiểm tra lại ảnh CCCD / số chứng chỉ hành nghề."}`,
    href: "/tai-khoan",
  });

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: status === "approved" ? "kyc.approve" : "kyc.reject",
    targetType: "kyc",
    targetId: id,
    detail: `${status === "approved" ? "Phê duyệt" : "Từ chối"} hồ sơ CCHN/eKYC của ${target.userName} (${target.licenseNo ?? "không CCHN"})${cleanNote ? ` — ${cleanNote}` : ""}`,
  });

  writeStore(store);
  updateTag("auth");
  updateTag("admin");
  updateTag("notifications");
  return { ok: true };
}

/* ─────────────────────────── Agent Reviews Moderation (Moderator & Admin) ─────────────────────────── */

export async function adminToggleReviewVisibilityAction(
  reviewId: string,
): Promise<ActionResult<{ status: AgentReviewRecord["status"] }>> {
  const actor = await assertRole(["moderator", "admin"]);
  const cleanId = String(reviewId ?? "").trim();
  if (!cleanId) {
    return { ok: false, error: "Thiếu mã đánh giá cần xử lý." };
  }

  const outcome = mutateStore<ActionResult<{ status: AgentReviewRecord["status"] }>>((store) => {
    const reviews = store.agentReviews ?? [];
    const target = reviews.find((r) => r.id === cleanId);
    if (!target) {
      return { ok: false, error: "Không tìm thấy đánh giá môi giới." };
    }

    const nextStatus: AgentReviewRecord["status"] =
      target.status === "published" ? "hidden" : "published";

    store.agentReviews = reviews.map((r) =>
      r.id === cleanId ? { ...r, status: nextStatus } : r,
    );

    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: nextStatus === "hidden" ? "agent_review.hide" : "agent_review.publish",
      targetType: "agent_review",
      targetId: cleanId,
      detail: `${nextStatus === "hidden" ? "Ẩn" : "Hiển thị lại"} đánh giá ${target.rating}★ của ${target.authorName} dành cho môi giới ${target.agentId}`,
    });

    return { ok: true, data: { status: nextStatus } };
  });

  if (!outcome.ok) {
    return outcome;
  }

  updateTag("agents");
  updateTag("admin");
  updateTag("crm");
  return outcome;
}

/* ─────────────────────────── Orders & Refunds (Admin Only) ─────────────────────────── */

export async function adminConfirmOrderAction(
  orderId: string,
  providerRef?: string,
): Promise<ActionResult<OrderRecord>> {
  const actor = await assertRole(["admin"]);
  const cleanOrderId = orderId.trim();
  if (!cleanOrderId) {
    return { ok: false, error: "Mã đơn hàng không hợp lệ." };
  }

  const ref = providerRef?.trim() || `MANUAL-${cleanOrderId}`;
  const settlement = await settlePaidOrder({
    orderId: cleanOrderId,
    providerRef: ref,
    actor: {
      id: actor.id,
      name: actor.name,
      role: actor.role,
    },
    auditAction: "order.admin_confirm",
    auditDetail: `Admin xác nhận đã nhận tiền đơn ${cleanOrderId} (mã đối soát ${ref})`,
    notifyAdmin: false,
  });

  if (settlement.outcome === "not_found") {
    return { ok: false, error: "Không tìm thấy đơn hàng." };
  }
  if (settlement.outcome === "already_paid") {
    return { ok: false, error: "Đơn hàng này đã được xác nhận thanh toán trước đó." };
  }
  if (settlement.outcome !== "settled" || !settlement.order) {
    return { ok: false, error: "Chỉ có thể xác nhận đơn hàng đang ở trạng thái chờ thanh toán." };
  }

  updateTag("admin");
  updateTag("crm");
  updateTag("listings");
  updateTag("notifications");
  return { ok: true, data: settlement.order };
}

export async function adminRefundOrderAction(orderId: string, reason?: string): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  const store = readStore();
  const target = store.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ok: false, error: "Không tìm thấy đơn hàng." };
  }
  if (target.status === "refunded") {
    return { ok: false, error: "Đơn hàng này đã được hoàn tiền trước đó." };
  }
  if (target.status === "pending") {
    return { ok: false, error: "Không thể hoàn tiền đơn hàng đang chờ thanh toán." };
  }

  const now = new Date().toISOString();
  const cleanReason = reason?.trim() || "Hoàn tiền theo yêu cầu đối soát từ Quản trị viên";

  store.orders = store.orders.map((o) =>
    o.id === orderId ? { ...o, status: "refunded", refundedAt: now } : o,
  );

  if (target.listingId) {
    const custom = store.customListings.find((l) => l.id === target.listingId);
    if (custom) {
      store.customListings = store.customListings.map((l) =>
        l.id === target.listingId ? { ...l, tier: "standard" } : l,
      );
    } else {
      store.listingOverrides[target.listingId] = {
        ...store.listingOverrides[target.listingId],
        tier: "standard",
      };
    }
  }

  if (target.buyerId) {
    pushNotification(store, {
      userId: target.buyerId,
      kind: "system",
      title: `Đã hoàn tiền đơn hàng ${orderId}`,
      body: `Đơn hàng "${target.planName}" (${target.amount.toLocaleString("vi-VN")} đ) đã được xử lý hoàn tiền. Lý do: ${cleanReason}`,
      href: "/tai-khoan/thanh-toan",
    });
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "order.refund",
    targetType: "order",
    targetId: orderId,
    detail: `Hoàn tiền đơn ${orderId} (${target.amount.toLocaleString("vi-VN")} đ, cổng ${target.provider.toUpperCase()}) — ${cleanReason}`,
  });

  writeStore(store);
  updateTag("admin");
  updateTag("crm");
  updateTag("listings");
  updateTag("notifications");
  return { ok: true };
}

/* ─────────────────────────── Service Plans & Promo Codes (Admin Only) ─────────────────────────── */

export async function adminUpdatePlanAction(plan: ServicePlanRecord): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  const name = plan.name.trim();
  if (!plan.id.trim() || !name) {
    return { ok: false, error: "Tên và mã gói dịch vụ không được để trống." };
  }

  const normalized: ServicePlanRecord = {
    id: plan.id.trim(),
    name,
    tagline: plan.tagline.trim(),
    price: Math.max(0, Math.round(Number(plan.price) || 0)),
    period: plan.period.trim() || "7 ngày",
    badge: plan.badge?.trim() || undefined,
    appliesToListing: Boolean(plan.appliesToListing),
    features: plan.features.map((f) => f.trim()).filter(Boolean),
    active: Boolean(plan.active),
  };

  const store = readStore();
  const exists = store.servicePlans.some((p) => p.id === normalized.id);
  store.servicePlans = exists
    ? store.servicePlans.map((p) => (p.id === normalized.id ? normalized : p))
    : [...store.servicePlans, normalized];

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "plan.update",
    targetType: "plan",
    targetId: normalized.id,
    detail: `Cập nhật gói "${normalized.name}" (${normalized.price.toLocaleString("vi-VN")} đ / ${normalized.period}, ${normalized.active ? "đang bán" : "tạm ẩn"})`,
  });

  writeStore(store);
  updateTag("plans");
  updateTag("admin");
  return { ok: true };
}

export async function adminSavePromoAction(promo: PromoCodeRecord): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  const code = promo.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (code.length < 3) {
    return { ok: false, error: "Mã khuyến mãi phải gồm ít nhất 3 ký tự chữ/số không dấu." };
  }

  const discountPercent = Math.max(1, Math.min(90, Math.round(Number(promo.discountPercent) || 10)));
  const maxUses = Math.max(1, Math.round(Number(promo.maxUses) || 100));

  const store = readStore();
  const existing = store.promoCodes.find((p) => p.code.toUpperCase() === code);

  const record: PromoCodeRecord = {
    code,
    discountPercent,
    active: Boolean(promo.active),
    uses: existing ? existing.uses : Math.max(0, Math.round(Number(promo.uses) || 0)),
    maxUses,
    description: promo.description?.trim() || undefined,
  };

  store.promoCodes = existing
    ? store.promoCodes.map((p) => (p.code.toUpperCase() === code ? record : p))
    : [record, ...store.promoCodes];

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: existing ? "promo.update" : "promo.create",
    targetType: "promo",
    targetId: code,
    detail: `${existing ? "Cập nhật" : "Tạo"} mã khuyến mãi ${code} (giảm ${discountPercent}%, tối đa ${maxUses} lượt)`,
  });

  writeStore(store);
  updateTag("plans");
  updateTag("admin");
  return { ok: true };
}

export async function adminTogglePromoAction(code: string): Promise<ActionResult<{ active: boolean }>> {
  const actor = await assertRole(["admin"]);
  const store = readStore();
  const target = store.promoCodes.find((p) => p.code.toUpperCase() === code.toUpperCase());
  if (!target) {
    return { ok: false, error: "Không tìm thấy mã khuyến mãi." };
  }

  const nextActive = !target.active;
  store.promoCodes = store.promoCodes.map((p) =>
    p.code.toUpperCase() === target.code.toUpperCase() ? { ...p, active: nextActive } : p,
  );

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "promo.toggle",
    targetType: "promo",
    targetId: target.code,
    detail: `${nextActive ? "Kích hoạt" : "Tạm ngưng"} mã khuyến mãi ${target.code}`,
  });

  writeStore(store);
  updateTag("plans");
  updateTag("admin");
  return { ok: true, data: { active: nextActive } };
}

/* ─────────────────────────── Contacts / Support (Moderator & Admin) ─────────────────────────── */

export async function adminReplyContactAction(
  id: string,
  status: "open" | "replied" | "closed",
  replyNote?: string,
): Promise<ActionResult> {
  const actor = await assertRole(["moderator", "admin"]);
  const store = readStore();
  const target = store.contactMessages.find((c) => c.id === id);
  if (!target) {
    return { ok: false, error: "Không tìm thấy yêu cầu liên hệ." };
  }

  const cleanNote = replyNote?.trim() || undefined;
  store.contactMessages = store.contactMessages.map((c) =>
    c.id === id
      ? {
          ...c,
          status,
          replyNote: cleanNote ?? c.replyNote,
        }
      : c,
  );

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "contact.reply",
    targetType: "contact",
    targetId: id,
    detail: `Cập nhật liên hệ #${id} (${target.name}) sang "${status}"${cleanNote ? `: ${cleanNote}` : ""}`,
  });

  writeStore(store);
  updateTag("admin");
  return { ok: true };
}

/* ─────────────────────────── Platform Settings (Admin Only) ─────────────────────────── */

export async function adminSaveSettingsAction(settings: PlatformSettings): Promise<ActionResult> {
  const actor = await assertRole(["admin"]);
  const store = readStore();

  const nextSettings: PlatformSettings = {
    hotline: settings.hotline.trim() || "1900 6868",
    supportEmail: settings.supportEmail.trim() || "hotro@ancu.vn",
    announcementBanner: settings.announcementBanner.trim(),
    bannedKeywords: Array.from(
      new Set(settings.bannedKeywords.map((kw) => kw.trim()).filter(Boolean)),
    ),
    autoApproveMinScore: Math.max(50, Math.min(100, Math.round(Number(settings.autoApproveMinScore) || 90))),
    defaultSeoTitle: settings.defaultSeoTitle.trim() || "AnCư — Sàn Bất động sản AI & Pháp lý minh bạch Việt Nam",
    maintenanceMode: Boolean(settings.maintenanceMode),
  };

  store.settings = nextSettings;

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "settings.update",
    targetType: "settings",
    targetId: "platform",
    detail: `Lưu cấu hình sàn (AI tự duyệt ≥ ${nextSettings.autoApproveMinScore}, ${nextSettings.bannedKeywords.length} từ khoá cấm, bảo trì: ${nextSettings.maintenanceMode ? "BẬT" : "TẮT"})`,
  });

  writeStore(store);
  updateTag("settings");
  updateTag("admin");
  return { ok: true };
}
