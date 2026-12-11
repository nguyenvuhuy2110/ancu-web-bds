"use server";

import { randomBytes } from "node:crypto";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { resolveEffectiveStatus } from "./account-queries";
import { checkActionRateLimit } from "./action-rate-limit";
import { dispatchPriceDropAlerts, dispatchSavedSearchAlerts } from "./alerts-engine";
import { getCurrentUser } from "./auth";
import { assertRole, assertUser, can } from "./authz";
import { extractClientIp } from "./client-ip";
import { isDemoSeedEnabled } from "./config-diagnostics";
import { AGENTS } from "./data/agents";
import { GALLERIES } from "./data/images";
import { LISTINGS } from "./data/listings";
import { CITIES } from "./data/locations";
import { PROJECTS } from "./data/projects";
import {
  buildVnPayCheckoutUrl,
  createMoMoCheckoutUrl,
  getPaymentGatewayStatus,
  isPaymentSandboxSimulatorEnabled,
} from "./integrations/payment-gateway";
import {
  sanitizeCustomBlueprint,
  type ArchitecturalBlueprint,
} from "./floor-plan";
import {
  evaluateAutoModeration,
  isSafeLocalMediaUrl,
  parseUploadedMediaFormData,
} from "./listing-compliance";
import { getListingBySlug } from "./queries";
import {
  appendAuditLog,
  mutateStore,
  pushNotification,
  readStore,
  scoreLead,
  writeStore,
  type AgentReviewRecord,
  type LeadRecord,
  type LeadStatus,
  type ListingReportRecord,
  type ModerationStatus,
  type OrderRecord,
  type PaymentProvider,
  type ReportActionTaken,
  type StoredListing,
} from "./store";
import type {
  Direction,
  LegalStatus,
  LinkedRoomPhoto,
  Project,
  PropertyType,
  TourHotspotLink,
  TourScene,
  TransactionType,
} from "./types";
import { slugify } from "./utils";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const VALID_DIRECTIONS = new Set<Direction>([
  "Đông",
  "Tây",
  "Nam",
  "Bắc",
  "Đông Nam",
  "Đông Bắc",
  "Tây Nam",
  "Tây Bắc",
]);

const VALID_LEGALS = new Set<LegalStatus>(["so-hong", "hdmb", "dang-cho-so"]);

function sanitizeVideoUrl(raw: unknown): string | undefined {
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

function parseLinkedRoomsJson(raw: FormDataEntryValue | null): LinkedRoomPhoto[] | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    const cleaned: LinkedRoomPhoto[] = [];
    for (const item of parsed.slice(0, 24)) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" ? rec.id.trim().slice(0, 64) : "";
      const label = typeof rec.label === "string" ? rec.label.trim().slice(0, 120) : "";
      const image = typeof rec.image === "string" ? rec.image.trim() : "";
      if (!id || !label || !isSafeLocalMediaUrl(image)) continue;
      const connectedTo = Array.isArray(rec.connectedTo)
        ? rec.connectedTo
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
            .map((x) => x.trim().slice(0, 64))
            .slice(0, 12)
        : [];
      const floorPlanRoomIndex =
        typeof rec.floorPlanRoomIndex === "number" &&
        Number.isInteger(rec.floorPlanRoomIndex) &&
        rec.floorPlanRoomIndex >= 0
          ? rec.floorPlanRoomIndex
          : undefined;
      const yawDeg =
        typeof rec.yawDeg === "number" && Number.isFinite(rec.yawDeg)
          ? Math.max(-360, Math.min(360, Math.round(rec.yawDeg)))
          : undefined;
      const caption =
        typeof rec.caption === "string" && rec.caption.trim()
          ? rec.caption.trim().slice(0, 240)
          : undefined;
      cleaned.push({
        id,
        label,
        image,
        connectedTo,
        ...(floorPlanRoomIndex !== undefined ? { floorPlanRoomIndex } : {}),
        ...(yawDeg !== undefined ? { yawDeg } : {}),
        ...(caption ? { caption } : {}),
      });
    }
    return cleaned.length > 0 ? cleaned : [];
  } catch {
    return undefined;
  }
}

function parseTourScenesJson(raw: FormDataEntryValue | null): TourScene[] | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    const scenes: TourScene[] = [];
    for (const item of parsed.slice(0, 16)) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      const label = typeof rec.label === "string" ? rec.label.trim().slice(0, 140) : "";
      const src = typeof rec.src === "string" ? rec.src.trim() : "";
      if (!label || !isSafeLocalMediaUrl(src)) continue;
      const hint =
        typeof rec.hint === "string" && rec.hint.trim()
          ? rec.hint.trim().slice(0, 240)
          : undefined;
      const roomId =
        typeof rec.roomId === "string" && rec.roomId.trim()
          ? rec.roomId.trim().slice(0, 64)
          : undefined;
      const hotspots: TourHotspotLink[] = [];
      if (Array.isArray(rec.hotspots)) {
        for (const hs of rec.hotspots.slice(0, 8)) {
          if (typeof hs !== "object" || hs === null) continue;
          const hRec = hs as Record<string, unknown>;
          const targetIndex = Number(hRec.targetIndex);
          const hLabel = typeof hRec.label === "string" ? hRec.label.trim().slice(0, 100) : "";
          const yaw = Number(hRec.yaw);
          const pitch = Number(hRec.pitch);
          if (
            Number.isInteger(targetIndex) &&
            targetIndex >= 0 &&
            hLabel &&
            Number.isFinite(yaw) &&
            Number.isFinite(pitch)
          ) {
            hotspots.push({ targetIndex, label: hLabel, yaw, pitch });
          }
        }
      }
      scenes.push({
        label,
        src,
        ...(hint ? { hint } : {}),
        ...(roomId ? { roomId } : {}),
        ...(hotspots.length > 0 ? { hotspots } : {}),
      });
    }
    return scenes;
  } catch {
    return undefined;
  }
}

function parseOptionalFiniteNumber(raw: FormDataEntryValue | null): number | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

function parseCustomBlueprintJson(
  raw: FormDataEntryValue | null,
): ArchitecturalBlueprint | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 650_000) return undefined;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return sanitizeCustomBlueprint(parsed);
  } catch {
    return undefined;
  }
}

function resolveStudioListingFields(
  formData: FormData,
  opts: {
    propertyType: PropertyType;
    bedrooms: number;
    amenities: string[];
    streetAddress: string;
    cityCenter: [number, number];
    districtName: string;
    idForJitter: string;
    projects: Project[];
    base?: StoredListing;
  },
) {
  const {
    propertyType,
    bedrooms,
    amenities,
    streetAddress,
    cityCenter,
    districtName,
    idForJitter,
    projects,
    base,
  } = opts;
  const isLand = propertyType === "dat-nen";

  // Bathrooms
  const rawBath = parseOptionalFiniteNumber(formData.get("bathrooms"));
  const bathrooms = isLand
    ? 0
    : rawBath !== undefined && rawBath >= 0
      ? Math.min(12, Math.max(1, Math.round(rawBath)))
      : base && base.bathrooms >= 1
        ? base.bathrooms
        : Math.max(1, Math.min(Math.max(1, bedrooms), 6));

  // Floors
  const hasFloorsField = formData.has("floors");
  const rawFloors = parseOptionalFiniteNumber(formData.get("floors"));
  const floors = isLand
    ? undefined
    : rawFloors !== undefined && rawFloors >= 1
      ? Math.min(60, Math.round(rawFloors))
      : hasFloorsField
        ? undefined
        : base?.floors;

  // Direction
  const hasDirectionField = formData.has("direction");
  const dirStr = String(formData.get("direction") ?? "").trim() as Direction;
  const direction: Direction | undefined = VALID_DIRECTIONS.has(dirStr)
    ? dirStr
    : hasDirectionField
      ? undefined
      : base?.direction;

  // Legal
  const legalStr = String(formData.get("legal") ?? "").trim() as LegalStatus;
  const legal: LegalStatus = VALID_LEGALS.has(legalStr) ? legalStr : (base?.legal ?? "so-hong");

  // Furnished
  const furnishedRaw = formData.get("furnished");
  const furnished = isLand
    ? false
    : typeof furnishedRaw === "string" && furnishedRaw.trim() !== ""
      ? furnishedRaw === "true" || furnishedRaw === "1" || furnishedRaw === "on"
      : amenities.includes("Full nội thất") || (base && !formData.has("amenities") ? base.furnished : false);

  // Project linkage
  const hasProjectSlug = formData.has("projectSlug");
  const projectSlugInput = String(formData.get("projectSlug") ?? "").trim();
  const projectNameInput = String(formData.get("project") ?? "").trim();
  const matchedProject = projectSlugInput
    ? (projects.find((p) => p.slug === projectSlugInput) ??
      (isDemoSeedEnabled() ? PROJECTS.find((p) => p.slug === projectSlugInput) : undefined))
    : undefined;
  const projectSlug = hasProjectSlug
    ? matchedProject?.slug || projectSlugInput || undefined
    : base?.projectSlug;
  const project = hasProjectSlug
    ? matchedProject?.name || (projectSlug ? projectNameInput || projectSlug : undefined)
    : base?.project;

  // Address & Ward
  const addrParts = streetAddress
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const explicitWard = String(formData.get("ward") ?? "").trim();
  const address = addrParts[0] || base?.address || "Đường trung tâm";
  const ward =
    explicitWard ||
    addrParts[1] ||
    matchedProject?.ward ||
    base?.ward ||
    `Khu vực ${districtName}`;

  // GIS Coordinates (lat, lng)
  const rawLat = parseOptionalFiniteNumber(formData.get("lat"));
  const rawLng = parseOptionalFiniteNumber(formData.get("lng"));
  const validCoord =
    rawLat !== undefined &&
    rawLng !== undefined &&
    rawLat >= -90 &&
    rawLat <= 90 &&
    rawLng >= -180 &&
    rawLng <= 180 &&
    (Math.abs(rawLat) > 0.01 || Math.abs(rawLng) > 0.01);

  const [cityLng, cityLat] = cityCenter;
  const lat = validCoord
    ? Number(rawLat.toFixed(6))
    : matchedProject
      ? matchedProject.lat
      : base
        ? base.lat
        : Number((cityLat + ((Number(idForJitter) % 9) - 4) * 0.004).toFixed(6));
  const lng = validCoord
    ? Number(rawLng.toFixed(6))
    : matchedProject
      ? matchedProject.lng
      : base
        ? base.lng
        : Number((cityLng + ((Number(idForJitter) % 7) - 3) * 0.004).toFixed(6));

  // GIS Parcel Bearing & Lot Dimensions
  const hasBearing = formData.has("bearingDeg");
  const rawBearing = parseOptionalFiniteNumber(formData.get("bearingDeg"));
  const bearingDeg =
    rawBearing !== undefined
      ? Math.max(-180, Math.min(180, Math.round(rawBearing * 10) / 10))
      : hasBearing
        ? undefined
        : base?.bearingDeg;

  const hasLotW = formData.has("lotWidthM");
  const rawLotW = parseOptionalFiniteNumber(formData.get("lotWidthM"));
  const lotWidthM =
    rawLotW !== undefined && rawLotW > 0
      ? Math.max(2, Math.min(500, Math.round(rawLotW * 100) / 100))
      : hasLotW
        ? undefined
        : base?.lotWidthM;

  const hasLotD = formData.has("lotDepthM");
  const rawLotD = parseOptionalFiniteNumber(formData.get("lotDepthM"));
  const lotDepthM =
    rawLotD !== undefined && rawLotD > 0
      ? Math.max(2, Math.min(500, Math.round(rawLotD * 100) / 100))
      : hasLotD
        ? undefined
        : base?.lotDepthM;

  // Linked Rooms
  const parsedLinkedRooms = parseLinkedRoomsJson(formData.get("linkedRooms"));
  const linkedRooms =
    parsedLinkedRooms !== undefined
      ? parsedLinkedRooms.length > 0
        ? parsedLinkedRooms
        : undefined
      : base?.linkedRooms;

  // Video URL
  const hasVideoField = formData.has("videoUrl");
  const cleanVideo = sanitizeVideoUrl(formData.get("videoUrl"));
  const videoUrl = hasVideoField ? cleanVideo : base?.videoUrl;

  // Tour 360 Scenes & has3dTour
  const parsedTourScenes = parseTourScenesJson(formData.get("tourScenes"));
  const tourScenes = isLand
    ? undefined
    : parsedTourScenes !== undefined
      ? parsedTourScenes.length > 0
        ? parsedTourScenes
        : undefined
      : base?.tourScenes;

  const rawHas3d = formData.get("has3dTour");
  const explicitHas3d =
    typeof rawHas3d === "string" && rawHas3d.trim() !== ""
      ? rawHas3d === "true" || rawHas3d === "1" || rawHas3d === "on"
      : undefined;
  const has3dTour = isLand
    ? false
    : Boolean(tourScenes && tourScenes.length > 0) || Boolean(explicitHas3d ?? base?.has3dTour);

  // Custom Uploaded 2D Blueprint -> 3D Model
  const hasWallHeightField = formData.has("wallHeightM");
  const rawWallHeight = parseOptionalFiniteNumber(formData.get("wallHeightM"));
  const wallHeightM = isLand
    ? undefined
    : rawWallHeight !== undefined && rawWallHeight >= 2.2 && rawWallHeight <= 5.5
      ? Math.round(rawWallHeight * 100) / 100
      : hasWallHeightField
        ? undefined
        : base?.wallHeightM;

  const hasBlueprintUrlField = formData.has("blueprintImageUrl");
  const rawBlueprintUrl = String(formData.get("blueprintImageUrl") ?? "").trim();
  const safeBlueprintUrl =
    rawBlueprintUrl && isSafeLocalMediaUrl(rawBlueprintUrl) ? rawBlueprintUrl : undefined;

  const hasCustomBlueprintField = formData.has("customBlueprint");
  const rawCustomBlueprintEntry = formData.get("customBlueprint");
  const parsedCustomBlueprint = isLand
    ? undefined
    : parseCustomBlueprintJson(rawCustomBlueprintEntry);

  let customBlueprint: ArchitecturalBlueprint | undefined;
  if (isLand) {
    customBlueprint = undefined;
  } else if (hasCustomBlueprintField) {
    if (parsedCustomBlueprint) {
      const mergedSource = parsedCustomBlueprint.sourceImageUrl ?? safeBlueprintUrl;
      const syncedLevels = parsedCustomBlueprint.levels?.map((lvl, idx) => ({
        ...lvl,
        ...(wallHeightM !== undefined ? { wallHeightM } : {}),
        ...(idx === 0 && !lvl.sourceImageUrl && mergedSource ? { sourceImageUrl: mergedSource } : {}),
      }));
      customBlueprint = {
        ...parsedCustomBlueprint,
        ...(mergedSource ? { sourceImageUrl: mergedSource } : {}),
        ...(wallHeightM !== undefined ? { wallHeightM } : {}),
        ...(syncedLevels && syncedLevels.length > 0
          ? { levels: syncedLevels, floorCount: syncedLevels.length }
          : {}),
      };
    } else {
      customBlueprint = undefined;
    }
  } else if (base?.customBlueprint) {
    customBlueprint =
      wallHeightM !== undefined
        ? {
            ...base.customBlueprint,
            wallHeightM,
            ...(base.customBlueprint.levels
              ? {
                  levels: base.customBlueprint.levels.map((lvl) => ({
                    ...lvl,
                    wallHeightM,
                  })),
                }
              : {}),
          }
        : base.customBlueprint;
  }

  const blueprintFloorCount =
    customBlueprint?.levels && customBlueprint.levels.length > 1
      ? customBlueprint.levels.length
      : customBlueprint?.floorCount && customBlueprint.floorCount > 1
        ? customBlueprint.floorCount
        : undefined;
  const resolvedFloors = isLand ? undefined : (floors ?? blueprintFloorCount);

  const blueprintImageUrl = isLand
    ? undefined
    : hasBlueprintUrlField
      ? safeBlueprintUrl ?? customBlueprint?.sourceImageUrl
      : customBlueprint?.sourceImageUrl ?? base?.blueprintImageUrl;

  return {
    bathrooms,
    floors: resolvedFloors,
    direction,
    legal,
    furnished,
    project,
    projectSlug,
    address,
    ward,
    lat,
    lng,
    bearingDeg,
    lotWidthM,
    lotDepthM,
    linkedRooms,
    videoUrl,
    tourScenes,
    has3dTour,
    blueprintImageUrl,
    customBlueprint,
    wallHeightM,
  };
}

export async function submitViewingLead(
  formData: FormData,
): Promise<{ ok: boolean; aiScore: number; error?: string }> {
  const rl = await checkActionRateLimit("viewing-lead", 15);
  if (!rl.allowed) {
    return {
      ok: false,
      aiScore: 0,
      error: "Bạn gửi yêu cầu đặt lịch quá nhanh. Vui lòng thử lại sau ít phút.",
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const viewingDate = String(formData.get("date") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || undefined;
  const listingSlug = String(formData.get("listingSlug") ?? "").trim();
  const listingTitle = String(formData.get("listing") ?? "").trim();

  if (!name || !phone || !viewingDate) {
    return { ok: false, aiScore: 0 };
  }

  const listing = listingSlug ? await getListingBySlug(listingSlug) : undefined;
  const { aiScore, aiSummary } = scoreLead({ viewingDate, note, phone });

  const lead: LeadRecord = {
    id: `lead-${Date.now()}`,
    listingId: listing?.id ?? "custom",
    listingTitle: listing?.title ?? listingTitle,
    listingSlug: listing?.slug ?? listingSlug,
    agentId: listing?.agent.id ?? AGENTS.minh.id,
    name,
    phone,
    viewingDate,
    note,
    aiScore,
    aiSummary,
    status: "new",
    createdAt: new Date().toISOString(),
  };

  const store = readStore();
  store.leads = [lead, ...store.leads];
  pushNotification(store, {
    userId: lead.agentId,
    kind: "lead",
    title: `Khách tiềm năng mới (AI Score ${aiScore}/100)`,
    body: `${lead.name} (${lead.phone}) đặt lịch xem "${lead.listingTitle}" ngày ${lead.viewingDate}.`,
    href: "/quan-ly",
  });
  writeStore(store);
  updateTag("crm");
  updateTag("notifications");

  return { ok: true, aiScore };
}

export async function updateLeadStatusAction(
  leadId: string,
  status: LeadStatus,
  agentNotes?: string,
): Promise<void> {
  const actor = await assertRole(["agent", "admin"]);
  const store = readStore();
  const target = store.leads.find((l) => l.id === leadId);
  if (!target) return;

  if (actor.role === "agent" && target.agentId !== actor.id) {
    throw new Error("FORBIDDEN");
  }

  store.leads = store.leads.map((l) =>
    l.id === leadId
      ? {
          ...l,
          status,
          ...(agentNotes !== undefined ? { agentNotes: agentNotes.trim() || undefined } : {}),
        }
      : l,
  );

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "lead.update_status",
    targetType: "lead",
    targetId: leadId,
    detail: `Cập nhật trạng thái khách hàng ${target.name} sang "${status}"`,
  });

  writeStore(store);
  updateTag("crm");
  updateTag("admin");
}

const DEFAULT_GALLERY: Record<PropertyType, string[]> = {
  "can-ho": GALLERIES.apartment[0],
  "nha-pho": GALLERIES.townhouse[0],
  "biet-thu": GALLERIES.villa[0],
  "dat-nen": GALLERIES.land[0],
  "van-phong": GALLERIES.office[0],
};

export async function createListingAction(formData: FormData): Promise<{
  ok: boolean;
  id: string;
  slug: string;
  moderationStatus?: ModerationStatus;
  error?: string;
}> {
  const user = await assertUser();
  const rl = await checkActionRateLimit("create-listing", 10);
  if (!rl.allowed) {
    return {
      ok: false,
      id: "",
      slug: "",
      error: "Bạn thao tác đăng tin quá nhanh. Vui lòng đợi ít phút trước khi gửi tiếp.",
    };
  }

  const transaction = (formData.get("transaction") === "thue" ? "thue" : "ban") as TransactionType;
  const propertyType = String(formData.get("propertyType") ?? "can-ho") as PropertyType;
  const citySlug = String(formData.get("city") ?? CITIES[0].slug);
  const districtSlug = String(formData.get("district") ?? CITIES[0].districts[0].slug);
  const streetAddress = String(formData.get("streetAddress") ?? "").trim();
  const titleInput = String(formData.get("title") ?? "").trim();
  const area = Math.max(1, Number(formData.get("area") ?? 60));
  const rawPrice = Math.max(0.1, Number(formData.get("price") ?? 1));
  const bedrooms =
    propertyType === "dat-nen" ? 0 : Math.max(0, Number(formData.get("bedrooms") ?? 2));
  const description = String(formData.get("description") ?? "").trim();
  const amenitiesRaw = String(formData.get("amenities") ?? "");
  const amenities = amenitiesRaw ? amenitiesRaw.split(",").filter(Boolean) : ["Bảo vệ 24/7", "Ban công"];
  const saveAsDraft = String(formData.get("saveAsDraft") ?? "") === "1";
  const uploadedMedia = parseUploadedMediaFormData(formData);

  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  const district = city.districts.find((d) => d.slug === districtSlug) ?? city.districts[0];

  const id = String(Math.floor(4000 + (Date.now() % 5999)));
  const price = Math.round(rawPrice * (transaction === "ban" ? 1_000_000_000 : 1_000_000));
  const title =
    titleInput ||
    `${transaction === "ban" ? "Bán" : "Cho thuê"} ${
      propertyType === "can-ho"
        ? "căn hộ"
        : propertyType === "nha-pho"
          ? "nhà phố"
          : propertyType === "biet-thu"
            ? "biệt thự"
            : propertyType === "dat-nen"
              ? "đất nền"
              : "văn phòng"
    }${bedrooms > 0 ? ` ${bedrooms}PN` : ""} ${area}m² tại ${district.name}`;

  const slug = `${slugify(title)}-${id}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + THIRTY_DAYS_MS).toISOString();

  const store = readStore();
  const knownAgent = Object.values(AGENTS).find((a) => a.id === user.id);
  const managedUser = store.users.find((u) => u.id === user.id);
  // Chỉ gán verified=true khi tài khoản thực sự đã được duyệt KYC trong store (hoặc môi giới danh bạ đã xác thực).
  const isVerifiedAgent = knownAgent ? knownAgent.verified : managedUser?.kycStatus === "verified";
  const agent = knownAgent ?? {
    id: user.id,
    name: user.name,
    phone: user.phone,
    company: managedUser?.company ?? user.company,
    verified: isVerifiedAgent,
    licenseNo: managedUser?.licenseNo ?? user.licenseNo,
    responseRate: 90,
  };
  const studio = resolveStudioListingFields(formData, {
    propertyType,
    bedrooms,
    amenities,
    streetAddress,
    cityCenter: city.center,
    districtName: district.name,
    idForJitter: id,
    projects: store.projects ?? (isDemoSeedEnabled() ? PROJECTS : []),
  });

  const modDecision = evaluateAutoModeration(
    {
      title,
      description,
      priceVnd: price,
      area,
      transaction,
      propertyType,
      citySlug: city.slug,
      districtSlug: district.slug,
      photoCount: uploadedMedia.urls.length,
    },
    store.settings,
    saveAsDraft,
  );

  const images =
    uploadedMedia.urls.length > 0
      ? uploadedMedia.urls
      : (DEFAULT_GALLERY[propertyType] ?? GALLERIES.apartment[0]);

  const newListing: StoredListing = {
    id,
    slug,
    title,
    description,
    transaction,
    propertyType,
    price,
    area,
    bedrooms,
    bathrooms: studio.bathrooms,
    ...(studio.floors !== undefined ? { floors: studio.floors } : {}),
    ...(studio.direction !== undefined ? { direction: studio.direction } : {}),
    legal: studio.legal,
    furnished: studio.furnished,
    amenities,
    images,
    ...(studio.videoUrl ? { videoUrl: studio.videoUrl } : {}),
    ...(studio.tourScenes ? { tourScenes: studio.tourScenes } : {}),
    ...(studio.linkedRooms ? { linkedRooms: studio.linkedRooms } : {}),
    ...(studio.blueprintImageUrl ? { blueprintImageUrl: studio.blueprintImageUrl } : {}),
    ...(studio.customBlueprint ? { customBlueprint: studio.customBlueprint } : {}),
    ...(studio.wallHeightM !== undefined ? { wallHeightM: studio.wallHeightM } : {}),
    address: studio.address,
    ward: studio.ward,
    district: district.name,
    districtSlug: district.slug,
    city: city.name,
    citySlug: city.slug,
    lat: studio.lat,
    lng: studio.lng,
    ...(studio.bearingDeg !== undefined ? { bearingDeg: studio.bearingDeg } : {}),
    ...(studio.lotWidthM !== undefined ? { lotWidthM: studio.lotWidthM } : {}),
    ...(studio.lotDepthM !== undefined ? { lotDepthM: studio.lotDepthM } : {}),
    ...(studio.project ? { project: studio.project } : {}),
    ...(studio.projectSlug ? { projectSlug: studio.projectSlug } : {}),
    agent,
    tier: "standard",
    verified: modDecision.verified,
    has3dTour: studio.has3dTour,
    views: 1,
    postedAt: now.toISOString().slice(0, 10),
    moderationStatus: modDecision.moderationStatus,
    ownerId: user.id,
    expiresAt,
    archived: modDecision.moderationStatus === "draft" ? true : undefined,
  };

  store.customListings = [newListing, ...store.customListings];

  if (uploadedMedia.hashes.length > 0) {
    store.mediaHashes = store.mediaHashes ?? {};
    const createdAtIso = now.toISOString();
    for (const h of uploadedMedia.hashes) {
      store.mediaHashes[h.pHash] = {
        listingId: id,
        url: h.url,
        createdAt: createdAtIso,
      };
    }
  }

  if (modDecision.moderationStatus === "active") {
    pushNotification(store, {
      userId: user.id,
      kind: "moderation",
      title: "Tin đăng đã được AI duyệt tự động & hiển thị công khai!",
      body: `Tin "${title}" (#${id}) đạt ${modDecision.complianceScore}/100 điểm chất lượng AI và đã được hiển thị ngay trên AnCư.`,
      href: `/bat-dong-san/${slug}`,
    });
    dispatchSavedSearchAlerts(store, newListing);
  } else if (modDecision.moderationStatus === "pending") {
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
        title: `Tin đăng mới #${id} chờ kiểm duyệt`,
        body: modDecision.reason
          ? `"${title}" tại ${district.name}, ${city.name} gửi bởi ${agent.name} — ${modDecision.reason}.`
          : `"${title}" tại ${district.name}, ${city.name} vừa được gửi duyệt bởi ${agent.name} (điểm AI: ${modDecision.complianceScore}/100).`,
        href: "/admin/kiem-duyet",
      });
    }
  }

  writeStore(store);
  updateTag("crm");
  updateTag("listings");
  updateTag("admin");
  updateTag("account");
  updateTag("notifications");

  return { ok: true, id, slug, moderationStatus: modDecision.moderationStatus };
}

export async function updateListingAction(
  id: string,
  formData: FormData,
): Promise<{
  ok: boolean;
  error?: string;
  slug?: string;
  status?: "draft" | "pending" | "active";
  moderationStatus?: ModerationStatus;
}> {
  const actor = await assertUser();
  const store = readStore();

  const cleanId = String(id ?? "").trim();
  const customIndex = store.customListings.findIndex((l) => l.id === cleanId);
  const custom = customIndex >= 0 ? store.customListings[customIndex] : undefined;
  const seeded = !custom && isDemoSeedEnabled() ? LISTINGS.find((l) => l.id === cleanId) : undefined;

  if (!custom && !seeded) {
    return { ok: false, error: "Không tìm thấy tin đăng." };
  }

  const ownerId = custom ? (custom.ownerId ?? custom.agent.id) : seeded!.agent.id;
  if (!can(actor, "listing:edit", ownerId)) {
    throw new Error("FORBIDDEN");
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nextExpiry = new Date(now.getTime() + THIRTY_DAYS_MS).toISOString();

  const base: StoredListing =
    custom ??
    ({
      ...seeded!,
      tier: store.listingOverrides[cleanId]?.tier ?? seeded!.tier,
      ownerId,
      moderationStatus: "active",
      expiresAt: store.listingOverrides[cleanId]?.expiresAt ?? nextExpiry,
      sold: store.listingOverrides[cleanId]?.sold ?? false,
      archived: false,
    } satisfies StoredListing);

  const transaction = (
    formData.has("transaction")
      ? formData.get("transaction") === "thue"
        ? "thue"
        : "ban"
      : base.transaction
  ) as TransactionType;
  const propertyType = (
    formData.get("propertyType") ? String(formData.get("propertyType")) : base.propertyType
  ) as PropertyType;
  const citySlug = String(formData.get("city") ?? base.citySlug);
  const districtSlug = String(formData.get("district") ?? base.districtSlug);
  const streetAddress = formData.has("streetAddress")
    ? String(formData.get("streetAddress") ?? "").trim()
    : `${base.address}, ${base.ward}`;
  const title = formData.has("title") ? String(formData.get("title") ?? "").trim() : base.title;
  const area = formData.has("area") ? Math.max(1, Number(formData.get("area") ?? 0)) : base.area;
  const rawPrice = formData.has("price") ? Math.max(0.1, Number(formData.get("price") ?? 0)) : null;
  const bedrooms =
    propertyType === "dat-nen"
      ? 0
      : formData.has("bedrooms")
        ? Math.max(0, Number(formData.get("bedrooms") ?? 0))
        : base.bedrooms;
  const description = formData.has("description")
    ? String(formData.get("description") ?? "").trim()
    : base.description;
  const amenities = formData.has("amenities")
    ? String(formData.get("amenities") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : base.amenities;
  const saveAsDraft = String(formData.get("saveAsDraft") ?? "") === "1";
  const uploadedMedia = parseUploadedMediaFormData(formData);

  if (title.length < 10) {
    return { ok: false, error: "Tiêu đề tin đăng cần có ít nhất 10 ký tự." };
  }
  if (!Number.isFinite(area) || area < 5) {
    return { ok: false, error: "Diện tích cần lớn hơn hoặc bằng 5 m²." };
  }

  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  const district = city.districts.find((d) => d.slug === districtSlug) ?? city.districts[0];
  const price =
    rawPrice !== null
      ? Math.round(rawPrice * (transaction === "ban" ? 1_000_000_000 : 1_000_000))
      : base.price;
  const nextImages = uploadedMedia.urls.length > 0 ? uploadedMedia.urls : base.images;

  const studio = resolveStudioListingFields(formData, {
    propertyType,
    bedrooms,
    amenities,
    streetAddress,
    cityCenter: city.center,
    districtName: district.name,
    idForJitter: cleanId,
    projects: store.projects ?? (isDemoSeedEnabled() ? PROJECTS : []),
    base,
  });

  const previousPrice = base.price;
  const wasActive = base.moderationStatus === "active" && !base.archived;

  const modDecision = evaluateAutoModeration(
    {
      title,
      description,
      priceVnd: price,
      area,
      transaction,
      propertyType,
      citySlug: city.slug,
      districtSlug: district.slug,
      photoCount: nextImages.length,
    },
    store.settings,
    saveAsDraft,
  );
  const nextStatus = modDecision.moderationStatus;

  const updated: StoredListing = {
    ...base,
    title,
    description,
    transaction,
    propertyType,
    price,
    area,
    bedrooms,
    bathrooms: studio.bathrooms,
    floors: studio.floors,
    direction: studio.direction,
    legal: studio.legal,
    furnished: studio.furnished,
    amenities,
    images: nextImages,
    videoUrl: studio.videoUrl,
    tourScenes: studio.tourScenes,
    linkedRooms: studio.linkedRooms,
    blueprintImageUrl: studio.blueprintImageUrl,
    customBlueprint: studio.customBlueprint,
    wallHeightM: studio.wallHeightM,
    address: studio.address,
    ward: studio.ward,
    city: city.name,
    citySlug: city.slug,
    district: district.name,
    districtSlug: district.slug,
    lat: studio.lat,
    lng: studio.lng,
    bearingDeg: studio.bearingDeg,
    lotWidthM: studio.lotWidthM,
    lotDepthM: studio.lotDepthM,
    project: studio.project,
    projectSlug: studio.projectSlug,
    has3dTour: studio.has3dTour,
    verified: modDecision.verified,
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
    store.listingOverrides[cleanId] = {
      ...store.listingOverrides[cleanId],
      hidden: true,
    };
  }

  if (uploadedMedia.hashes.length > 0) {
    store.mediaHashes = store.mediaHashes ?? {};
    for (const h of uploadedMedia.hashes) {
      store.mediaHashes[h.pHash] = {
        listingId: cleanId,
        url: h.url,
        createdAt: nowIso,
      };
    }
  }

  if (!saveAsDraft && price > 0 && price < previousPrice) {
    dispatchPriceDropAlerts(store, updated, previousPrice, price);
  }

  if (!saveAsDraft && nextStatus === "active") {
    pushNotification(store, {
      userId: actor.id,
      kind: "moderation",
      title: "Tin đăng đã được AI duyệt tự động & hiển thị công khai!",
      body: `Tin "${updated.title}" (#${cleanId}) đạt ${modDecision.complianceScore}/100 điểm chất lượng AI và đã hiển thị công khai.`,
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
        title: `Tin #${cleanId} vừa được chỉnh sửa & gửi duyệt lại`,
        body: modDecision.reason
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
    targetId: cleanId,
    detail:
      nextStatus === "draft"
        ? `Lưu nháp tin #${cleanId} ("${updated.title}")`
        : nextStatus === "active"
          ? `Cập nhật và AI tự duyệt tin #${cleanId} ("${updated.title}")`
          : `Cập nhật và gửi duyệt tin #${cleanId} ("${updated.title}")`,
  });

  writeStore(store);
  updateTag("listings");
  updateTag("crm");
  updateTag("admin");
  updateTag("account");
  updateTag("notifications");

  const resolvedStatus =
    nextStatus === "active"
      ? "active"
      : nextStatus === "draft" || saveAsDraft
        ? "draft"
        : "pending";

  return {
    ok: true,
    slug: updated.slug,
    status: resolvedStatus,
    moderationStatus: nextStatus,
  };
}

export async function moderateListingAction(
  id: string,
  moderationStatus: "active" | "rejected",
  rejectionReason?: string,
): Promise<void> {
  const actor = await assertRole(["moderator", "admin"]);
  const store = readStore();
  const target = store.customListings.find((l) => l.id === id);
  const wasActive = target?.moderationStatus === "active";
  const cleanReason = rejectionReason?.trim() || undefined;
  let approvedListing: StoredListing | undefined;

  store.customListings = store.customListings.map((l) => {
    if (l.id !== id) return l;
    const nextListing: StoredListing = {
      ...l,
      moderationStatus,
      verified: moderationStatus === "active",
      rejectionReason: moderationStatus === "rejected" ? cleanReason : undefined,
    };
    if (moderationStatus === "active") {
      approvedListing = nextListing;
    }
    return nextListing;
  });

  if (moderationStatus === "active" && !wasActive && approvedListing) {
    dispatchSavedSearchAlerts(store, approvedListing);
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: moderationStatus === "active" ? "listing.approve" : "listing.reject",
    targetType: "listing",
    targetId: id,
    detail:
      moderationStatus === "active"
        ? `Duyệt hiển thị công khai tin #${id}${target ? ` ("${target.title}")` : ""}`
        : `Từ chối tin #${id}${cleanReason ? ` — Lý do: ${cleanReason}` : ""}`,
  });

  const ownerId = target?.ownerId ?? target?.agent.id;
  if (ownerId) {
    pushNotification(store, {
      userId: ownerId,
      kind: "moderation",
      title:
        moderationStatus === "active"
          ? `Tin #${id} đã được duyệt hiển thị`
          : `Tin #${id} cần chỉnh sửa trước khi hiển thị`,
      body:
        moderationStatus === "active"
          ? `Tin "${target?.title ?? `#${id}`}" đã đạt chuẩn kiểm duyệt và đang hiển thị công khai trên AnCư.`
          : `Tin "${target?.title ?? `#${id}`}" bị từ chối${cleanReason ? `: ${cleanReason}` : ". Vui lòng cập nhật và gửi duyệt lại."}`,
      href:
        moderationStatus === "active" && target?.slug
          ? `/bat-dong-san/${target.slug}`
          : "/tai-khoan/tin-cua-toi",
    });
  }

  writeStore(store);
  updateTag("crm");
  updateTag("listings");
  updateTag("admin");
  updateTag("notifications");
}

export async function toggleListingVipAction(id: string): Promise<void> {
  const actor = await assertRole(["admin"]);
  const store = readStore();
  const custom = store.customListings.find((l) => l.id === id);
  let nextTier: "vip" | "standard";

  if (custom) {
    nextTier = custom.tier === "vip" ? "standard" : "vip";
    store.customListings = store.customListings.map((l) => (l.id === id ? { ...l, tier: nextTier } : l));
  } else {
    const baseTier = isDemoSeedEnabled() ? (LISTINGS.find((l) => l.id === id)?.tier ?? "standard") : "standard";
    const currentTier = store.listingOverrides[id]?.tier ?? baseTier;
    nextTier = currentTier === "vip" ? "standard" : "vip";
    store.listingOverrides[id] = {
      ...store.listingOverrides[id],
      tier: nextTier,
    };
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "listing.toggle_vip",
    targetType: "listing",
    targetId: id,
    detail: `Chuyển gói hiển thị tin #${id} sang ${nextTier === "vip" ? "VIP" : "Tiêu chuẩn"}`,
  });

  writeStore(store);
  updateTag("crm");
  updateTag("listings");
  updateTag("admin");
}

const VALID_PAYMENT_PROVIDERS = new Set<PaymentProvider>(["vietqr", "vnpay", "momo", "zalopay"]);

export type CheckoutProviderMode = "live" | "sandbox" | "simulator" | "manual";

export interface CreateOrderResult {
  ok: boolean;
  orderId: string;
  status?: "pending";
  amount?: number;
  checkoutUrl?: string;
  providerMode?: CheckoutProviderMode;
  requiresAuth?: boolean;
  error?: string;
}

export async function createOrderAction(input: {
  planId: string;
  planName?: string;
  amount?: number;
  provider: PaymentProvider;
  listingId?: string;
  promoCode?: string;
}): Promise<CreateOrderResult> {
  const rl = await checkActionRateLimit("create-order", 15);
  if (!rl.allowed) {
    return {
      ok: false,
      orderId: "",
      error: "Thao tác tạo đơn quá nhanh. Vui lòng thử lại sau ít phút.",
    };
  }

  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      orderId: "",
      requiresAuth: true,
      error: "Vui lòng đăng nhập để thanh toán gói dịch vụ.",
    };
  }

  if (!VALID_PAYMENT_PROVIDERS.has(input.provider)) {
    return {
      ok: false,
      orderId: "",
      error: "Phương thức thanh toán không hợp lệ.",
    };
  }

  const gatewayStatus = getPaymentGatewayStatus();
  const simulatorEnabled = isPaymentSandboxSimulatorEnabled();

  let providerMode: CheckoutProviderMode | null = null;
  if (input.provider === "vietqr") {
    providerMode = "manual";
  } else if (input.provider === "vnpay") {
    if (gatewayStatus.vnpay.configured) {
      providerMode = gatewayStatus.vnpay.mode === "live" ? "live" : "sandbox";
    } else if (simulatorEnabled) {
      providerMode = "simulator";
    }
  } else if (input.provider === "momo") {
    if (gatewayStatus.momo.configured) {
      providerMode = gatewayStatus.momo.mode === "live" ? "live" : "sandbox";
    } else if (simulatorEnabled) {
      providerMode = "simulator";
    }
  } else if (input.provider === "zalopay" && simulatorEnabled) {
    providerMode = "simulator";
  }

  if (!providerMode) {
    return {
      ok: false,
      orderId: "",
      error: "Cổng thanh toán này chưa được cấu hình khoá sandbox/live. Vui lòng chọn Chuyển khoản VietQR.",
    };
  }

  const storeSnapshot = readStore();
  const plan = storeSnapshot.servicePlans.find((p) => p.id === input.planId);
  if (!plan || !plan.active) {
    return {
      ok: false,
      orderId: "",
      error: "Gói dịch vụ không tồn tại hoặc đang tạm ngừng cung cấp.",
    };
  }
  if (plan.price <= 0) {
    return {
      ok: false,
      orderId: "",
      error: "Gói miễn phí không cần tạo đơn thanh toán.",
    };
  }

  const cleanPromo = input.promoCode?.trim().toUpperCase() || undefined;
  let appliedPromoCode: string | undefined;
  let finalAmount = Math.round(plan.price);

  if (cleanPromo) {
    const promo = storeSnapshot.promoCodes.find(
      (p) => p.code.toUpperCase() === cleanPromo && p.active && p.uses < p.maxUses,
    );
    if (!promo) {
      return {
        ok: false,
        orderId: "",
        error: "Mã khuyến mãi không hợp lệ hoặc đã hết lượt sử dụng.",
      };
    }
    appliedPromoCode = promo.code;
    finalAmount = Math.max(0, Math.round(plan.price * (1 - promo.discountPercent / 100)));
  }

  let targetListing: { id: string; title: string } | undefined;
  const cleanListingId = plan.appliesToListing ? input.listingId?.trim() || undefined : undefined;
  if (cleanListingId) {
    const customTarget = storeSnapshot.customListings.find((l) => l.id === cleanListingId);
    const seededTarget =
      !customTarget && isDemoSeedEnabled()
        ? LISTINGS.find((l) => l.id === cleanListingId)
        : undefined;

    if (!customTarget && !seededTarget) {
      return {
        ok: false,
        orderId: "",
        error: "Không tìm thấy tin đăng cần nâng cấp VIP.",
      };
    }

    const ownerId = customTarget
      ? (customTarget.ownerId ?? customTarget.agent.id)
      : seededTarget!.agent.id;
    if (user.role !== "admin" && ownerId !== user.id) {
      return {
        ok: false,
        orderId: "",
        error: "Bạn không có quyền nâng cấp VIP cho tin đăng của người khác.",
      };
    }

    const ov = storeSnapshot.listingOverrides[cleanListingId];
    const effectiveStatus = customTarget
      ? resolveEffectiveStatus({
          moderationStatus: customTarget.moderationStatus,
          sold: Boolean(customTarget.sold || ov?.sold),
          hidden: Boolean(ov?.hidden),
          archived: Boolean(customTarget.archived),
          expiresAt: customTarget.expiresAt,
        })
      : resolveEffectiveStatus({
          moderationStatus: ov?.hidden && !ov?.sold ? "draft" : "active",
          sold: Boolean(ov?.sold),
          hidden: Boolean(ov?.hidden),
          expiresAt: ov?.expiresAt,
        });

    if (effectiveStatus !== "active") {
      return {
        ok: false,
        orderId: "",
        error: "Chỉ có thể nâng cấp VIP cho tin đăng đã được duyệt và đang hiển thị công khai.",
      };
    }

    targetListing = customTarget ?? seededTarget;
  }

  const orderId = `ORD-${Date.now().toString().slice(-6)}-${randomBytes(2).toString("hex").toUpperCase()}`;
  const planDisplayName = `${plan.name} (${plan.period})`;

  let checkoutUrl: string;
  if (input.provider === "vietqr") {
    checkoutUrl = `/thanh-toan/ket-qua?orderId=${encodeURIComponent(orderId)}&status=pending&provider=vietqr`;
  } else if (input.provider === "vnpay" && gatewayStatus.vnpay.configured) {
    let ipAddr = "127.0.0.1";
    try {
      const detectedIp = extractClientIp(await headers(), "127.0.0.1");
      if (detectedIp && detectedIp !== "direct-local") {
        ipAddr = detectedIp;
      }
    } catch {
      ipAddr = "127.0.0.1";
    }
    checkoutUrl = buildVnPayCheckoutUrl({
      orderId,
      amountVnd: finalAmount,
      orderInfo: `Thanh toan ${plan.name} ${orderId}`,
      ipAddr,
    });
  } else if (input.provider === "momo" && gatewayStatus.momo.configured) {
    const momoRes = await createMoMoCheckoutUrl({
      orderId,
      amountVnd: finalAmount,
      orderInfo: `Thanh toan ${plan.name} ${orderId}`,
    });
    if (!momoRes.ok || !momoRes.payUrl) {
      return {
        ok: false,
        orderId: "",
        error: momoRes.error ?? "Không thể khởi tạo phiên thanh toán MoMo. Vui lòng thử lại hoặc chọn VietQR.",
      };
    }
    checkoutUrl = momoRes.payUrl;
  } else {
    checkoutUrl = `/thanh-toan/sandbox/${encodeURIComponent(orderId)}`;
  }

  const order: OrderRecord = {
    id: orderId,
    planId: plan.id,
    planName: planDisplayName,
    buyerId: user.id,
    buyerName: user.name,
    listingId: targetListing?.id,
    listingTitle: targetListing?.title,
    provider: input.provider,
    amount: finalAmount,
    status: "pending",
    promoCode: appliedPromoCode,
    createdAt: new Date().toISOString(),
  };

  mutateStore((store) => {
    store.orders = [order, ...store.orders];
  });

  updateTag("crm");
  updateTag("admin");
  updateTag("account");

  return {
    ok: true,
    orderId,
    status: "pending",
    amount: finalAmount,
    checkoutUrl,
    providerMode,
  };
}

export async function reportListingAction(input: {
  listingId: string;
  listingSlug: string;
  listingTitle: string;
  reason: string;
  detail?: string;
}): Promise<{ ok: boolean; reportId: string; error?: string }> {
  const rl = await checkActionRateLimit("report-listing", 10);
  if (!rl.allowed) {
    return {
      ok: false,
      reportId: "",
      error: "Bạn gửi báo cáo quá nhanh. Vui lòng thử lại sau ít phút.",
    };
  }

  const reason = input.reason.trim();
  if (!reason || !input.listingId) return { ok: false, reportId: "" };

  const report: ListingReportRecord = {
    id: `rpt-${Date.now().toString().slice(-6)}`,
    listingId: input.listingId,
    listingSlug: input.listingSlug,
    listingTitle: input.listingTitle,
    reason,
    detail: input.detail?.trim() || undefined,
    status: "open",
    createdAt: new Date().toISOString(),
  };

  const store = readStore();
  store.reports = [report, ...store.reports];

  const reviewers = store.users.filter((u) => u.role === "moderator" || u.role === "admin");
  const reviewerIds = reviewers.length > 0 ? reviewers.map((u) => u.id) : ["usr-mod", "usr-admin"];
  for (const reviewerId of reviewerIds) {
    pushNotification(store, {
      userId: reviewerId,
      kind: "moderation",
      title: `Báo cáo vi phạm mới (${report.id})`,
      body: `Tin "${report.listingTitle}" bị phản ánh: ${report.reason}`,
      href: "/admin/bao-cao",
    });
  }

  writeStore(store);
  updateTag("crm");
  updateTag("admin");
  updateTag("notifications");
  return { ok: true, reportId: report.id };
}

export async function resolveReportAction(
  reportId: string,
  actionTaken?: ReportActionTaken,
  resolutionNote?: string,
): Promise<void> {
  const actor = await assertRole(["moderator", "admin"]);
  const store = readStore();
  const target = store.reports.find((r) => r.id === reportId);
  if (!target) return;

  const resolvedAction: ReportActionTaken = actionTaken ?? "dismissed";
  const cleanNote = resolutionNote?.trim() || undefined;

  store.reports = store.reports.map((r) =>
    r.id === reportId
      ? {
          ...r,
          status: "resolved",
          actionTaken: resolvedAction,
          resolutionNote: cleanNote,
        }
      : r,
  );

  if (resolvedAction === "removed") {
    const custom = store.customListings.find((l) => l.id === target.listingId);
    if (custom) {
      store.customListings = store.customListings.map((l) =>
        l.id === target.listingId
          ? {
              ...l,
              moderationStatus: "rejected",
              archived: true,
              rejectionReason: cleanNote ?? "Tin bị gỡ do báo cáo vi phạm từ người dùng",
            }
          : l,
      );
    } else {
      store.listingOverrides[target.listingId] = {
        ...store.listingOverrides[target.listingId],
        hidden: true,
      };
    }
  }

  appendAuditLog(store, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "report.resolve",
    targetType: "report",
    targetId: reportId,
    detail: `Xử lý báo cáo ${reportId} cho tin #${target.listingId} (${resolvedAction})${cleanNote ? `: ${cleanNote}` : ""}`,
  });

  writeStore(store);
  updateTag("crm");
  updateTag("listings");
  updateTag("admin");
}

export async function submitAgentReviewAction(input: {
  agentId: string;
  rating: number;
  comment: string;
}): Promise<{ ok: boolean; review?: AgentReviewRecord; error?: string }> {
  const user = await assertUser();
  const rl = await checkActionRateLimit("agent-review", 5);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Bạn gửi đánh giá quá nhanh. Vui lòng thử lại sau ít phút.",
    };
  }

  const agentId = String(input.agentId ?? "").trim();
  if (!agentId) {
    return { ok: false, error: "Thiếu thông tin môi giới cần đánh giá." };
  }

  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Điểm đánh giá phải là số nguyên từ 1 đến 5 sao." };
  }

  const cleanComment = String(input.comment ?? "").trim();
  if (cleanComment.length < 10) {
    return { ok: false, error: "Nhận xét cần có tối thiểu 10 ký tự để hữu ích cho người mua." };
  }
  if (cleanComment.length > 500) {
    return { ok: false, error: "Nhận xét không vượt quá 500 ký tự." };
  }

  const result = mutateStore<{ ok: boolean; review?: AgentReviewRecord; error?: string }>(
    (store) => {
      const knownAgent =
        (isDemoSeedEnabled() && Object.values(AGENTS).some((a) => a.id === agentId)) ||
        store.users.some((u) => u.id === agentId) ||
        store.customListings.some((l) => l.agent.id === agentId);

      if (!knownAgent) {
        return { ok: false, error: "Không tìm thấy hồ sơ môi giới cần đánh giá." };
      }

      const userPhoneDigits = user.phone.replace(/\D/g, "");
      const verifiedVisit =
        store.conversations.some((c) => c.agentId === agentId && c.buyerId === user.id) ||
        (userPhoneDigits.length >= 8 &&
          store.leads.some(
            (l) => l.agentId === agentId && l.phone.replace(/\D/g, "") === userPhoneDigits,
          ));

      const review: AgentReviewRecord = {
        id: `rev-${Date.now()}-${randomBytes(2).toString("hex")}`,
        agentId,
        authorId: user.id,
        authorName: user.name,
        rating: rating as 1 | 2 | 3 | 4 | 5,
        comment: cleanComment,
        verifiedVisit,
        status: "published",
        createdAt: new Date().toISOString(),
      };

      store.agentReviews = [review, ...(store.agentReviews ?? [])];

      pushNotification(store, {
        userId: agentId,
        kind: "system",
        title: `Bạn nhận được đánh giá ${review.rating}★ từ ${user.name}`,
        body:
          cleanComment.length > 140 ? `${cleanComment.slice(0, 137)}...` : cleanComment,
        href: `/moi-gioi/${encodeURIComponent(agentId)}`,
      });

      appendAuditLog(store, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: "agent_review.create",
        targetType: "agent_review",
        targetId: review.id,
        detail: `Gửi đánh giá ${review.rating}★ cho môi giới ${agentId}${verifiedVisit ? " (đã xác thực tương tác)" : ""}`,
      });

      return { ok: true, review };
    },
  );

  if (!result.ok) {
    return result;
  }

  updateTag("agents");
  updateTag("crm");
  updateTag("admin");
  updateTag("notifications");
  return result;
}
