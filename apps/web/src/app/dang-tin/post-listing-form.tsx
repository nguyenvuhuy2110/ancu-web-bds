"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe2,
  ImagePlus,
  LayoutGrid,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  BlueprintUploader,
  type BlueprintInferredMeta,
} from "@/components/listing/blueprint-uploader";
import { FloorPlanExplorer } from "@/components/listing/floor-plan";
import { LandLotPlan } from "@/components/listing/land-lot-plan";
import { createListingAction } from "@/lib/actions";
import { ARCHETYPE_PANORAMAS, IMAGES, VIDEO_TOURS } from "@/lib/data/images";
import { CITIES } from "@/lib/data/locations";
import { PROJECTS } from "@/lib/data/projects";
import { getProjectUnitSets, type PropertyImageSet } from "@/lib/data/property-sets";
import type { ArchitecturalBlueprint } from "@/lib/floor-plan";
import { formatPrice, LEGAL_LABEL, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { checkListingCompliance, suggestListingTitle } from "@/lib/listing-compliance";
import type { ModerationStatus } from "@/lib/store";
import type {
  Direction,
  LegalStatus,
  LinkedRoomPhoto,
  Project,
  PropertyType,
  TourHotspotLink,
  TourScene,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export const STUDIO_AMENITIES = [
  "Hồ bơi",
  "Gym",
  "Ban công",
  "Thang máy",
  "Gara ô tô",
  "Sân vườn",
  "View sông",
  "View biển",
  "Gần trường học",
  "Gần Metro",
  "Full nội thất",
  "Bảo vệ 24/7",
];

export const STUDIO_DIRECTIONS: Direction[] = [
  "Đông Nam",
  "Nam",
  "Đông",
  "Đông Bắc",
  "Bắc",
  "Tây Nam",
  "Tây",
  "Tây Bắc",
];

/** Tâm toạ độ thực tế (lat, lng) từng khu vực để khởi tạo định vị vệ tinh GIS chính xác */
export const DISTRICT_CENTERS: Record<string, [number, number]> = {
  "quan-1": [10.7756, 106.7019],
  "quan-3": [10.7844, 106.6844],
  "thu-duc": [10.7872, 106.7295],
  "quan-7": [10.7295, 106.7218],
  "binh-thanh": [10.7992, 106.7175],
  "phu-nhuan": [10.7998, 106.6805],
  "go-vap": [10.8386, 106.6652],
  "tay-ho": [21.0585, 105.8122],
  "cau-giay": [21.0338, 105.7945],
  "nam-tu-liem": [21.0152, 105.7688],
  "ba-dinh": [21.0341, 105.8195],
  "hoan-kiem": [21.0285, 105.8542],
  "son-tra": [16.0615, 108.2385],
  "ngu-hanh-son": [16.0125, 108.2512],
  "hai-chau": [16.0598, 108.2195],
};

export function resolveDistrictCenter(
  citySlug: string,
  districtSlug: string,
): { lat: number; lng: number } {
  const pair = DISTRICT_CENTERS[districtSlug];
  if (pair) {
    return { lat: pair[0], lng: pair[1] };
  }
  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  return { lat: city.center[1], lng: city.center[0] };
}

export interface RoomTagOption {
  tagId: string;
  label: string;
  floorPlanRoomIndex: number;
  yawDeg: number;
}

export function getRoomTagOptions(propertyType: PropertyType): RoomTagOption[] {
  if (propertyType === "van-phong") {
    return [
      { tagId: "facade", label: "Mặt dựng / Sảnh đón", floorPlanRoomIndex: 0, yawDeg: 180 },
      { tagId: "workspace", label: "Không gian Open-Space", floorPlanRoomIndex: 1, yawDeg: 90 },
      { tagId: "boardroom", label: "Phòng họp kính", floorPlanRoomIndex: 2, yawDeg: 0 },
      { tagId: "pantry", label: "Khu Pantry & Lounge", floorPlanRoomIndex: 3, yawDeg: -90 },
    ];
  }
  if (propertyType === "dat-nen") {
    return [
      { tagId: "frontage", label: "Mặt tiền thực địa thửa đất", floorPlanRoomIndex: 0, yawDeg: 180 },
      { tagId: "road", label: "Đường quy hoạch & Vỉa hè", floorPlanRoomIndex: 1, yawDeg: 90 },
      { tagId: "masterplan", label: "Trục hạ tầng & Cảnh quan", floorPlanRoomIndex: 2, yawDeg: 0 },
    ];
  }
  return [
    { tagId: "exterior", label: "Mặt tiền / Ban công", floorPlanRoomIndex: 2, yawDeg: 180 },
    { tagId: "foyer", label: "Sảnh đón", floorPlanRoomIndex: 0, yawDeg: 135 },
    { tagId: "living", label: "Phòng khách", floorPlanRoomIndex: 0, yawDeg: 90 },
    { tagId: "kitchen", label: "Bếp & Bàn ăn", floorPlanRoomIndex: 1, yawDeg: 45 },
    { tagId: "master", label: "Phòng ngủ Master", floorPlanRoomIndex: 3, yawDeg: 0 },
    { tagId: "bed2", label: "Phòng ngủ phụ", floorPlanRoomIndex: 4, yawDeg: -60 },
    { tagId: "bathroom", label: "Phòng tắm", floorPlanRoomIndex: 5, yawDeg: -120 },
  ];
}

export function defaultRoomTagForIndex(propertyType: PropertyType, idx: number): string {
  if (propertyType === "van-phong") {
    const order = ["facade", "workspace", "boardroom", "pantry"];
    return order[idx % order.length];
  }
  if (propertyType === "dat-nen") {
    const order = ["frontage", "road", "masterplan"];
    return order[idx % order.length];
  }
  const order = ["exterior", "living", "master", "kitchen", "bed2", "bathroom", "foyer"];
  return order[idx % order.length];
}

export function inferRoomTagFromExistingLabel(
  label: string | undefined,
  propertyType: PropertyType,
  fallbackIdx: number,
): string {
  const options = getRoomTagOptions(propertyType);
  if (!label) return defaultRoomTagForIndex(propertyType, fallbackIdx);
  const lower = label.toLowerCase();
  const exact = options.find((o) => o.label.toLowerCase() === lower || o.tagId === lower);
  if (exact) return exact.tagId;
  if (lower.includes("khách")) return "living";
  if (lower.includes("bếp") || lower.includes("ăn")) return "kitchen";
  if (lower.includes("master")) return "master";
  if (lower.includes("phụ") || lower.includes("ngủ 2")) return "bed2";
  if (lower.includes("tắm") || lower.includes("wc")) return "bathroom";
  if (lower.includes("sảnh")) return propertyType === "van-phong" ? "facade" : "foyer";
  if (lower.includes("họp") || lower.includes("board")) return "boardroom";
  if (lower.includes("open") || lower.includes("làm việc")) return "workspace";
  return defaultRoomTagForIndex(propertyType, fallbackIdx);
}

export function buildLinkedRoomsFromTaggedPhotos(
  items: Array<{ url: string; roomTag: string }>,
  propertyType: PropertyType,
): LinkedRoomPhoto[] {
  if (items.length === 0) return [];
  const options = getRoomTagOptions(propertyType);
  const preliminary = items.map((item, idx) => {
    const opt =
      options.find((o) => o.tagId === item.roomTag) ??
      options.find((o) => o.tagId === defaultRoomTagForIndex(propertyType, idx)) ??
      options[0];
    return {
      id: `${opt.tagId}-${idx + 1}`,
      label: opt.label,
      image: item.url,
      floorPlanRoomIndex: opt.floorPlanRoomIndex,
      yawDeg: opt.yawDeg,
      caption: `Không gian ${opt.label} thực tế đồng bộ trực tiếp với mặt bằng CAD 2D & Nội thất 3D.`,
    };
  });

  return preliminary.map((room) => ({
    ...room,
    connectedTo: preliminary
      .filter((other) => other.id !== room.id)
      .slice(0, 6)
      .map((other) => other.id),
  }));
}

export function getArchetypePanoramaSrc(propertyType: PropertyType): string {
  if (propertyType === "van-phong") return ARCHETYPE_PANORAMAS.office;
  if (propertyType === "nha-pho" || propertyType === "biet-thu") return ARCHETYPE_PANORAMAS.townhouse;
  return ARCHETYPE_PANORAMAS.nordic;
}

export function buildStudioTourScenes(opts: {
  propertyType: PropertyType;
  useSample360: boolean;
  customPanoScenes: Array<{ id: string; label: string; src: string }>;
  linkedRooms: LinkedRoomPhoto[];
  presetScenes?: TourScene[];
}): TourScene[] {
  if (opts.propertyType === "dat-nen") return [];

  const raw: Array<{ roomId: string; label: string; src: string; hint: string }> = [];

  for (const [idx, custom] of opts.customPanoScenes.entries()) {
    raw.push({
      roomId: `pano-custom-${idx + 1}`,
      label: custom.label.trim() || `Không gian 360° #${idx + 1}`,
      src: custom.src,
      hint: "Ảnh Panorama Equirectangular 360° (2:1) thực tế do người đăng tải lên",
    });
  }

  if (opts.presetScenes && opts.presetScenes.length > 0 && raw.length === 0 && !opts.useSample360) {
    return opts.presetScenes;
  }

  if (opts.useSample360) {
    const sampleSrc = getArchetypePanoramaSrc(opts.propertyType);
    const typeName = PROPERTY_TYPE_LABEL[opts.propertyType];
    raw.push({
      roomId: "archetype-360",
      label: `Toàn cảnh 360° Không gian ${typeName}`,
      src: sampleSrc,
      hint: `Không gian cầu 360° chuẩn kiến trúc ${typeName} kết nối đa chiều các phòng`,
    });
  }

  if (raw.length > 0 && opts.linkedRooms.length > 0) {
    for (const lr of opts.linkedRooms.slice(0, 3)) {
      if (!raw.some((s) => s.src === lr.image)) {
        raw.push({
          roomId: lr.id,
          label: lr.label,
          src: lr.image,
          hint: lr.caption ?? `Góc nhìn thực tế tại ${lr.label}`,
        });
      }
    }
  }

  if (raw.length === 0) return [];

  return raw.map((scene, idx) => {
    const hotspots: TourHotspotLink[] = [];
    if (raw.length > 1) {
      const nextIdx = (idx + 1) % raw.length;
      hotspots.push({
        targetIndex: nextIdx,
        label: `→ Đi tới: ${raw[nextIdx].label}`,
        yaw: 36,
        pitch: -8,
      });
    }
    if (raw.length > 2) {
      const prevIdx = (idx - 1 + raw.length) % raw.length;
      hotspots.push({
        targetIndex: prevIdx,
        label: `← Quay lại: ${raw[prevIdx].label}`,
        yaw: -135,
        pitch: -6,
      });
    }
    return {
      roomId: scene.roomId,
      label: scene.label,
      src: scene.src,
      hint: scene.hint,
      ...(hotspots.length > 0 ? { hotspots } : {}),
    };
  });
}

export function resolveProjectUnitSetsForPicker(project: Project | undefined): PropertyImageSet[] {
  if (!project) return [];
  const preset = getProjectUnitSets(project.slug);
  if (preset.length > 0) return preset;

  // Dự án mới tạo từ Admin Studio: tự động sinh 3 gói không gian mẫu từ tài nguyên dự án
  const imgs = project.images.length > 0 ? project.images : [project.coverImage, IMAGES.aptLiving, IMAGES.aptBedroom];
  const pPerM2 = project.priceFromPerM2 || 80_000_000;
  const videoUrl = project.videoUrl || VIDEO_TOURS.tourMetropole;
  const baseScenes = project.tourScenes ?? [];

  return [
    {
      id: `custom-${project.slug}-1br`,
      projectSlug: project.slug,
      unitCode: "1PN-TYPICAL",
      name: `Căn 1PN Điển hình · ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 56,
      priceFromLabel: `Từ ${formatPrice(56 * pPerM2)}`,
      designStyle: "Contemporary Luxury Timber & Glass",
      lightingMood: "Ánh sáng tự nhiên ban công thoáng rộng",
      materialSpecs: ["Sàn gỗ kỹ thuật chống ẩm", "Kính hộp Low-E 2 lớp"],
      images: imgs.slice(0, 3),
      videoUrl,
      tourScenes: baseScenes,
    },
    {
      id: `custom-${project.slug}-2br`,
      projectSlug: project.slug,
      unitCode: "2PN-CORNER",
      name: `Căn góc 2PN · ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 88,
      priceFromLabel: `Từ ${formatPrice(88 * pPerM2)}`,
      designStyle: "Modern Travertine & Herringbone Oak",
      lightingMood: "Đón gió tự nhiên 2 mặt thoáng",
      materialSpecs: ["Đá bếp thạch anh", "Sàn gỗ xương cá", "Thiết bị bếp âm tủ"],
      images: imgs.slice(0, 3),
      videoUrl,
      tourScenes: baseScenes,
    },
    {
      id: `custom-${project.slug}-3br`,
      projectSlug: project.slug,
      unitCode: "3PN-PANORAMA",
      name: `Căn 3PN Panorama · ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 3,
      bathrooms: 2,
      typicalAreaM2: 124,
      priceFromLabel: `Từ ${formatPrice(124 * pPerM2)}`,
      designStyle: "Bespoke Marble & Brushed Bronze",
      lightingMood: "Tầm nhìn Panorama toàn cảnh dự án",
      materialSpecs: ["Ban công kính dài", "Đảo bếp đá tự nhiên", "Phòng tắm Master bồn ngâm"],
      images: imgs.slice(0, 3),
      videoUrl,
      tourScenes: baseScenes,
    },
  ];
}

export function triggerDetachedFilePicker(
  accept: string,
  multiple: boolean,
  onFiles: (files: FileList) => void,
) {
  if (typeof document === "undefined") return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.onchange = () => {
    if (input.files && input.files.length > 0) {
      onFiles(input.files);
    }
  };
  input.click();
}

export function formatPriceVerdictMessage(message: string): string {
  return message
    .replace(/\)\s+\(([^()]+)\)/g, ") · $1")
    .replace(/\(([^()]*)\(([^()]*)\)\)/g, "· $1($2)");
}

export function defaultLotDimsForType(
  propertyType: PropertyType,
  areaM2: number,
): { widthM: number; depthM: number } {
  const safeArea = Math.max(30, areaM2 || (propertyType === "biet-thu" ? 240 : propertyType === "dat-nen" ? 100 : 85));
  if (propertyType === "biet-thu") {
    const w = 12;
    return { widthM: w, depthM: Math.round((safeArea / w) * 10) / 10 };
  }
  if (propertyType === "nha-pho" || propertyType === "dat-nen") {
    const w = safeArea >= 140 ? 6 : 5;
    return { widthM: w, depthM: Math.round((safeArea / w) * 10) / 10 };
  }
  if (propertyType === "van-phong") {
    const w = 12;
    return { widthM: w, depthM: Math.round((safeArea / w) * 10) / 10 };
  }
  const w = Math.max(7, Math.round(Math.sqrt(safeArea * 0.85) * 10) / 10);
  return { widthM: w, depthM: Math.round((safeArea / w) * 10) / 10 };
}

export function syncCustomBlueprintForOutput(
  blueprint: ArchitecturalBlueprint,
  wallHeightM?: number,
  blueprintImageUrl?: string,
): ArchitecturalBlueprint {
  const syncedHeight = wallHeightM ?? blueprint.wallHeightM ?? 3.0;
  const syncedLevels =
    blueprint.levels && blueprint.levels.length > 0
      ? blueprint.levels.map((lvl) => ({
          ...lvl,
          wallHeightM: syncedHeight,
        }))
      : undefined;
  const primary = syncedLevels?.[0];

  return {
    ...blueprint,
    wallHeightM: syncedHeight,
    ...(blueprintImageUrl ? { sourceImageUrl: blueprintImageUrl } : {}),
    ...(primary
      ? {
          widthM: primary.widthM,
          depthM: primary.depthM,
          rooms: primary.rooms,
          doors: primary.doors,
          windows: primary.windows,
          fixtures: primary.fixtures,
          customWalls: primary.customWalls,
          floorCount: syncedLevels!.length,
          totalFloors: Math.max(blueprint.totalFloors ?? 1, syncedLevels!.length),
          levels: syncedLevels,
        }
      : {}),
    isCustomUploaded: true,
  };
}

export interface StudioLivePreviewProps {
  propertyType: PropertyType;
  areaInput: string;
  bedrooms: number;
  bathrooms: number;
  floors?: number;
  direction?: Direction;
  legal: LegalStatus;
  title: string;
  streetAddress: string;
  districtName: string;
  cityName: string;
  priceVnd: number;
  hasPriceInput: boolean;
  roomImages: string[];
  linkedRooms: LinkedRoomPhoto[];
  tourSceneCount: number;
  hasVideo: boolean;
  lat: string;
  lng: string;
  bearingDeg: number;
  lotWidthM: string;
  lotDepthM: string;
  projectName?: string;
  customBlueprint?: ArchitecturalBlueprint | null;
  blueprintImageUrl?: string;
  wallHeightM?: number;
  blueprintFocusSeq?: number;
}

export function StudioLivePreviewPanel({
  propertyType,
  areaInput,
  bedrooms,
  bathrooms,
  floors,
  direction,
  legal,
  title,
  streetAddress,
  districtName,
  cityName,
  priceVnd,
  hasPriceInput,
  roomImages,
  linkedRooms,
  tourSceneCount,
  hasVideo,
  lat,
  lng,
  bearingDeg,
  lotWidthM,
  lotDepthM,
  projectName,
  customBlueprint,
  blueprintImageUrl,
  wallHeightM,
  blueprintFocusSeq = 0,
}: StudioLivePreviewProps) {
  const isLand = propertyType === "dat-nen";
  const previewCardRef = useRef<HTMLDivElement>(null);

  const effectiveCustomBlueprint = useMemo<ArchitecturalBlueprint | undefined>(() => {
    if (isLand || !customBlueprint) return undefined;
    return syncCustomBlueprintForOutput(customBlueprint, wallHeightM, blueprintImageUrl);
  }, [isLand, customBlueprint, wallHeightM, blueprintImageUrl]);

  useEffect(() => {
    if (blueprintFocusSeq <= 0 || !effectiveCustomBlueprint) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = previewCardRef.current;
      if (!container) return;
      const tab3D = container.querySelector<HTMLButtonElement>("#floorplan-tab-3d");
      if (tab3D && tab3D.getAttribute("aria-selected") !== "true") {
        tab3D.click();
      }
      if (window.innerWidth < 1024) {
        container.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [blueprintFocusSeq, effectiveCustomBlueprint]);

  const fallbackArea =
    propertyType === "biet-thu"
      ? 240
      : propertyType === "nha-pho"
        ? 95
        : propertyType === "dat-nen"
          ? 100
          : propertyType === "van-phong"
            ? 120
            : 82;
  const previewArea = Math.max(20, Number(areaInput) || fallbackArea);
  const fallbackLot = defaultLotDimsForType(propertyType, previewArea);
  const displayLotW = Number(lotWidthM) > 0 ? Number(lotWidthM) : fallbackLot.widthM;
  const displayLotD = Number(lotDepthM) > 0 ? Number(lotDepthM) : fallbackLot.depthM;
  const activeWallHeightM = effectiveCustomBlueprint?.wallHeightM ?? wallHeightM ?? 3.0;
  const activeFloorCount = effectiveCustomBlueprint
    ? Math.max(
        1,
        effectiveCustomBlueprint.levels?.length ?? effectiveCustomBlueprint.floorCount ?? 1,
      )
    : 1;
  const activeDetectedRooms = effectiveCustomBlueprint
    ? effectiveCustomBlueprint.levels && effectiveCustomBlueprint.levels.length > 0
      ? effectiveCustomBlueprint.levels.reduce((sum, lvl) => sum + lvl.rooms.length, 0)
      : effectiveCustomBlueprint.rooms.length
    : 0;
  const activeWallSegments = effectiveCustomBlueprint
    ? effectiveCustomBlueprint.levels && effectiveCustomBlueprint.levels.length > 0
      ? effectiveCustomBlueprint.levels.reduce((sum, lvl) => sum + (lvl.customWalls?.length ?? 0), 0)
      : effectiveCustomBlueprint.customWalls?.length ?? 0
    : 0;

  const fullAddress = [streetAddress || "Đường trung tâm", districtName, cityName]
    .filter(Boolean)
    .join(", ");

  return (
    <aside
      id="studio-live-preview-panel"
      aria-label="Studio Xem trước Mặt bằng 2D, Nội thất 3D & Lô đất Vệ tinh"
      className="min-w-0 space-y-4 lg:sticky lg:top-20"
    >
      {/* Khung chính: Studio Preview Header + CAD 2D / WebGL 3D / LandLotPlan */}
      <div
        ref={previewCardRef}
        className={cn(
          "rounded-[var(--radius-card)] border bg-surface p-4 shadow-card transition sm:p-5",
          effectiveCustomBlueprint
            ? "border-brand/55 ring-1 ring-brand/25"
            : "border-border",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-strong">
              Xem trước trực tiếp 2D/3D · Đồng bộ tức thì
            </p>
            {isLand ? (
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                Bản vẽ Trích lục Địa chính CAD 1/500 trực tiếp
              </p>
            ) : effectiveCustomBlueprint ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <Box className="size-3.5 shrink-0" aria-hidden />
                  Mô hình 3D từ bản vẽ của bạn
                </span>
                <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">
                  {activeFloorCount} tầng · {activeDetectedRooms} phòng
                  {activeWallSegments > 0 ? ` · ${activeWallSegments} tường` : ""} · Trần{" "}
                  {activeWallHeightM.toFixed(1)}m
                </span>
              </div>
            ) : (
              <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand-soft/50 px-2.5 py-0.5 text-xs font-semibold text-brand-strong">
                <LayoutGrid className="size-3.5 shrink-0 text-brand" aria-hidden />
                Xem trước trực tiếp Mặt bằng CAD 2D &amp; Nội thất 3D
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand-soft/60 px-2.5 py-1 text-[11px] font-semibold text-brand-strong">
            <span className="size-1.5 animate-pulse rounded-full bg-brand" />
            {previewArea} m²{!areaInput ? " (mẫu)" : ""}
          </span>
        </div>

        <div className="mt-3.5">
          {isLand ? (
            <LandLotPlan
              area={previewArea}
              address={fullAddress}
              direction={direction}
              priceLabel={hasPriceInput && priceVnd > 0 ? formatPrice(priceVnd) : undefined}
              legalLabel={LEGAL_LABEL[legal]}
              title={title || undefined}
            />
          ) : (
            <FloorPlanExplorer
              area={previewArea}
              bedrooms={bedrooms}
              bathrooms={bathrooms}
              propertyType={propertyType}
              floors={
                effectiveCustomBlueprint
                  ? Math.max(activeFloorCount, floors ?? 1)
                  : floors
              }
              direction={direction}
              title={title || projectName || "Bản xem trước kiến trúc"}
              roomImages={roomImages.length > 0 ? roomImages : undefined}
              linkedRooms={linkedRooms.length > 0 ? linkedRooms : undefined}
              has3dTour={tourSceneCount > 0}
              customBlueprint={effectiveCustomBlueprint}
            />
          )}
        </div>
      </div>

      {/* Khung phụ: Định hướng Lô đất Vệ tinh GIS & Huy hiệu tính năng tự động kích hoạt */}
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card sm:p-5">
        <div className="flex items-center gap-3">
          {/* Sơ đồ xoay trục đường & lô đất GIS mini */}
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-brand/30 bg-[#0E131B] text-white">
            <svg viewBox="0 0 64 64" className="size-14" aria-hidden="true">
              <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(212,176,106,0.25)" strokeDasharray="3 3" />
              <g transform={`rotate(${bearingDeg} 32 32)`}>
                <line x1="6" y1="48" x2="58" y2="48" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
                <line x1="8" y1="48" x2="56" y2="48" stroke="#E2E8F0" strokeWidth="0.8" strokeDasharray="3 3" />
                <rect
                  x="20"
                  y="16"
                  width="24"
                  height="28"
                  rx="2.5"
                  fill="rgba(198,154,75,0.28)"
                  stroke="#E6C783"
                  strokeWidth="1.6"
                />
                <line x1="20" y1="44" x2="44" y2="44" stroke="#F59E0B" strokeWidth="2.4" />
              </g>
              <text x="32" y="9" textAnchor="middle" fill="#94A3B8" className="text-[7px] font-bold">
                N
              </text>
            </svg>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">
              Khớp thửa đất Sa bàn Vệ tinh 3D · {displayLotW}m × {displayLotD}m
            </p>
            <p className="mt-0.5 truncate text-xs text-muted">
              Toạ độ ({Number(lat || 0).toFixed(4)}, {Number(lng || 0).toFixed(4)}) · Xoay trục đường{" "}
              <strong className="text-foreground">{bearingDeg}°</strong>
              {direction ? ` · Hướng ${direction}` : ""}
            </p>
            {projectName && (
              <p className="mt-0.5 truncate text-[11px] font-semibold text-brand-strong">
                Liên kết dự án: {projectName}
              </p>
            )}
          </div>
        </div>

        {/* Huy hiệu tổng kết các mô-đun kiến trúc sẽ xuất hiện trên trang chi tiết tin đăng */}
        <div className="mt-3.5 border-t border-border pt-3">
          <p className="text-[11px] font-semibold text-muted">
            Tự động kích hoạt trên trang chi tiết tin đăng của bạn:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/55 px-2.5 py-1 text-brand-strong">
              <Check className="size-3" />
              {isLand ? "Trích lục CAD 1/500" : "Mặt bằng CAD 2D"}
            </span>
            {!isLand && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/55 px-2.5 py-1 text-brand-strong">
                <Check className="size-3" /> Nội thất 3D WebGL
              </span>
            )}
            {effectiveCustomBlueprint && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/35 bg-emerald-500/12 px-2.5 py-1 text-emerald-800 dark:text-emerald-300">
                <Check className="size-3" /> Mô hình 3D từ bản vẽ của bạn
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/55 px-2.5 py-1 text-brand-strong">
              <Check className="size-3" /> Sa bàn Vệ tinh 3D
            </span>
            {!isLand && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1",
                  tourSceneCount > 0
                    ? "border-brand/35 bg-brand-soft/55 text-brand-strong"
                    : "border-border bg-surface-2 text-muted",
                )}
              >
                {tourSceneCount > 0 ? <Check className="size-3" /> : null}
                Tour 360° ({tourSceneCount} cảnh)
              </span>
            )}
            {linkedRooms.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/55 px-2.5 py-1 text-brand-strong">
                <Check className="size-3" /> {linkedRooms.length} phòng gắn ảnh
              </span>
            )}
            {hasVideo && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/55 px-2.5 py-1 text-brand-strong">
                <Check className="size-3" /> Video Tour
              </span>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ─────────────────────────── PostListingForm ─────────────────────────── */

const field =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";
const selectField = cn(field, "truncate pr-8");

interface UploadedPhoto {
  id: string;
  name: string;
  url: string;
  pHash: string;
  isDuplicate: boolean;
  duplicateOfListingId?: string;
  roomTag: string;
}

interface CustomPanoItem {
  id: string;
  label: string;
  src: string;
}

interface UploadApiResponse {
  files?: Array<{
    url: string;
    pHash: string;
    width: number;
    height: number;
    duplicateOfListingId?: string;
  }>;
  error?: string;
}

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function useStudioHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function HydratedControl({
  hydrated,
  display,
  placeholder,
  className,
  wrapperClassName = "w-full",
  multiline = false,
  children,
}: {
  hydrated: boolean;
  display?: string;
  placeholder?: string;
  className: string;
  wrapperClassName?: string;
  multiline?: boolean;
  children: React.ReactNode;
}) {
  const text = display || placeholder || "";
  const isPlaceholder = !display && Boolean(placeholder);
  return (
    <span suppressHydrationWarning className={cn("relative block", wrapperClassName)}>
      {hydrated ? (
        children
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            className,
            multiline ? "block overflow-hidden whitespace-pre-wrap" : "flex items-center truncate",
            isPlaceholder ? "text-muted/70" : "text-foreground",
          )}
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function PostListingForm({ projects = PROJECTS }: { projects?: Project[] }) {
  const hydrated = useStudioHydrated();
  const initialCenter = resolveDistrictCenter(CITIES[0].slug, CITIES[0].districts[0].slug);

  const [transaction, setTransaction] = useState<"ban" | "thue">("ban");
  const [type, setType] = useState<PropertyType>("can-ho");
  const [projectSlug, setProjectSlug] = useState("");
  const [appliedUnitSetId, setAppliedUnitSetId] = useState<string | null>(null);

  const [city, setCity] = useState(CITIES[0].slug);
  const [district, setDistrict] = useState(CITIES[0].districts[0].slug);
  const [ward, setWard] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("");
  const [price, setPrice] = useState("");

  // Công năng Kiến trúc & Pháp lý
  const [bedrooms, setBedrooms] = useState("2");
  const [bathrooms, setBathrooms] = useState("2");
  const [floors, setFloors] = useState("3");
  const [direction, setDirection] = useState<Direction | "">("Đông Nam");
  const [legal, setLegal] = useState<LegalStatus>("so-hong");
  const [furnished, setFurnished] = useState(true);

  // Bản vẽ Mặt bằng 2D tùy chỉnh → Tự động dựng Mô hình 3D
  const [blueprintImageUrl, setBlueprintImageUrl] = useState("");
  const [customBlueprint, setCustomBlueprint] = useState<ArchitecturalBlueprint | null>(null);
  const [wallHeightM, setWallHeightM] = useState<number>(3.0);
  const [blueprintInferredMeta, setBlueprintInferredMeta] =
    useState<BlueprintInferredMeta | null>(null);
  const [blueprintFocusSeq, setBlueprintFocusSeq] = useState(0);

  // Định vị Vệ tinh GIS & Kích thước lô đất 3D
  const [lat, setLat] = useState(String(initialCenter.lat));
  const [lng, setLng] = useState(String(initialCenter.lng));
  const [bearingDeg, setBearingDeg] = useState(0);
  const [lotWidthM, setLotWidthM] = useState("8.5");
  const [lotDepthM, setLotDepthM] = useState("11.2");

  // Bộ ảnh gắn phòng, Tour 360° & Video Tour
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [tourPanelOpen, setTourPanelOpen] = useState(false);
  const [useSample360, setUseSample360] = useState(false);
  const [customPanoScenes, setCustomPanoScenes] = useState<CustomPanoItem[]>([]);
  const [presetTourScenes, setPresetTourScenes] = useState<TourScene[]>([]);
  const [uploadingPano, setUploadingPano] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");

  // Tiện ích & Mô tả AI
  const [amenities, setAmenities] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [generating, setGenerating] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    id: string;
    slug: string;
    moderationStatus?: ModerationStatus;
  } | null>(null);
  const [submitting, startTransition] = useTransition();

  const cityInfo = CITIES.find((c) => c.slug === city) ?? CITIES[0];
  const districtName = cityInfo.districts.find((d) => d.slug === district)?.name ?? "";
  const selectedProject = useMemo(
    () => projects.find((p) => p.slug === projectSlug),
    [projects, projectSlug],
  );
  const availableUnitSets = useMemo(
    () => resolveProjectUnitSetsForPicker(selectedProject),
    [selectedProject],
  );

  const isLand = type === "dat-nen";
  const showFloors = type === "nha-pho" || type === "biet-thu" || type === "van-phong";
  const priceVnd = (Number(price) || 0) * (transaction === "ban" ? 1_000_000_000 : 1_000_000);

  const roomTagOptions = useMemo(() => getRoomTagOptions(type), [type]);

  const linkedRooms = useMemo(
    () =>
      buildLinkedRoomsFromTaggedPhotos(
        photos.map((p) => ({ url: p.url, roomTag: p.roomTag })),
        type,
      ),
    [photos, type],
  );

  const effectiveTourScenes = useMemo(
    () =>
      buildStudioTourScenes({
        propertyType: type,
        useSample360,
        customPanoScenes,
        linkedRooms,
        presetScenes: presetTourScenes,
      }),
    [type, useSample360, customPanoScenes, linkedRooms, presetTourScenes],
  );

  const compliance = useMemo(
    () =>
      checkListingCompliance({
        title,
        description,
        priceVnd,
        area: Number(area) || 0,
        transaction,
        propertyType: type,
        citySlug: city,
        districtSlug: district,
        photoCount: photos.filter((p) => !p.isDuplicate).length,
      }),
    [title, description, priceVnd, area, transaction, type, city, district, photos],
  );

  const hasCustomBlueprint = !isLand && Boolean(customBlueprint);
  const effectiveAiScore = Math.min(100, compliance.score + (hasCustomBlueprint ? 10 : 0));
  const customBlueprintJson = useMemo(() => {
    if (isLand || !customBlueprint) return "";
    return JSON.stringify(
      syncCustomBlueprintForOutput(customBlueprint, wallHeightM, blueprintImageUrl),
    );
  }, [isLand, customBlueprint, wallHeightM, blueprintImageUrl]);

  function handleBlueprintAnalyzed(result: {
    blueprintImageUrl: string;
    blueprint: ArchitecturalBlueprint;
    inferredMeta: BlueprintInferredMeta;
  }) {
    setBlueprintImageUrl(result.blueprintImageUrl);
    setCustomBlueprint(result.blueprint);
    setBlueprintInferredMeta(result.inferredMeta);
    if (
      typeof result.blueprint.wallHeightM === "number" &&
      Number.isFinite(result.blueprint.wallHeightM)
    ) {
      setWallHeightM(result.blueprint.wallHeightM);
    }
    const detectedFloors =
      result.inferredMeta.floors ??
      result.blueprint.levels?.length ??
      result.blueprint.floorCount ??
      1;
    if (detectedFloors >= 2) {
      setFloors(String(Math.min(45, Math.max(1, Math.round(detectedFloors)))));
    }
    setBlueprintFocusSeq((seq) => seq + 1);
  }

  function handleApplyBlueprintMeta(meta: BlueprintInferredMeta) {
    if (meta.area > 0) {
      setArea(String(Math.round(meta.area * 10) / 10));
    }
    if (!isLand) {
      if (type !== "van-phong" && meta.bedrooms >= 0) {
        setBedrooms(String(Math.min(6, Math.max(0, Math.round(meta.bedrooms)))));
      }
      if (meta.bathrooms > 0) {
        setBathrooms(String(Math.min(6, Math.max(1, Math.round(meta.bathrooms)))));
      }
      const inferredFloors =
        meta.floors ?? customBlueprint?.levels?.length ?? customBlueprint?.floorCount;
      if (
        typeof inferredFloors === "number" &&
        Number.isFinite(inferredFloors) &&
        inferredFloors >= 1
      ) {
        setFloors(String(Math.min(45, Math.max(1, Math.round(inferredFloors)))));
      }
    }
    if (meta.lotWidthM > 0) {
      setLotWidthM(String(Math.round(meta.lotWidthM * 10) / 10));
    }
    if (meta.lotDepthM > 0) {
      setLotDepthM(String(Math.round(meta.lotDepthM * 10) / 10));
    }
  }

  function handleClearBlueprint() {
    setBlueprintImageUrl("");
    setCustomBlueprint(null);
    setBlueprintInferredMeta(null);
    setWallHeightM(3.0);
  }

  function handleJumpTo3DPreview() {
    setBlueprintFocusSeq((seq) => seq + 1);
    document
      .getElementById("studio-live-preview-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSelectType(nextType: PropertyType) {
    setType(nextType);
    if (nextType === "dat-nen") {
      setBedrooms("0");
      setBathrooms("0");
      const baseArea = Number(area) || 100;
      const w = baseArea >= 140 ? 6 : 5;
      setLotWidthM(String(w));
      setLotDepthM(String(Math.round((baseArea / w) * 10) / 10));
    } else if (nextType === "van-phong") {
      setBedrooms("0");
      setBathrooms("2");
      setFloors("1");
      const dims = defaultLotDimsForType(nextType, Number(area) || 120);
      setLotWidthM(String(dims.widthM));
      setLotDepthM(String(dims.depthM));
    } else {
      if (bedrooms === "0") setBedrooms("2");
      if (bathrooms === "0") setBathrooms("2");
      if (nextType === "nha-pho") setFloors("4");
      else if (nextType === "biet-thu") setFloors("3");
      const dims = defaultLotDimsForType(nextType, Number(area) || 90);
      setLotWidthM(String(dims.widthM));
      setLotDepthM(String(dims.depthM));
    }
    setPhotos((prev) =>
      prev.map((p, idx) => ({
        ...p,
        roomTag: defaultRoomTagForIndex(nextType, idx),
      })),
    );
  }

  function handleSelectProject(nextSlug: string) {
    setProjectSlug(nextSlug);
    setAppliedUnitSetId(null);
    setPresetTourScenes([]);
    if (!nextSlug) return;
    const proj = projects.find((p) => p.slug === nextSlug);
    if (!proj) return;

    const targetCity = CITIES.find((c) => c.slug === proj.citySlug) ?? CITIES[0];
    const targetDist =
      targetCity.districts.find((d) => d.slug === proj.districtSlug) ?? targetCity.districts[0];
    setCity(targetCity.slug);
    setDistrict(targetDist.slug);
    setWard(proj.ward);
    if (!streetAddress.trim()) {
      setStreetAddress([proj.address, proj.ward].filter(Boolean).join(", "));
    }
    setLat(String(proj.lat));
    setLng(String(proj.lng));
    if (proj.bearingDeg !== undefined) {
      setBearingDeg(proj.bearingDeg);
    }
  }

  function applyUnitSetTemplate(unitSet: PropertyImageSet) {
    setAppliedUnitSetId(unitSet.id);
    setType(unitSet.propertyType);
    setBedrooms(String(unitSet.bedrooms));
    setBathrooms(String(Math.max(unitSet.propertyType === "dat-nen" ? 0 : 1, unitSet.bathrooms)));
    setArea(String(unitSet.typicalAreaM2));
    const dims = defaultLotDimsForType(unitSet.propertyType, unitSet.typicalAreaM2);
    setLotWidthM(String(dims.widthM));
    setLotDepthM(String(dims.depthM));
    setFurnished(unitSet.propertyType !== "dat-nen");

    setPhotos(
      unitSet.images.slice(0, 6).map((imgUrl, idx) => ({
        id: `preset-${unitSet.id}-${idx}`,
        name: `${unitSet.unitCode} · Không gian ${idx + 1}`,
        url: imgUrl,
        pHash: "",
        isDuplicate: false,
        roomTag: defaultRoomTagForIndex(unitSet.propertyType, idx),
      })),
    );
    if (unitSet.tourScenes.length > 0) {
      setPresetTourScenes(unitSet.tourScenes);
    }
    if (unitSet.videoUrl) {
      setVideoUrl(unitSet.videoUrl);
    }
    if (!title.trim()) {
      setTitle(
        `${transaction === "ban" ? "Bán" : "Cho thuê"} ${unitSet.name} (${unitSet.typicalAreaM2}m²)`,
      );
    }
  }

  function handleResetCoordinatesToArea() {
    if (selectedProject) {
      setLat(String(selectedProject.lat));
      setLng(String(selectedProject.lng));
      if (selectedProject.bearingDeg !== undefined) {
        setBearingDeg(selectedProject.bearingDeg);
      }
      return;
    }
    const center = resolveDistrictCenter(city, district);
    setLat(String(center.lat));
    setLng(String(center.lng));
  }

  function handleAreaChange(val: string) {
    setArea(val);
    const num = Number(val);
    if (num > 0) {
      const w = Number(lotWidthM);
      if (isLand && w > 0) {
        setLotDepthM(String(Math.round((num / w) * 100) / 100));
      } else if (!lotWidthM || !lotDepthM) {
        const dims = defaultLotDimsForType(type, num);
        setLotWidthM(String(dims.widthM));
        setLotDepthM(String(dims.depthM));
      }
    }
  }

  function handleLotWidthChange(val: string) {
    setLotWidthM(val);
    const w = Number(val);
    const d = Number(lotDepthM);
    if (isLand && w > 0 && d > 0) {
      setArea(String(Math.round(w * d * 10) / 10));
    }
  }

  function handleLotDepthChange(val: string) {
    setLotDepthM(val);
    const w = Number(lotWidthM);
    const d = Number(val);
    if (isLand && w > 0 && d > 0) {
      setArea(String(Math.round(w * d * 10) / 10));
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setUploadError(null);
    const remainingSlots = Math.max(0, 24 - photos.length);
    const selected = Array.from(fileList).slice(0, Math.min(8, remainingSlots));
    if (selected.length === 0) {
      setUploadError("Đã đạt giới hạn tối đa 24 ảnh cho một tin đăng.");
      return;
    }

    const uploadFd = new FormData();
    for (const file of selected) {
      uploadFd.append("files", file);
    }

    setUploading(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadFd,
      });
      const payload = (await res.json()) as UploadApiResponse;
      if (!res.ok || !payload.files) {
        setUploadError(payload.error ?? "Không thể tải ảnh lên máy chủ. Vui lòng thử lại.");
        return;
      }

      setPhotos((prev) => {
        const existingHashes = new Set(prev.map((p) => p.pHash).filter(Boolean));
        const nextItems: UploadedPhoto[] = payload.files!.map((item, idx) => {
          const sameBatchOrPrev = Boolean(item.pHash) && existingHashes.has(item.pHash);
          if (item.pHash) existingHashes.add(item.pHash);
          return {
            id: `${item.url}-${idx}`,
            name: selected[idx]?.name ?? `Ảnh ${prev.length + idx + 1}`,
            url: item.url,
            pHash: item.pHash,
            isDuplicate: Boolean(item.duplicateOfListingId) || sameBatchOrPrev,
            duplicateOfListingId: item.duplicateOfListingId,
            roomTag: defaultRoomTagForIndex(type, prev.length + idx),
          };
        });
        return [...prev, ...nextItems].slice(0, 24);
      });
    } catch {
      setUploadError("Lỗi kết nối khi tải ảnh lên. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePanoramaFiles(fileList: FileList) {
    if (!fileList.length) return;
    setUploadError(null);
    const selected = Array.from(fileList).slice(0, 4);
    const uploadFd = new FormData();
    for (const file of selected) {
      uploadFd.append("files", file);
    }

    setUploadingPano(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadFd,
      });
      const payload = (await res.json()) as UploadApiResponse;
      if (!res.ok || !payload.files) {
        setUploadError(payload.error ?? "Không thể tải ảnh Panorama 360° lên máy chủ.");
        return;
      }
      setCustomPanoScenes((prev) => [
        ...prev,
        ...payload.files!.map((f, idx) => ({
          id: `${f.url}-${Date.now()}-${idx}`,
          label:
            selected[idx]?.name.replace(/\.[^.]+$/, "") ||
            `Không gian 360° #${prev.length + idx + 1}`,
          src: f.url,
        })),
      ]);
    } catch {
      setUploadError("Lỗi kết nối khi tải ảnh Panorama 360°.");
    } finally {
      setUploadingPano(false);
    }
  }

  function removePhoto(id: string) {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }

  function updatePhotoRoomTag(id: string, nextTag: string) {
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, roomTag: nextTag } : p)));
  }

  async function generate() {
    setGenerating(true);
    await new Promise((r) => setTimeout(r, 420));
    const typeLabel = PROPERTY_TYPE_LABEL[type].toLowerCase();
    const projectBit = selectedProject ? ` thuộc dự án ${selectedProject.name}` : "";
    const specParts = [
      !isLand && Number(bedrooms) > 0 ? `${bedrooms} phòng ngủ` : "",
      !isLand && Number(bathrooms) > 0 ? `${bathrooms} WC` : "",
      showFloors && Number(floors) > 0 ? `kết cấu ${floors} tầng` : "",
      isLand && Number(lotWidthM) > 0 && Number(lotDepthM) > 0
        ? `kích thước lô ${lotWidthM}m × ${lotDepthM}m vuông vức`
        : "",
      direction ? `hướng ${direction} đón gió tự nhiên` : "",
    ].filter(Boolean);

    const parts = [
      `${transaction === "ban" ? "Cần bán" : "Cho thuê"} ${typeLabel}${projectBit}${area ? ` diện tích ${area} m²` : ""}${specParts.length ? ` (${specParts.join(", ")})` : ""} tại khu vực ${districtName}, ${cityInfo.name}.`,
      amenities.length
        ? `Tiện ích & ưu điểm nổi bật: ${amenities.map((a) => a.toLowerCase()).join(", ")}.`
        : "Vị trí kết nối giao thông thuận tiện, khu dân cư văn minh, hạ tầng đồng bộ.",
      transaction === "ban"
        ? `Pháp lý ${LEGAL_LABEL[legal].toLowerCase()} minh bạch, sẵn sàng công chứng sang tên ngay.${!isLand ? (furnished ? " Bàn giao đầy đủ nội thất cao cấp đồng bộ mặt bằng 2D/3D." : " Bàn giao nội thất cơ bản dễ tuỳ biến theo gu gia chủ.") : ""}`
        : `Hợp đồng thuê linh hoạt, ${furnished ? "trang bị đầy đủ nội thất dọn vào ở ngay" : "không gian thoáng sạch sẵn sàng bàn giao"}, ưu tiên khách thuê dài hạn.`,
      price
        ? `Giá ${transaction === "ban" ? "bán" : "thuê"}: ${formatPrice(priceVnd)}${transaction === "thue" ? "/tháng" : ""}, thương lượng trực tiếp chính chủ.`
        : "",
      hasCustomBlueprint
        ? `Đã tích hợp sẵn mô hình nội thất 3D${(customBlueprint?.levels?.length ?? 1) > 1 ? ` ${customBlueprint!.levels!.length} tầng` : ""} dựng trực tiếp từ bản vẽ mặt bằng CAD thực tế.`
        : "",
      "Liên hệ ngay để trải nghiệm mặt bằng 3D và đặt lịch xem thực tế.",
    ];
    setDescription(parts.filter(Boolean).join(" "));
    if (!title.trim()) {
      setTitle(
        suggestListingTitle({
          transaction,
          propertyType: type,
          bedrooms: isLand ? 0 : Number(bedrooms),
          area: Number(area) || 0,
          districtName,
          amenities,
        }),
      );
    }
    setGenerating(false);
  }

  if (created) {
    const isAutoApproved = created.moderationStatus === "active";
    return (
      <div className="mt-10 flex flex-col items-center rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/50 px-6 py-16 text-center">
        <CheckCircle2 className="size-12 text-brand" />
        <h2 className="mt-4 text-xl font-semibold">
          {isAutoApproved
            ? `Tin #${created.id} đã được AI duyệt tự động & hiển thị công khai!`
            : `Đã lưu tin #${created.id} – Đang chờ kiểm duyệt`}
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted">
          {isAutoApproved
            ? "Tin đăng của bạn đạt ngưỡng điểm chất lượng AI và đã kích hoạt trọn bộ Mặt bằng CAD 2D, Nội thất 3D & Sa bàn Vệ tinh trên sàn AnCư."
            : "Tin của bạn đã được lưu vào hàng đợi kiểm duyệt kèm đầy đủ cấu hình Mặt bằng 2D/3D. Kiểm duyệt viên sẽ rà soát trước khi xuất bản."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/tai-khoan/tin-cua-toi"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            Quản lý Tin của tôi <ArrowRight className="size-4" />
          </Link>
          <Link
            href={`/bat-dong-san/${created.slug}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
          >
            {isAutoApproved ? "Xem tin công khai" : "Xem trước tin đăng"}
          </Link>
        </div>
      </div>
    );
  }

  const uploadedUrlsJson = JSON.stringify(photos.map((p) => p.url));
  const uploadedHashesJson = JSON.stringify(
    photos.filter((p) => p.pHash).map((p) => ({ url: p.url, pHash: p.pHash })),
  );
  const linkedRoomsJson = JSON.stringify(linkedRooms);
  const tourScenesJson = JSON.stringify(effectiveTourScenes);
  const derivedWard = streetAddress.includes(",")
    ? streetAddress.split(",")[1]?.trim() || ward
    : ward;

  const duplicatePhotos = photos.filter((p) => p.isDuplicate);
  const serverDupIds = Array.from(
    new Set(photos.map((p) => p.duplicateOfListingId).filter((x): x is string => Boolean(x))),
  );

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)] lg:items-start">
      {/* CỘT TRÁI: BIỂU MẪU KHỞI TẠO ĐẦY ĐỦ 2D / 3D / GIS */}
      <form
        className="min-w-0 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitError(null);
          const fd = new FormData(e.currentTarget);
          fd.set("transaction", transaction);
          fd.set("amenities", amenities.join(","));
          fd.set("uploadedUrls", uploadedUrlsJson);
          fd.set("uploadedHashes", uploadedHashesJson);
          fd.set("linkedRooms", linkedRoomsJson);
          fd.set("tourScenes", tourScenesJson);
          fd.set("has3dTour", !isLand && effectiveTourScenes.length > 0 ? "1" : "0");
          fd.set("blueprintImageUrl", isLand ? "" : blueprintImageUrl);
          fd.set("customBlueprint", customBlueprintJson);
          fd.set("wallHeightM", hasCustomBlueprint ? String(wallHeightM) : "");
          if (
            !isLand &&
            !showFloors &&
            hasCustomBlueprint &&
            (customBlueprint?.levels?.length ?? customBlueprint?.floorCount ?? 1) > 1
          ) {
            fd.set(
              "floors",
              String(
                Math.max(
                  1,
                  Number(floors) ||
                    customBlueprint?.levels?.length ||
                    customBlueprint?.floorCount ||
                    1,
                ),
              ),
            );
          }
          startTransition(async () => {
            try {
              const res = await createListingAction(fd);
              if (res.ok) {
                setCreated({
                  id: res.id,
                  slug: res.slug,
                  moderationStatus: res.moderationStatus,
                });
              } else {
                setSubmitError(res.error ?? "Không thể đăng tin lúc này. Vui lòng thử lại.");
              }
            } catch {
              setSubmitError(
                "Phiên đăng nhập đã hết hạn hoặc thao tác bị từ chối. Vui lòng tải lại trang.",
              );
            }
          });
        }}
      >
        <input type="hidden" name="uploadedUrls" value={uploadedUrlsJson} suppressHydrationWarning />
        <input
          type="hidden"
          name="uploadedHashes"
          value={uploadedHashesJson}
          suppressHydrationWarning
        />
        <input type="hidden" name="linkedRooms" value={linkedRoomsJson} suppressHydrationWarning />
        <input type="hidden" name="tourScenes" value={tourScenesJson} suppressHydrationWarning />
        <input
          type="hidden"
          name="has3dTour"
          value={!isLand && effectiveTourScenes.length > 0 ? "1" : "0"}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="project"
          value={selectedProject?.name ?? ""}
          suppressHydrationWarning
        />
        <input type="hidden" name="ward" value={derivedWard} suppressHydrationWarning />
        <input
          type="hidden"
          name="blueprintImageUrl"
          value={isLand ? "" : blueprintImageUrl}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="customBlueprint"
          value={customBlueprintJson}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="wallHeightM"
          value={hasCustomBlueprint ? String(wallHeightM) : ""}
          suppressHydrationWarning
        />

        {submitError && (
          <p
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {submitError}
          </p>
        )}

        {/* Thanh AI Kiểm duyệt & Chấm điểm chất lượng tin realtime */}
        <div className="rounded-2xl border border-brand/30 bg-brand-soft/45 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
              <ShieldCheck className="size-4" /> Điểm chất lượng tin AI: {effectiveAiScore}/100
            </span>
            <div className="h-2 w-36 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${effectiveAiScore}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                title.trim().length >= 20
                  ? "border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-surface text-muted",
              )}
            >
              {title.trim().length >= 20 ? <Check className="size-3" /> : null}
              Tiêu đề chuẩn SEO
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                photos.filter((p) => !p.isDuplicate).length >= 3
                  ? "border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-surface text-muted",
              )}
            >
              {photos.filter((p) => !p.isDuplicate).length >= 3 ? (
                <Check className="size-3" />
              ) : null}
              Từ 3 ảnh thực tế
            </span>
            {!isLand && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                  hasCustomBlueprint
                    ? "border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                    : "border-brand/35 bg-surface text-brand-strong",
                )}
              >
                {hasCustomBlueprint ? (
                  <Check className="size-3" />
                ) : (
                  <Sparkles className="size-3" />
                )}
                {hasCustomBlueprint
                  ? "Đã có bản vẽ 2D → 3D (+10 điểm)"
                  : "Tải bản vẽ mặt bằng 2D → 3D (+10 điểm)"}
              </span>
            )}
          </div>
          {compliance.priceVerdict && (
            <p className="mt-2 text-xs text-foreground/90">
              {formatPriceVerdictMessage(compliance.priceVerdict.message)}
            </p>
          )}
          {compliance.warnings.map((w) => (
            <p
              key={w}
              className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}
            </p>
          ))}
        </div>

        {/* 1. THÔNG TIN CƠ BẢN & DỰ ÁN */}
        <StudioCard
          title="1. Thông tin cơ bản & Dự án"
          subtitle="Liên kết dự án để tự động đồng bộ toạ độ vệ tinh & bộ không gian mẫu chuẩn CĐT"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-full border border-border bg-surface-2 p-1 sm:w-72">
              {(["ban", "thue"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={transaction === t}
                  onClick={() => setTransaction(t)}
                  className={cn(
                    "rounded-full py-2 text-sm font-semibold transition",
                    transaction === t
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {t === "ban" ? "Bán" : "Cho thuê"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Loại BĐS">
              <HydratedControl
                hydrated={hydrated}
                display={PROPERTY_TYPE_LABEL[type]}
                className={selectField}
              >
                <select
                  name="propertyType"
                  value={type}
                  onChange={(e) => handleSelectType(e.target.value as PropertyType)}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {Object.entries(PROPERTY_TYPE_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </Field>

            <Field label="Thuộc dự án">
              <HydratedControl
                hydrated={hydrated}
                display={
                  selectedProject
                    ? `${selectedProject.name} · ${selectedProject.district}`
                    : "Nhà đất độc lập (Ngoài dự án)"
                }
                className={selectField}
              >
                <select
                  name="projectSlug"
                  value={projectSlug}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="">Nhà đất độc lập (Ngoài dự án)</option>
                  {projects.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name} · {p.district}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </Field>
          </div>

          {/* Bộ chọn nhanh 1-click PropertyImageSet của Dự án */}
          {selectedProject && availableUnitSets.length > 0 && (
            <div className="rounded-2xl border border-brand/30 bg-brand-soft/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-strong">
                  <Building2 className="size-3.5" />
                  Áp dụng gói không gian mẫu dự án ({selectedProject.name})
                </p>
                <span className="text-[11px] text-muted">1-click nạp thông số, ảnh &amp; 360°</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {availableUnitSets.map((uSet) => {
                  const active = appliedUnitSetId === uSet.id;
                  return (
                    <button
                      key={uSet.id}
                      type="button"
                      onClick={() => applyUnitSetTemplate(uSet)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition",
                        active
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-border bg-surface text-foreground hover:border-brand/60",
                      )}
                    >
                      <Sparkles className="size-3 shrink-0" />
                      <span>
                        {uSet.unitCode} · {uSet.typicalAreaM2}m²
                        {uSet.bedrooms > 0 ? ` · ${uSet.bedrooms}PN` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Thành phố">
              <HydratedControl
                hydrated={hydrated}
                display={cityInfo.name}
                className={selectField}
              >
                <select
                  name="city"
                  value={city}
                  onChange={(e) => {
                    const nextCity = CITIES.find((c) => c.slug === e.target.value) ?? CITIES[0];
                    const nextDist = nextCity.districts[0].slug;
                    setCity(nextCity.slug);
                    setDistrict(nextDist);
                    if (!selectedProject) {
                      const center = resolveDistrictCenter(nextCity.slug, nextDist);
                      setLat(String(center.lat));
                      setLng(String(center.lng));
                    }
                  }}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {CITIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </Field>

            <Field label="Khu vực">
              <HydratedControl
                hydrated={hydrated}
                display={districtName}
                className={selectField}
              >
                <select
                  name="district"
                  value={district}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setDistrict(nextDist);
                    if (!selectedProject) {
                      const center = resolveDistrictCenter(city, nextDist);
                      setLat(String(center.lat));
                      setLng(String(center.lng));
                    }
                  }}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {cityInfo.districts.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </Field>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="post-title" className="text-sm font-medium">
                Tiêu đề tin đăng
              </label>
              <button
                type="button"
                onClick={() =>
                  setTitle(
                    suggestListingTitle({
                      transaction,
                      propertyType: type,
                      bedrooms: isLand ? 0 : Number(bedrooms),
                      area: Number(area) || 0,
                      districtName,
                      amenities,
                    }),
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <Sparkles className="size-3.5" /> AI gợi ý tiêu đề
              </button>
            </div>
            <HydratedControl
              hydrated={hydrated}
              display={title}
              placeholder="VD: Căn hộ 2PN tầng cao view sông thoáng mát"
              className={field}
            >
              <input
                id="post-title"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={field}
                placeholder="VD: Căn hộ 2PN tầng cao view sông thoáng mát"
                autoComplete="off"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
          </div>

          <Field label="Địa chỉ (số nhà, đường, phường/xã mới)">
            <HydratedControl
              hydrated={hydrated}
              display={streetAddress}
              placeholder="VD: 12 Nguyễn Văn Hưởng, Phường An Khánh"
              className={field}
            >
              <input
                required
                name="streetAddress"
                autoComplete="street-address"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className={field}
                placeholder="VD: 12 Nguyễn Văn Hưởng, Phường An Khánh"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Diện tích (m²)">
              <HydratedControl
                hydrated={hydrated}
                display={area}
                placeholder={isLand ? "VD: 100" : "VD: 88"}
                className={field}
              >
                <input
                  required
                  name="area"
                  type="number"
                  min={1}
                  step="any"
                  inputMode="decimal"
                  value={area}
                  onChange={(e) => handleAreaChange(e.target.value)}
                  placeholder={isLand ? "VD: 100" : "VD: 88"}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>

            <Field label={transaction === "ban" ? "Giá bán (tỷ)" : "Giá thuê (triệu/tháng)"}>
              <HydratedControl
                hydrated={hydrated}
                display={price}
                placeholder={transaction === "ban" ? "VD: 8.5" : "VD: 22"}
                className={field}
              >
                <input
                  required
                  name="price"
                  type="number"
                  min={0}
                  step="0.1"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder={transaction === "ban" ? "VD: 8.5" : "VD: 22"}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>
          </div>
        </StudioCard>

        {/* 2. CÔNG NĂNG KIẾN TRÚC & PHÁP LÝ */}
        <StudioCard
          title="2. Công năng Kiến trúc & Pháp lý"
          subtitle={
            isLand
              ? "Kích thước mặt tiền × chiều sâu tự động dựng bản vẽ Trích lục CAD 1/500"
              : "Tải bản vẽ mặt bằng 2D để dựng Mô hình 3D thật hoặc nhập thông số công năng trực tiếp"
          }
        >
          {!isLand && (
            <BlueprintUploader
              propertyType={type}
              area={Number(area) || undefined}
              bedrooms={Number(bedrooms) || 0}
              bathrooms={Number(bathrooms) || 1}
              floors={showFloors ? Number(floors) || undefined : undefined}
              blueprintImageUrl={blueprintImageUrl}
              customBlueprint={customBlueprint}
              wallHeightM={wallHeightM}
              inferredMeta={blueprintInferredMeta}
              onAnalyzed={handleBlueprintAnalyzed}
              onBlueprintChange={setCustomBlueprint}
              onWallHeightChange={setWallHeightM}
              onApplyInferredMeta={handleApplyBlueprintMeta}
              onClear={handleClearBlueprint}
              onJumpTo3DPreview={handleJumpTo3DPreview}
            />
          )}

          {isLand ? (
            <>
              <input type="hidden" name="bedrooms" value="0" suppressHydrationWarning />
              <input type="hidden" name="bathrooms" value="0" suppressHydrationWarning />
              <input type="hidden" name="furnished" value="false" suppressHydrationWarning />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Mặt tiền lô đất (m)">
                  <HydratedControl hydrated={hydrated} display={lotWidthM} className={field}>
                    <input
                      type="number"
                      min={2}
                      max={200}
                      step="0.1"
                      value={lotWidthM}
                      onChange={(e) => handleLotWidthChange(e.target.value)}
                      className={field}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </Field>
                <Field label="Chiều sâu lô đất (m)">
                  <HydratedControl hydrated={hydrated} display={lotDepthM} className={field}>
                    <input
                      type="number"
                      min={2}
                      max={300}
                      step="0.1"
                      value={lotDepthM}
                      onChange={(e) => handleLotDepthChange(e.target.value)}
                      className={field}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </Field>
              </div>
            </>
          ) : (
            <div className={cn("grid gap-4", showFloors ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              <Field label="Phòng ngủ">
                <HydratedControl
                  hydrated={hydrated}
                  display={bedrooms === "0" ? "Không có" : `${bedrooms} PN`}
                  className={selectField}
                >
                  <select
                    name="bedrooms"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className={selectField}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    {["0", "1", "2", "3", "4", "5", "6"].map((n) => (
                      <option key={n} value={n}>
                        {n === "0" ? "Không có" : `${n} PN`}
                      </option>
                    ))}
                  </select>
                </HydratedControl>
              </Field>

              <Field label="Phòng tắm (WC)">
                <HydratedControl
                  hydrated={hydrated}
                  display={`${bathrooms} WC`}
                  className={selectField}
                >
                  <select
                    name="bathrooms"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className={selectField}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    {["1", "2", "3", "4", "5", "6"].map((n) => (
                      <option key={n} value={n}>
                        {n} WC
                      </option>
                    ))}
                  </select>
                </HydratedControl>
              </Field>

              {showFloors && (
                <Field label="Số tầng">
                  <HydratedControl hydrated={hydrated} display={floors} className={field}>
                    <input
                      name="floors"
                      type="number"
                      min={1}
                      max={45}
                      value={floors}
                      onChange={(e) => setFloors(e.target.value)}
                      className={field}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </Field>
              )}
            </div>
          )}

          <div className={cn("grid items-stretch gap-4", isLand ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            <Field label="Hướng chính">
              <HydratedControl
                hydrated={hydrated}
                display={direction ? `Hướng ${direction}` : "Chưa xác định"}
                className={selectField}
              >
                <select
                  name="direction"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as Direction | "")}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="">Chưa xác định</option>
                  {STUDIO_DIRECTIONS.map((d) => (
                    <option key={d} value={d}>
                      Hướng {d}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </Field>

            <Field label="Pháp lý">
              <HydratedControl
                hydrated={hydrated}
                display={
                  legal === "so-hong"
                    ? "Sổ hồng / Sổ đỏ"
                    : legal === "hdmb"
                      ? "Hợp đồng mua bán"
                      : "Đang chờ sổ"
                }
                className={selectField}
              >
                <select
                  name="legal"
                  value={legal}
                  onChange={(e) => setLegal(e.target.value as LegalStatus)}
                  className={selectField}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="so-hong">Sổ hồng / Sổ đỏ</option>
                  <option value="hdmb">Hợp đồng mua bán</option>
                  <option value="dang-cho-so">Đang chờ sổ</option>
                </select>
              </HydratedControl>
            </Field>

            {!isLand && (
              <Field label="Tình trạng nội thất">
                <HydratedControl
                  hydrated={hydrated}
                  display={furnished ? "Đầy đủ nội thất" : "Nội thất cơ bản"}
                  className={selectField}
                >
                  <select
                    name="furnished"
                    value={furnished ? "true" : "false"}
                    onChange={(e) => {
                      const next = e.target.value === "true";
                      setFurnished(next);
                      if (next && !amenities.includes("Full nội thất")) {
                        setAmenities((prev) => [...prev, "Full nội thất"]);
                      } else if (!next && amenities.includes("Full nội thất")) {
                        setAmenities((prev) => prev.filter((a) => a !== "Full nội thất"));
                      }
                    }}
                    className={selectField}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    <option value="true">Đầy đủ nội thất</option>
                    <option value="false">Nội thất cơ bản</option>
                  </select>
                </HydratedControl>
              </Field>
            )}
          </div>
        </StudioCard>

        {/* 3. ĐỊNH VỊ VỆ TINH GIS & GÓC ĐƯỜNG SA BÀN 3D */}
        <StudioCard
          title="3. Định vị Vệ tinh GIS & Góc đường Sa bàn 3D"
          subtitle="Căn chỉnh khối công trình 3D nằm đúng ranh thửa đất thực và hướng mặt tiền đường vệ tinh"
          action={
            <button
              type="button"
              onClick={handleResetCoordinatesToArea}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
            >
              <RotateCcw className="size-3" /> Đặt lại theo tâm khu vực
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vĩ độ vệ tinh (Latitude)">
              <HydratedControl hydrated={hydrated} display={lat} className={field}>
                <input
                  name="lat"
                  type="number"
                  step="0.0001"
                  min={-90}
                  max={90}
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>
            <Field label="Kinh độ vệ tinh (Longitude)">
              <HydratedControl hydrated={hydrated} display={lng} className={field}>
                <input
                  name="lng"
                  type="number"
                  step="0.0001"
                  min={-180}
                  max={180}
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>
          </div>

          <div className="rounded-2xl border border-border bg-surface-2/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="post-bearing-slider"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground"
              >
                <Compass className="size-3.5 text-brand" />
                Góc xoay mặt tiền theo trục đường (°)
              </label>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-xs font-bold text-brand-strong">
                  {bearingDeg > 0 ? `+${bearingDeg}°` : `${bearingDeg}°`}
                </span>
                {bearingDeg !== 0 && (
                  <button
                    type="button"
                    onClick={() => setBearingDeg(0)}
                    className="text-[11px] font-semibold text-muted hover:text-foreground"
                  >
                    Về 0°
                  </button>
                )}
              </div>
            </div>
            <input
              id="post-bearing-slider"
              name="bearingDeg"
              type="range"
              min={-90}
              max={90}
              step={1}
              value={bearingDeg}
              onChange={(e) => setBearingDeg(Number(e.target.value))}
              className="mt-2.5 h-2 w-full cursor-pointer accent-brand"
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
            />
            <div className="mt-1 flex justify-between text-[10px] font-medium text-muted">
              <span>-90° (Tây – Đông)</span>
              <span>0° (Chuẩn trục Bắc – Nam)</span>
              <span>+90° (Đông – Tây)</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Chiều rộng lô đất 3D (m)">
              <HydratedControl hydrated={hydrated} display={lotWidthM} className={field}>
                <input
                  name="lotWidthM"
                  type="number"
                  min={2}
                  max={500}
                  step="0.1"
                  value={lotWidthM}
                  onChange={(e) => handleLotWidthChange(e.target.value)}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>
            <Field label="Chiều sâu lô đất 3D (m)">
              <HydratedControl hydrated={hydrated} display={lotDepthM} className={field}>
                <input
                  name="lotDepthM"
                  type="number"
                  min={2}
                  max={500}
                  step="0.1"
                  value={lotDepthM}
                  onChange={(e) => handleLotDepthChange(e.target.value)}
                  className={field}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </Field>
          </div>
        </StudioCard>

        {/* 4. BỘ ẢNH GẮN KẾT TỪNG PHÒNG (LINKEDROOMS), TOUR 360° & VIDEO TOUR */}
        <StudioCard
          title="4. Bộ ảnh gắn kết từng phòng, Tour 360° & Video Tour"
          subtitle="Gắn nhãn phòng cho từng ảnh để khách bấm từ Mặt bằng 2D/3D sang đúng ảnh thực tế của phòng đó"
        >
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-border bg-surface px-6 py-7 text-center text-sm text-muted transition hover:border-brand",
              uploading && "pointer-events-none opacity-70",
            )}
          >
            {uploading ? (
              <Loader2 className="size-8 animate-spin text-brand" />
            ) : (
              <ImagePlus className="size-8 text-brand" />
            )}
            <span>
              <span className="font-semibold text-foreground">
                {uploading ? "Đang nén WebP & đối soát pHash…" : "Tải ảnh lên"}
              </span>{" "}
              {!uploading && "hoặc kéo thả vào đây"}
            </span>
            <span className="text-xs">
              JPEG, PNG, WebP, AVIF (tối đa 8MB/ảnh, 8 ảnh/lượt) · Tự động nén WebP, kiểm tra ảnh trùng pHash &amp; gắn không gian phòng
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              disabled={uploading}
              className="sr-only"
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {uploadError && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              <AlertTriangle className="size-4 shrink-0" />
              {uploadError}
            </p>
          )}

          {duplicatePhotos.length > 0 && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
              <AlertTriangle className="size-4 shrink-0" />
              {serverDupIds.length > 0
                ? `Phát hiện ${duplicatePhotos.length} ảnh trùng lặp với tin #${serverDupIds.join(", #")} trên hệ thống (Server pHash). Nên dùng ảnh chụp thực tế mới để tối ưu điểm AI.`
                : `Phát hiện ${duplicatePhotos.length} ảnh trùng lặp trong bộ ảnh vừa tải. Nên xoá bớt để tối ưu điểm chất lượng tin.`}
            </p>
          )}

          {photos.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((p, idx) => (
                <div
                  key={p.id}
                  className={cn(
                    "overflow-hidden rounded-xl border bg-surface-2/40",
                    p.isDuplicate ? "border-amber-500 ring-2 ring-amber-500/50" : "border-border",
                  )}
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={p.name} className="h-full w-full object-cover" />
                    {idx === 0 && !p.isDuplicate && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                        Ảnh bìa
                      </span>
                    )}
                    {p.isDuplicate && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-black">
                        {p.duplicateOfListingId ? `Trùng #${p.duplicateOfListingId}` : "Ảnh trùng"}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removePhoto(p.id)}
                      aria-label={`Xoá ảnh ${p.name}`}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <div className="border-t border-border p-2">
                    <label className="sr-only" htmlFor={`post-room-tag-${idx}`}>
                      Không gian phòng của ảnh {idx + 1}
                    </label>
                    <select
                      id={`post-room-tag-${idx}`}
                      name={`roomTag_${idx}`}
                      aria-label={`Không gian phòng của ảnh ${idx + 1}`}
                      value={p.roomTag}
                      onChange={(e) => updatePhotoRoomTag(p.id, e.target.value)}
                      className="h-8 w-full truncate rounded-lg border border-border bg-surface pl-2 pr-7 text-xs font-medium text-foreground outline-none focus:border-brand"
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    >
                      {roomTagOptions.map((opt) => (
                        <option key={opt.tagId} value={opt.tagId}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Hộp Studio Tour 360° & Video Tour thu gọn */}
          <div className="rounded-2xl border border-border bg-surface-2/50">
            <button
              type="button"
              onClick={() => setTourPanelOpen((v) => !v)}
              aria-expanded={tourPanelOpen}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <Globe2 className="size-4 text-brand" />
                <span>Studio Không gian 360° WebGL &amp; Video Walkthrough</span>
                {(effectiveTourScenes.length > 0 || videoUrl.trim()) && (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-strong">
                    {effectiveTourScenes.length > 0 ? `${effectiveTourScenes.length} cảnh 360°` : ""}
                    {effectiveTourScenes.length > 0 && videoUrl.trim() ? " · " : ""}
                    {videoUrl.trim() ? "Có Video" : ""}
                  </span>
                )}
              </span>
              {tourPanelOpen ? (
                <ChevronUp className="size-4 text-muted" />
              ) : (
                <ChevronDown className="size-4 text-muted" />
              )}
            </button>

            {tourPanelOpen && (
              <div className="space-y-4 border-t border-border p-4">
                {!isLand && (
                  <>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-3">
                      <input
                        id="post-use-sample-360"
                        name="useSample360"
                        type="checkbox"
                        checked={useSample360}
                        onChange={(e) => setUseSample360(e.target.checked)}
                        className="mt-0.5 size-4 accent-brand"
                        suppressHydrationWarning
                        data-lpignore="true"
                        data-1p-ignore="true"
                      />
                      <span className="text-xs leading-relaxed">
                        <strong className="block text-foreground">
                          Sử dụng không gian 360° mẫu theo loại hình ({PROPERTY_TYPE_LABEL[type]})
                        </strong>
                        <span className="text-muted">
                          Tự động khởi tạo phòng cầu 360° WebGL chuẩn kiến trúc và kết nối cổng dịch chuyển tới các ảnh gắn phòng của bạn.
                        </span>
                      </span>
                    </label>

                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Hoặc tải lên ảnh Panorama 360° Equirectangular (tỷ lệ 2:1)
                        </span>
                        <button
                          type="button"
                          disabled={uploadingPano}
                          onClick={() =>
                            triggerDetachedFilePicker(
                              "image/jpeg,image/png,image/webp,image/avif",
                              true,
                              (files) => {
                                void handlePanoramaFiles(files);
                              },
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-3 py-1.5 text-xs font-semibold text-brand-strong transition hover:bg-brand hover:text-white disabled:opacity-60"
                        >
                          {uploadingPano ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Upload className="size-3.5" />
                          )}
                          Tải ảnh Panorama 360°
                        </button>
                      </div>

                      {customPanoScenes.length > 0 && (
                        <div className="space-y-2">
                          {customPanoScenes.map((sc) => (
                            <div
                              key={sc.id}
                              className="flex items-center gap-2.5 rounded-xl border border-border bg-surface p-2"
                            >
                              <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-border">
                                <Image
                                  src={sc.src}
                                  alt={sc.label}
                                  fill
                                  sizes="64px"
                                  className="object-cover"
                                />
                              </div>
                              <input
                                id={`post-pano-label-${sc.id}`}
                                name="customPanoLabel"
                                aria-label="Tên không gian 360 độ"
                                value={sc.label}
                                onChange={(e) =>
                                  setCustomPanoScenes((prev) =>
                                    prev.map((item) =>
                                      item.id === sc.id ? { ...item, label: e.target.value } : item,
                                    ),
                                  )
                                }
                                placeholder="Tên không gian 360° (VD: Phòng khách hướng sông)"
                                className="h-8 flex-1 rounded-lg border border-border bg-surface-2 px-2.5 text-xs"
                                suppressHydrationWarning
                                data-lpignore="true"
                                data-1p-ignore="true"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPanoScenes((prev) => prev.filter((x) => x.id !== sc.id))
                                }
                                aria-label="Xoá cảnh 360"
                                className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Video className="size-3.5 text-brand" />
                    Video Walkthrough URL (MP4 H.264 hoặc đường dẫn video dự án)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      name="videoUrl"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="VD: /videos/tour-metropole.mp4 hoặc https://..."
                      className="h-10 flex-1 rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                    {!videoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setVideoUrl(
                            selectedProject?.videoUrl ||
                              (type === "biet-thu" || type === "nha-pho"
                                ? VIDEO_TOURS.tourVilla
                                : VIDEO_TOURS.tourMetropole),
                          )
                        }
                        className="rounded-xl border border-border bg-surface px-3 text-xs font-semibold hover:border-brand/50"
                      >
                        Dùng Video mẫu
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
            {!tourPanelOpen && (
              <input type="hidden" name="videoUrl" value={videoUrl} suppressHydrationWarning />
            )}
          </div>
        </StudioCard>

        {/* 5. TIỆN ÍCH & MÔ TẢ AI */}
        <StudioCard
          title="5. Tiện ích & Mô tả AI"
          subtitle="Chọn tiện ích thực tế và sử dụng trợ lý AI biên tập nội dung chuẩn kiểm duyệt sàn"
        >
          <div className="flex flex-wrap gap-2">
            {STUDIO_AMENITIES.map((a) => {
              const on = amenities.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setAmenities((list) => (on ? list.filter((x) => x !== a) : [...list, a]))
                  }
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                    on
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-border hover:border-foreground/30",
                  )}
                >
                  {a}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <HydratedControl
              hydrated={hydrated}
              display={description}
              placeholder="Mô tả chi tiết về vị trí, công năng mặt bằng, nội thất bàn giao và pháp lý bất động sản…"
              className="min-h-[206px] w-full rounded-xl border border-border bg-surface p-3 pb-14 text-sm leading-relaxed outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
              multiline
            >
              <textarea
                required
                name="description"
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả chi tiết về vị trí, công năng mặt bằng, nội thất bàn giao và pháp lý bất động sản…"
                className="min-h-[206px] w-full rounded-xl border border-border bg-surface p-3 pb-14 text-sm leading-relaxed outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
            <button
              type="button"
              onClick={generate}
              disabled={generating}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-brand-strong disabled:opacity-70"
            >
              {generating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              AI viết mô tả
            </button>
          </div>
        </StudioCard>

        <button
          type="submit"
          disabled={submitting || uploading || uploadingPano}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand font-semibold text-white shadow-card transition hover:bg-brand-strong disabled:opacity-60"
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Đăng tin
        </button>
      </form>

      {/* CỘT PHẢI: STICKY LIVE INTERACTIVE 2D / 3D / THỬA ĐẤT PREVIEW STUDIO */}
      <StudioLivePreviewPanel
        propertyType={type}
        areaInput={area}
        bedrooms={isLand ? 0 : Number(bedrooms) || 0}
        bathrooms={isLand ? 0 : Number(bathrooms) || 1}
        floors={
          showFloors ||
          (customBlueprint?.levels?.length ?? customBlueprint?.floorCount ?? 1) > 1
            ? Number(floors) ||
              customBlueprint?.levels?.length ||
              customBlueprint?.floorCount ||
              undefined
            : undefined
        }
        direction={direction || undefined}
        legal={legal}
        title={title}
        streetAddress={streetAddress}
        districtName={districtName}
        cityName={cityInfo.name}
        priceVnd={priceVnd}
        hasPriceInput={Boolean(price.trim())}
        roomImages={photos.map((p) => p.url)}
        linkedRooms={linkedRooms}
        tourSceneCount={effectiveTourScenes.length}
        hasVideo={Boolean(videoUrl.trim())}
        lat={lat}
        lng={lng}
        bearingDeg={bearingDeg}
        lotWidthM={lotWidthM}
        lotDepthM={lotDepthM}
        projectName={selectedProject?.name}
        customBlueprint={customBlueprint}
        blueprintImageUrl={blueprintImageUrl}
        wallHeightM={wallHeightM}
        blueprintFocusSeq={blueprintFocusSeq}
      />
    </div>
  );
}

export function StudioCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold sm:text-lg">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex h-full flex-col justify-between gap-1.5">
      <span className="text-sm font-medium leading-snug">{label}</span>
      {children}
    </label>
  );
}
