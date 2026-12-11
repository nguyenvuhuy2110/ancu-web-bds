"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ArrowDownRight,
  ArrowRight,
  Bath,
  BedDouble,
  Box,
  Building2,
  CheckCircle2,
  ChevronRight,
  Compass,
  DoorOpen,
  Eye,
  Film,
  Images,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Maximize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  X,
} from "lucide-react";
import { FloorPlanExplorer } from "@/components/listing/floor-plan";
import { VirtualTourViewer } from "@/components/listing/virtual-tour";
import {
  buildServicedParcelLocalVertices,
  gpsDeltaToEastSouthMeters,
  parcelLocalToEastNorth,
  resolveParcelFootprint,
  threeRotationYFromBearing,
  WEB_MERCATOR_CIRCUMFERENCE_M,
} from "@/lib/data/parcel-footprints";
import {
  computeUnitTypePricing,
  getFloorZoneKind,
  getRepresentativeFloorForUnitType,
  resolveProjectArchitecture,
  type FloorQuadrant,
  type FloorZoneKind,
  type ProjectArchitectureSpec,
  type ProjectTowerSpec,
  type TowerUnitTypeSpec,
  type UnitTypeCode,
} from "@/lib/data/project-architecture";
import type { PropertyImageSet } from "@/lib/data/property-sets";
import { generateFloorPlan } from "@/lib/floor-plan";
import { formatPrice, PROPERTY_TYPE_LABEL } from "@/lib/format";
import type { TourScene } from "@/lib/types";
import { cn } from "@/lib/utils";

const Dollhouse3DViewer = dynamic(
  () => import("@/components/three/dollhouse-3d-viewer").then((m) => m.Dollhouse3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[440px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-[#0C1017] text-white sm:h-[500px]">
        <Loader2 className="size-7 animate-spin text-[#E6C783]" aria-hidden />
        <p className="text-xs font-semibold text-white/90">Đang mở không gian nội thất căn hộ 3D…</p>
      </div>
    ),
  },
);

export type LightingMood = "day" | "sunset" | "night";
export type CameraPresetId = "overview" | "podium" | "aerial";

export interface Tower3DExplorerProps {
  projectSlug: string;
  projectName: string;
  developer: string;
  priceFromPerM2: number;
  citySlug: string;
  city: string;
  district: string;
  scale: string;
  lat?: number;
  lng?: number;
  bearingDeg?: number;
  lotWidthM?: number;
  lotDepthM?: number;
  projectImages?: string[];
  unitSets?: PropertyImageSet[];
  unitMatrixAnchorId?: string;
  customTowers?: Array<{ name: string; floors: number }>;
}

interface FloorBandMeta {
  id: string;
  towerId: string;
  towerCode: string;
  towerName: string;
  floor: number;
  podiumFloors: number;
  maxFloors: number;
  zoneKind: FloorZoneKind;
  elevationMeters: number;
  viewLabel: string;
  localCenter: [number, number, number];
  worldCenter: [number, number, number];
  slabTopY: number;
  slabWidth: number;
  slabDepth: number;
  rotationY: number;
}

interface AmenityHotspot {
  id: string;
  label: string;
  detail: string;
  worldPos: [number, number, number];
  camPos: [number, number, number];
  camTarget: [number, number, number];
}

interface SceneApi {
  setMood: (mood: LightingMood) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  setAutoRotate: (enabled: boolean) => void;
  alignNorthUp: () => void;
  focusFloor: (band: FloorBandMeta | null, unitType: TowerUnitTypeSpec | null) => void;
  focusAmenity: (amenity: AmenityHotspot) => void;
}

const WORLD_SCALE = 0.28; // 1m thực tế = 0.28 đơn vị Three.js
const FLOOR_HEIGHT_WORLD = 0.42;
const PODIUM_TOP_Y = 1.68;

const ESRI_SATELLITE_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";

function computeGroundSpanMeters(arch: ProjectArchitectureSpec): number {
  const maxDim = Math.max(arch.podiumWidthM, arch.podiumDepthM);
  return Math.max(360, Math.ceil((maxDim * 2.15) / 20) * 20);
}

/** Chuyển toạ độ cục bộ trong `projectGroup` sang toạ độ thế giới Bắc-lên-trên (`+X = Đông`, `+Z = Nam`, `-Z = Bắc`) */
function projectLocalToWorldXZ(
  xLocal: number,
  zLocal: number,
  bearingDeg: number,
): [number, number] {
  const [east, north] = parcelLocalToEastNorth(xLocal, zLocal, bearingDeg);
  return [east, -north];
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hasWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    const loseExt = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    if (loseExt) loseExt.loseContext();
    return true;
  } catch {
    return false;
  }
}

function lngLatToTileXY(lng: number, lat: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

/** Chuyển hướng địa bàn (`north`, `northwest`, `east`, ...) sang vector đơn vị thế giới Bắc-lên-trên (`+X = Đông`, `-Z = Bắc`) */
function compassSideToWorldXZ(
  side: "north" | "south" | "east" | "west" | "northwest" | "northeast",
): [number, number] {
  if (side === "north") return [0, -1];
  if (side === "south") return [0, 1];
  if (side === "east") return [1, 0];
  if (side === "west") return [-1, 0];
  if (side === "northwest") return [-Math.SQRT1_2, -Math.SQRT1_2];
  return [Math.SQRT1_2, -Math.SQRT1_2];
}

function getPanoramaForProject(slug: string, citySlug: string): string {
  if (slug.includes("vinhomes")) return "/images/panoramas/vinhomes/pano-penthouse.jpg";
  if (slug.includes("masteri")) return "/images/panoramas/masteri/pano-penthouse.jpg";
  if (slug.includes("starlake") || citySlug === "ha-noi") {
    return "/images/panoramas/tayho-condo/pano-penthouse.jpg";
  }
  if (slug.includes("cosmo") || citySlug === "da-nang") {
    return "/images/panoramas/beach/pano-beach.jpg";
  }
  return "/images/panoramas/metropole/pano-penthouse.jpg";
}

function getTowerColors(facade: ProjectTowerSpec["facade"]): {
  glassHex: string;
  accentHex: string;
  spandrelHex: string;
} {
  if (facade === "travertine-glass") {
    return { glassHex: "#1D3444", accentHex: "#C79F59", spandrelHex: "#CFC5B2" };
  }
  if (facade === "champagne-bronze") {
    return { glassHex: "#1B2E3F", accentHex: "#D4B06A", spandrelHex: "#302A24" };
  }
  if (facade === "coastal-glass") {
    return { glassHex: "#16394E", accentHex: "#CEAA64", spandrelHex: "#24303B" };
  }
  return { glassHex: "#173247", accentHex: "#C9A564", spandrelHex: "#1F2630" };
}

function towerWorldDims(tower: ProjectTowerSpec) {
  const width = Math.max(3.1, tower.widthM * WORLD_SCALE);
  const depth = Math.max(2.6, tower.depthM * WORLD_SCALE);
  const x = tower.offsetXM * WORLD_SCALE;
  const z = tower.offsetZM * WORLD_SCALE;
  const rotationY = -((tower.rotationDeg ?? 0) * Math.PI) / 180;
  const residentialFloors = Math.max(1, tower.floors - tower.podiumFloors);
  const shaftHeight = residentialFloors * FLOOR_HEIGHT_WORLD;
  return { width, depth, x, z, rotationY, residentialFloors, shaftHeight };
}

function computeFloorBandMeta(
  tower: ProjectTowerSpec,
  floorNum: number,
  bearingDeg: number,
): FloorBandMeta {
  const clampedFloor = Math.max(1, Math.min(tower.floors, Math.round(floorNum)));
  const zoneKind = getFloorZoneKind(tower, clampedFloor);
  const dims = towerWorldDims(tower);

  let slabTopY = PODIUM_TOP_Y + 0.08;
  let taper = 1;

  if (clampedFloor <= tower.podiumFloors) {
    slabTopY = PODIUM_TOP_Y + 0.08;
    taper = 1.06;
  } else {
    const resIdx = clampedFloor - tower.podiumFloors; // 1 .. residentialFloors
    const ratio = resIdx / dims.residentialFloors;
    taper =
      tower.crownType === "helipad-spire"
        ? 1 - ratio * 0.34
        : clampedFloor >= tower.floors
          ? 0.9
          : 1;
    slabTopY = PODIUM_TOP_Y + resIdx * FLOOR_HEIGHT_WORLD;
  }

  const slabWidth = dims.width * taper;
  const slabDepth = dims.depth * taper;
  const worldY = Math.max(0.5, slabTopY - FLOOR_HEIGHT_WORLD * 0.5);
  const elevationMeters =
    clampedFloor <= tower.podiumFloors
      ? Math.round(clampedFloor * 3.6)
      : Math.round(tower.podiumFloors * 3.6 + (clampedFloor - tower.podiumFloors) * 3.35);

  const [wx, wz] = projectLocalToWorldXZ(dims.x, dims.z, bearingDeg);

  return {
    id: `${tower.code}-${clampedFloor}`,
    towerId: tower.id,
    towerCode: tower.code,
    towerName: tower.name,
    floor: clampedFloor,
    podiumFloors: tower.podiumFloors,
    maxFloors: tower.floors,
    zoneKind,
    elevationMeters,
    viewLabel: tower.viewSummary,
    localCenter: [dims.x, worldY, dims.z],
    worldCenter: [wx, worldY, wz],
    slabTopY,
    slabWidth,
    slabDepth,
    rotationY: dims.rotationY,
  };
}

function getFloorBandHeading(zoneKind: FloorZoneKind, podiumFloors: number): string {
  if (zoneKind === "podium") {
    return `Khối đế & Tiện ích T1–T${podiumFloors}`;
  }
  if (zoneKind === "penthouse") {
    return "Tầng Sky Penthouse · Đỉnh tháp";
  }
  return "Tầng căn hộ điển hình · 1PN / 2PN / 3PN";
}

function resolvePoolWorldLayout(arch: ProjectArchitectureSpec): {
  x: number;
  z: number;
  w: number;
  d: number;
} {
  const podiumW = Math.max(12, arch.podiumWidthM * WORLD_SCALE);
  const podiumD = Math.max(10, arch.podiumDepthM * WORLD_SCALE);
  if (arch.poolPlacement) {
    return {
      x: arch.poolPlacement.xM * WORLD_SCALE,
      z: arch.poolPlacement.zM * WORLD_SCALE,
      w: Math.max(2.4, arch.poolPlacement.widthM * WORLD_SCALE),
      d: Math.max(1.6, arch.poolPlacement.depthM * WORLD_SCALE),
    };
  }
  return {
    x: 0,
    z: Math.min(podiumD * 0.28, 4.4),
    w: Math.min(podiumW * 0.38, 8.2),
    d: Math.min(podiumD * 0.24, 3.0),
  };
}

function buildAmenityHotspots(arch: ProjectArchitectureSpec, groundSpanM: number): AmenityHotspot[] {
  const leadTower = arch.towers[0];
  const leadDims = towerWorldDims(leadTower);
  const crownY = PODIUM_TOP_Y + leadDims.shaftHeight + 0.65;
  const [leadWx, leadWz] = projectLocalToWorldXZ(leadDims.x, leadDims.z, arch.bearingDeg);

  const pool = resolvePoolWorldLayout(arch);
  const [poolWx, poolWz] = projectLocalToWorldXZ(pool.x, pool.z, arch.bearingDeg);

  const spots: AmenityHotspot[] = [
    {
      id: "infinity-pool",
      label: "Hồ bơi vô cực",
      detail: "Hồ bơi tràn bờ muối khoáng, sàn tắm nắng gỗ Teak & Lounge nghỉ dưỡng trên khối đế",
      worldPos: [poolWx, PODIUM_TOP_Y + 0.65, poolWz],
      camPos: [poolWx + 10.5, 8.2, poolWz + 13.5],
      camTarget: [poolWx, PODIUM_TOP_Y + 0.2, poolWz],
    },
    {
      id: "sky-lounge",
      label: "Sky Lounge · Đỉnh tháp",
      detail: `Vườn treo Sky Garden & tầng Sky Penthouse tại đỉnh ${leadTower.name} (${leadTower.floors} tầng)`,
      worldPos: [leadWx, crownY, leadWz],
      camPos: [leadWx + 12.2, crownY + 3.2, leadWz + 14.5],
      camTarget: [leadWx, crownY - 0.8, leadWz],
    },
  ];

  // Định vị các địa danh xung quanh (sông, cầu, công viên, ga Metro...) bằng toạ độ GPS thật quy đổi chính xác sang mét Web Mercator
  const gpsLandmarks = arch.surroundings.landmarks ?? [];
  if (gpsLandmarks.length > 0) {
    const maxOffsetM = groundSpanM * 0.45;
    for (const lm of gpsLandmarks) {
      const [rawEastM, rawSouthM] = gpsDeltaToEastSouthMeters(arch.lat, arch.lng, lm.lat, lm.lng);
      const dist = Math.hypot(rawEastM, rawSouthM);
      const scale = dist > maxOffsetM && dist > 0 ? maxOffsetM / dist : 1;
      const wx = rawEastM * scale * WORLD_SCALE;
      const wz = rawSouthM * scale * WORLD_SCALE;
      spots.push({
        id: lm.id,
        label: lm.label,
        detail: lm.detail,
        worldPos: [wx, 1.8, wz],
        camPos: [wx + 12, 13.5, wz + 16],
        camTarget: [wx, 0.8, wz],
      });
    }
    return spots;
  }

  // Fallback cho dự án tự tạo chưa khai báo danh sách GPS landmarks
  const primaryPark = arch.surroundings.greenParks[0];
  if (primaryPark) {
    const [px, pz] = projectLocalToWorldXZ(
      primaryPark.xM * WORLD_SCALE,
      primaryPark.zM * WORLD_SCALE,
      arch.bearingDeg,
    );
    spots.push({
      id: "green-park",
      label: primaryPark.label.split("·")[0]?.trim() || "Công viên cảnh quan",
      detail: `${primaryPark.label} — mảng xanh sinh thái quanh khu đất dự án`,
      worldPos: [px, 1.35, pz],
      camPos: [px + 12, 9.2, pz + 14],
      camTarget: [px, 0.8, pz],
    });
  }

  if (arch.surroundings.waterBody) {
    const [wxDir, wzDir] = compassSideToWorldXZ(arch.surroundings.waterBody.side);
    const dist = Math.min(34, arch.surroundings.waterBody.distanceM * WORLD_SCALE);
    spots.push({
      id: "waterfront",
      label: arch.surroundings.waterBody.label,
      detail: `Mặt nước ${arch.surroundings.waterBody.label} tạo tầm nhìn thoáng rộng không bị che chắn`,
      worldPos: [wxDir * dist, 1.4, wzDir * dist],
      camPos: [wxDir * (dist - 10) + 11, 9.6, wzDir * (dist - 10) + 14],
      camTarget: [wxDir * dist, 0.8, wzDir * dist],
    });
  }

  return spots;
}

/**
 * Refined ArchViz Studio Atmospheric Horizon Dome
 */
function createSkyTexture(mood: LightingMood): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    if (mood === "day") {
      grad.addColorStop(0, "#1A2838");
      grad.addColorStop(0.32, "#354E68");
      grad.addColorStop(0.58, "#6E879E");
      grad.addColorStop(0.76, "#AEBBC6");
      grad.addColorStop(1, "#2A333E");
    } else if (mood === "sunset") {
      grad.addColorStop(0, "#060A12");
      grad.addColorStop(0.34, "#0E1624");
      grad.addColorStop(0.56, "#1B2636");
      grad.addColorStop(0.72, "#363A42");
      grad.addColorStop(0.8, "#5A4A3A");
      grad.addColorStop(0.88, "#1A1E26");
      grad.addColorStop(1, "#0B0E14");
    } else {
      grad.addColorStop(0, "#03050A");
      grad.addColorStop(0.45, "#070E1A");
      grad.addColorStop(0.72, "#0F1B2E");
      grad.addColorStop(0.86, "#131C2B");
      grad.addColorStop(1, "#06090F");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 1024);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Vẽ nền GIS kiến trúc tức thì (chỉ dùng làm fallback khi offline hoặc trước khi tile vệ tinh Esri tải xong).
 * Khớp chuẩn Bắc thật ở phía trên (-Y canvas) và Đông ở bên phải (+X canvas).
 */
function drawProceduralGisGroundCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  arch: ProjectArchitectureSpec,
  groundSpanM: number,
): void {
  const pxPerMeter = size / groundSpanM;
  const half = size / 2;

  // Nền đô thị tối sang trọng
  const bg = ctx.createRadialGradient(half, half, 40, half, half, size * 0.7);
  bg.addColorStop(0, "#1E2632");
  bg.addColorStop(0.65, "#151C26");
  bg.addColorStop(1, "#0C1119");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Lưới tọa độ quy hoạch 1/500 mảnh
  ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
  ctx.lineWidth = 1;
  const gridPx = 25 * pxPerMeter;
  for (let p = 0; p <= size; p += gridPx) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Mặt nước (Sông Sài Gòn / Sông Hàn / Hồ điều hoà) đúng phương vị Bắc-Nam-Đông-Tây thật
  if (arch.surroundings.waterBody) {
    const wb = arch.surroundings.waterBody;
    ctx.save();
    ctx.translate(half, half);
    const sideAngle: Record<typeof wb.side, number> = {
      north: -Math.PI / 2,
      northeast: -Math.PI / 4,
      east: 0,
      south: Math.PI / 2,
      west: Math.PI,
      northwest: (-3 * Math.PI) / 4,
    };
    ctx.rotate(sideAngle[wb.side]);
    const distPx = wb.distanceM * pxPerMeter;
    const widthPx = wb.widthM * pxPerMeter;
    const wGrad = ctx.createLinearGradient(distPx - widthPx * 0.4, 0, distPx + widthPx * 0.6, 0);
    wGrad.addColorStop(0, "#122B42");
    wGrad.addColorStop(0.5, "#163B59");
    wGrad.addColorStop(1, "#0D2033");
    ctx.fillStyle = wGrad;
    ctx.fillRect(distPx - widthPx * 0.35, -size, widthPx * 1.2, size * 2);
    ctx.strokeStyle = "rgba(212, 176, 106, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(distPx - widthPx * 0.35, -size);
    ctx.lineTo(distPx - widthPx * 0.35, size);
    ctx.stroke();
    ctx.restore();
  }

  // Các trục đại lộ & công viên fallback khi offline (xoay đúng theo `bearingDeg` chiều kim đồng hồ từ Đông=0°)
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate((arch.bearingDeg * Math.PI) / 180);

  for (const park of arch.surroundings.greenParks) {
    const px = park.xM * pxPerMeter;
    const pz = park.zM * pxPerMeter;
    const pw = park.wM * pxPerMeter;
    const pd = park.dM * pxPerMeter;
    ctx.fillStyle = "rgba(35, 76, 52, 0.55)";
    ctx.fillRect(px - pw / 2, pz - pd / 2, pw, pd);
    ctx.strokeStyle = "rgba(134, 239, 172, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px - pw / 2, pz - pd / 2, pw, pd);
  }

  for (const road of arch.surroundings.mainBoulevards) {
    const rW = road.widthM * pxPerMeter;
    const off = road.offsetM * pxPerMeter;
    ctx.fillStyle = "#181E28";
    if (road.orientation === "ew") {
      ctx.fillRect(-size, off - rW / 2, size * 2, rW);
      ctx.strokeStyle = "rgba(212, 176, 106, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(-size, off);
      ctx.lineTo(size, off);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillRect(off - rW / 2, -size, rW, size * 2);
      ctx.strokeStyle = "rgba(212, 176, 106, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(off, -size);
      ctx.lineTo(off, size);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();

  // Viền mờ chuyển tiếp êm ra mép bàn sa bàn
  const vignette = ctx.createRadialGradient(half, half, size * 0.36, half, half, size * 0.52);
  vignette.addColorStop(0, "rgba(10, 14, 22, 0)");
  vignette.addColorStop(1, "rgba(10, 14, 22, 0.88)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);
}

/**
 * Tạo Texture Nền Vệ Tinh Thực Tế Esri World Imagery (1536×1536, tâm pixel chính xác tuyệt đối tới `(arch.lat, arch.lng)` theo chuẩn Web Mercator):
 * - Dùng `tileSpanMeters = 40075016.686 * cos(lat) / 2^z` và dịch sub-tile fractional offset `(fracX, fracY)`
 *   để 1 mét thực tế trên ảnh vệ tinh khớp 1:1 với `WORLD_SCALE` đơn vị Three.js (độ lệch = 0.00px).
 * - Khi ảnh vệ tinh tải thành công: hiển thị ảnh vệ tinh thuần khiết sắc nét (KHÔNG vẽ đè mảng xanh/nước/đường/hộp giả).
 * - Chỉ bật nền GIS procedural làm phương án dự phòng khi hoàn toàn ngoại tuyến.
 */
function createSatelliteGroundTexture(
  arch: ProjectArchitectureSpec,
  groundSpanM: number,
  maxAniso: number,
  callbacks?: {
    onSatelliteLoaded?: () => void;
    onSatelliteFailed?: () => void;
  },
): { texture: THREE.CanvasTexture; cancel: () => void } {
  const size = 1536;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    drawProceduralGisGroundCanvas(ctx, size, arch, groundSpanM);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  texture.needsUpdate = true;

  let cancelled = false;

  if (typeof Image !== "undefined" && ctx) {
    const tileZoom = groundSpanM <= 560 ? 18 : 17;
    const center = lngLatToTileXY(arch.lng, arch.lat, tileZoom);
    const centerTileX = Math.floor(center.x);
    const centerTileY = Math.floor(center.y);
    const fracX = center.x - centerTileX;
    const fracY = center.y - centerTileY;
    const tileSpanMeters =
      (WEB_MERCATOR_CIRCUMFERENCE_M * Math.cos((arch.lat * Math.PI) / 180)) /
      Math.pow(2, tileZoom);
    const tilesAcrossCanvas = groundSpanM / tileSpanMeters;
    const tileDrawPx = size / tilesAcrossCanvas;
    const tilesHalf = Math.min(3, Math.max(2, Math.ceil((groundSpanM / 2) / tileSpanMeters) + 1));

    const tileBuffer = document.createElement("canvas");
    tileBuffer.width = size;
    tileBuffer.height = size;
    const tCtx = tileBuffer.getContext("2d");

    if (tCtx) {
      tCtx.fillStyle = "#0B1018";
      tCtx.fillRect(0, 0, size, size);
    }

    const totalTiles = (tilesHalf * 2 + 1) * (tilesHalf * 2 + 1);
    let loadedCount = 0;
    let errorCount = 0;

    const flushComposite = () => {
      if (cancelled || !ctx) return;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(tileBuffer, 0, 0);
      // Hòa viền tròn mềm nhẹ ở rìa ngoài sa bàn — giữ ảnh vệ tinh trung tâm nguyên bản sắc nét 100%
      const vignette = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.4,
        size / 2,
        size / 2,
        size * 0.52,
      );
      vignette.addColorStop(0, "rgba(8, 12, 19, 0)");
      vignette.addColorStop(1, "rgba(8, 12, 19, 0.88)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);
      texture.needsUpdate = true;
    };

    for (let dy = -tilesHalf; dy <= tilesHalf; dy++) {
      for (let dx = -tilesHalf; dx <= tilesHalf; dx++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          if (cancelled || !tCtx) return;
          const drawX = size / 2 + (dx - fracX) * tileDrawPx;
          const drawY = size / 2 + (dy - fracY) * tileDrawPx;
          try {
            tCtx.drawImage(img, drawX, drawY, tileDrawPx + 0.75, tileDrawPx + 0.75);
            loadedCount += 1;
            flushComposite();
            if (loadedCount === 1) {
              callbacks?.onSatelliteLoaded?.();
            }
          } catch {
            errorCount += 1;
            if (loadedCount === 0 && errorCount >= totalTiles) {
              callbacks?.onSatelliteFailed?.();
            }
          }
        };
        img.onerror = () => {
          if (cancelled) return;
          errorCount += 1;
          if (loadedCount === 0 && errorCount >= totalTiles) {
            callbacks?.onSatelliteFailed?.();
          }
        };
        img.src = `${ESRI_SATELLITE_TILE_URL}/${tileZoom}/${ty}/${tx}`;
      }
    }
  }

  return {
    texture,
    cancel: () => {
      cancelled = true;
    },
  };
}

/**
 * Vẽ mặt bằng phân khu căn hộ đa màu sắc trực tiếp lên mặt cắt 3D của tầng đang chọn
 * - Khối đế (T1–T3): 4 phân khu tiện ích nội khu
 * - Tầng căn hộ điển hình: NW (3PN Panorama), NE (2PN Góc), SW (1PN), SE (2PN) + Lõi thang máy trung tâm
 * - Tầng đỉnh tháp: FULL Sky Penthouse 260m² kèm sân vườn & hồ bơi riêng
 */
function paintFloorplateCanvas(
  canvas: HTMLCanvasElement,
  zoneKind: FloorZoneKind,
  unitTypes: TowerUnitTypeSpec[],
  selectedCode: UnitTypeCode | null,
): void {
  const size = canvas.width;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#111722";
  ctx.fillRect(0, 0, size, size);

  const pad = 16;
  const inner = size - pad * 2;
  const mid = size / 2;

  // Khung biên tường bao mặt sàn
  ctx.strokeStyle = "#E6C783";
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, inner, inner);

  if (zoneKind === "podium") {
    const zones: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      title: string;
      sub: string;
      fill: string;
    }> = [
      { x: pad + 6, y: pad + 6, w: inner / 2 - 10, h: inner / 2 - 10, title: "SẢNH CONCIERGE 5★", sub: "Double-Height Lobby", fill: "rgba(212, 176, 106, 0.28)" },
      { x: mid + 4, y: pad + 6, w: inner / 2 - 10, h: inner / 2 - 10, title: "HỒ BƠI & LOUNGE", sub: "Resort Water Court", fill: "rgba(56, 189, 248, 0.28)" },
      { x: pad + 6, y: mid + 4, w: inner / 2 - 10, h: inner / 2 - 10, title: "RETAIL BOUTIQUE", sub: "Shophouse Khối đế", fill: "rgba(167, 139, 250, 0.26)" },
      { x: mid + 4, y: mid + 4, w: inner / 2 - 10, h: inner / 2 - 10, title: "GYM & WELLNESS", sub: "Spa · Yoga · Kid Club", fill: "rgba(52, 211, 153, 0.26)" },
    ];
    for (const z of zones) {
      ctx.fillStyle = z.fill;
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = "rgba(230, 199, 131, 0.65)";
      ctx.lineWidth = 2;
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(z.title, z.x + z.w / 2, z.y + z.h / 2 - 4);
      ctx.fillStyle = "#E6C783";
      ctx.font = "600 15px sans-serif";
      ctx.fillText(z.sub, z.x + z.w / 2, z.y + z.h / 2 + 20);
    }
    return;
  }

  if (zoneKind === "penthouse") {
    const ph = unitTypes.find((u) => u.code === "penthouse");
    ctx.fillStyle = "rgba(212, 176, 106, 0.36)";
    ctx.fillRect(pad + 6, pad + 6, inner - 12, inner - 12);

    // Sân vườn & hồ bơi riêng trên mái Penthouse
    ctx.fillStyle = "rgba(19, 118, 145, 0.55)";
    ctx.fillRect(pad + 18, pad + 18, inner - 36, 68);
    ctx.strokeStyle = "#7DD3FC";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + 18, pad + 18, inner - 36, 68);

    // Đường chia phòng kiến trúc bên trong Sky Penthouse
    ctx.strokeStyle = "rgba(255, 240, 194, 0.52)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mid, pad + 98);
    ctx.lineTo(mid, size - pad - 14);
    ctx.moveTo(pad + 18, mid + 34);
    ctx.lineTo(size - pad - 18, mid + 34);
    ctx.stroke();

    // Lõi thang máy riêng
    ctx.fillStyle = "#1E2634";
    ctx.fillRect(mid - 42, mid - 26, 84, 52);
    ctx.strokeStyle = "#F5D996";
    ctx.strokeRect(mid - 42, mid - 26, 84, 52);

    ctx.fillStyle = "#FFF7E2";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SKY PENTHOUSE · FULL FLOOR", mid, mid - 52);
    ctx.fillStyle = "#F5D996";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(`${ph?.areaM2 ?? 260}m² · ${ph?.bedrooms ?? 4}PN · Sân vườn & Hồ bơi riêng`, mid, size - pad - 34);
    return;
  }

  // Tầng căn hộ điển hình: 4 góc phần tư NW (3PN), NE (2PN Góc), SW (1PN), SE (2PN)
  const u1 = unitTypes.find((u) => u.code === "1pn");
  const u2 = unitTypes.find((u) => u.code === "2pn");
  const u3 = unitTypes.find((u) => u.code === "3pn");

  const quadrants: Array<{
    quad: FloorQuadrant;
    code: UnitTypeCode;
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
    title: string;
    spec: string;
  }> = [
    {
      quad: "NW",
      code: "3pn",
      x: pad + 6,
      y: pad + 6,
      w: inner / 2 - 10,
      h: inner / 2 - 10,
      color: u3?.color ?? "#F59E0B",
      title: "NW · 3PN PANORAMA",
      spec: `${u3?.areaM2 ?? 128}m² · Góc Sông`,
    },
    {
      quad: "NE",
      code: "2pn",
      x: mid + 4,
      y: pad + 6,
      w: inner / 2 - 10,
      h: inner / 2 - 10,
      color: u2?.color ?? "#34D399",
      title: "NE · 2PN GÓC",
      spec: `${u2?.areaM2 ?? 92}m² · 2 Mặt thoáng`,
    },
    {
      quad: "SW",
      code: "1pn",
      x: pad + 6,
      y: mid + 4,
      w: inner / 2 - 10,
      h: inner / 2 - 10,
      color: u1?.color ?? "#38BDF8",
      title: "SW · CĂN 1PN",
      spec: `${u1?.areaM2 ?? 56}m² · Logia rộng`,
    },
    {
      quad: "SE",
      code: "2pn",
      x: mid + 4,
      y: mid + 4,
      w: inner / 2 - 10,
      h: inner / 2 - 10,
      color: "#2DD4BF",
      title: "SE · CĂN 2PN",
      spec: `${Math.max(72, (u2?.areaM2 ?? 92) - 8)}m² · View Nội khu`,
    },
  ];

  for (const q of quadrants) {
    const isSelected = selectedCode === q.code && (q.quad !== "SE" || selectedCode !== "2pn");
    const isSecondary2pn = selectedCode === "2pn" && q.quad === "SE";

    ctx.save();
    ctx.globalAlpha = isSelected ? 0.56 : isSecondary2pn ? 0.34 : 0.24;
    ctx.fillStyle = q.color;
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.restore();

    // Đường vách ngăn phòng CAD mảnh bên trong từng căn
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(q.x + q.w * 0.52, q.y + 8);
    ctx.lineTo(q.x + q.w * 0.52, q.y + q.h - 8);
    ctx.moveTo(q.x + 8, q.y + q.h * 0.54);
    ctx.lineTo(q.x + q.w - 8, q.y + q.h * 0.54);
    ctx.stroke();

    ctx.strokeStyle = isSelected ? "#FFF2C2" : q.color;
    ctx.lineWidth = isSelected ? 5 : 2;
    ctx.strokeRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);

    ctx.fillStyle = isSelected ? "#FFFDF5" : "#E2E8F0";
    ctx.font = "bold 19px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(q.title, q.x + q.w / 2, q.y + q.h / 2 - 4);
    ctx.fillStyle = isSelected ? "#FFE7A3" : "#CBD5E1";
    ctx.font = "600 15px sans-serif";
    ctx.fillText(q.spec, q.x + q.w / 2, q.y + q.h / 2 + 20);
  }

  // Lõi thang máy & hành lang trung tâm
  const coreW = inner * 0.24;
  const coreH = inner * 0.2;
  ctx.fillStyle = "#0D131D";
  ctx.fillRect(mid - coreW / 2, mid - coreH / 2, coreW, coreH);
  ctx.strokeStyle = "#C9A564";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(mid - coreW / 2, mid - coreH / 2, coreW, coreH);
  ctx.fillStyle = "#E6C783";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("LÕI THANG", mid, mid + 5);
}

/**
 * Soft Radial Ambient-Occlusion Contact Shadow Decal
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(0, 0, 0, 0.65)");
    g.addColorStop(0.55, "rgba(0, 0, 0, 0.25)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * 1024×1024 High-Resolution Procedural Curtain-Wall Facade Textures
 */
function createFacadeTextures(
  seed: number,
  glassHex: string,
  accentHex: string,
  spandrelHex: string,
  maxAniso: number,
): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const rand = createPrng(seed);
  const w = 1024;
  const h = 1024;

  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mctx = mapCanvas.getContext("2d");

  const emCanvas = document.createElement("canvas");
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  if (mctx && ectx && rctx && bctx) {
    const baseGrad = mctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, "#0D1D2B");
    baseGrad.addColorStop(0.5, glassHex);
    baseGrad.addColorStop(1, "#0A1520");
    mctx.fillStyle = baseGrad;
    mctx.fillRect(0, 0, w, h);

    ectx.fillStyle = "#000000";
    ectx.fillRect(0, 0, w, h);

    rctx.fillStyle = "#161616";
    rctx.fillRect(0, 0, w, h);

    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, w, h);

    const rows = 8;
    const cols = 18;
    const rowH = h / rows;
    const colW = w / cols;

    for (let r = 0; r < rows; r++) {
      const y = r * rowH;

      mctx.fillStyle = spandrelHex;
      mctx.fillRect(0, y, w, rowH * 0.2);

      mctx.fillStyle = "rgba(10, 14, 20, 0.65)";
      mctx.fillRect(0, y + rowH * 0.06, w, 2.2);

      mctx.fillStyle = accentHex;
      mctx.fillRect(0, y + rowH * 0.19, w, 3.0);

      rctx.fillStyle = "#969696";
      rctx.fillRect(0, y, w, rowH * 0.21);

      bctx.fillStyle = "#DFDFDF";
      bctx.fillRect(0, y, w, rowH * 0.2);

      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const winX = x + 4;
        const winY = y + rowH * 0.215;
        const winW = colW - 8;
        const winH = rowH * 0.765;

        const shade = rand();
        const paneGrad = mctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
        if (shade > 0.66) {
          paneGrad.addColorStop(0, "rgba(168, 204, 226, 0.26)");
          paneGrad.addColorStop(0.55, "rgba(38, 68, 92, 0.5)");
          paneGrad.addColorStop(1, "rgba(14, 30, 44, 0.68)");
        } else if (shade > 0.32) {
          paneGrad.addColorStop(0, "rgba(44, 78, 104, 0.44)");
          paneGrad.addColorStop(1, "rgba(11, 24, 36, 0.74)");
        } else {
          paneGrad.addColorStop(0, "rgba(22, 44, 62, 0.62)");
          paneGrad.addColorStop(1, "rgba(8, 18, 28, 0.82)");
        }
        mctx.fillStyle = paneGrad;
        mctx.fillRect(winX, winY, winW, winH);

        const transomY = winY + winH * 0.22;
        mctx.fillStyle = "#1B222C";
        mctx.fillRect(winX, transomY, winW, 2.4);
        bctx.fillStyle = "#BDBDBD";
        bctx.fillRect(winX, transomY, winW, 2.4);

        mctx.fillStyle = "#161C24";
        mctx.fillRect(x, y + rowH * 0.19, 4.2, rowH * 0.81);
        mctx.fillStyle = "rgba(206, 174, 114, 0.38)";
        mctx.fillRect(x + 1.4, y + rowH * 0.19, 1.3, rowH * 0.81);

        bctx.fillStyle = "#CCCCCC";
        bctx.fillRect(x, y + rowH * 0.19, 4.2, rowH * 0.81);

        const roomSeed = ((r * 17 + Math.floor(c / 2) * 31) % 100) / 100;
        const litRoll = roomSeed * 0.65 + rand() * 0.35;
        if (litRoll > 0.38) {
          const roomGrad = ectx.createLinearGradient(winX, winY, winX, winY + winH);
          if (litRoll > 0.76) {
            roomGrad.addColorStop(0, "#FFE9C4");
            roomGrad.addColorStop(0.38, "#DFA968");
            roomGrad.addColorStop(0.82, "#754E28");
            roomGrad.addColorStop(1, "#26180C");
          } else if (litRoll > 0.52) {
            roomGrad.addColorStop(0, "#F3DEC0");
            roomGrad.addColorStop(0.55, "#B3844E");
            roomGrad.addColorStop(1, "#352212");
          } else {
            roomGrad.addColorStop(0, "#E2E9F0");
            roomGrad.addColorStop(0.6, "#768A9E");
            roomGrad.addColorStop(1, "#1F2A36");
          }
          ectx.globalAlpha = 0.42 + rand() * 0.42;
          ectx.fillStyle = roomGrad;
          ectx.fillRect(winX + 1.5, winY + 2.5, winW - 3, winH - 4);

          ectx.fillStyle = "#0E1218";
          ectx.globalAlpha = 0.48;
          if (c % 2 === 0 && rand() > 0.35) {
            const curtainW = (winW - 3) * (0.22 + rand() * 0.18);
            ectx.fillRect(winX + 1.5, winY + 2.5, curtainW, winH - 4);
          }
          ectx.fillRect(winX + 1.5, winY + winH * 0.76, (winW - 3) * 0.72, winH * 0.21);
          ectx.globalAlpha = 1;
        }
      }
    }
  }

  const configure = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };

  return {
    map: configure(mapCanvas, true),
    emissiveMap: configure(emCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false),
  };
}

function createWaterRippleTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i++) {
      const y = (i / 140) * size;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(18,18,18,0.12)";
      ctx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 95; i++) {
      const x = (i * 67) % size;
      const y = (i * 97) % size;
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(x, y, 42, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  return tex;
}

function disposeObjectTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const matOrArr = mesh.material;
    if (!matOrArr) return;
    const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
    for (const mat of mats) {
      materials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const key of [
        "map",
        "emissiveMap",
        "roughnessMap",
        "metalnessMap",
        "bumpMap",
        "normalMap",
        "alphaMap",
      ]) {
        const val = record[key];
        if (val instanceof THREE.Texture) {
          textures.add(val);
        }
      }
    }
  });

  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

export function Tower3DExplorer({
  projectSlug,
  projectName,
  developer,
  priceFromPerM2,
  citySlug,
  city,
  district,
  scale,
  lat,
  lng,
  bearingDeg,
  lotWidthM,
  lotDepthM,
  projectImages,
  unitSets,
  unitMatrixAnchorId = "bang-hang-du-an",
  customTowers,
}: Tower3DExplorerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneApiRef = useRef<SceneApi | null>(null);
  const hotspotBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const compassNeedleRef = useRef<HTMLSpanElement>(null);

  const [mood, setMood] = useState<LightingMood>("sunset");
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("overview");
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [selectedTowerCode, setSelectedTowerCode] = useState<string>("");
  const [rawSelectedFloor, setSelectedFloor] = useState<FloorBandMeta | null>(null);
  const [selectedUnitCode, setSelectedUnitCode] = useState<UnitTypeCode>("2pn");
  const [unitModalOpen, setUnitModalOpen] = useState<boolean>(false);
  const [panoOverlayOpen, setPanoOverlayOpen] = useState<boolean>(false);
  const [activeAmenityId, setActiveAmenityId] = useState<string | null>(null);
  const [showHotspots, setShowHotspots] = useState<boolean>(true);
  const [satelliteLoaded, setSatelliteLoaded] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const customTowersJson = useMemo(() => {
    if (!customTowers || customTowers.length === 0) return "";
    const cleaned = customTowers
      .map((t, idx) => ({
        name: (t.name ?? "").trim() || `Tháp ${String.fromCharCode(65 + idx)}`,
        floors: Math.max(3, Math.min(88, Math.round(Number(t.floors) || 24))),
      }))
      .filter((t) => t.floors > 0);
    return cleaned.length > 0 ? JSON.stringify(cleaned) : "";
  }, [customTowers]);

  const arch = useMemo(() => {
    const specs = customTowersJson
      ? (JSON.parse(customTowersJson) as Array<{ name: string; floors: number }>)
      : undefined;
    return resolveProjectArchitecture({
      slug: projectSlug,
      name: projectName,
      lat,
      lng,
      bearingDeg,
      lotWidthM,
      lotDepthM,
      customTowers: specs,
      priceFromPerM2,
      citySlug,
    });
  }, [
    projectSlug,
    projectName,
    lat,
    lng,
    bearingDeg,
    lotWidthM,
    lotDepthM,
    customTowersJson,
    priceFromPerM2,
    citySlug,
  ]);

  const groundSpanM = useMemo(() => computeGroundSpanMeters(arch), [arch]);

  const parcelFootprint = useMemo(
    () =>
      resolveParcelFootprint({
        projectSlug: arch.slug,
        projectName,
        lat: arch.lat,
        lng: arch.lng,
        propertyType: "can-ho",
        vip: true,
        bearingDeg,
        lotWidthM,
        lotDepthM,
      }),
    [arch.lat, arch.lng, arch.slug, bearingDeg, lotDepthM, lotWidthM, projectName],
  );

  const amenities = useMemo(() => buildAmenityHotspots(arch, groundSpanM), [arch, groundSpanM]);

  const activeTower = useMemo(() => {
    if (selectedTowerCode) {
      const found = arch.towers.find((t) => t.code === selectedTowerCode);
      if (found) return found;
    }
    return arch.towers[0];
  }, [arch.towers, selectedTowerCode]);

  const selectedFloor = useMemo(() => {
    if (!rawSelectedFloor) return null;
    const tower = arch.towers.find((t) => t.code === rawSelectedFloor.towerCode);
    if (!tower) return null;
    if (
      rawSelectedFloor.floor > tower.floors ||
      rawSelectedFloor.towerName !== tower.name ||
      rawSelectedFloor.maxFloors !== tower.floors
    ) {
      return computeFloorBandMeta(tower, Math.min(rawSelectedFloor.floor, tower.floors), arch.bearingDeg);
    }
    return rawSelectedFloor;
  }, [arch.bearingDeg, arch.towers, rawSelectedFloor]);

  const activeTowerForUnit = useMemo(() => {
    if (selectedFloor) {
      return arch.towers.find((t) => t.code === selectedFloor.towerCode) ?? activeTower;
    }
    return activeTower;
  }, [activeTower, arch.towers, selectedFloor]);

  const selectedUnitSpec = useMemo(() => {
    return (
      activeTowerForUnit.unitTypes.find((u) => u.code === selectedUnitCode) ??
      activeTowerForUnit.unitTypes[1] ??
      activeTowerForUnit.unitTypes[0]
    );
  }, [activeTowerForUnit, selectedUnitCode]);

  const activeFloorForInterior = useMemo(() => {
    if (selectedFloor) return selectedFloor;
    const fallbackFloor = getRepresentativeFloorForUnitType(activeTower, selectedUnitSpec);
    return computeFloorBandMeta(activeTower, fallbackFloor, arch.bearingDeg);
  }, [activeTower, arch.bearingDeg, selectedFloor, selectedUnitSpec]);

  const activePricing = useMemo(() => {
    return computeUnitTypePricing(
      priceFromPerM2,
      selectedUnitSpec,
      activeFloorForInterior.floor,
      activeTowerForUnit.floors,
    );
  }, [activeFloorForInterior.floor, activeTowerForUnit.floors, priceFromPerM2, selectedUnitSpec]);

  const matchedUnitSet = useMemo(() => {
    if (!unitSets || unitSets.length === 0) return undefined;
    if (selectedUnitSpec.propertySetId) {
      const exact = unitSets.find((s) => s.id === selectedUnitSpec.propertySetId);
      if (exact) return exact;
    }
    if (selectedUnitSpec.code === "penthouse") {
      return (
        unitSets.find((s) => s.bedrooms >= 4 || s.unitCode.includes("PENTHOUSE")) ??
        unitSets[unitSets.length - 1]
      );
    }
    return (
      unitSets.find((s) => s.bedrooms === selectedUnitSpec.bedrooms) ??
      unitSets[Math.min(unitSets.length - 1, Math.max(0, selectedUnitSpec.bedrooms - 1))] ??
      unitSets[0]
    );
  }, [selectedUnitSpec, unitSets]);

  const unitPanoramaScenes: TourScene[] = useMemo(() => {
    if (matchedUnitSet && matchedUnitSet.tourScenes.length > 0) {
      return matchedUnitSet.tourScenes;
    }
    return [
      {
        roomId: "living",
        label: `Tầm nhìn 360° ${activeFloorForInterior.towerName} · Tầng ${activeFloorForInterior.floor}`,
        src: getPanoramaForProject(projectSlug, citySlug),
        hint: `${selectedUnitSpec.viewNote} · Cao độ +${activeFloorForInterior.elevationMeters}m`,
      },
    ];
  }, [activeFloorForInterior, citySlug, matchedUnitSet, projectSlug, selectedUnitSpec.viewNote]);

  const scrollToUnitMatrix = useCallback(
    (floorBand?: FloorBandMeta | null, unitSpec?: TowerUnitTypeSpec) => {
      if (typeof window !== "undefined" && floorBand) {
        window.dispatchEvent(
          new CustomEvent("ancu:select-unit-floor", {
            detail: {
              towerName: floorBand.towerName,
              floor: floorBand.floor,
              bedrooms: unitSpec?.bedrooms ?? selectedUnitSpec.bedrooms,
            },
          }),
        );
      }
      const el = document.getElementById(unitMatrixAnchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [selectedUnitSpec.bedrooms, unitMatrixAnchorId],
  );

  const selectTowerAndFloor = useCallback(
    (towerCode: string, floorNum: number | null, explicitUnitCode?: UnitTypeCode) => {
      const tower = arch.towers.find((t) => t.code === towerCode) ?? arch.towers[0];
      setSelectedTowerCode(tower.code);
      setActiveAmenityId(null);

      if (floorNum === null || floorNum <= 0) {
        setSelectedFloor(null);
        sceneApiRef.current?.focusFloor(null, null);
        return;
      }

      const band = computeFloorBandMeta(tower, floorNum, arch.bearingDeg);
      let nextCode: UnitTypeCode = explicitUnitCode ?? selectedUnitCode;

      if (!explicitUnitCode) {
        if (band.zoneKind === "penthouse") {
          nextCode = "penthouse";
        } else if (band.zoneKind === "typical" && nextCode === "penthouse") {
          nextCode = "2pn";
        }
      }

      const nextUnitSpec =
        tower.unitTypes.find((u) => u.code === nextCode) ?? tower.unitTypes[0];

      setSelectedUnitCode(nextUnitSpec.code);
      setSelectedFloor(band);
      sceneApiRef.current?.focusFloor(band, nextUnitSpec);
    },
    [arch.bearingDeg, arch.towers, selectedUnitCode],
  );

  const handleSelectUnitTypeChip = useCallback(
    (unitSpec: TowerUnitTypeSpec) => {
      const tower = activeTowerForUnit;
      const currentFloor = selectedFloor?.towerCode === tower.code ? selectedFloor.floor : undefined;
      const targetFloor = getRepresentativeFloorForUnitType(tower, unitSpec, currentFloor);
      selectTowerAndFloor(tower.code, targetFloor, unitSpec.code);
    },
    [activeTowerForUnit, selectedFloor, selectTowerAndFloor],
  );

  const openUnitInteriorModal = useCallback(
    (floorBand?: FloorBandMeta) => {
      const targetTower = floorBand
        ? (arch.towers.find((t) => t.code === floorBand.towerCode) ?? activeTowerForUnit)
        : activeTowerForUnit;
      let targetUnit =
        targetTower.unitTypes.find((u) => u.code === selectedUnitCode) ?? targetTower.unitTypes[0];
      const baseFloor =
        floorBand?.floor ??
        selectedFloor?.floor ??
        getRepresentativeFloorForUnitType(targetTower, targetUnit);

      let resolvedFloor = baseFloor;
      if (baseFloor <= targetTower.podiumFloors) {
        resolvedFloor = getRepresentativeFloorForUnitType(targetTower, targetUnit);
      } else if (baseFloor >= targetTower.floors) {
        targetUnit =
          targetTower.unitTypes.find((u) => u.code === "penthouse") ?? targetUnit;
      }

      const band = computeFloorBandMeta(targetTower, resolvedFloor, arch.bearingDeg);
      setSelectedTowerCode(targetTower.code);
      setSelectedUnitCode(targetUnit.code);
      setSelectedFloor(band);
      sceneApiRef.current?.focusFloor(band, targetUnit);
      setUnitModalOpen(true);
    },
    [activeTowerForUnit, arch.bearingDeg, arch.towers, selectedFloor, selectedUnitCode],
  );

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!unitModalOpen && !panoOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (panoOverlayOpen) {
          setPanoOverlayOpen(false);
        } else {
          setUnitModalOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panoOverlayOpen, unitModalOpen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!hasWebGLSupport()) {
      const rafFallback = requestAnimationFrame(() => setWebglUnavailable(true));
      return () => cancelAnimationFrame(rafFallback);
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full outline-none";
    canvas.setAttribute("aria-label", `Mô hình 3D kiến trúc ${projectName}`);

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      const rafFallback = requestAnimationFrame(() => setWebglUnavailable(true));
      return () => cancelAnimationFrame(rafFallback);
    }

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    container.replaceChildren(canvas);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0x0c111a, 0.0046);
    scene.fog = fog;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.92;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const podiumW = Math.max(12, arch.podiumWidthM * WORLD_SCALE);
    const podiumD = Math.max(10, arch.podiumDepthM * WORLD_SCALE);
    const groundSpanWorld = groundSpanM * WORLD_SCALE;
    const maxArchFloors = Math.max(...arch.towers.map((t) => t.floors), 24);
    const heightScale = Math.max(1, maxArchFloors / 32);
    const camScale = Math.max(heightScale, podiumW / 28, podiumD / 22);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.25, Math.round(420 * camScale));
    camera.position.set(18 * camScale, 18.5 * camScale, 28 * camScale);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 10.5;
    controls.maxDistance = Math.round(78 * camScale);
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(0, 4.8 * heightScale, 0);
    controls.autoRotate = !prefersReducedMotion;
    controls.autoRotateSpeed = 0.42;

    // ArchViz Horizon Dome
    const skyTextures: Record<LightingMood, THREE.CanvasTexture> = {
      day: createSkyTexture("day"),
      sunset: createSkyTexture("sunset"),
      night: createSkyTexture("night"),
    };
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTextures.sunset,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(Math.max(190, groundSpanWorld * 1.8), 28, 18), skyMat);
    scene.add(skyDome);

    // Studio Architectural Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff1dc, 0x161d29, 0.78);
    scene.add(hemiLight);

    const shadowHalf = Math.max(42, podiumW * 0.85, podiumD * 0.85);
    const sunLight = new THREE.DirectionalLight(0xffdcb0, 2.35);
    sunLight.position.set(28 * camScale, 30 * camScale, 20 * camScale);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = Math.round(140 * camScale);
    sunLight.shadow.camera.left = -shadowHalf;
    sunLight.shadow.camera.right = shadowHalf;
    sunLight.shadow.camera.top = shadowHalf;
    sunLight.shadow.camera.bottom = -shadowHalf;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7ca6d8, 0.72);
    rimLight.position.set(-24 * camScale, 15 * camScale, -18 * camScale);
    scene.add(rimLight);

    // Nền bảng sa bàn Obsidian + Bản đồ Ảnh Vệ Tinh Thực Tế Esri World Imagery CHUẨN BẮC-LÊN-TRÊN (`-Z = Bắc`, `+X = Đông`)
    const galleryFloor = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(135, groundSpanWorld * 1.15), 48),
      new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.94, metalness: 0.08 }),
    );
    galleryFloor.rotation.x = -Math.PI / 2;
    galleryFloor.position.y = -0.65;
    scene.add(galleryFloor);

    const bronzeMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9a564,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.6,
      envMapIntensity: 1.45,
    });

    // Nhóm nền cảnh quan 3D procedural CHỈ hiện khi hoàn toàn ngoại tuyến (0 tile vệ tinh tải được) — KHÔNG vẽ đè lên ảnh vệ tinh thật!
    const proceduralFallbackGroup = new THREE.Group();
    proceduralFallbackGroup.visible = false;
    scene.add(proceduralFallbackGroup);

    const satGround = createSatelliteGroundTexture(arch, groundSpanM, maxAniso, {
      onSatelliteLoaded: () => {
        proceduralFallbackGroup.visible = false;
        setSatelliteLoaded(true);
      },
      onSatelliteFailed: () => {
        proceduralFallbackGroup.visible = true;
      },
    });
    const satGroundMat = new THREE.MeshStandardMaterial({
      map: satGround.texture,
      roughness: 0.86,
      metalness: 0.04,
    });
    const satGroundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(groundSpanWorld, groundSpanWorld),
      satGroundMat,
    );
    // Mặt đất vệ tinh KHÔNG xoay Z/Y: cạnh trên (-Z) là hướng Bắc thật 0°, cạnh phải (+X) là hướng Đông 90°, tâm (0,0) là đúng (arch.lat, arch.lng)
    satGroundMesh.rotation.x = -Math.PI / 2;
    satGroundMesh.position.y = 0.0;
    satGroundMesh.receiveShadow = true;
    scene.add(satGroundMesh);

    // Nhóm kiến trúc công trình & ranh đất xoay ĐÚNG theo `bearingDeg` (`rotation.y = -bearingDeg * π / 180`), đồng bộ 1:1 với MapLibre & cal-*.png
    const projectGroup = new THREE.Group();
    projectGroup.rotation.y = threeRotationYFromBearing(arch.bearingDeg);
    scene.add(projectGroup);

    const poolLayout = resolvePoolWorldLayout(arch);
    const waterCourtLight = new THREE.PointLight(0xffe0a6, 1.35, 22, 1.6);
    waterCourtLight.position.set(poolLayout.x, 2.6, poolLayout.z);
    projectGroup.add(waterCourtLight);

    // Viền ranh giới khu đất ánh vàng sắc nét ôm khít đúng đa giác `parcelFootprint` trên nền vệ tinh
    const parcelLocalVerts = buildServicedParcelLocalVertices(parcelFootprint, 0);
    if (parcelLocalVerts.length >= 3) {
      const borderPoints: THREE.Vector3[] = [];
      const outerHaloPoints: THREE.Vector3[] = [];
      for (let i = 0; i < parcelLocalVerts.length; i++) {
        const [x1, z1] = parcelLocalVerts[i];
        const [x2, z2] = parcelLocalVerts[(i + 1) % parcelLocalVerts.length];
        borderPoints.push(
          new THREE.Vector3(x1 * WORLD_SCALE, 0.06, z1 * WORLD_SCALE),
          new THREE.Vector3(x2 * WORLD_SCALE, 0.06, z2 * WORLD_SCALE),
        );
        outerHaloPoints.push(
          new THREE.Vector3(x1 * WORLD_SCALE * 1.012, 0.045, z1 * WORLD_SCALE * 1.012),
          new THREE.Vector3(x2 * WORLD_SCALE * 1.012, 0.045, z2 * WORLD_SCALE * 1.012),
        );
      }
      const parcelBorder = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(borderPoints),
        new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95 }),
      );
      const parcelHalo = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(outerHaloPoints),
        new THREE.LineBasicMaterial({ color: 0xd4b06a, transparent: true, opacity: 0.58 }),
      );
      projectGroup.add(parcelHalo, parcelBorder);
    }

    // Contact Shadow Decals (đặt bên trong `projectGroup` để xoay đồng bộ với khối đế & các tháp)
    const contactShadowTex = createContactShadowTexture();
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const addContactShadow = (x: number, y: number, z: number, sx: number, sz: number) => {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), contactShadowMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, y, z);
      projectGroup.add(decal);
    };
    addContactShadow(0, 0.025, 0, podiumW * 1.18, podiumD * 1.2);

    // Lớp mặt nước procedural CHỈ dùng cho chế độ ngoại tuyến (`proceduralFallbackGroup`)
    const waterRippleTex = createWaterRippleTexture();
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f253b,
      roughness: 0.35,
      metalness: 0.16,
      clearcoat: 0.25,
      bumpMap: waterRippleTex,
      bumpScale: 0.04,
      transparent: true,
      opacity: 0.42,
      emissive: new THREE.Color(0x091626),
      emissiveIntensity: 0.22,
    });

    if (arch.surroundings.waterBody) {
      const wb = arch.surroundings.waterBody;
      const [wx, wz] = compassSideToWorldXZ(wb.side);
      const distW = Math.min(44, wb.distanceM * WORLD_SCALE);
      const widthW = Math.min(34, wb.widthM * WORLD_SCALE);
      const waterOverlay = new THREE.Mesh(new THREE.PlaneGeometry(92, widthW), waterMat);
      waterOverlay.rotation.x = -Math.PI / 2;
      waterOverlay.rotation.z = -Math.atan2(wx, wz);
      waterOverlay.position.set(wx * distW, 0.03, wz * distW);
      proceduralFallbackGroup.add(waterOverlay);
    }

    // Khối đế kiến trúc (Podium Colonnade, Lobby Glass, Infinity Pool) khớp đúng `podiumWidthM × podiumDepthM` bên trong `projectGroup`
    const darkSlatePodiumMat = new THREE.MeshStandardMaterial({
      color: 0x222832,
      roughness: 0.54,
      metalness: 0.22,
    });
    const travertineStoneMat = new THREE.MeshStandardMaterial({
      color: 0xc2b7a3,
      roughness: 0.8,
      metalness: 0.06,
    });
    const basaltSidewalkMat = new THREE.MeshStandardMaterial({
      color: 0x3b414c,
      roughness: 0.86,
      metalness: 0.08,
    });
    const darkBronzeFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0x26221e,
      roughness: 0.3,
      metalness: 0.84,
      clearcoat: 0.5,
      envMapIntensity: 1.3,
    });
    const warmWoodSoffitMat = new THREE.MeshStandardMaterial({
      color: 0x8b623c,
      roughness: 0.64,
      metalness: 0.05,
    });
    const lobbyGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x2b455a,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
      emissive: new THREE.Color(0xffd292),
      emissiveIntensity: 0.58,
    });
    const warmStripMat = new THREE.MeshStandardMaterial({
      color: 0xc9a564,
      emissive: new THREE.Color(0xc99648),
      emissiveIntensity: 0.32,
      roughness: 0.55,
    });

    const podiumSubPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW + 0.6, 0.14, podiumD + 0.6),
      travertineStoneMat,
    );
    podiumSubPlinth.position.set(0, 0.07, 0);
    podiumSubPlinth.receiveShadow = true;
    projectGroup.add(podiumSubPlinth);

    const podiumCore = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW * 0.88, 1.48, podiumD * 0.84),
      darkSlatePodiumMat,
    );
    podiumCore.position.set(0, 0.8, 0);
    podiumCore.castShadow = true;
    podiumCore.receiveShadow = true;
    projectGroup.add(podiumCore);

    const lobbyAtrium = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW * 0.96, 1.4, podiumD * 0.94),
      lobbyGlassMat,
    );
    lobbyAtrium.position.set(0, 0.82, 0);
    lobbyAtrium.castShadow = true;
    projectGroup.add(lobbyAtrium);

    const retailMezzBand = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW * 0.97, 0.065, podiumD * 0.95),
      darkBronzeFrameMat,
    );
    retailMezzBand.position.set(0, 0.82, 0);
    projectGroup.add(retailMezzBand);

    // Hàng cột đá Travertine quanh khối đế
    const colSpanX = Math.max(4, Math.min(20, Math.floor(podiumW / 3.2)));
    for (let i = 0; i <= colSpanX; i++) {
      const cx = -podiumW / 2 + (i / colSpanX) * podiumW;
      for (const cz of [podiumD / 2, -podiumD / 2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.46, 0.3), travertineStoneMat);
        col.position.set(cx, 0.82, cz);
        col.castShadow = true;
        projectGroup.add(col);
      }
    }

    const podiumCornice = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW + 0.4, 0.14, podiumD + 0.4),
      travertineStoneMat,
    );
    podiumCornice.position.set(0, 1.58, 0);
    podiumCornice.castShadow = true;
    podiumCornice.receiveShadow = true;
    projectGroup.add(podiumCornice);

    const podiumBronzeFascia = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW + 0.52, 0.055, podiumD + 0.52),
      bronzeMetalMat,
    );
    podiumBronzeFascia.position.set(0, 1.65, 0);
    projectGroup.add(podiumBronzeFascia);

    const podiumWarmCove = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW + 0.44, 0.028, podiumD + 0.44),
      warmStripMat,
    );
    podiumWarmCove.position.set(0, 1.52, 0);
    projectGroup.add(podiumWarmCove);

    const basaltDeckMat = new THREE.MeshStandardMaterial({
      color: 0x2a303b,
      roughness: 0.74,
      metalness: 0.12,
    });
    const podiumDeck = new THREE.Mesh(
      new THREE.BoxGeometry(podiumW - 0.3, 0.06, podiumD - 0.3),
      basaltDeckMat,
    );
    podiumDeck.position.set(0, 1.66, 0);
    podiumDeck.receiveShadow = true;
    projectGroup.add(podiumDeck);

    // Hồ bơi vô cực & thềm gỗ Teak trên khối đế khớp đúng vị trí hồ bơi thực tế trên vệ tinh
    const teakDeckMat = new THREE.MeshStandardMaterial({ color: 0x7d5838, roughness: 0.72 });
    const poolDeck = new THREE.Mesh(
      new THREE.BoxGeometry(poolLayout.w + 1.2, 0.14, poolLayout.d + 0.9),
      teakDeckMat,
    );
    poolDeck.position.set(poolLayout.x, 1.7, poolLayout.z);
    poolDeck.receiveShadow = true;
    projectGroup.add(poolDeck);

    const poolWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x13596b,
      roughness: 0.06,
      metalness: 0.28,
      clearcoat: 1.0,
      emissive: new THREE.Color(0x0c4252),
      emissiveIntensity: 0.48,
    });
    const poolWater = new THREE.Mesh(
      new THREE.BoxGeometry(poolLayout.w, 0.16, poolLayout.d),
      poolWaterMat,
    );
    poolWater.position.set(poolLayout.x, 1.74, poolLayout.z);
    projectGroup.add(poolWater);

    // Cây xanh kiến trúc trên khối đế (và nhóm cây công viên chỉ nằm trong `proceduralFallbackGroup` khi ngoại tuyến)
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x35281e, roughness: 0.92 });
    const foliageMats = [
      new THREE.MeshStandardMaterial({ color: 0x24382c, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x2f4938, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0x1d2f24, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x385441, roughness: 0.85 }),
    ];
    const rand = createPrng(hashSeed(projectSlug));

    const addCanopyTree = (
      parent: THREE.Object3D,
      tx: number,
      ty: number,
      tz: number,
      s: number,
      seedIdx: number,
    ) => {
      const tree = new THREE.Group();
      tree.position.set(tx, ty, tz);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03 * s, 0.055 * s, 0.58 * s, 6),
        barkMat,
      );
      trunk.position.set(0, 0.29 * s, 0);
      tree.add(trunk);

      const offsets: [number, number, number, number][] = [
        [-0.28, 0.72, 0.18, 0.34],
        [0.3, 0.78, -0.16, 0.36],
        [0.0, 0.96, 0.0, 0.4],
      ];
      offsets.forEach(([ox, oy, oz, rad], idx) => {
        const crown = new THREE.Mesh(
          new THREE.IcosahedronGeometry(rad * s, 1),
          foliageMats[(seedIdx + idx) % foliageMats.length],
        );
        crown.scale.set(1.15, 0.58, 1.08);
        crown.position.set(ox * s, oy * s, oz * s);
        crown.castShadow = true;
        tree.add(crown);
      });
      parent.add(tree);
    };

    // Cây cảnh quan nội khu trên khối đế dự án
    const podiumTreeCoords: [number, number, number, number][] = [
      [-podiumW * 0.42, 1.72, podiumD * 0.32, 0.88],
      [podiumW * 0.42, 1.72, podiumD * 0.32, 0.85],
      [-podiumW * 0.42, 1.72, -podiumD * 0.34, 0.82],
      [podiumW * 0.42, 1.72, -podiumD * 0.34, 0.84],
    ];
    podiumTreeCoords.forEach(([tx, ty, tz, s], idx) =>
      addCanopyTree(projectGroup, tx, ty, tz, s, idx),
    );

    // Các khối bối cảnh procedural (CHỈ hiện trong `proceduralFallbackGroup` khi ngoại tuyến — KHÔNG che đè ảnh vệ tinh thật!)
    const fallbackRotatedContext = new THREE.Group();
    fallbackRotatedContext.rotation.y = threeRotationYFromBearing(arch.bearingDeg);
    proceduralFallbackGroup.add(fallbackRotatedContext);

    const parkTurfMat = new THREE.MeshStandardMaterial({
      color: 0x223b2c,
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: 0.52,
    });
    arch.surroundings.greenParks.forEach((park, pIdx) => {
      const px = park.xM * WORLD_SCALE;
      const pz = park.zM * WORLD_SCALE;
      const pw = park.wM * WORLD_SCALE;
      const pd = park.dM * WORLD_SCALE;

      const lawn = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.06, pd), parkTurfMat);
      lawn.position.set(px, 0.03, pz);
      lawn.receiveShadow = true;
      fallbackRotatedContext.add(lawn);

      const count = 4;
      for (let i = 0; i < count; i++) {
        const gx = px + ((i % 2 === 0 ? -0.26 : 0.26) + (rand() - 0.5) * 0.14) * pw;
        const gz = pz + ((i < 2 ? -0.24 : 0.24) + (rand() - 0.5) * 0.14) * pd;
        addCanopyTree(fallbackRotatedContext, gx, 0.06, gz, 0.95 + rand() * 0.35, pIdx * 5 + i);
      }
    });

    const lowRiseMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4b0,
      roughness: 0.78,
      metalness: 0.08,
      transparent: true,
      opacity: 0.62,
    });
    for (const blk of arch.surroundings.lowRiseContextBlocks) {
      const bx = blk.xM * WORLD_SCALE;
      const bz = blk.zM * WORLD_SCALE;
      const bw = Math.max(2.2, blk.wM * WORLD_SCALE);
      const bd = Math.max(2.0, blk.dM * WORLD_SCALE);
      const bh = Math.min(4.2, Math.max(1.2, blk.hM * 0.18));

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), lowRiseMat);
      mesh.position.set(bx, bh / 2, bz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      fallbackRotatedContext.add(mesh);
    }

    if (arch.surroundings.bridge) {
      const br = arch.surroundings.bridge;
      const [bx, bz] = compassSideToWorldXZ(br.side);
      const bridgeDist = 34;
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(bx * bridgeDist, 0, bz * bridgeDist);
      bridgeGroup.rotation.y = Math.atan2(bx, bz) + ((br.angleDeg ?? 0) * Math.PI) / 180;

      const pylonMat = new THREE.MeshStandardMaterial({ color: 0x7b838e, roughness: 0.72, metalness: 0.24 });
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 11.4, 0.65), pylonMat);
      pylon.position.set(-4.5, 5.7, 0);
      pylon.rotation.z = -0.14;
      bridgeGroup.add(pylon);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(44, 0.36, 2.0), basaltSidewalkMat);
      deck.position.set(0, 1.9, 0);
      bridgeGroup.add(deck);

      const cableMat = new THREE.MeshBasicMaterial({
        color: 0xd8b878,
        transparent: true,
        opacity: 0.55,
      });
      for (let c = 0; c < 6; c++) {
        const cable = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 7.6 + c * 1.15, 4),
          cableMat,
        );
        cable.position.set(-1.5 + c * 2.1, 5.3 - c * 0.38, 0);
        cable.rotation.z = 0.58 + c * 0.08;
        bridgeGroup.add(cable);
      }
      proceduralFallbackGroup.add(bridgeGroup);
    }

    if (arch.surroundings.hasMetroViaduct) {
      const metroZ = podiumD / 2 + 4.8;
      const railMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.84, metalness: 0.16 });
      const viaduct = new THREE.Mesh(new THREE.BoxGeometry(64, 0.42, 1.5), railMat);
      viaduct.position.set(0, 2.6, metroZ);
      viaduct.castShadow = true;
      fallbackRotatedContext.add(viaduct);

      const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(64, 0.12, 1.72), basaltSidewalkMat);
      viaductDeck.position.set(0, 2.84, metroZ);
      fallbackRotatedContext.add(viaductDeck);

      for (let p = -24; p <= 24; p += 12) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.6, 0.68), railMat);
        pier.position.set(p, 1.3, metroZ);
        fallbackRotatedContext.add(pier);
      }

      const trainMat = new THREE.MeshStandardMaterial({
        color: 0x4b5868,
        roughness: 0.5,
        metalness: 0.35,
      });
      const train = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.56, 0.8), trainMat);
      train.position.set(5.5, 3.18, metroZ);
      fallbackRotatedContext.add(train);

      const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.08, 0.83), bronzeMetalMat);
      trainStripe.position.set(5.5, 3.24, metroZ);
      fallbackRotatedContext.add(trainStripe);
    }

    // Dựng chính xác toàn bộ các toà tháp từ `arch.towers` với vật liệu cắt lớp riêng từng tháp (`clippingPlanes`)
    const facadeMaterials: THREE.MeshPhysicalMaterial[] = [];
    const crownMaterials: THREE.MeshStandardMaterial[] = [];
    const templateTextures: THREE.Texture[] = [];
    const interactiveMeshes: THREE.Mesh[] = [];
    const towerClippableMaterials = new Map<string, THREE.Material[]>();
    const sliceClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 999);

    arch.towers.forEach((tower) => {
      const dims = towerWorldDims(tower);
      const colors = getTowerColors(tower.facade);
      const clipList: THREE.Material[] = [];
      towerClippableMaterials.set(tower.code, clipList);

      const towerGroup = new THREE.Group();
      towerGroup.position.set(dims.x, PODIUM_TOP_Y, dims.z);
      towerGroup.rotation.y = dims.rotationY;

      addContactShadow(dims.x, PODIUM_TOP_Y + 0.02, dims.z, dims.width * 1.68, dims.depth * 1.68);

      const { map, emissiveMap, roughnessMap, bumpMap } = createFacadeTextures(
        hashSeed(`${projectSlug}-${tower.code}`),
        colors.glassHex,
        colors.accentHex,
        colors.spandrelHex,
        maxAniso,
      );

      const balconyGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0x8bc4dc,
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1.0,
        envMapIntensity: 1.4,
      });
      const slabBandMat = new THREE.MeshStandardMaterial({
        color: tower.facade === "travertine-glass" ? 0xd2c8b6 : 0xbab09e,
        roughness: 0.62,
        metalness: 0.18,
      });
      const structuralColumnMat = new THREE.MeshStandardMaterial({
        color: tower.facade === "travertine-glass" ? 0xdad0be : 0xcbc0ae,
        roughness: 0.74,
        metalness: 0.08,
      });
      const darkMullionMat = new THREE.MeshPhysicalMaterial({
        color: 0x25211d,
        roughness: 0.28,
        metalness: 0.86,
        clearcoat: 0.55,
        envMapIntensity: 1.35,
      });
      const towerBronzeMat = bronzeMetalMat.clone();
      const towerSoffitMat = warmWoodSoffitMat.clone();
      const towerBasaltMat = basaltDeckMat.clone();
      const towerSlateMat = darkSlatePodiumMat.clone();
      const towerCrownMat = new THREE.MeshStandardMaterial({
        color: 0x6e5a3a,
        roughness: 0.28,
        metalness: 0.82,
        emissive: new THREE.Color(colors.accentHex),
        emissiveIntensity: 0.38,
      });
      crownMaterials.push(towerCrownMat);

      clipList.push(
        balconyGlassMat,
        slabBandMat,
        structuralColumnMat,
        darkMullionMat,
        towerBronzeMat,
        towerSoffitMat,
        towerBasaltMat,
        towerSlateMat,
        towerCrownMat,
      );

      const totalH = dims.shaftHeight;
      const tierCount = Math.max(1, Math.min(7, dims.residentialFloors));
      const tierH = totalH / tierCount;

      for (let i = 0; i < tierCount; i++) {
        const minRes = Math.max(1, Math.round((i / tierCount) * dims.residentialFloors) + 1);
        const maxRes = Math.max(minRes, Math.round(((i + 1) / tierCount) * dims.residentialFloors));
        const isPenthouseTier = tower.crownType !== "helipad-spire" && tierCount >= 3 && i === tierCount - 1;
        const baseTaper =
          tower.crownType === "helipad-spire" ? 1 - i * 0.072 : isPenthouseTier ? 0.9 : 1;

        const w = dims.width * baseTaper;
        const d = dims.depth * baseTaper;
        const yCenter = i * tierH + tierH / 2;

        const cloneTex = (t: THREE.CanvasTexture) => {
          const ct = t.clone();
          ct.needsUpdate = true;
          ct.repeat.set(1, 0.5);
          ct.offset.set(0, (i * 0.17) % 1);
          return ct;
        };

        const facadeMat = new THREE.MeshPhysicalMaterial({
          map: cloneTex(map),
          emissiveMap: cloneTex(emissiveMap),
          roughnessMap: cloneTex(roughnessMap),
          bumpMap: cloneTex(bumpMap),
          bumpScale: 0.025,
          emissive: new THREE.Color(0xffdfa8),
          emissiveIntensity: 0.58,
          roughness: 0.12,
          metalness: 0.36,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
          reflectivity: 0.96,
          envMapIntensity: 1.45,
        });
        facadeMaterials.push(facadeMat);
        clipList.push(facadeMat);

        const tierMesh = new THREE.Mesh(new THREE.BoxGeometry(w, tierH - 0.02, d), facadeMat);
        tierMesh.position.y = yCenter;
        tierMesh.castShadow = true;
        tierMesh.receiveShadow = true;
        tierMesh.userData = { tower };
        towerGroup.add(tierMesh);
        interactiveMeshes.push(tierMesh);

        // Gờ sàn từng tầng & ban công kính Low-E
        for (let rf = minRes; rf <= maxRes; rf++) {
          const fy = (rf - 1) * FLOOR_HEIGHT_WORLD;
          const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.032, d + 0.08), slabBandMat);
          slab.position.y = fy;
          towerGroup.add(slab);

          if (tower.crownType !== "helipad-spire") {
            const balW = w * 0.52;
            const balDepth = 0.24;
            const shiftX = (Math.floor(rf / 2) % 2 === 0 ? -1 : 1) * w * 0.14;

            for (const dirZ of [1, -1]) {
              const bz = dirZ * (d / 2 + balDepth / 2 - 0.02);
              const railZ = dirZ * (d / 2 + balDepth - 0.03);
              const balDeck = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.032, balDepth), slabBandMat);
              balDeck.position.set(shiftX, fy, bz);
              const balSoffit = new THREE.Mesh(
                new THREE.BoxGeometry(balW - 0.04, 0.012, balDepth - 0.03),
                towerSoffitMat,
              );
              balSoffit.position.set(shiftX, fy - 0.02, bz);
              const balRail = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.14, 0.022), balconyGlassMat);
              balRail.position.set(shiftX, fy + 0.085, railZ);
              const balHandrail = new THREE.Mesh(
                new THREE.BoxGeometry(balW + 0.02, 0.02, 0.032),
                towerBronzeMat,
              );
              balHandrail.position.set(shiftX, fy + 0.155, railZ);
              towerGroup.add(balDeck, balSoffit, balRail, balHandrail);
            }
          }
        }
      }

      // 4 trụ góc kiến trúc
      if (tower.crownType !== "helipad-spire") {
        const mainColumnH = ((tierCount - 1) / tierCount) * totalH;
        const cornerOffsets: [number, number][] = [
          [-dims.width / 2 + 0.08, -dims.depth / 2 + 0.08],
          [dims.width / 2 - 0.08, -dims.depth / 2 + 0.08],
          [-dims.width / 2 + 0.08, dims.depth / 2 - 0.08],
          [dims.width / 2 - 0.08, dims.depth / 2 - 0.08],
        ];
        for (const [cx, cz] of cornerOffsets) {
          const cornerCol = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, mainColumnH, 0.24),
            structuralColumnMat,
          );
          cornerCol.position.set(cx, mainColumnH / 2, cz);
          cornerCol.castShadow = true;
          towerGroup.add(cornerCol);
        }
      }

      // Vương miện mái (Crown) đồng bộ 1:1 với `tower.crownType`
      const topTaper = tower.crownType === "helipad-spire" ? 0.56 : 0.9;
      const topW = dims.width * topTaper;
      const topD = dims.depth * topTaper;

      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(topW + 0.08, 0.1, topD + 0.08), towerBasaltMat);
      roofDeck.position.y = totalH + 0.05;
      towerGroup.add(roofDeck);

      const crownCove = new THREE.Mesh(new THREE.BoxGeometry(topW * 0.9, 0.04, topD * 0.9), towerCrownMat);
      crownCove.position.y = totalH + 0.12;
      towerGroup.add(crownCove);

      const mechW = topW * 0.68;
      const mechD = topD * 0.62;
      const mechH = 0.65;
      const mechCore = new THREE.Mesh(new THREE.BoxGeometry(mechW, mechH, mechD), towerSlateMat);
      mechCore.position.y = totalH + 0.1 + mechH / 2;
      towerGroup.add(mechCore);

      const pergolaRing = new THREE.Mesh(
        new THREE.BoxGeometry(mechW + 0.24, 0.05, mechD + 0.24),
        towerBronzeMat,
      );
      pergolaRing.position.y = totalH + 0.1 + mechH + 0.05;
      towerGroup.add(pergolaRing);

      if (tower.crownType === "helipad-spire") {
        const spireBase = new THREE.Mesh(
          new THREE.BoxGeometry(topW * 0.42, 0.55, topD * 0.42),
          towerCrownMat,
        );
        spireBase.position.y = totalH + 1.05;
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.15, 3.6, 8), towerCrownMat);
        spire.position.y = totalH + 3.0;
        towerGroup.add(spireBase, spire);
      }

      templateTextures.push(map, emissiveMap, roughnessMap, bumpMap);
      projectGroup.add(towerGroup);
    });

    // MẶT CẮT SÀN 3D ĐA PHÂN KHU CĂN HỘ (Color-Coded Multi-Unit Floorplate + Emissive Quadrant Frame)
    const floorplateCanvas = document.createElement("canvas");
    floorplateCanvas.width = 512;
    floorplateCanvas.height = 512;
    const floorplateTex = new THREE.CanvasTexture(floorplateCanvas);
    floorplateTex.colorSpace = THREE.SRGBColorSpace;
    floorplateTex.anisotropy = maxAniso;

    const floorSliceGroup = new THREE.Group();
    floorSliceGroup.visible = false;

    const sliceSlabMat = new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      emissive: new THREE.Color(0xd4b06a),
      emissiveIntensity: 0.22,
      roughness: 0.38,
      metalness: 0.35,
    });
    const sliceSlab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 1), sliceSlabMat);
    sliceSlab.position.y = -0.08;
    floorSliceGroup.add(sliceSlab);

    const floorplateMat = new THREE.MeshBasicMaterial({
      map: floorplateTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const floorplatePlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorplateMat);
    floorplatePlane.rotation.x = -Math.PI / 2;
    floorplatePlane.position.y = 0.015;
    floorSliceGroup.add(floorplatePlane);

    const sliceOuterEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 0.2, 1.03)),
      new THREE.LineBasicMaterial({ color: 0xfff0c2 }),
    );
    sliceOuterEdges.position.y = -0.06;
    floorSliceGroup.add(sliceOuterEdges);

    // Khung 3D phát sáng đồng Champagne làm nổi bật đúng góc phần tư loại căn đang chọn (NW/NE/SW/SE/FULL)
    const quadrantFrameGroup = new THREE.Group();
    const quadFillMat = new THREE.MeshStandardMaterial({
      color: 0xf5d996,
      emissive: new THREE.Color(0xe6b44c),
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.32,
      roughness: 0.2,
      metalness: 0.5,
    });
    const quadFill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.28, 1), quadFillMat);
    const quadEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 0.3, 1.02)),
      new THREE.LineBasicMaterial({ color: 0xfff8dc }),
    );
    quadrantFrameGroup.add(quadFill, quadEdges);
    quadrantFrameGroup.position.y = 0.16;
    floorSliceGroup.add(quadrantFrameGroup);
    projectGroup.add(floorSliceGroup);

    let lockedBand: FloorBandMeta | null = null;
    let currentSliceCutY = 999;

    function applyFloorSliceVisuals(band: FloorBandMeta | null, unitType: TowerUnitTypeSpec | null) {
      // Gỡ mặt cắt cũ trên mọi tháp
      towerClippableMaterials.forEach((mats) => {
        for (const m of mats) {
          m.clippingPlanes = [];
        }
      });

      if (!band) {
        floorSliceGroup.visible = false;
        currentSliceCutY = 999;
        return;
      }

      const tower = arch.towers.find((t) => t.code === band.towerCode) ?? arch.towers[0];
      const cutY = band.slabTopY + 0.02;
      currentSliceCutY = cutY;
      sliceClipPlane.constant = cutY;

      const selectedMats = towerClippableMaterials.get(band.towerCode) ?? [];
      for (const m of selectedMats) {
        m.clippingPlanes = [sliceClipPlane];
      }

      paintFloorplateCanvas(
        floorplateCanvas,
        band.zoneKind,
        tower.unitTypes,
        band.zoneKind === "podium" ? null : (unitType?.code ?? null),
      );
      floorplateTex.needsUpdate = true;

      floorSliceGroup.visible = true;
      floorSliceGroup.position.set(band.localCenter[0], band.slabTopY + 0.02, band.localCenter[2]);
      floorSliceGroup.rotation.y = band.rotationY;

      const sw = band.slabWidth + 0.24;
      const sd = band.slabDepth + 0.24;
      sliceSlab.scale.set(sw, 1, sd);
      floorplatePlane.scale.set(sw * 0.96, sd * 0.96, 1);
      sliceOuterEdges.scale.set(sw, 1, sd);

      // Định vị khung 3D phát sáng cho góc phần tư căn đang chọn
      if (band.zoneKind === "podium") {
        quadrantFrameGroup.visible = false;
      } else {
        quadrantFrameGroup.visible = true;
        const quad: FloorQuadrant =
          band.zoneKind === "penthouse" ? "FULL" : (unitType?.quadrant ?? "NE");
        const innerW = sw * 0.92;
        const innerD = sd * 0.92;
        if (quad === "FULL") {
          quadrantFrameGroup.position.set(0, 0.16, 0);
          quadrantFrameGroup.scale.set(innerW, 1, innerD);
        } else {
          const qw = innerW * 0.48;
          const qd = innerD * 0.48;
          const qx = quad === "NW" || quad === "SW" ? -innerW * 0.25 : innerW * 0.25;
          const qz = quad === "NW" || quad === "NE" ? -innerD * 0.25 : innerD * 0.25;
          quadrantFrameGroup.position.set(qx, 0.16, qz);
          quadrantFrameGroup.scale.set(qw, 1, qd);
        }
      }
    }

    const desiredCamPos = new THREE.Vector3(18 * camScale, 18.5 * camScale, 28 * camScale);
    const desiredTarget = new THREE.Vector3(0, 4.8 * heightScale, 0);
    let cameraAnimating = false;

    const onControlStart = () => {
      cameraAnimating = false;
    };
    controls.addEventListener("start", onControlStart);

    function applyMood(nextMood: LightingMood) {
      skyMat.map = skyTextures[nextMood];
      skyMat.needsUpdate = true;

      if (nextMood === "day") {
        fog.color.setHex(0x8899aa);
        fog.density = 0.0026 / camScale;
        scene.environmentIntensity = 1.18;
        hemiLight.color.setHex(0xf2f7fc);
        hemiLight.groundColor.setHex(0x2a323d);
        hemiLight.intensity = 1.08;
        sunLight.color.setHex(0xfff6e8);
        sunLight.intensity = 2.4;
        sunLight.position.set(24 * camScale, 34 * camScale, 20 * camScale);
        rimLight.color.setHex(0xb8d6f4);
        rimLight.intensity = 0.55;
        waterCourtLight.intensity = 0.35;
        facadeMaterials.forEach((m) => {
          m.emissiveIntensity = 0.16;
        });
        crownMaterials.forEach((m) => {
          m.emissiveIntensity = 0.22;
        });
        lobbyGlassMat.emissiveIntensity = 0.28;
        poolWaterMat.emissiveIntensity = 0.22;
        waterMat.emissiveIntensity = 0.12;
        satGroundMat.color.setHex(0xffffff);
      } else if (nextMood === "sunset") {
        fog.color.setHex(0x0d131d);
        fog.density = 0.0038 / camScale;
        scene.environmentIntensity = 0.96;
        hemiLight.color.setHex(0xffe6c4);
        hemiLight.groundColor.setHex(0x141a24);
        hemiLight.intensity = 0.78;
        sunLight.color.setHex(0xffc98c);
        sunLight.intensity = 2.45;
        sunLight.position.set(28 * camScale, 20 * camScale, 20 * camScale);
        rimLight.color.setHex(0x749ad0);
        rimLight.intensity = 0.72;
        waterCourtLight.intensity = 1.35;
        facadeMaterials.forEach((m) => {
          m.emissiveIntensity = 0.68;
        });
        crownMaterials.forEach((m) => {
          m.emissiveIntensity = 0.78;
        });
        lobbyGlassMat.emissiveIntensity = 0.68;
        poolWaterMat.emissiveIntensity = 0.48;
        waterMat.emissiveIntensity = 0.24;
        satGroundMat.color.setHex(0xd8d2c8);
      } else {
        fog.color.setHex(0x060a12);
        fog.density = 0.0046 / camScale;
        scene.environmentIntensity = 0.62;
        hemiLight.color.setHex(0x4c6fa3);
        hemiLight.groundColor.setHex(0x0c1018);
        hemiLight.intensity = 0.52;
        sunLight.color.setHex(0x8ab4f8);
        sunLight.intensity = 1.12;
        sunLight.position.set(-20 * camScale, 26 * camScale, 22 * camScale);
        rimLight.color.setHex(0x4876b8);
        rimLight.intensity = 0.65;
        waterCourtLight.intensity = 2.4;
        facadeMaterials.forEach((m) => {
          m.emissiveIntensity = 1.28;
        });
        crownMaterials.forEach((m) => {
          m.emissiveIntensity = 1.35;
        });
        lobbyGlassMat.emissiveIntensity = 1.15;
        poolWaterMat.emissiveIntensity = 0.85;
        waterMat.emissiveIntensity = 0.34;
        satGroundMat.color.setHex(0x8a95a8);
      }
    }

    function applyCameraPreset(preset: CameraPresetId) {
      if (preset === "overview") {
        desiredCamPos.set(18 * camScale, 18.5 * camScale, 28 * camScale);
        desiredTarget.set(0, 4.8 * heightScale, 0);
      } else if (preset === "podium") {
        desiredCamPos.set(10.5 * Math.max(1, podiumW / 32), 7.2, 16.5 * Math.max(1, podiumD / 20));
        desiredTarget.set(0, 2.2, 0);
      } else {
        // Góc nhìn từ trên cao Bắc-lên-trên (`-Z = Bắc`, `+X = Đông`) khớp 1:1 bản đồ vệ tinh MapLibre
        desiredCamPos.set(0, 38 * camScale, 8.5 * camScale);
        desiredTarget.set(0, 0, 0);
      }
      cameraAnimating = true;
    }

    const alignNorthUp = () => {
      // Đặt camera ở hướng Nam (+Z) nhìn thẳng về hướng Bắc thật (-Z) khớp tuyệt đối nền vệ tinh
      controls.autoRotate = false;
      setAutoRotate(false);
      desiredTarget.set(0, 3.6 * heightScale, 0);
      desiredCamPos.set(0, 22 * camScale, 26 * camScale);
      cameraAnimating = true;
    };

    applyMood(mood);
    if (selectedFloor) {
      lockedBand = selectedFloor;
      applyFloorSliceVisuals(selectedFloor, selectedUnitSpec);
    }

    sceneApiRef.current = {
      setMood: applyMood,
      setCameraPreset: applyCameraPreset,
      setAutoRotate: (enabled: boolean) => {
        controls.autoRotate = enabled && !prefersReducedMotion;
      },
      alignNorthUp,
      focusFloor: (band: FloorBandMeta | null, unitType: TowerUnitTypeSpec | null) => {
        lockedBand = band;
        applyFloorSliceVisuals(band, unitType);
        if (band) {
          // Góc nhìn nghiêng từ trên xuống để thấy rõ cả 4 góc phần tư căn hộ trên mặt sàn cắt lớp
          desiredTarget.set(band.worldCenter[0] * 0.45, band.slabTopY + 0.4, band.worldCenter[2] * 0.45);
          desiredCamPos.set(
            band.worldCenter[0] * 0.45 + 15.5,
            band.slabTopY + 12.2,
            band.worldCenter[2] * 0.45 + 17.5,
          );
          cameraAnimating = true;
        }
      },
      focusAmenity: (amenity: AmenityHotspot) => {
        desiredCamPos.set(amenity.camPos[0], amenity.camPos[1], amenity.camPos[2]);
        desiredTarget.set(amenity.camTarget[0], amenity.camTarget[1], amenity.camTarget[2]);
        cameraAnimating = true;
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const getHitFloorBand = (clientX: number, clientY: number): FloorBandMeta | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);

      for (const hit of hits) {
        const tower = hit.object.userData.tower as ProjectTowerSpec | undefined;
        if (!tower) continue;
        if (lockedBand && lockedBand.towerCode === tower.code && hit.point.y > currentSliceCutY + 0.08) {
          continue;
        }
        const resFloor = Math.max(1, Math.ceil((hit.point.y - PODIUM_TOP_Y) / FLOOR_HEIGHT_WORLD));
        const exactFloor = Math.min(tower.floors, tower.podiumFloors + resFloor);
        return computeFloorBandMeta(tower, exactFloor, arch.bearingDeg);
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const hoverBand = getHitFloorBand(e.clientX, e.clientY);
      canvas.style.cursor = hoverBand ? "pointer" : "grab";
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 6) return;

      const hitBand = getHitFloorBand(e.clientX, e.clientY);
      if (hitBand) {
        const tower = arch.towers.find((t) => t.code === hitBand.towerCode) ?? arch.towers[0];
        const nextCode: UnitTypeCode =
          hitBand.zoneKind === "penthouse" ? "penthouse" : "2pn";
        const nextUnit = tower.unitTypes.find((u) => u.code === nextCode) ?? tower.unitTypes[0];

        lockedBand = hitBand;
        applyFloorSliceVisuals(hitBand, nextUnit);
        setSelectedTowerCode(hitBand.towerCode);
        setSelectedUnitCode(nextUnit.code);
        setSelectedFloor(hitBand);
        setActiveAmenityId(null);
        desiredTarget.set(
          hitBand.worldCenter[0] * 0.45,
          hitBand.slabTopY + 0.4,
          hitBand.worldCenter[2] * 0.45,
        );
        desiredCamPos.set(
          hitBand.worldCenter[0] * 0.45 + 15.5,
          hitBand.slabTopY + 12.2,
          hitBand.worldCenter[2] * 0.45 + 17.5,
        );
        cameraAnimating = true;
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      const hitBand = getHitFloorBand(e.clientX, e.clientY);
      if (hitBand) {
        const tower = arch.towers.find((t) => t.code === hitBand.towerCode) ?? arch.towers[0];
        const nextCode: UnitTypeCode = hitBand.zoneKind === "penthouse" ? "penthouse" : "2pn";
        const nextUnit = tower.unitTypes.find((u) => u.code === nextCode) ?? tower.unitTypes[0];
        setSelectedTowerCode(hitBand.towerCode);
        setSelectedUnitCode(nextUnit.code);
        setSelectedFloor(hitBand);
        setUnitModalOpen(true);
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("dblclick", onDoubleClick);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 320);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Trong không gian chuẩn Web Mercator Bắc-lên-trên, hướng Bắc thật luôn là (0, 0, -1)
    const trueNorthX = 0;
    const trueNorthZ = -1;
    const projVec = new THREE.Vector3();
    let rafId = 0;
    let lastTime = performance.now();

    const renderLoop = (now: number) => {
      rafId = requestAnimationFrame(renderLoop);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      waterRippleTex.offset.x = (waterRippleTex.offset.x + dt * 0.022) % 1;
      waterRippleTex.offset.y = (waterRippleTex.offset.y + dt * 0.012) % 1;
      poolWaterMat.roughness = 0.06 + Math.sin(now * 0.002) * 0.02;

      if (cameraAnimating) {
        camera.position.lerp(desiredCamPos, 1 - Math.exp(-5.2 * dt));
        controls.target.lerp(desiredTarget, 1 - Math.exp(-5.2 * dt));
        if (
          camera.position.distanceTo(desiredCamPos) < 0.08 &&
          controls.target.distanceTo(desiredTarget) < 0.08
        ) {
          cameraAnimating = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Đồng bộ La bàn hướng Bắc thật (`Bắc / N`) theo góc xoay camera Three.js
      if (compassNeedleRef.current) {
        const fx = controls.target.x - camera.position.x;
        const fz = controls.target.z - camera.position.z;
        const fLen = Math.hypot(fx, fz);
        if (fLen > 0.001) {
          const fnX = fx / fLen;
          const fnZ = fz / fLen;
          const rightX = -fnZ;
          const rightZ = fnX;
          const northUp = trueNorthX * fnX + trueNorthZ * fnZ;
          const northRight = trueNorthX * rightX + trueNorthZ * rightZ;
          const deg = Math.round((Math.atan2(northRight, northUp) * 180) / Math.PI);
          compassNeedleRef.current.style.transform = `rotate(${deg}deg)`;
        }
      }

      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (cw > 0 && ch > 0) {
        for (let i = 0; i < amenities.length; i++) {
          const btn = hotspotBtnRefs.current[i];
          if (!btn) continue;
          const am = amenities[i];
          projVec.set(am.worldPos[0], am.worldPos[1], am.worldPos[2]);
          projVec.project(camera);
          const behind = projVec.z > 1;
          const sx = (projVec.x * 0.5 + 0.5) * cw;
          const sy = (-projVec.y * 0.5 + 0.5) * ch;
          const visible = !behind && sx > 44 && sx < cw - 44 && sy > 58 && sy < ch - 84;
          btn.style.opacity = visible ? "1" : "0";
          btn.style.pointerEvents = visible ? "auto" : "none";
          btn.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
        }
      }
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      satGround.cancel();
      resizeObserver.disconnect();
      controls.removeEventListener("start", onControlStart);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      sceneApiRef.current = null;
      controls.dispose();
      envRT.dispose();
      Object.values(skyTextures).forEach((tex) => tex.dispose());
      templateTextures.forEach((tex) => tex.dispose());
      satGround.texture.dispose();
      floorplateTex.dispose();
      contactShadowTex.dispose();
      waterRippleTex.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amenities, arch, groundSpanM, parcelFootprint, projectName, projectSlug]);

  useEffect(() => {
    sceneApiRef.current?.setMood(mood);
  }, [mood]);

  useEffect(() => {
    sceneApiRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  const handlePresetChange = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    sceneApiRef.current?.setCameraPreset(preset);
  };

  const handleDismissFloor = () => {
    setSelectedFloor(null);
    setActiveAmenityId(null);
    sceneApiRef.current?.focusFloor(null, null);
  };

  const activeAmenity = amenities.find((a) => a.id === activeAmenityId) ?? null;

  return (
    <section
      aria-label={`Mô hình kiến trúc 3D tương tác ${projectName}`}
      className="min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card"
    >
      {/* Editorial Section Header + Interactive Journey Breadcrumb */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFE0] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#1E1910]">
              <Sparkles className="size-3.5 text-[#8A6728]" aria-hidden />
              Sa bàn Digital Twin Vệ tinh · {arch.towers.length} Toà tháp đồng bộ GIS
            </p>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={handleDismissFloor}
                className={cn(
                  "transition hover:underline",
                  !selectedFloor ? "font-bold text-foreground" : "text-muted",
                )}
              >
                Toàn khu 3D
              </button>
              <ChevronRight className="size-3 text-muted" aria-hidden />
              <button
                type="button"
                onClick={() => {
                  if (!selectedFloor) {
                    selectTowerAndFloor(
                      activeTower.code,
                      getRepresentativeFloorForUnitType(activeTower, selectedUnitSpec),
                    );
                  }
                }}
                className={cn(
                  "transition hover:underline",
                  selectedFloor && !unitModalOpen ? "font-bold text-foreground" : "text-muted",
                )}
              >
                Cắt lớp Tầng
              </button>
              <ChevronRight className="size-3 text-muted" aria-hidden />
              <button
                type="button"
                onClick={() => openUnitInteriorModal()}
                className={cn(
                  "transition hover:underline",
                  unitModalOpen ? "font-bold text-brand-strong" : "text-muted",
                )}
              >
                Nội thất Căn hộ 2D/3D
              </button>
            </div>
          </div>

          <h2 className="mt-2 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Mô hình kiến trúc 3D tương tác (WebGL)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
            Đặt trực tiếp {arch.towers.length} toà tháp {projectName} ({district}, {city}) lên ảnh vệ tinh thực tế khóa
            hướng Bắc thật. Kéo thanh <strong>Cắt lớp cao độ</strong> hoặc bấm chọn bất kỳ loại hình căn hộ (1PN · 2PN ·
            3PN · Sky Penthouse) để xem mặt bằng phân khu trực tiếp trên tầng.
          </p>
        </div>

        {/* Lighting Mood Selector */}
        <div
          role="group"
          aria-label="Chế độ ánh sáng 3D"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface-2 p-1 text-xs font-semibold"
        >
          {(
            [
              { id: "day", label: "Ban ngày", icon: Sun },
              { id: "sunset", label: "Hoàng hôn", icon: Sunset },
              { id: "night", label: "Ban đêm", icon: Moon },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mood === id}
              onClick={() => setMood(id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                mood === id ? "bg-brand text-white shadow-sm" : "text-foreground hover:bg-surface",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Spec Strip Above Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2/55 px-5 py-2 text-xs sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-bold uppercase tracking-wider text-brand-strong">{developer}</span>
          <span className="text-muted" aria-hidden>
            ·
          </span>
          <span className="truncate font-semibold text-foreground">{projectName}</span>
          <span className="hidden rounded-full border border-border bg-surface px-2 py-0.5 text-[10.5px] font-medium text-muted sm:inline-flex">
            {satelliteLoaded ? "Ảnh vệ tinh Esri thực tế" : "Nền quy hoạch GIS 1/500"} · Phương vị {arch.bearingDeg}°
          </span>
        </div>
        <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-bold text-foreground">
          Từ {formatPrice(priceFromPerM2)}/m²
        </span>
      </div>

      {/* 3D WebGL Viewport */}
      <div className="relative h-[460px] w-full overflow-hidden bg-[#0B0F17] sm:h-[550px]">
        {webglUnavailable ? (
          <FallbackTowerElevation
            projectName={projectName}
            developer={developer}
            priceFromPerM2={priceFromPerM2}
            scale={scale}
            mood={mood}
            towers={arch.towers}
            onScrollToMatrix={() => scrollToUnitMatrix()}
          />
        ) : (
          <>
            <div ref={containerRef} className="h-full w-full" />

            {/* Top-Left Live True-North Compass Synced to Camera Orbit */}
            <button
              type="button"
              onClick={() => sceneApiRef.current?.alignNorthUp()}
              title="Căn chỉnh góc nhìn hướng Bắc thật khớp bản đồ vệ tinh bên dưới"
              className="absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0E1218]/92 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-[#E6C783]"
            >
              <span
                ref={compassNeedleRef}
                aria-hidden
                className="relative grid size-5 place-items-center rounded-full border border-[#D4B06A]/70 bg-[#171E2B]"
              >
                <span className="h-2.5 w-0 border-x-[4px] border-b-[9px] border-x-transparent border-b-[#F59E0B]" />
              </span>
              <span className="tracking-wide">Bắc / N</span>
            </button>

            {/* Projected 3D Floating Amenity Hotspots */}
            {showHotspots && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {amenities.map((am, idx) => {
                  const isSelected = activeAmenityId === am.id;
                  return (
                    <button
                      key={am.id}
                      ref={(el) => {
                        hotspotBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedFloor(null);
                        sceneApiRef.current?.focusFloor(null, null);
                        setActiveAmenityId(isSelected ? null : am.id);
                        if (!isSelected) {
                          sceneApiRef.current?.focusAmenity(am);
                        }
                      }}
                      style={{ left: 0, top: 0, opacity: 0 }}
                      className={cn(
                        "absolute z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md transition-colors",
                        isSelected
                          ? "border-[#F3D48B] bg-[#D4B06A] text-[#141619]"
                          : "border-[#D4B06A]/55 bg-[#0E1218]/90 text-white hover:border-[#F3D48B] hover:bg-[#1A212C]",
                      )}
                    >
                      <MapPin className="size-3 text-[#E6C783]" aria-hidden />
                      <span>{am.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Top-right Camera Presets, Hotspot Toggle & Auto-Rotate */}
            <div className="absolute right-3 top-3 z-20 flex max-w-[calc(100%-8.5rem)] flex-wrap items-center justify-end gap-1.5">
              {(
                [
                  { id: "overview", label: "Toàn cảnh", icon: Eye },
                  { id: "podium", label: "Khối đế", icon: Building2 },
                  { id: "aerial", label: "Trên cao", icon: Layers },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={cameraPreset === id}
                  onClick={() => handlePresetChange(id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition sm:px-3 sm:text-xs",
                    cameraPreset === id
                      ? "border-[#E6C783] bg-[#D4B06A] text-[#141619]"
                      : "border-white/20 bg-[#0E1218]/90 text-white hover:bg-[#1A212C]",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  <span>{label}</span>
                </button>
              ))}

              <button
                type="button"
                aria-pressed={showHotspots}
                onClick={() => setShowHotspots((v) => !v)}
                className={cn(
                  "hidden items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition md:inline-flex",
                  showHotspots
                    ? "border-[#E6C783]/70 bg-[#1B222E]/95 text-[#F5D996]"
                    : "border-white/20 bg-[#0E1218]/90 text-white hover:bg-[#1A212C]",
                )}
              >
                <MapPin className="size-3.5" aria-hidden />
                <span>Tiện ích 3D</span>
              </button>

              <button
                type="button"
                aria-pressed={autoRotate}
                onClick={() => setAutoRotate((v) => !v)}
                aria-label={autoRotate ? "Dừng xoay mô hình 3D" : "Tự xoay mô hình 3D"}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#0E1218]/90 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-[#1A212C] sm:px-3 sm:text-xs"
              >
                {autoRotate ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
                <span className="hidden sm:inline">{autoRotate ? "Dừng xoay" : "Tự xoay"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handlePresetChange("overview");
                  handleDismissFloor();
                }}
                aria-label="Đặt lại góc nhìn ban đầu"
                className="grid size-8 place-items-center rounded-full border border-white/20 bg-[#0E1218]/90 text-white backdrop-blur-md transition hover:bg-[#1A212C]"
              >
                <RotateCcw className="size-3.5" aria-hidden />
              </button>
            </div>

            {/* Bottom Floating Floor & 4-Unit-Type Interactive Inspector Card */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-end justify-between gap-3">
              {selectedFloor ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-auto w-full max-w-lg rounded-2xl border border-[#D4B06A]/75 bg-[#0B0F17]/95 p-3.5 text-white shadow-2xl backdrop-blur-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4B06A] px-2.5 py-0.5 text-[11px] font-bold text-[#141619]">
                          {selectedFloor.towerName} · Tầng {selectedFloor.floor}
                        </span>
                        <span className="rounded-full border border-[#F5D996]/35 bg-[#1B2434] px-2 py-0.5 text-[10px] font-semibold text-[#F5D996]">
                          {getFloorBandHeading(selectedFloor.zoneKind, selectedFloor.podiumFloors)}
                        </span>
                        <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                          Cao độ +{selectedFloor.elevationMeters}m
                        </span>
                      </div>

                      {selectedFloor.zoneKind === "podium" ? (
                        <div className="mt-1.5 space-y-0.5">
                          <p className="text-sm font-bold text-[#F5D996]">
                            Khối đế Thương mại &amp; Tiện ích cư dân (T1–T{selectedFloor.podiumFloors})
                          </p>
                          <p className="text-[11px] text-white/80">
                            Sảnh Concierge 5★ · Hồ bơi muối khoáng · Gym &amp; Lounge. Chọn loại căn bên dưới để nhảy tới tầng căn hộ.
                          </p>
                        </div>
                      ) : (
                        <>
                          <p className="mt-1.5 text-sm font-bold tabular-nums text-white">
                            Từ {formatPrice(activePricing.totalPriceVnd)}
                            <span className="ml-1.5 text-[11px] font-medium text-white/85">
                              (~{formatPrice(activePricing.pricePerM2Vnd)}/m² · {selectedUnitSpec.areaM2}m² ·{" "}
                              {selectedUnitSpec.quadrant === "FULL"
                                ? "Toàn sàn đỉnh tháp"
                                : `Góc ${selectedUnitSpec.quadrant}`}
                              )
                            </span>
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-white/85">
                            {selectedUnitSpec.viewNote}
                          </p>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleDismissFloor}
                      aria-label="Đóng thông tin tầng"
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>

                  {/* ALL 4 Unit Types — Truly Interactive Floorplate + Slider Snap Buttons */}
                  <div
                    role="group"
                    aria-label="Chọn 1 trong 4 loại hình căn hộ trên mặt cắt tầng"
                    className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/12 pt-2.5"
                  >
                    {activeTowerForUnit.unitTypes.map((u) => {
                      const isActive =
                        selectedFloor.zoneKind !== "podium" && u.code === selectedUnitSpec.code;
                      const isOnCurrentFloor =
                        selectedFloor.floor >= u.floorMin && selectedFloor.floor <= u.floorMax;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => handleSelectUnitTypeChip(u)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                            isActive
                              ? "border-[#F5D996] bg-[#D4B06A]/30 text-[#FFF4D6] shadow-sm"
                              : isOnCurrentFloor
                                ? "border-white/25 bg-white/10 text-white hover:border-[#F5D996]/70 hover:bg-white/15"
                                : "border-white/15 bg-white/5 text-white/75 hover:border-[#F5D996]/70 hover:text-white",
                          )}
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: u.color }}
                            aria-hidden
                          />
                          <span>{u.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openUnitInteriorModal(selectedFloor)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#D4B06A] px-3.5 py-1.5 text-xs font-bold text-[#141619] shadow-lg transition hover:bg-[#E6C783]"
                    >
                      <DoorOpen className="size-3.5" aria-hidden />
                      <span>Vào xem không gian &amp; nội thất 3D →</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToUnitMatrix(selectedFloor, selectedUnitSpec)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <span>Xem bảng hàng tầng {selectedFloor.floor}</span>
                      <ArrowDownRight className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              ) : activeAmenity ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-auto w-full max-w-md rounded-2xl border border-[#D4B06A]/55 bg-[#0E1218]/95 p-3.5 text-white shadow-2xl backdrop-blur-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#D4B06A] px-2.5 py-0.5 text-[11px] font-bold text-[#141619]">
                        Tiện ích &amp; Cảnh quan · {activeAmenity.label}
                      </span>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/90">{activeAmenity.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveAmenityId(null)}
                      aria-label="Đóng thông tin tiện ích"
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex max-w-full items-center gap-2 rounded-2xl border border-white/15 bg-[#0E1218]/92 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-md sm:rounded-full">
                    <Compass className="size-3.5 shrink-0 text-[#E6C783]" aria-hidden />
                    <span>
                      Bấm vào tầng bất kỳ trên tháp 3D hoặc kéo <strong>Cắt lớp cao độ</strong> để xem đủ 4 loại căn (1PN · 2PN · 3PN · Penthouse)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openUnitInteriorModal()}
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#F5D996]/80 bg-[#D4B06A] px-3.5 py-2 text-xs font-bold text-[#141619] shadow-lg transition hover:bg-[#E6C783]"
                  >
                    <DoorOpen className="size-3.5" aria-hidden />
                    <span>Vào xem không gian &amp; nội thất 3D →</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Interactive Floor Slicer / Elevation Scrubber Bar + Quick 4-Unit-Type Jump Strip */}
      <div className="space-y-2.5 border-t border-border bg-surface px-5 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
            <SlidersHorizontal className="size-4 text-brand" aria-hidden />
            <label htmlFor={`floor-slicer-${projectSlug}`} className="cursor-pointer">
              Cắt lớp cao độ ({activeTower.name}):{" "}
              <strong className="text-brand-strong">
                {selectedFloor
                  ? `Tầng ${selectedFloor.floor} / ${activeTower.floors}`
                  : `Tất cả ${activeTower.floors} tầng`}
              </strong>
            </label>
            {selectedFloor && (
              <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted">
                {getFloorBandHeading(selectedFloor.zoneKind, selectedFloor.podiumFloors)}
              </span>
            )}
          </div>

          <div className="flex flex-1 items-center gap-3 sm:max-w-md">
            <span className="text-[11px] font-medium tabular-nums text-muted">T1</span>
            <input
              suppressHydrationWarning
              id={`floor-slicer-${projectSlug}`}
              type="range"
              min={0}
              max={activeTower.floors}
              step={1}
              value={selectedFloor?.towerCode === activeTower.code ? selectedFloor.floor : 0}
              onChange={(e) => {
                const nextFloor = Number(e.target.value);
                selectTowerAndFloor(activeTower.code, nextFloor === 0 ? null : nextFloor);
              }}
              className="h-2 flex-1 cursor-pointer accent-[#B8893D]"
            />
            <span className="text-[11px] font-medium tabular-nums text-muted">T{activeTower.floors}</span>
            <button
              type="button"
              aria-pressed={selectedFloor === null}
              onClick={handleDismissFloor}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition",
                selectedFloor === null
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-surface-2 text-foreground hover:border-brand/50",
              )}
            >
              Tất cả tầng
            </button>
          </div>
        </div>

        {/* Direct 4-Unit-Type Quick Slice Bar (always visible so users can inspect all 4 types in 1 click) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
          <span className="text-[11px] font-semibold text-muted">Chọn nhanh loại hình trên mặt cắt:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {activeTowerForUnit.unitTypes.map((u) => {
              const active =
                selectedFloor !== null &&
                selectedFloor.zoneKind !== "podium" &&
                selectedUnitSpec.code === u.code;
              return (
                <button
                  key={`quick-${u.id}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectUnitTypeChip(u)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                    active
                      ? "border-brand bg-brand text-white shadow-xs"
                      : "border-border bg-surface-2 text-foreground hover:border-brand/60 hover:bg-surface",
                  )}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: u.color }}
                    aria-hidden
                  />
                  <span>{u.label}</span>
                  <span className={cn("text-[10px]", active ? "text-white/85" : "text-muted")}>
                    ({u.floorMin === u.floorMax ? `T${u.floorMax}` : `T${u.floorMin}–T${u.floorMax}`})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Quick Tower Selector Strip (Synced 1:1 with `arch.towers`) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-2/60 px-5 py-3 text-xs sm:px-6">
        <span className="font-medium text-muted">
          Quy mô: <strong className="text-foreground">{scale}</strong>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {arch.towers.map((t) => {
            const isActive = (selectedFloor ? selectedFloor.towerCode : activeTower.code) === t.code;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  const defaultTarget =
                    selectedFloor && selectedFloor.floor <= t.floors
                      ? selectedFloor.floor
                      : getRepresentativeFloorForUnitType(
                          t,
                          t.unitTypes.find((u) => u.code === selectedUnitCode) ?? t.unitTypes[1] ?? t.unitTypes[0],
                        );
                  selectTowerAndFloor(t.code, defaultTarget);
                }}
                className={cn(
                  "rounded-full border px-3 py-1 text-[11px] font-semibold transition",
                  isActive
                    ? "border-brand bg-brand-soft text-brand-strong"
                    : "border-border bg-surface text-foreground hover:border-brand/50",
                )}
              >
                {t.name} ({t.floors} tầng)
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Full-Space CAD 2D & 3D Interior Modal for ALL 4 Unit Types */}
      {unitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Khám phá không gian & nội thất 3D ${selectedUnitSpec.label} – ${projectName}`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setUnitModalOpen(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-border bg-surface text-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-2/80 px-4 py-3.5 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#D4B06A] px-2.5 py-0.5 text-[11px] font-bold text-[#141619]">
                    {activeFloorForInterior.towerName} · Tầng {activeFloorForInterior.floor} (+
                    {activeFloorForInterior.elevationMeters}m)
                  </span>
                  <span className="text-xs font-bold text-brand-strong">
                    Từ {formatPrice(activePricing.totalPriceVnd)} (~{formatPrice(activePricing.pricePerM2Vnd)}/m²)
                  </span>
                </div>
                <h3 className="mt-1 truncate font-display text-base font-bold sm:text-lg">
                  {projectName} — {selectedUnitSpec.label}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPanoOverlayOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#D4B06A] px-3 py-1.5 text-xs font-bold text-[#141619] transition hover:bg-[#E6C783]"
                >
                  <Box className="size-3.5" aria-hidden />
                  <span>Panorama 360°</span>
                  <ArrowRight className="size-3" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
                  aria-label="Đóng cửa sổ nội thất 3D"
                  className="grid size-9 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:bg-surface-2"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            {/* 4-Unit-Type Switcher Strip inside Modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeTowerForUnit.unitTypes.map((u) => {
                  const active = u.code === selectedUnitSpec.code;
                  return (
                    <button
                      key={`modal-${u.id}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectUnitTypeChip(u)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-surface-2 text-foreground hover:border-brand/50",
                      )}
                    >
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: u.color }}
                        aria-hidden
                      />
                      <span>{u.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setUnitModalOpen(false);
                  scrollToUnitMatrix(activeFloorForInterior, selectedUnitSpec);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong hover:underline"
              >
                <span>Xem bảng hàng tầng {activeFloorForInterior.floor}</span>
                <ArrowDownRight className="size-3.5" aria-hidden />
              </button>
            </div>

            {/* Scrollable Body with Real CAD 2D & 3D Dollhouse FloorPlanExplorer */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <FloorPlanExplorer
                key={`modal-fp-${activeTowerForUnit.id}-${selectedUnitSpec.code}-${activeFloorForInterior.floor}`}
                area={selectedUnitSpec.areaM2}
                bedrooms={selectedUnitSpec.bedrooms}
                bathrooms={selectedUnitSpec.bathrooms}
                propertyType="can-ho"
                direction={
                  selectedUnitSpec.quadrant === "NW"
                    ? "Tây Bắc"
                    : selectedUnitSpec.quadrant === "NE"
                      ? "Đông Bắc"
                      : selectedUnitSpec.quadrant === "SW"
                        ? "Tây Nam"
                        : "Đông Nam"
                }
                title={`${projectName} · ${activeFloorForInterior.towerName} · Tầng ${activeFloorForInterior.floor} · ${selectedUnitSpec.label}`}
                roomImages={matchedUnitSet?.images ?? projectImages}
                has3dTour={true}
                onOpenTourRoom={() => setPanoOverlayOpen(true)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Embedded 360° Panorama Modal for Floor View Inspection */}
      {panoOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Tầm nhìn Panorama 360 độ ${projectName}`}
          className="fixed inset-0 z-[70] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden bg-[#06080D] text-white"
          onClick={() => setPanoOverlayOpen(false)}
        >
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0A0D14] px-4 py-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <span className="rounded-full bg-[#D4B06A] px-3 py-1 font-bold text-[#141619]">
                Panorama 360°
              </span>
              <span className="font-semibold text-white">
                {projectName} · {activeFloorForInterior.towerName} · Tầng {activeFloorForInterior.floor}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPanoOverlayOpen(false)}
              aria-label="Đóng"
              className="grid size-10 place-items-center rounded-full text-white hover:bg-white/10"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <VirtualTourViewer scenes={unitPanoramaScenes} initialSceneIndex={0} mode="project" />
          </div>
        </div>
      )}
    </section>
  );
}

function FallbackTowerElevation({
  projectName,
  developer,
  priceFromPerM2,
  scale,
  mood,
  towers,
  onScrollToMatrix,
}: {
  projectName: string;
  developer: string;
  priceFromPerM2: number;
  scale: string;
  mood: LightingMood;
  towers: ProjectTowerSpec[];
  onScrollToMatrix: () => void;
}) {
  const skyFill =
    mood === "day"
      ? "from-[#2A3F54] via-[#567189] to-[#1A222C]"
      : mood === "sunset"
        ? "from-[#0A101B] via-[#1C2838] to-[#3B332C]"
        : "from-[#05080F] via-[#0B1424] to-[#131E30]";

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between bg-gradient-to-b p-6 text-white",
        skyFill,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="rounded-2xl border border-white/20 bg-[#0E1218]/85 px-4 py-2.5 backdrop-blur-md">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E6C783]">
            {developer}
          </p>
          <p className="text-sm font-bold text-white">{projectName}</p>
          <p className="text-xs text-white/85">
            Từ {formatPrice(priceFromPerM2)}/m² · {scale}
          </p>
        </div>
        <span className="rounded-full border border-white/20 bg-[#0E1218]/85 px-3 py-1 text-xs font-semibold text-white">
          Chế độ mặt đứng 2D (WebGL không khả dụng)
        </span>
      </div>

      <svg
        viewBox="0 0 600 220"
        className="mx-auto my-2 h-48 w-full max-w-xl"
        role="img"
        aria-label={`Sơ đồ mặt đứng kiến trúc ${projectName}`}
      >
        <rect x="40" y="180" width="520" height="24" rx="4" fill="#232A35" stroke="#C9A564" strokeWidth="1" />
        <rect x="200" y="186" width="200" height="10" rx="4" fill="#13596B" />
        {towers.map((t, idx) => {
          const count = Math.max(1, towers.length);
          const bw = Math.min(104, Math.floor(440 / count) - 14);
          const step = count > 1 ? Math.min(136, Math.floor((460 - bw) / (count - 1))) : 0;
          const startX = Math.round(300 - ((count - 1) * step + bw) / 2);
          const bh = Math.min(152, Math.max(36, t.floors * 3.4));
          const bx = startX + idx * step;
          const by = 180 - bh;
          const shortTitle = t.name.length > 14 ? `Tháp ${t.code}` : t.name;
          return (
            <g key={t.id}>
              <rect x={bx} y={by} width={bw} height={bh} rx="3" fill="#122638" stroke="#C9A564" strokeWidth="1.5" />
              <rect x={bx - 4} y={by - 6} width={bw + 8} height="6" rx="2" fill="#C9A564" />
              <text x={bx + bw / 2} y={by + bh / 2} textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
                {shortTitle} ({t.floors}T)
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={onScrollToMatrix}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#D4B06A] px-4 py-2 text-xs font-bold text-[#141619] hover:bg-[#E4C584]"
        >
          Xem bảng hàng dự án <ArrowDownRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

type SetMediaMode = "photos" | "tour360" | "video" | "cad3d";

function formatShortArchetypeBadge(set: PropertyImageSet): string {
  const codeUpper = set.unitCode.toUpperCase();
  if (codeUpper.includes("PENTHOUSE")) return `Penthouse · ${set.typicalAreaM2}m²`;
  if (codeUpper.includes("VILLA") || set.propertyType === "biet-thu")
    return `Biệt thự · ${set.typicalAreaM2}m²`;
  if (codeUpper.includes("SHOP") || set.propertyType === "nha-pho")
    return `Shophouse · ${set.typicalAreaM2}m²`;
  if (codeUpper.includes("CORNER") || set.name.toLowerCase().includes("góc")) {
    return `${set.bedrooms}PN Góc · ${set.typicalAreaM2}m²`;
  }
  if (set.bedrooms > 0) return `${set.bedrooms}PN · ${set.typicalAreaM2}m²`;
  return `${PROPERTY_TYPE_LABEL[set.propertyType]} · ${set.typicalAreaM2}m²`;
}

const PHOTO_SPACE_LABELS = [
  "Kiến trúc & Tầm nhìn thực tế",
  "Không gian Khách & Bàn ăn",
  "Khu Bếp & Nội thất hoàn thiện",
  "Phối cảnh Đặc quyền Dự án",
] as const;

export function ProjectPropertySetShowcase({
  projectName,
  unitSets,
  unitMatrixAnchorId = "bang-hang-du-an",
}: {
  projectName: string;
  unitSets: PropertyImageSet[];
  unitMatrixAnchorId?: string;
}) {
  const [selectedSetIdx, setSelectedSetIdx] = useState(0);
  const [mediaMode, setMediaMode] = useState<SetMediaMode>("photos");
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [selectedCadRoomId, setSelectedCadRoomId] = useState("living");

  const activeSet = unitSets[selectedSetIdx] ?? unitSets[0];

  const cadRooms = useMemo(() => {
    if (!activeSet) return [];
    return generateFloorPlan({
      area: activeSet.typicalAreaM2,
      bedrooms: Math.max(1, activeSet.bedrooms || 1),
      bathrooms: Math.max(1, activeSet.bathrooms || 1),
      propertyType: activeSet.propertyType,
    });
  }, [activeSet]);

  if (!activeSet) return null;

  const safePhotoIdx = Math.min(
    Math.max(0, activePhotoIdx),
    Math.max(0, activeSet.images.length - 1),
  );
  const mainPhoto = activeSet.images[safePhotoIdx] ?? activeSet.images[0];

  const handleSelectArchetype = (idx: number) => {
    setSelectedSetIdx(idx);
    setActivePhotoIdx(0);
    setSelectedCadRoomId("living");
  };

  const scrollToInventory = () => {
    const el = document.getElementById(unitMatrixAnchorId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      aria-label={`Bộ sưu tập Loại hình Căn hộ và Không gian mẫu ${projectName}`}
      className="min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card"
    >
      {/* Header + Unified Property Image Set Architecture Badge */}
      <div className="border-b border-border px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFE0] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#1E1910]">
            <Sparkles className="size-3.5 text-[#8A6728]" aria-hidden />
            Property Image Set đồng bộ · Ảnh · Tour 360° · Video · Mặt bằng CAD
          </p>
          <span className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-semibold text-foreground">
            {unitSets.length} loại hình điển hình
          </span>
        </div>

        <h2 className="mt-2 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Bộ sưu tập Loại hình Căn hộ &amp; Không gian mẫu
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
          Mỗi loại hình tại {projectName} được chuẩn hoá đồng nhất một gói không gian hoàn chỉnh: cùng ngôn ngữ thiết kế
          vật liệu, ánh sáng, Tour 360° đa điểm, Video hành trình và thông số mặt bằng CAD tiêu chuẩn thị trường.
        </p>

        {/* Archetype Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Chọn loại hình căn hộ mẫu"
          className="mt-4 grid gap-2 sm:grid-cols-3"
        >
          {unitSets.map((set, idx) => {
            const active = idx === selectedSetIdx;
            const shortBadge = formatShortArchetypeBadge(set);
            return (
              <button
                key={set.id}
                id={`unit-set-tab-${set.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="unit-set-showcase-panel"
                onClick={() => handleSelectArchetype(idx)}
                className={cn(
                  "flex min-w-0 flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition",
                  active
                    ? "border-[#D4B06A] bg-[#141923] text-white shadow-sm"
                    : "border-border bg-surface-2/65 text-foreground hover:border-brand/50 hover:bg-surface",
                )}
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      active ? "bg-[#D4B06A] text-[#141619]" : "bg-[#F6EFE0] text-[#1E1910]",
                    )}
                  >
                    {shortBadge}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-bold tabular-nums",
                      active ? "text-[#F5D996]" : "text-brand-strong",
                    )}
                  >
                    {set.priceFromLabel}
                  </span>
                </div>
                <span
                  className={cn(
                    "mt-0.5 line-clamp-1 text-xs font-bold sm:text-sm",
                    active ? "text-white" : "text-foreground",
                  )}
                >
                  {set.name}
                </span>
                <span
                  className={cn(
                    "line-clamp-1 text-[11px]",
                    active ? "text-white/85" : "text-muted",
                  )}
                >
                  Mã mẫu: {set.unitCode} · {set.designStyle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Archetype Unified Media & CAD Panel */}
      <div
        id="unit-set-showcase-panel"
        role="tabpanel"
        aria-labelledby={`unit-set-tab-${activeSet.id}`}
        className="space-y-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Chế độ khám phá không gian mẫu"
          >
            <button
              type="button"
              aria-pressed={mediaMode === "photos"}
              onClick={() => setMediaMode("photos")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                mediaMode === "photos"
                  ? "border-[#D4B06A] bg-[#141923] text-white shadow-sm"
                  : "border-border bg-surface-2 text-foreground hover:border-brand/50",
              )}
            >
              <Images className="size-3.5" aria-hidden />
              <span>Bộ ảnh đồng bộ ({activeSet.images.length})</span>
            </button>

            <button
              type="button"
              aria-pressed={mediaMode === "tour360"}
              onClick={() => setMediaMode("tour360")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                mediaMode === "tour360"
                  ? "border-[#D4B06A] bg-[#D4B06A] text-[#141619] shadow-sm"
                  : "border-[#D4B06A]/70 bg-[#F6EFE0] text-[#1E1910] hover:bg-[#EFE2C6]",
              )}
            >
              <Box className="size-3.5" aria-hidden />
              <span>Tour 360° ({activeSet.tourScenes.length} điểm)</span>
            </button>

            <button
              type="button"
              aria-pressed={mediaMode === "video"}
              onClick={() => setMediaMode("video")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                mediaMode === "video"
                  ? "border-[#855818] bg-[#855818] text-white shadow-sm"
                  : "border-border bg-surface-2 text-foreground hover:border-brand/50",
              )}
            >
              <Film className="size-3.5" aria-hidden />
              <span>Video Tour thực tế</span>
            </button>

            <button
              type="button"
              aria-pressed={mediaMode === "cad3d"}
              onClick={() => setMediaMode("cad3d")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                mediaMode === "cad3d"
                  ? "border-[#D4B06A] bg-[#141923] text-white shadow-sm"
                  : "border-border bg-surface-2 text-foreground hover:border-brand/50",
              )}
            >
              <LayoutGrid className="size-3.5" aria-hidden />
              <span>Nội thất 3D &amp; CAD</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2/70 px-3 py-1 text-xs font-medium text-muted">
            <Sun className="size-3.5 text-brand" aria-hidden />
            <span>{activeSet.lightingMood}</span>
          </span>
        </div>

        {mediaMode === "photos" && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
              <div className="relative h-[280px] overflow-hidden rounded-2xl border border-border bg-surface-2 sm:h-[380px]">
                <Image
                  key={mainPhoto}
                  src={mainPhoto}
                  alt={`${activeSet.name} – ${PHOTO_SPACE_LABELS[safePhotoIdx] ?? `Góc nhìn ${safePhotoIdx + 1}`}`}
                  fill
                  sizes="(min-width: 768px) 60vw, 100vw"
                  className="object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-4 text-white">
                  <span className="inline-block rounded-full bg-[#D4B06A] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#141619]">
                    {PHOTO_SPACE_LABELS[safePhotoIdx] ?? `Không gian ${safePhotoIdx + 1}`}
                  </span>
                  <p className="mt-1 text-sm font-bold text-white">{activeSet.name}</p>
                  <p className="text-xs text-white/85">{activeSet.designStyle}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-2">
                {activeSet.images.slice(0, 4).map((imgSrc, i) => {
                  const selected = i === safePhotoIdx;
                  return (
                    <button
                      key={`${activeSet.id}-img-${i}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActivePhotoIdx(i)}
                      className={cn(
                        "group relative h-24 overflow-hidden rounded-xl border text-left transition sm:h-28 md:h-[184px]",
                        selected
                          ? "border-brand ring-2 ring-brand/50"
                          : "border-border opacity-85 hover:opacity-100",
                      )}
                    >
                      <Image
                        src={imgSrc}
                        alt={`${activeSet.name} – ảnh ${i + 1}`}
                        fill
                        sizes="(min-width: 768px) 22vw, 45vw"
                        className="object-cover transition duration-300 group-hover:scale-105"
                      />
                      <span className="pointer-events-none absolute inset-x-1.5 bottom-1.5 truncate rounded-lg bg-[#0B0F17]/88 px-2 py-0.5 text-[10px] font-semibold text-white">
                        {PHOTO_SPACE_LABELS[i] ?? `Góc nhìn ${i + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {mediaMode === "tour360" && (
          <div className="h-[420px] w-full overflow-hidden rounded-2xl border border-border bg-[#0B0E14] sm:h-[500px]">
            <VirtualTourViewer
              key={`unit-set-tour-${activeSet.id}`}
              scenes={activeSet.tourScenes}
              initialSceneIndex={0}
              mode="residential"
            />
          </div>
        )}

        {mediaMode === "video" && (
          <div className="overflow-hidden rounded-2xl border border-border bg-[#080B11] p-3 sm:p-4">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
              <video
                key={`unit-set-video-${activeSet.id}`}
                src={activeSet.videoUrl}
                poster={activeSet.images[0]}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-2.5 text-xs text-white/85">
              Video hành trình thực tế cho mẫu <strong className="text-white">{activeSet.name}</strong> (
              {activeSet.unitCode}) · Phong cách {activeSet.designStyle}.
            </p>
          </div>
        )}

        {mediaMode === "cad3d" && (
          <Dollhouse3DViewer
            key={`unit-set-3d-${activeSet.id}`}
            rooms={cadRooms}
            area={activeSet.typicalAreaM2}
            bedrooms={Math.max(1, activeSet.bedrooms || 1)}
            bathrooms={Math.max(1, activeSet.bathrooms || 1)}
            propertyType={activeSet.propertyType}
            direction="Đông Nam"
            title={`${projectName} – ${activeSet.name}`}
            unit="m2"
            selectedId={selectedCadRoomId}
            onSelectRoom={setSelectedCadRoomId}
            roomImages={activeSet.images}
            has3dTour={activeSet.tourScenes.length > 0}
            onOpenTourRoom={() => setMediaMode("tour360")}
            initialCameraPreset="isometric"
            floorContextBadge={`${activeSet.unitCode} · ${activeSet.typicalAreaM2} m²`}
          />
        )}

        {/* Unified CAD Spatial Specs + Handover Material Spec Matrix */}
        <div className="grid gap-4 rounded-2xl border border-border bg-surface-2/55 p-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">
                Cấu trúc Mặt bằng CAD tiêu chuẩn · {activeSet.typicalAreaM2} m²
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-foreground">
                  <Maximize2 className="size-3 text-brand" aria-hidden /> {activeSet.typicalAreaM2} m²
                </span>
                {activeSet.bedrooms > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-foreground">
                    <BedDouble className="size-3 text-brand" aria-hidden /> {activeSet.bedrooms} PN
                  </span>
                )}
                {activeSet.bathrooms > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-foreground">
                    <Bath className="size-3 text-brand" aria-hidden /> {activeSet.bathrooms} WC
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {cadRooms.map((r) => (
                <div
                  key={`${activeSet.id}-cad-${r.id}`}
                  className="rounded-xl border border-border bg-surface px-3 py-2 text-xs"
                >
                  <p className="truncate font-semibold text-foreground">{r.name}</p>
                  <p className="mt-0.5 font-bold tabular-nums text-brand-strong">
                    {r.areaM2.toLocaleString("vi-VN")} m²
                  </p>
                  <p className="text-[11px] tabular-nums text-muted">
                    {r.lengthM}m × {r.widthM}m
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-3 border-t border-border pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Tiêu chuẩn vật liệu &amp; Thiết bị bàn giao
              </h3>
              <p className="mt-0.5 text-xs text-muted">Ngôn ngữ thiết kế: {activeSet.designStyle}</p>
              <ul className="mt-2.5 space-y-1.5">
                {activeSet.materialSpecs.map((spec) => (
                  <li key={spec} className="flex items-start gap-2 text-xs text-foreground/90">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-sm font-bold text-brand-strong">{activeSet.priceFromLabel}</span>
              <button
                type="button"
                onClick={scrollToInventory}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
              >
                <span>Tra cứu giỏ hàng mẫu {activeSet.unitCode}</span>
                <ArrowDownRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
