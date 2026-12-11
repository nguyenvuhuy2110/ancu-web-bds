import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MLMap,
} from "maplibre-gl";
import * as THREE from "three";
import {
  buildServicedParcelPolygon,
  buildSolarShadowPolygon,
  getBuildableSetbackEnvelope,
  parcelLocalToLngLat,
  resolveParcelFootprint,
  threeRotationYFromBearing,
  type ParcelFootprint,
  type ParcelShape,
} from "@/lib/data/parcel-footprints";
import {
  matchFlagshipProjectSlug,
  resolveCalibratedFlagshipCoords,
  resolveProjectArchitecture,
  type ProjectArchitectureSpec,
  type ProjectTowerSpec as ArchTowerSpec,
  type TowerFacadeStyle,
} from "@/lib/data/project-architecture";
import type { MapPoint } from "./listing-map";

/**
 * Engine Sa Bàn 3D Kiến Trúc Thực Tế Khóa Theo Thửa Đất Vệ Tinh (GIS Parcel-Locked Three.js PBR):
 * - Triệt tiêu 100% các lớp `fill-extrusion` đại trà của nền bản đồ (OpenFreeMap) — KHÔNG dùng hộp nhựa màu vàng.
 * - Xoay từng công trình 3D khớp tuyệt đối với phương vị đường phố / mặt sông `bearingDeg` trên ảnh vệ tinh `Esri World Imagery`
 *   và giới hạn toàn bộ khối đế / biệt thự / nhà phố nằm gọn 100% trong khoảng lùi `(lotWidthM - 2 * setbackM) × (lotDepthM - 2 * setbackM)`.
 * - Bóng đổ mặt trời chiếu xuống mặt đất vệ tinh (`ancu-serviced-shadow`, hướng Đông Nam `~132°`) giúp khối công trình bám chặt vật lý vào mặt đất.
 */

export const SERVICED_LAYER_PREFIX = "ancu-serviced-";
export const SERVICED_WEBGL_3D_LAYER_ID = "ancu-serviced-webgl-3d";
export const SERVICED_SHADOW_LAYER_ID = "ancu-serviced-shadow";

export const SERVICED_IDS = {
  atmosphereSource: "ancu-serviced-atmosphere-src",
  dimmerLayer: "ancu-serviced-dimmer",
  parcelSource: "ancu-serviced-parcel-src",
  shadowLayer: SERVICED_SHADOW_LAYER_ID,
  hitLayer: "ancu-serviced-hit",
  parcelGlow: "ancu-serviced-parcel-glow",
  parcelLine: "ancu-serviced-parcel-line",
  parcelSublotLine: "ancu-serviced-parcel-sublot",
  webgl3dLayer: SERVICED_WEBGL_3D_LAYER_ID,
  // Legacy IDs giữ kiểu dữ liệu tương thích ngược (đã bị ẩn/loại bỏ khỏi MapLibre):
  podiumLayer: "ancu-serviced-3d-podium",
  towerLayer: "ancu-serviced-3d-tower",
  crownLayer: "ancu-serviced-3d-crown",
} as const;

const LEGACY_EXTRUDED_OR_BEACON_LAYERS = [
  "ancu-serviced-parcel-fill",
  "ancu-serviced-parcel-beacons",
  "ancu-serviced-3d-podium",
  "ancu-serviced-3d-tower",
  "ancu-serviced-3d-crown",
] as const;

export const INTERACTIVE_SERVICED_LAYERS = [SERVICED_IDS.hitLayer] as const;

export type ServicedArchetype = "can-ho" | "van-phong" | "biet-thu" | "nha-pho" | "dat-nen";

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededRand(seed: number, step: number): number {
  let x = (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

export function resolveArchetype(pt: MapPoint): ServicedArchetype {
  const t = pt.propertyType;
  if (
    t === "biet-thu" ||
    t === "nha-pho" ||
    t === "dat-nen" ||
    t === "van-phong" ||
    t === "can-ho"
  ) {
    return t;
  }
  return "can-ho";
}

export function resolveEffectiveMapPointCoords(pt: MapPoint): { lat: number; lng: number } {
  return resolveCalibratedFlagshipCoords({
    id: pt.id,
    projectSlug: pt.projectSlug,
    projectName: pt.projectName,
    name: pt.title,
    href: pt.href,
    lat: pt.lat,
    lng: pt.lng,
    bearingDeg: pt.bearingDeg,
    lotWidthM: pt.lotWidthM,
    lotDepthM: pt.lotDepthM,
    customTowers: pt.customTowers,
  });
}

const MIN_PROJECT_ARCH_FIT_SCALE = 0.75;

function isPointProjectMasterplan(pt: MapPoint): boolean {
  return (
    pt.kind === "project" ||
    pt.id.startsWith("prj-") ||
    Boolean(pt.href?.startsWith("/du-an/")) ||
    (Array.isArray(pt.customTowers) && pt.customTowers.length > 0)
  );
}

function computeProjectArchFitScale(
  pt: MapPoint,
  projectArch: ProjectArchitectureSpec,
): number {
  const footprint = resolveParcelFootprint(pt);
  const env = getBuildableSetbackEnvelope(footprint);
  const fitX = Math.min(1, (env.widthM * 0.98) / Math.max(1, projectArch.podiumWidthM));
  const fitZ = Math.min(1, (env.depthM * 0.98) / Math.max(1, projectArch.podiumDepthM));
  return Math.min(fitX, fitZ);
}

export function resolveMapPointProjectArchitecture(
  pt: MapPoint,
): ProjectArchitectureSpec | null {
  if (resolveArchetype(pt) !== "can-ho") return null;
  const hasCustomTowers = Array.isArray(pt.customTowers) && pt.customTowers.length > 0;
  const matchedSlug = matchFlagshipProjectSlug({
    id: pt.id,
    projectSlug: pt.projectSlug,
    projectName: pt.projectName,
    name: pt.title,
    href: pt.href,
  });
  if (!matchedSlug && !hasCustomTowers) return null;

  const eff = resolveEffectiveMapPointCoords(pt);
  const effPt = eff.lat === pt.lat && eff.lng === pt.lng ? pt : { ...pt, lat: eff.lat, lng: eff.lng };
  const candidate = resolveProjectArchitecture({
    slug: matchedSlug ?? effPt.projectSlug ?? effPt.id,
    name: effPt.projectName ?? effPt.title,
    lat: eff.lat,
    lng: eff.lng,
    bearingDeg: effPt.bearingDeg,
    lotWidthM: effPt.lotWidthM,
    lotDepthM: effPt.lotDepthM,
    customTowers: effPt.customTowers,
  });

  if (isPointProjectMasterplan(effPt)) {
    return candidate;
  }

  // Đối với tin đăng căn hộ lẻ: chỉ dựng tổ hợp đa tháp `projectArch` khi tin nằm đúng lô đất dự án đã hiệu chuẩn
  // và ranh thửa đất chứa trọn khối đế ở tỷ lệ thực 1:1 (fitScale >= 0.75) — tuyệt đối không co ép thành tháp tăm.
  const nearCalibratedFlagshipLot =
    Math.abs(eff.lat - candidate.lat) <= 0.0012 && Math.abs(eff.lng - candidate.lng) <= 0.0012;
  if (!nearCalibratedFlagshipLot) {
    return null;
  }

  const fitScale = computeProjectArchFitScale(effPt, candidate);
  if (fitScale < MIN_PROJECT_ARCH_FIT_SCALE) {
    return null;
  }

  return candidate;
}

/** Tính chiều cao đỉnh kiến trúc 3D thực tế (mét) của từng BĐS dịch vụ */
export function computeServicedRoofHeight(pt: MapPoint): number {
  const arch = resolveArchetype(pt);
  const seed = hashId(pt.id);

  if (arch === "dat-nen") return 3.2;
  if (arch === "biet-thu") {
    const fl = pt.floors && pt.floors > 0 ? pt.floors : 3;
    return Math.max(12, Math.min(18, Math.round(fl * 4.4)));
  }
  if (arch === "nha-pho") {
    const fl = pt.floors && pt.floors > 0 ? pt.floors : 5;
    return Math.max(17, Math.min(28, Math.round(fl * 4.3)));
  }
  if (arch === "van-phong") {
    const fl = pt.floors && pt.floors > 0 ? pt.floors : 24 + (seed % 10);
    return Math.max(88, Math.min(156, Math.round(fl * 4.0)));
  }

  const projectArch = resolveMapPointProjectArchitecture(pt);
  if (projectArch && projectArch.towers.length > 0) {
    const maxFloors = Math.max(...projectArch.towers.map((t) => t.floors));
    return Math.max(82, Math.min(185, Math.round(maxFloors * 3.6)));
  }

  if (pt.floors && pt.floors >= 8) {
    return Math.max(54, Math.min(172, Math.round(pt.floors * 3.6)));
  }

  // Với căn hộ đơn lẻ / boutique không nằm trên siêu lô masterplan, giữ tỷ lệ độ mảnh kiến trúc thực tế theo thửa đất
  const footprint = resolveParcelFootprint(pt);
  const env = getBuildableSetbackEnvelope(footprint);
  const minPlanDim = Math.min(env.widthM * 0.66, env.depthM * 0.64);
  const maxRealisticH = Math.max(48, Math.min(108, Math.round(minPlanDim * 4.1)));
  const baseFloors = pt.projectName || pt.vip ? 22 + (seed % 7) : 16 + (seed % 7);
  return Math.min(maxRealisticH, Math.round(baseFloors * 3.5));
}

export interface ServicedBuildingSpec {
  id: string;
  lng: number;
  lat: number;
  archetype: ServicedArchetype;
  bearingDeg: number;
  parcelW: number;
  parcelD: number;
  setbackM: number;
  buildableW: number;
  buildableD: number;
  offsetXM: number;
  offsetZM: number;
  parcelShape: ParcelShape;
  roofHeightM: number;
  floors: number;
  towerCount: number;
  projectArch: ProjectArchitectureSpec | null;
  angleRad: number;
  isVip: boolean;
  isActive: boolean;
  seed: number;
  mercatorX: number;
  mercatorY: number;
  mercatorZ: number;
  meterScale: number;
}

export function computeParcelDimensions(
  pt: MapPoint,
  _arch: ServicedArchetype,
  _isVip: boolean,
): { parcelW: number; parcelD: number; chamfer: number; footprint: ParcelFootprint } {
  void _arch;
  void _isVip;
  const footprint = resolveParcelFootprint(pt);
  const chamfer =
    footprint.parcelShape === "chamfered"
      ? Math.min(footprint.setbackM * 0.82, footprint.lotWidthM * 0.12)
      : 0;
  return {
    parcelW: footprint.lotWidthM,
    parcelD: footprint.lotDepthM,
    chamfer,
    footprint,
  };
}

export function buildServiced3DSpecs(
  points: MapPoint[],
  activeId?: string | null,
): ServicedBuildingSpec[] {
  return points.map((pt) => {
    const eff = resolveEffectiveMapPointCoords(pt);
    const effPt = eff.lat === pt.lat && eff.lng === pt.lng ? pt : { ...pt, lat: eff.lat, lng: eff.lng };
    const arch = resolveArchetype(effPt);
    const seed = hashId(effPt.id);
    const isVip = Boolean(effPt.vip);
    const isActive = effPt.id === activeId;
    const footprint = resolveParcelFootprint(effPt);
    const env = getBuildableSetbackEnvelope(footprint);
    const projectArch = resolveMapPointProjectArchitecture(effPt);
    const angleRad = threeRotationYFromBearing(footprint.bearingDeg);
    const roofHeightM = computeServicedRoofHeight(effPt);
    const floors =
      arch === "dat-nen"
        ? 1
        : projectArch && projectArch.towers.length > 0
          ? Math.max(...projectArch.towers.map((t) => t.floors))
          : effPt.floors && effPt.floors > 0
            ? effPt.floors
            : Math.max(3, Math.round(roofHeightM / 3.6));
    const towerCount =
      projectArch && projectArch.towers.length > 0
        ? projectArch.towers.length
        : arch === "dat-nen"
          ? 0
          : arch === "can-ho" && env.widthM * 0.9 >= 58 && env.depthM * 0.88 >= 36
            ? 2
            : 1;

    const mc = MercatorCoordinate.fromLngLat([effPt.lng, effPt.lat], 0);
    return {
      id: effPt.id,
      lng: effPt.lng,
      lat: effPt.lat,
      archetype: arch,
      bearingDeg: footprint.bearingDeg,
      parcelW: footprint.lotWidthM,
      parcelD: footprint.lotDepthM,
      setbackM: footprint.setbackM,
      buildableW: env.widthM,
      buildableD: env.depthM,
      offsetXM: env.offsetXM,
      offsetZM: env.offsetZM,
      parcelShape: footprint.parcelShape ?? "rect",
      roofHeightM,
      floors,
      towerCount,
      projectArch,
      angleRad,
      isVip,
      isActive,
      seed,
      mercatorX: mc.x,
      mercatorY: mc.y,
      mercatorZ: mc.z,
      meterScale: mc.meterInMercatorCoordinateUnits(),
    };
  });
}

export interface ServicedSceneCollections {
  parcels: GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.LineString>;
  beacons: GeoJSON.FeatureCollection<GeoJSON.Point>;
  extrusions: GeoJSON.FeatureCollection<GeoJSON.Polygon>;
}

/** Sinh riêng tập đa giác bóng đổ mặt trời hướng Đông Nam (`~132°`) cho kiểm thử hoặc phân tích GIS */
export function buildServicedShadowGeoJSON(
  points: MapPoint[],
  activeId?: string | null,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = points.map((pt) => {
    const eff = resolveEffectiveMapPointCoords(pt);
    const effPt = eff.lat === pt.lat && eff.lng === pt.lng ? pt : { ...pt, lat: eff.lat, lng: eff.lng };
    const arch = resolveArchetype(effPt);
    const footprint = resolveParcelFootprint(effPt);
    const roofH = computeServicedRoofHeight(effPt);
    const shadowHeight = arch === "dat-nen" ? 1.8 : roofH;
    const shadowRing = buildSolarShadowPolygon(effPt, footprint, shadowHeight, 132);
    return {
      type: "Feature",
      properties: {
        pointId: effPt.id,
        kind: "shadow",
        isActive: effPt.id === activeId,
        isVip: Boolean(effPt.vip),
        archetype: arch,
        bearingDeg: footprint.bearingDeg,
        shadowOffsetM: Math.min(shadowHeight * 0.45, 55),
      },
      geometry: {
        type: "Polygon",
        coordinates: [shadowRing],
      },
    };
  });
  return { type: "FeatureCollection", features };
}

/** Sinh dữ liệu ranh giới khu đất GIS chuẩn xác + Bóng đổ mặt trời + Đường ranh chỉ giới xây dựng */
export function buildServiced3DGeoJSON(
  points: MapPoint[],
  activeId?: string | null,
): ServicedSceneCollections {
  const parcelFeatures: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.LineString>[] = [];
  const beaconFeatures: GeoJSON.Feature<GeoJSON.Point>[] = [];
  const extrusionFeatures: GeoJSON.Feature<GeoJSON.Polygon>[] = [];

  for (const rawPt of points) {
    const eff = resolveEffectiveMapPointCoords(rawPt);
    const pt = eff.lat === rawPt.lat && eff.lng === rawPt.lng ? rawPt : { ...rawPt, lat: eff.lat, lng: eff.lng };
    const arch = resolveArchetype(pt);
    const isActive = pt.id === activeId;
    const isVip = Boolean(pt.vip);
    const footprint = resolveParcelFootprint(pt);
    const env = getBuildableSetbackEnvelope(footprint);
    const roofH = computeServicedRoofHeight(pt);

    const parcelRing = buildServicedParcelPolygon(pt, footprint);

    parcelFeatures.push({
      type: "Feature",
      properties: {
        pointId: pt.id,
        kind: "parcel",
        isActive,
        isVip,
        archetype: arch,
        bearingDeg: footprint.bearingDeg,
        lotWidthM: footprint.lotWidthM,
        lotDepthM: footprint.lotDepthM,
        setbackM: footprint.setbackM,
        parcelShape: footprint.parcelShape ?? "rect",
      },
      geometry: {
        type: "Polygon",
        coordinates: [parcelRing],
      },
    });

    // Bóng đổ mặt trời (`ancu-serviced-shadow`) lệch Đông Nam ~132° tỷ lệ chiều cao `min(heightM * 0.45, 55)`
    const shadowHeight = arch === "dat-nen" ? 1.8 : roofH;
    const shadowRing = buildSolarShadowPolygon(pt, footprint, shadowHeight, 132);
    parcelFeatures.push({
      type: "Feature",
      properties: {
        pointId: pt.id,
        kind: "shadow",
        isActive,
        isVip,
        archetype: arch,
        bearingDeg: footprint.bearingDeg,
      },
      geometry: {
        type: "Polygon",
        coordinates: [shadowRing],
      },
    });

    // 4 mốc toạ độ góc chuẩn thửa đất phục vụ kiểm định hình học
    const hw = footprint.lotWidthM / 2;
    const hd = footprint.lotDepthM / 2;
    for (const [cx, cz] of [
      [-hw, -hd],
      [-hw, hd],
      [hw, hd],
      [hw, -hd],
    ] as [number, number][]) {
      beaconFeatures.push({
        type: "Feature",
        properties: { pointId: pt.id, isActive, isVip, bearingDeg: footprint.bearingDeg },
        geometry: {
          type: "Point",
          coordinates: parcelLocalToLngLat(pt.lng, pt.lat, cx, cz, footprint.bearingDeg),
        },
      });
    }

    for (const [tierRole, base, height] of [
      ["podium", 0, Math.min(10.5, roofH * 0.35)],
      ["tower", Math.min(10.5, roofH * 0.35), roofH],
      ["crown", roofH, roofH + 3.6],
    ] as ["podium" | "tower" | "crown", number, number][]) {
      extrusionFeatures.push({
        type: "Feature",
        properties: {
          pointId: pt.id,
          tierRole,
          base,
          height,
          isActive,
          isVip,
          archetype: arch,
          bearingDeg: footprint.bearingDeg,
        },
        geometry: { type: "Polygon", coordinates: [parcelRing] },
      });
    }

    // Chỉ giới xây dựng nét đứt bên trong lô đất (`dat-nen`) đúng tỷ lệ quy hoạch 1/500
    if (arch === "dat-nen") {
      const shw = env.widthM / 2;
      const shd = env.depthM / 2;
      const setbackLoop: [number, number][] = [
        parcelLocalToLngLat(pt.lng, pt.lat, env.offsetXM - shw, env.offsetZM - shd, footprint.bearingDeg),
        parcelLocalToLngLat(pt.lng, pt.lat, env.offsetXM - shw, env.offsetZM + shd, footprint.bearingDeg),
        parcelLocalToLngLat(pt.lng, pt.lat, env.offsetXM + shw, env.offsetZM + shd, footprint.bearingDeg),
        parcelLocalToLngLat(pt.lng, pt.lat, env.offsetXM + shw, env.offsetZM - shd, footprint.bearingDeg),
        parcelLocalToLngLat(pt.lng, pt.lat, env.offsetXM - shw, env.offsetZM - shd, footprint.bearingDeg),
      ];
      const axisCross: [number, number][] = [
        parcelLocalToLngLat(pt.lng, pt.lat, 0, -shd * 0.85, footprint.bearingDeg),
        parcelLocalToLngLat(pt.lng, pt.lat, 0, shd * 0.85, footprint.bearingDeg),
      ];
      parcelFeatures.push(
        {
          type: "Feature",
          properties: { pointId: pt.id, kind: "sublot", isActive, isVip, archetype: arch },
          geometry: { type: "LineString", coordinates: setbackLoop },
        },
        {
          type: "Feature",
          properties: { pointId: pt.id, kind: "sublot", isActive, isVip, archetype: arch },
          geometry: { type: "LineString", coordinates: axisCross },
        },
      );
    }
  }

  return {
    parcels: { type: "FeatureCollection", features: parcelFeatures },
    beacons: { type: "FeatureCollection", features: beaconFeatures },
    extrusions: { type: "FeatureCollection", features: extrusionFeatures },
  };
}

/* ───────────────────────── Procedural 1024×1024 ArchViz PBR Textures ───────────────────────── */

interface CurtainWallTextureSet {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

function createEnvironmentReflectionTexture(
  registerTex: (t: THREE.Texture) => void,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#50789e");
  grad.addColorStop(0.42, "#8eb2d4");
  grad.addColorStop(0.5, "#c5d6e4");
  grad.addColorStop(0.56, "#3a4654");
  grad.addColorStop(1, "#18202b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  registerTex(tex);
  return tex;
}

function createCurtainWallTextures(
  variant: "residential" | "office",
  registerTex: (t: THREE.Texture) => void,
): CurtainWallTextureSet | null {
  if (typeof document === "undefined") return null;

  const size = 1024;
  const cols = variant === "office" ? 22 : 16;
  const rows = 24;
  const cellW = size / cols;
  const cellH = size / rows;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const emissiveCanvas = document.createElement("canvas");
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  if (!aCtx || !eCtx || !rCtx) return null;

  // Nền kính kiến trúc Low-E trung tính trầm (Graphite-Sapphire / Smoked Slate) phản chiếu tự nhiên, không xanh loè hoạt hình
  const baseGrad = aCtx.createLinearGradient(0, 0, size * 0.45, size);
  if (variant === "office") {
    baseGrad.addColorStop(0, "#38536e");
    baseGrad.addColorStop(0.38, "#294159");
    baseGrad.addColorStop(0.72, "#1f3246");
    baseGrad.addColorStop(1, "#182838");
  } else {
    baseGrad.addColorStop(0, "#374f66");
    baseGrad.addColorStop(0.42, "#283d52");
    baseGrad.addColorStop(0.76, "#1e3042");
    baseGrad.addColorStop(1, "#172534");
  }
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = "#2b2b2b";
  rCtx.fillRect(0, 0, size, size);

  const seedBase = variant === "office" ? 918273 : 445566;

  for (let r = 0; r < rows; r += 1) {
    const y0 = r * cellH;
    const slabH = Math.max(7, Math.round(cellH * 0.22));
    const paneY = y0 + slabH;
    const paneH = cellH - slabH - 1.5;

    let suiteLit = false;
    let suiteWarmth = 0.5;

    for (let c = 0; c < cols; c += 1) {
      if (c % 3 === 0) {
        const roll = seededRand(seedBase, r * 31 + c * 7);
        suiteLit = roll < 0.2;
        suiteWarmth = seededRand(seedBase, r * 53 + c * 13);
      }

      const x0 = c * cellW;
      const mullionW = 2.4;
      const paneX = x0 + mullionW;
      const paneW = cellW - mullionW * 2;

      const paneSeed = seededRand(seedBase, r * 97 + c * 29);
      const isLit = suiteLit && paneSeed > 0.32;

      // Chiều sâu rèm & trần nội thất mờ sau mặt kính cường lực Low-E
      const skyTint = 0.08 + paneSeed * 0.12;
      const glassPaneGrad = aCtx.createLinearGradient(paneX, paneY, paneX + paneW, paneY + paneH);
      glassPaneGrad.addColorStop(0, `rgba(138, 174, 206, ${skyTint.toFixed(2)})`);
      glassPaneGrad.addColorStop(0.55, "rgba(26, 44, 64, 0.28)");
      glassPaneGrad.addColorStop(1, `rgba(72, 106, 138, ${(skyTint * 0.6).toFixed(2)})`);
      aCtx.fillStyle = glassPaneGrad;
      aCtx.fillRect(paneX, paneY, paneW, paneH);

      // Bóng đổ gờ sàn (slab overhang micro-shadow) trên đỉnh mỗi tấm kính
      aCtx.fillStyle = "rgba(8, 14, 22, 0.42)";
      aCtx.fillRect(paneX, paneY, paneW, 3.2);

      if (isLit) {
        const warmOverlay = aCtx.createLinearGradient(paneX, paneY, paneX, paneY + paneH);
        if (variant === "office" && suiteWarmth > 0.5) {
          warmOverlay.addColorStop(0, "rgba(182, 206, 228, 0.28)");
          warmOverlay.addColorStop(1, "rgba(104, 134, 164, 0.18)");
        } else {
          warmOverlay.addColorStop(0, "rgba(218, 198, 166, 0.30)");
          warmOverlay.addColorStop(0.65, "rgba(182, 158, 122, 0.22)");
          warmOverlay.addColorStop(1, "rgba(84, 76, 66, 0.14)");
        }
        aCtx.fillStyle = warmOverlay;
        aCtx.fillRect(paneX + 1.5, paneY + 2.5, paneW - 3, paneH - 3.5);

        const eg = eCtx.createLinearGradient(paneX, paneY, paneX, paneY + paneH);
        if (variant === "office" && suiteWarmth > 0.5) {
          eg.addColorStop(0, "#4c6680");
          eg.addColorStop(1, "#233446");
        } else {
          eg.addColorStop(0, "#75654c");
          eg.addColorStop(0.7, "#4f4331");
          eg.addColorStop(1, "#241e16");
        }
        eCtx.fillStyle = eg;
        eCtx.fillRect(paneX + 2, paneY + 3, paneW - 4, paneH - 5);
      }

      // Đố dọc nhôm Anodized xám đồng / bạc mờ sắc nét
      aCtx.fillStyle = variant === "office" ? "#687b8f" : "#6f6b63";
      aCtx.fillRect(x0, paneY, 1.8, paneH);
      aCtx.fillStyle = "#141f2c";
      aCtx.fillRect(x0 + cellW - 1.6, paneY, 1.6, paneH);

      rCtx.fillStyle = "#7c7c7c";
      rCtx.fillRect(x0, y0, 2.4, cellH);
    }

    // Dải spandrel gờ sàn bê tông ốp nhôm xám đá / travertine hiện đại
    const slabGrad = aCtx.createLinearGradient(0, y0, 0, y0 + slabH);
    if (variant === "office") {
      slabGrad.addColorStop(0, "#8393a3");
      slabGrad.addColorStop(0.34, "#3e4e5e");
      slabGrad.addColorStop(1, "#1d2936");
    } else {
      slabGrad.addColorStop(0, "#9c9589");
      slabGrad.addColorStop(0.36, "#4c4c4a");
      slabGrad.addColorStop(1, "#222933");
    }
    aCtx.fillStyle = slabGrad;
    aCtx.fillRect(0, y0, size, slabH);

    // Đường nẹp chỉ kim loại mảnh chạy ngang mũi sàn
    aCtx.fillStyle = variant === "office" ? "#b4c2d0" : "#c4bcb0";
    aCtx.fillRect(0, y0 + 0.6, size, 1.4);

    rCtx.fillStyle = "#8a8a8a";
    rCtx.fillRect(0, y0, size, slabH);
  }

  const sheen = aCtx.createLinearGradient(0, 0, size * 0.9, size);
  sheen.addColorStop(0, "rgba(190, 220, 244, 0.16)");
  sheen.addColorStop(0.35, "rgba(120, 160, 196, 0.05)");
  sheen.addColorStop(0.65, "rgba(165, 200, 232, 0.12)");
  sheen.addColorStop(1, "rgba(18, 30, 44, 0.14)");
  aCtx.fillStyle = sheen;
  aCtx.fillRect(0, 0, size, size);

  const setupRepeat = (canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    registerTex(tex);
    return tex;
  };

  return {
    albedo: setupRepeat(albedoCanvas, true),
    emissive: setupRepeat(emissiveCanvas, true),
    roughness: setupRepeat(roughCanvas, false),
  };
}

function createPodiumRetailTexture(registerTex: (t: THREE.Texture) => void): {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const aCanvas = document.createElement("canvas");
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext("2d");

  const eCanvas = document.createElement("canvas");
  eCanvas.width = size;
  eCanvas.height = size;
  const eCtx = eCanvas.getContext("2d");

  if (!aCtx || !eCtx) return null;

  aCtx.fillStyle = "#48453f";
  aCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 32) {
    aCtx.fillStyle = y % 64 === 0 ? "rgba(20, 24, 30, 0.30)" : "rgba(176, 168, 154, 0.14)";
    aCtx.fillRect(0, y, size, 2.5);
  }

  const bays = 8;
  const bayW = size / bays;
  for (let i = 0; i < bays; i += 1) {
    const bx = i * bayW + 8;
    const bw = bayW - 16;
    const by = size * 0.18;
    const bh = size * 0.74;

    const glassGrad = aCtx.createLinearGradient(bx, by, bx, by + bh);
    glassGrad.addColorStop(0, "#192838");
    glassGrad.addColorStop(0.52, "#2b3f54");
    glassGrad.addColorStop(1, "#635a4b");
    aCtx.fillStyle = glassGrad;
    aCtx.fillRect(bx, by, bw, bh);

    aCtx.strokeStyle = "#262b33";
    aCtx.lineWidth = 3;
    aCtx.strokeRect(bx, by, bw, bh);

    const emGrad = eCtx.createLinearGradient(bx, by, bx, by + bh);
    emGrad.addColorStop(0, "#161e28");
    emGrad.addColorStop(0.6, "#5c503d");
    emGrad.addColorStop(1, "#6e5e46");
    eCtx.fillStyle = emGrad;
    eCtx.fillRect(bx + 3, by + 6, bw - 6, bh - 10);
  }

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;
  registerTex(albedo);

  const emissive = new THREE.CanvasTexture(eCanvas);
  emissive.wrapS = THREE.RepeatWrapping;
  emissive.wrapT = THREE.ClampToEdgeWrapping;
  emissive.colorSpace = THREE.SRGBColorSpace;
  registerTex(emissive);

  return { albedo, emissive };
}

/** Texture hệ lam nhôm thông gió tầng kỹ thuật mái (`mechanical penthouse louver screen`) */
function createMechanicalLouverTexture(
  registerTex: (t: THREE.Texture) => void,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#1c2430";
  ctx.fillRect(0, 0, w, h);

  // Các nan chớp nhôm ngang tạo khe tối thông gió chiller thực tế
  for (let y = 8; y < h - 8; y += 8) {
    ctx.fillStyle = "#5a6675";
    ctx.fillRect(0, y, w, 3.2);
    ctx.fillStyle = "#0e141c";
    ctx.fillRect(0, y + 3.2, w, 3.6);
  }

  // Sườn đứng khung thép chia khoang lam kỹ thuật
  const bays = 8;
  const bayW = w / bays;
  for (let i = 0; i <= bays; i += 1) {
    ctx.fillStyle = "#3f4a59";
    ctx.fillRect(i * bayW - 3, 0, 6, h);
  }

  // Diềm mũ parapet trên cùng và chân đế
  ctx.fillStyle = "#7a8594";
  ctx.fillRect(0, 0, w, 8);
  ctx.fillStyle = "#323b48";
  ctx.fillRect(0, h - 8, w, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  registerTex(tex);
  return tex;
}

function createHelipadTexture(registerTex: (t: THREE.Texture) => void): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#1e2633";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.strokeStyle = "#dfd0ad";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
  ctx.lineWidth = 5;
  ctx.setLineDash([18, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#f1f5f9";
  const hw = r * 0.34;
  const hh = r * 0.44;
  const bar = 22;
  ctx.fillRect(cx - hw, cy - hh, bar, hh * 2);
  ctx.fillRect(cx + hw - bar, cy - hh, bar, hh * 2);
  ctx.fillRect(cx - hw, cy - bar / 2, hw * 2, bar);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  registerTex(tex);
  return tex;
}

/** Tạo hình học mái dốc 4 mặt (Architectural Hipped Roof) có đường nóc ngang chuẩn cho Biệt thự */
function createHippedRoofGeometry(w: number, riseH: number, d: number): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const alongX = w >= d;
  const ridgeHalf = alongX ? Math.max(0.15, hw - hd * 0.82) : Math.max(0.15, hd - hw * 0.82);

  const bl: [number, number, number] = [-hw, 0, -hd];
  const fl: [number, number, number] = [-hw, 0, hd];
  const fr: [number, number, number] = [hw, 0, hd];
  const br: [number, number, number] = [hw, 0, -hd];

  const r1: [number, number, number] = alongX ? [-ridgeHalf, riseH, 0] : [0, riseH, -ridgeHalf];
  const r2: [number, number, number] = alongX ? [ridgeHalf, riseH, 0] : [0, riseH, ridgeHalf];

  const verts: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  if (alongX) {
    // Mặt trước (+z)
    pushTri(fl, fr, r2);
    pushTri(fl, r2, r1);
    // Mặt sau (-z)
    pushTri(br, bl, r1);
    pushTri(br, r1, r2);
    // Mặt trái (-x)
    pushTri(bl, fl, r1);
    // Mặt phải (+x)
    pushTri(fr, br, r2);
  } else {
    // Mặt phải (+x)
    pushTri(fr, br, r1);
    pushTri(fr, r1, r2);
    // Mặt trái (-x)
    pushTri(bl, fl, r2);
    pushTri(bl, r2, r1);
    // Mặt sau (-z)
    pushTri(br, bl, r1);
    // Mặt trước (+z)
    pushTri(fl, fr, r2);
  }

  // Đáy mái
  pushTri(bl, br, fr);
  pushTri(bl, fr, fl);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ───────────────────────── Three.js WebGL CustomLayerInterface ───────────────────────── */

interface BuildingEntry {
  spec: ServicedBuildingSpec;
  scene: THREE.Scene;
  root: THREE.Group;
  facadeMaterials: THREE.MeshStandardMaterial[];
  accentMaterials: THREE.MeshBasicMaterial[];
  lastProjectionMatrix: THREE.Matrix4;
}

export class ServicedWebGL3DLayer implements CustomLayerInterface {
  readonly id = SERVICED_WEBGL_3D_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private map: MLMap | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera = new THREE.Camera();
  private enabled = true;
  private darkAtmosphere = true;

  private points: MapPoint[] = [];
  private activeId: string | null = null;
  private signature = "";

  private entries: BuildingEntry[] = [];
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();

  private envTex: THREE.CanvasTexture | null = null;
  private resTex: CurtainWallTextureSet | null = null;
  private offTex: CurtainWallTextureSet | null = null;
  private podiumTex: { albedo: THREE.CanvasTexture; emissive: THREE.CanvasTexture } | null = null;
  private louverTex: THREE.CanvasTexture | null = null;
  private helipadTex: THREE.CanvasTexture | null = null;

  private sharedPlinthGraniteMat: THREE.MeshStandardMaterial | null = null;
  private sharedStoneMat: THREE.MeshStandardMaterial | null = null;
  private sharedPilasterMat: THREE.MeshStandardMaterial | null = null;
  private sharedDarkMetalMat: THREE.MeshStandardMaterial | null = null;
  private sharedRecessedLoggiaMat: THREE.MeshStandardMaterial | null = null;
  private sharedSilverMullionMat: THREE.MeshStandardMaterial | null = null;
  private sharedLouverScreenMat: THREE.MeshStandardMaterial | null = null;
  private sharedGardenMat: THREE.MeshStandardMaterial | null = null;
  private sharedPoolMat: THREE.MeshStandardMaterial | null = null;
  private sharedVillaWallMat: THREE.MeshStandardMaterial | null = null;
  private sharedTimberMat: THREE.MeshStandardMaterial | null = null;
  private sharedRoofSlateMat: THREE.MeshStandardMaterial | null = null;
  private sharedSurveyStakeMat: THREE.MeshStandardMaterial | null = null;
  private sharedSurveyTipMat: THREE.MeshStandardMaterial | null = null;
  private sharedHelipadMat: THREE.MeshStandardMaterial | null = null;

  onAdd(map: MLMap, gl: WebGL2RenderingContext): void {
    this.map = map;
    const renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
    });
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    this.renderer = renderer;

    this.initSharedAssets();
    this.rebuildEntries();
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  private trackTex = (tex: THREE.Texture): void => {
    this.textures.add(tex);
  };

  private initSharedAssets(): void {
    this.envTex = createEnvironmentReflectionTexture(this.trackTex);
    this.resTex = createCurtainWallTextures("residential", this.trackTex);
    this.offTex = createCurtainWallTextures("office", this.trackTex);
    this.podiumTex = createPodiumRetailTexture(this.trackTex);
    this.louverTex = createMechanicalLouverTexture(this.trackTex);
    this.helipadTex = createHelipadTexture(this.trackTex);

    this.sharedPlinthGraniteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b3038,
        roughness: 0.72,
        metalness: 0.12,
      }),
    );

    this.sharedStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8d8579,
        roughness: 0.66,
        metalness: 0.08,
      }),
    );

    this.sharedPilasterMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa39b8e,
        roughness: 0.54,
        metalness: 0.16,
      }),
    );

    this.sharedDarkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x202936,
        roughness: 0.4,
        metalness: 0.46,
      }),
    );

    this.sharedRecessedLoggiaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x152230,
        roughness: 0.28,
        metalness: 0.34,
        envMapIntensity: 0.45,
      }),
    );

    this.sharedSilverMullionMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7e8d9e,
        roughness: 0.34,
        metalness: 0.48,
      }),
    );

    this.sharedLouverScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.louverTex ?? undefined,
        color: 0xcbd5e1,
        roughness: 0.48,
        metalness: 0.42,
      }),
    );

    this.sharedGardenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x27402e,
        roughness: 0.9,
        metalness: 0.02,
      }),
    );

    this.sharedPoolMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d5f75,
        emissive: 0x0b2a36,
        emissiveIntensity: 0.14,
        roughness: 0.14,
        metalness: 0.2,
      }),
    );

    this.sharedVillaWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc2bab0,
        roughness: 0.58,
        metalness: 0.06,
      }),
    );

    this.sharedTimberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6f4e35,
        roughness: 0.64,
        metalness: 0.06,
      }),
    );

    this.sharedRoofSlateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262f3b,
        roughness: 0.54,
        metalness: 0.22,
      }),
    );

    this.sharedSurveyStakeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.55,
        metalness: 0.05,
      }),
    );

    this.sharedSurveyTipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc2410c,
        roughness: 0.48,
        metalness: 0.08,
      }),
    );

    this.sharedHelipadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.helipadTex ?? undefined,
        color: 0xd8dee9,
        transparent: true,
        roughness: 0.62,
        metalness: 0.14,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
  }

  private clearBuildingGeometries(): void {
    for (const entry of this.entries) {
      entry.scene.clear();
    }
    this.entries = [];
  }

  setData(options: {
    points: MapPoint[];
    activeId?: string | null;
    is3d: boolean;
    darkAtmosphere: boolean;
  }): void {
    const nextActiveId = options.activeId ?? null;
    const nextEnabled = options.is3d;
    const nextDark = options.darkAtmosphere;

    const nextSig = options.points
      .map(
        (p) =>
          `${p.id}:${p.lng.toFixed(6)},${p.lat.toFixed(6)}:${p.propertyType ?? ""}:${p.floors ?? ""}:${p.area ?? ""}:${p.vip ? 1 : 0}:${p.projectSlug ?? ""}:${p.projectName ?? ""}:${p.href ?? ""}:${p.bearingDeg ?? ""}:${p.lotWidthM ?? ""}:${p.lotDepthM ?? ""}:${(p.customTowers ?? []).map((t) => `${t.name}@${t.floors}`).join(",")}`,
      )
      .join("|");

    const sigChanged = nextSig !== this.signature;
    const appearanceChanged =
      nextActiveId !== this.activeId ||
      nextDark !== this.darkAtmosphere ||
      nextEnabled !== this.enabled;

    this.enabled = nextEnabled;
    this.darkAtmosphere = nextDark;
    this.activeId = nextActiveId;
    this.points = options.points;

    if (!this.renderer) return;

    if (sigChanged) {
      this.signature = nextSig;
      this.rebuildEntries();
      this.map?.triggerRepaint?.();
    } else if (appearanceChanged) {
      this.updateActiveAppearance();
      this.map?.triggerRepaint?.();
    }
  }

  private updateActiveAppearance(): void {
    for (const entry of this.entries) {
      const isActive = entry.spec.id === this.activeId;
      entry.spec.isActive = isActive;

      for (const mat of entry.facadeMaterials) {
        mat.emissiveIntensity = isActive
          ? this.darkAtmosphere
            ? 0.22
            : 0.14
          : this.darkAtmosphere
            ? 0.14
            : 0.09;
      }

      for (const acc of entry.accentMaterials) {
        acc.color.setHex(isActive ? 0xd9bf84 : 0x8a8275);
      }
    }
  }

  private createFacadeMaterial(
    variant: "residential" | "office",
    widthM: number,
    heightM: number,
    facadeStyle?: TowerFacadeStyle,
  ): THREE.MeshStandardMaterial {
    const src = variant === "office" ? this.offTex : this.resTex;
    const repX = Math.max(1, Math.round(widthM / 22));
    const repY = Math.max(1, Math.round(heightM / 50));

    let albedo: THREE.CanvasTexture | undefined;
    let emissive: THREE.CanvasTexture | undefined;
    let roughness: THREE.CanvasTexture | undefined;

    if (src) {
      albedo = src.albedo.clone();
      albedo.wrapS = THREE.RepeatWrapping;
      albedo.wrapT = THREE.RepeatWrapping;
      albedo.repeat.set(repX, repY);
      albedo.colorSpace = THREE.SRGBColorSpace;
      albedo.needsUpdate = true;
      this.trackTex(albedo);

      emissive = src.emissive.clone();
      emissive.wrapS = THREE.RepeatWrapping;
      emissive.wrapT = THREE.RepeatWrapping;
      emissive.repeat.set(repX, repY);
      emissive.colorSpace = THREE.SRGBColorSpace;
      emissive.needsUpdate = true;
      this.trackTex(emissive);

      roughness = src.roughness.clone();
      roughness.wrapS = THREE.RepeatWrapping;
      roughness.wrapT = THREE.RepeatWrapping;
      roughness.repeat.set(repX, repY);
      roughness.needsUpdate = true;
      this.trackTex(roughness);
    }

    const tintHex =
      variant === "office"
        ? 0xd8e6f3
        : facadeStyle === "travertine-glass"
          ? 0xe4dcd0
          : facadeStyle === "champagne-bronze"
            ? 0xe0d1b7
            : facadeStyle === "coastal-glass"
              ? 0xc8e3f6
              : 0xd4e0ec;

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: albedo,
        emissiveMap: emissive,
        roughnessMap: roughness,
        color: tintHex,
        emissive: 0xffe8c8,
        emissiveIntensity: 0.14,
        metalness: 0.24,
        roughness: 0.22,
        envMapIntensity: 0.62,
      }),
    );
  }

  private createPodiumGlazedMaterial(widthM: number): THREE.MeshStandardMaterial {
    let albedo: THREE.CanvasTexture | undefined;
    let emissive: THREE.CanvasTexture | undefined;
    if (this.podiumTex) {
      const repX = Math.max(1, Math.round(widthM / 20));
      albedo = this.podiumTex.albedo.clone();
      albedo.wrapS = THREE.RepeatWrapping;
      albedo.repeat.set(repX, 1);
      albedo.colorSpace = THREE.SRGBColorSpace;
      albedo.needsUpdate = true;
      this.trackTex(albedo);

      emissive = this.podiumTex.emissive.clone();
      emissive.wrapS = THREE.RepeatWrapping;
      emissive.repeat.set(repX, 1);
      emissive.colorSpace = THREE.SRGBColorSpace;
      emissive.needsUpdate = true;
      this.trackTex(emissive);
    }

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: albedo,
        emissiveMap: emissive,
        color: 0xc6bfb4,
        emissive: 0xffe0ad,
        emissiveIntensity: 0.16,
        roughness: 0.52,
        metalness: 0.16,
        envMapIntensity: 0.38,
      }),
    );
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    baseY: number,
    z: number,
    mat: THREE.Material | THREE.Material[],
  ): THREE.Mesh {
    const geo = this.trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, baseY + h / 2, z);
    parent.add(mesh);
    return mesh;
  }

  private addHippedRoof(
    parent: THREE.Object3D,
    w: number,
    riseH: number,
    d: number,
    x: number,
    baseY: number,
    z: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const geo = this.trackGeo(createHippedRoofGeometry(w, riseH, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, baseY, z);
    parent.add(mesh);
    return mesh;
  }

  /**
   * Dựng khối đế thương mại có hàng cột đá sảnh thông tầng (Podium Glass Colonnade) nằm gọn 100% trong khoảng lùi.
   */
  private addColonnadePodiumBlock(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    cx: number,
    baseY: number,
    cz: number,
    podiumGlassMat: THREE.MeshStandardMaterial,
  ): void {
    const capMat = this.sharedPlinthGraniteMat ?? this.sharedStoneMat ?? podiumGlassMat;
    const pilasterMat = this.sharedPilasterMat ?? this.sharedStoneMat ?? capMat;

    // Lõi kính thương mại lùi sâu vào trong hàng cột 1.1m tạo bóng đổ sâu cho sảnh
    const inset = Math.min(1.1, w * 0.08, d * 0.08);
    this.addBox(parent, w - inset * 2, h - 0.8, d - inset * 2, cx, baseY, cz, [
      podiumGlassMat,
      podiumGlassMat,
      capMat,
      capMat,
      podiumGlassMat,
      podiumGlassMat,
    ]);

    // Hệ cột đá Travertine / Granite bao quanh hành lang sảnh (Colonnade Pillars)
    const colW = Math.max(0.75, Math.min(1.35, w * 0.028));
    const colsX = Math.max(3, Math.min(8, Math.round(w / 10)));
    for (let i = 0; i < colsX; i += 1) {
      const t = colsX === 1 ? 0 : i / (colsX - 1) - 0.5;
      const px = cx + t * (w - colW);
      this.addBox(parent, colW, h - 0.8, colW, px, baseY, cz + (d - colW) / 2, pilasterMat);
      this.addBox(parent, colW, h - 0.8, colW, px, baseY, cz - (d - colW) / 2, pilasterMat);
    }

    const colsZ = Math.max(3, Math.min(6, Math.round(d / 11)));
    for (let j = 1; j < colsZ - 1; j += 1) {
      const t = j / (colsZ - 1) - 0.5;
      const pz = cz + t * (d - colW);
      this.addBox(parent, colW, h - 0.8, colW, cx + (w - colW) / 2, baseY, pz, pilasterMat);
      this.addBox(parent, colW, h - 0.8, colW, cx - (w - colW) / 2, baseY, pz, pilasterMat);
    }

    // Dầm cổ trần & gờ mái đá khối đế (Podium Cornice)
    this.addBox(parent, w, 0.85, d, cx, baseY + h - 0.85, cz, pilasterMat);
  }

  /**
   * Dựng thân tháp kiến trúc thực tế:
   * - Khe loggia âm tường chạy dọc (`recessed loggia vertical channels`) tạo bóng đổ khối thật
   * - Trụ góc kết cấu (`structural corner pilasters`)
   * - Hệ đố đứng nhôm Anodized & tầng lánh nạn / sky-reveal
   */
  private addArticulatedTowerShaft(
    parent: THREE.Object3D,
    w: number,
    baseY: number,
    topY: number,
    d: number,
    cx: number,
    cz: number,
    facadeMat: THREE.MeshStandardMaterial,
    isOffice: boolean,
  ): void {
    const h = topY - baseY;
    if (h <= 3) return;

    const capMat = this.sharedRoofSlateMat ?? facadeMat;
    const loggiaMat = this.sharedRecessedLoggiaMat ?? facadeMat;
    const pilasterMat = isOffice
      ? (this.sharedDarkMetalMat ?? facadeMat)
      : (this.sharedPilasterMat ?? facadeMat);
    const mullionMat = this.sharedSilverMullionMat ?? pilasterMat;

    // 1. Lõi lùi sâu đóng vai trò khe loggia kính âm tối màu (Recessed Loggia Core)
    const recess = Math.min(1.15, w * 0.055, d * 0.055);
    this.addBox(parent, w - recess * 2, h, d - recess * 2, cx, baseY, cz, [
      loggiaMat,
      loggiaMat,
      capMat,
      capMat,
      loggiaMat,
      loggiaMat,
    ]);

    // 2. Các mảng mặt dựng kính nhô ra trước/sau tách thành 3 nhịp để lộ 2 rãnh Loggia dọc sắc nét
    const baySideW = w * 0.28;
    const bayCenterW = w * 0.26;
    const wingSlabD = recess * 1.05;
    for (const bx of [-w * 0.34, 0, w * 0.34]) {
      const bw = bx === 0 ? bayCenterW : baySideW;
      this.addBox(
        parent,
        bw,
        h - 0.35,
        wingSlabD,
        cx + bx,
        baseY,
        cz + (d - wingSlabD) / 2,
        [pilasterMat, pilasterMat, capMat, capMat, facadeMat, facadeMat],
      );
      this.addBox(
        parent,
        bw,
        h - 0.35,
        wingSlabD,
        cx + bx,
        baseY,
        cz - (d - wingSlabD) / 2,
        [pilasterMat, pilasterMat, capMat, capMat, facadeMat, facadeMat],
      );
    }

    // Hai mảng mặt dựng bên hông (±x) để lộ khe loggia hông
    const sideBayD = d * 0.34;
    for (const bz of [-d * 0.26, d * 0.26]) {
      this.addBox(
        parent,
        wingSlabD,
        h - 0.35,
        sideBayD,
        cx + (w - wingSlabD) / 2,
        baseY,
        cz + bz,
        [facadeMat, facadeMat, capMat, capMat, pilasterMat, pilasterMat],
      );
      this.addBox(
        parent,
        wingSlabD,
        h - 0.35,
        sideBayD,
        cx - (w - wingSlabD) / 2,
        baseY,
        cz + bz,
        [facadeMat, facadeMat, capMat, capMat, pilasterMat, pilasterMat],
      );
    }

    // 3. 4 trụ góc kết cấu (Structural Corner Pilasters) đóng khung toàn bộ chiều cao tháp
    const colSize = Math.max(0.95, Math.min(1.85, w * 0.068));
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as [number, number][]) {
      this.addBox(
        parent,
        colSize,
        h + 0.3,
        colSize,
        cx + sx * ((w - colSize) / 2),
        baseY,
        cz + sz * ((d - colSize) / 2),
        pilasterMat,
      );
    }

    // 4. Đai tầng kỹ thuật giữa / lánh nạn (Refuge / Sky-Reveal Band) ở tháp cao >= 55m
    if (h >= 55) {
      const refugeY = baseY + h * 0.58;
      this.addBox(parent, w + 0.15, 0.55, d + 0.15, cx, refugeY, cz, mullionMat);
      this.addBox(parent, w + 0.15, 0.45, d + 0.15, cx, refugeY + 3.2, cz, mullionMat);
    }

    // 5. Viền mũ mái nhôm Anodized mảnh trên đỉnh tháp (Crown Cornice)
    this.addBox(parent, w + 0.25, 0.5, d + 0.25, cx, topY - 0.45, cz, mullionMat);
  }

  /**
   * Tầng kỹ thuật mái (`rooftop mechanical penthouse louver screen`):
   * Quây lam nhôm thông gió bao quanh cụm thang máy / tháp giải nhiệt trung tâm.
   */
  private addMechanicalPenthouseCrown(
    parent: THREE.Object3D,
    towerW: number,
    towerD: number,
    roofY: number,
    cx: number,
    cz: number,
    crownH: number,
    withHelipad: boolean,
  ): void {
    const screenW = towerW * 0.72;
    const screenD = towerD * 0.7;
    const louverMat = this.sharedLouverScreenMat ?? this.sharedDarkMetalMat;
    const darkMetal = this.sharedDarkMetalMat ?? louverMat;
    const mullion = this.sharedSilverMullionMat ?? darkMetal;
    if (!louverMat || !darkMetal || !mullion) return;

    // Parapet chân mái quanh chu vi đỉnh tháp
    const parapetT = 0.55;
    this.addBox(parent, towerW, 1.05, parapetT, cx, roofY, cz + (towerD - parapetT) / 2, darkMetal);
    this.addBox(parent, towerW, 1.05, parapetT, cx, roofY, cz - (towerD - parapetT) / 2, darkMetal);
    this.addBox(parent, parapetT, 1.05, towerD, cx + (towerW - parapetT) / 2, roofY, cz, darkMetal);
    this.addBox(parent, parapetT, 1.05, towerD, cx - (towerW - parapetT) / 2, roofY, cz, darkMetal);

    // Khối quây lam nhôm thông gió tầng kỹ thuật mái (Mechanical Louver Enclosure)
    this.addBox(parent, screenW, crownH, screenD, cx, roofY, cz, [
      louverMat,
      louverMat,
      darkMetal,
      darkMetal,
      louverMat,
      louverMat,
    ]);

    // Khung giằng lam trên đỉnh (Architectural Crown Frame) + Cụm máy giải nhiệt bên trong
    this.addBox(parent, screenW + 0.35, 0.38, screenD + 0.35, cx, roofY + crownH, cz, mullion);
    this.addBox(
      parent,
      screenW * 0.42,
      1.1,
      screenD * 0.36,
      cx - screenW * 0.16,
      roofY + crownH + 0.35,
      cz,
      darkMetal,
    );

    if (withHelipad && this.sharedHelipadMat) {
      const padSize = Math.min(screenW, screenD) * 0.76;
      const padGeo = this.trackGeo(new THREE.PlaneGeometry(padSize, padSize));
      padGeo.rotateX(-Math.PI / 2);
      const padMesh = new THREE.Mesh(padGeo, this.sharedHelipadMat);
      padMesh.position.set(cx, roofY + crownH + 0.44, cz);
      parent.add(padMesh);
    }
  }

  /**
   * Dựng đúng 1 toà tháp theo đặc tả `ProjectTowerSpec` đồng bộ 1:1 với `Tower3DExplorer`:
   * giữ nguyên số lượng tháp, vị trí X/Z tương đối, góc xoay, số tầng, tông mặt dựng & kiểu vương miện mái.
   */
  private addProjectArchTower(
    parent: THREE.Object3D,
    tower: ArchTowerSpec,
    fitScale: number,
    ox: number,
    oz: number,
    towerBaseY: number,
    facadeMaterials: THREE.MeshStandardMaterial[],
    accentMat: THREE.MeshBasicMaterial,
  ): void {
    const tx = ox + tower.offsetXM * fitScale;
    const tz = oz + tower.offsetZM * fitScale;
    const tw = Math.max(12, tower.widthM * fitScale);
    const td = Math.max(11, tower.depthM * fitScale);
    const rawTowerTopY = Math.max(towerBaseY + 14, Math.min(185, Math.round(tower.floors * 3.6)));
    const towerTopY =
      fitScale < 1
        ? Math.max(towerBaseY + 14, Math.round(towerBaseY + (rawTowerTopY - towerBaseY) * fitScale))
        : rawTowerTopY;

    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    if (tower.rotationDeg) {
      tGroup.rotation.y = -(tower.rotationDeg * Math.PI) / 180;
    }
    parent.add(tGroup);

    const mullion = this.sharedSilverMullionMat ?? this.sharedDarkMetalMat ?? accentMat;

    if (tower.crownType === "helipad-spire") {
      // Tháp biểu tượng giật cấp (Landmark 81 Signature)
      const hTotal = towerTopY - towerBaseY;
      const tier1Top = towerBaseY + hTotal * 0.56;
      const tier2Top = towerBaseY + hTotal * 0.82;

      const fac1 = this.createFacadeMaterial("residential", tw, tier1Top - towerBaseY, tower.facade);
      const fac2 = this.createFacadeMaterial("residential", tw * 0.78, tier2Top - tier1Top, tower.facade);
      const fac3 = this.createFacadeMaterial("residential", tw * 0.56, towerTopY - tier2Top, tower.facade);
      facadeMaterials.push(fac1, fac2, fac3);

      this.addArticulatedTowerShaft(tGroup, tw, towerBaseY, tier1Top, td, 0, 0, fac1, false);
      this.addArticulatedTowerShaft(tGroup, tw * 0.78, tier1Top, tier2Top, td * 0.78, 0, 0, fac2, false);
      this.addArticulatedTowerShaft(tGroup, tw * 0.56, tier2Top, towerTopY, td * 0.56, 0, 0, fac3, false);
      this.addMechanicalPenthouseCrown(tGroup, tw * 0.56, td * 0.56, towerTopY, 0, 0, 4.8, true);

      // Chóp kim loại mảnh nhận diện tháp biểu tượng
      this.addBox(tGroup, 1.4, 14.5, 1.4, 0, towerTopY + 5.2, 0, mullion);
      this.addBox(tGroup, 0.5, 6.5, 0.5, 0, towerTopY + 19.7, 0, accentMat);
      return;
    }

    const facadeMat = this.createFacadeMaterial(
      "residential",
      tw,
      towerTopY - towerBaseY,
      tower.facade,
    );
    facadeMaterials.push(facadeMat);

    if (tower.crownType === "penthouse-terrace") {
      const mainTopY = Math.max(towerBaseY + 10, towerTopY - 6.5);
      this.addArticulatedTowerShaft(tGroup, tw, towerBaseY, mainTopY, td, 0, 0, facadeMat, false);
      // Tầng Sky Penthouse giật cấp có ban công sân vườn + khung Pergola champagne-bronze
      const phW = tw * 0.84;
      const phD = td * 0.84;
      this.addArticulatedTowerShaft(tGroup, phW, mainTopY, towerTopY, phD, 0, 0, facadeMat, false);
      this.addMechanicalPenthouseCrown(tGroup, phW, phD, towerTopY, 0, 0, 3.8, tower.floors >= 28);
      this.addBox(tGroup, phW + 0.8, 0.42, phD + 0.8, 0, towerTopY + 3.9, 0, accentMat);
      return;
    }

    this.addArticulatedTowerShaft(tGroup, tw, towerBaseY, towerTopY, td, 0, 0, facadeMat, false);
    this.addMechanicalPenthouseCrown(
      tGroup,
      tw,
      td,
      towerTopY,
      0,
      0,
      tower.crownType === "sky-lounge" ? 4.8 : 4.2,
      tower.floors >= 28,
    );

    if (tower.crownType === "sky-lounge") {
      // Mái hắt Sky Lounge đồng champagne đặc trưng
      this.addBox(tGroup, tw * 0.84, 0.48, td * 0.82, 0, towerTopY + 5.0, 0, accentMat);
    }
  }

  private buildHighRiseTower(entry: BuildingEntry): void {
    const { spec, root, facadeMaterials, accentMaterials } = entry;
    const isOffice = spec.archetype === "van-phong";
    const roofH = spec.roofHeightM;
    const envW = spec.buildableW;
    const envD = spec.buildableD;
    const ox = spec.offsetXM;
    const oz = spec.offsetZM;
    const projectArch = !isOffice ? spec.projectArch : null;
    const podiumH = isOffice ? 11.2 : (projectArch?.podiumHeightM ?? 9.8);

    const accentMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: spec.isActive ? 0xd9bf84 : 0x8a8275,
      }),
    );
    accentMaterials.push(accentMat);

    const podiumSideMat = this.createPodiumGlazedMaterial(envW);
    facadeMaterials.push(podiumSideMat);

    // ĐỒNG BỘ 1:1 VỚI `resolveProjectArchitecture()` CHO DỰ ÁN MASTERPLAN & TIN ĐĂNG TRÊN LÔ DỰ ÁN CHUẨN (KHÔNG CO ÉP fitScale < 0.75)
    if (projectArch && projectArch.towers.length > 0) {
      const fitX = Math.min(1, (envW * 0.98) / Math.max(1, projectArch.podiumWidthM));
      const fitZ = Math.min(1, (envD * 0.98) / Math.max(1, projectArch.podiumDepthM));
      const fitScale = Math.min(fitX, fitZ);
      if (fitScale >= MIN_PROJECT_ARCH_FIT_SCALE || (spec.towerCount > 0 && spec.parcelW >= projectArch.podiumWidthM * 0.75)) {
        const safeFitScale = Math.max(MIN_PROJECT_ARCH_FIT_SCALE, fitScale);
        const podiumW = Math.min(envW * 0.98, projectArch.podiumWidthM * safeFitScale);
        const podiumD = Math.min(envD * 0.98, projectArch.podiumDepthM * safeFitScale);

        if (spec.parcelShape === "l-corner") {
          const mainPodW = envW * 0.96;
          const mainPodD = envD * 0.58;
          const mainPodZ = oz - envD * 0.19;

          const wingPodW = envW * 0.62;
          const wingPodD = envD * 0.42;
          const wingPodX = ox - envW * 0.17;
          const wingPodZ = oz + envD * 0.27;

          if (this.sharedPlinthGraniteMat) {
            this.addBox(root, mainPodW * 1.02, 0.7, mainPodD * 1.02, ox, 0, mainPodZ, this.sharedPlinthGraniteMat);
            this.addBox(root, wingPodW * 1.02, 0.7, wingPodD * 1.02, wingPodX, 0, wingPodZ, this.sharedPlinthGraniteMat);
          }
          this.addColonnadePodiumBlock(root, mainPodW, podiumH, mainPodD, ox, 0.7, mainPodZ, podiumSideMat);
          this.addColonnadePodiumBlock(root, wingPodW, podiumH * 0.88, wingPodD, wingPodX, 0.7, wingPodZ, podiumSideMat);

          if (this.sharedGardenMat) {
            this.addBox(root, mainPodW * 0.9, 0.36, mainPodD * 0.88, ox, podiumH + 0.7, mainPodZ, this.sharedGardenMat);
            this.addBox(
              root,
              wingPodW * 0.88,
              0.36,
              wingPodD * 0.86,
              wingPodX,
              podiumH * 0.88 + 0.7,
              wingPodZ,
              this.sharedGardenMat,
            );
          }
          if (this.sharedPoolMat && this.sharedStoneMat) {
            const poolW = wingPodW * 0.54;
            const poolD = wingPodD * 0.48;
            this.addBox(
              root,
              poolW + 1.0,
              0.44,
              poolD + 1.0,
              wingPodX,
              podiumH * 0.88 + 0.85,
              wingPodZ,
              this.sharedStoneMat,
            );
            this.addBox(root, poolW, 0.52, poolD, wingPodX, podiumH * 0.88 + 0.9, wingPodZ, this.sharedPoolMat);
          }
        } else {
          const plinthW = Math.min(envW * 0.98, podiumW * 1.05);
          const plinthD = Math.min(envD * 0.98, podiumD * 1.06);

          if (this.sharedPlinthGraniteMat) {
            this.addBox(root, plinthW, 0.72, plinthD, ox, 0, oz, this.sharedPlinthGraniteMat);
          }
          this.addColonnadePodiumBlock(root, podiumW, podiumH, podiumD, ox, 0.72, oz, podiumSideMat);

          if (this.sharedGardenMat) {
            this.addBox(
              root,
              podiumW * 0.9,
              0.38,
              podiumD * 0.88,
              ox,
              podiumH + 0.72,
              oz,
              this.sharedGardenMat,
            );
          }
          if (this.sharedPoolMat && this.sharedStoneMat) {
            const poolCfg = projectArch.poolPlacement;
            const poolW = poolCfg ? poolCfg.widthM * safeFitScale : podiumW * 0.34;
            const poolD = poolCfg ? poolCfg.depthM * safeFitScale : podiumD * 0.22;
            const poolX = ox + (poolCfg ? poolCfg.xM * safeFitScale : 0);
            const poolZ = oz + (poolCfg ? poolCfg.zM * safeFitScale : podiumD * 0.24);
            this.addBox(
              root,
              poolW + 1.0,
              0.46,
              poolD + 1.0,
              poolX,
              podiumH + 0.86,
              poolZ,
              this.sharedStoneMat,
            );
            this.addBox(root, poolW, 0.54, poolD, poolX, podiumH + 0.9, poolZ, this.sharedPoolMat);
          }
        }

        const towerBaseY = podiumH + 1.08;
        for (const tower of projectArch.towers) {
          this.addProjectArchTower(
            root,
            tower,
            safeFitScale,
            ox,
            oz,
            towerBaseY,
            facadeMaterials,
            accentMat,
          );
        }
        return;
      }
    }

    if (spec.parcelShape === "l-corner") {
      // Khối đế chữ L khớp chính xác với ranh đất quy hoạch chữ L (Vinhomes Central Park / Starlake)
      const mainPodW = envW * 0.96;
      const mainPodD = envD * 0.58;
      const mainPodZ = oz - envD * 0.19;

      const wingPodW = envW * 0.62;
      const wingPodD = envD * 0.42;
      const wingPodX = ox - envW * 0.17;
      const wingPodZ = oz + envD * 0.27;

      if (this.sharedPlinthGraniteMat) {
        this.addBox(root, mainPodW * 1.02, 0.7, mainPodD * 1.02, ox, 0, mainPodZ, this.sharedPlinthGraniteMat);
        this.addBox(root, wingPodW * 1.02, 0.7, wingPodD * 1.02, wingPodX, 0, wingPodZ, this.sharedPlinthGraniteMat);
      }
      this.addColonnadePodiumBlock(root, mainPodW, podiumH, mainPodD, ox, 0.7, mainPodZ, podiumSideMat);
      this.addColonnadePodiumBlock(root, wingPodW, podiumH * 0.88, wingPodD, wingPodX, 0.7, wingPodZ, podiumSideMat);

      if (this.sharedGardenMat) {
        this.addBox(root, mainPodW * 0.9, 0.36, mainPodD * 0.88, ox, podiumH + 0.7, mainPodZ, this.sharedGardenMat);
        this.addBox(
          root,
          wingPodW * 0.88,
          0.36,
          wingPodD * 0.86,
          wingPodX,
          podiumH * 0.88 + 0.7,
          wingPodZ,
          this.sharedGardenMat,
        );
      }
      if (this.sharedPoolMat && this.sharedStoneMat) {
        const poolW = wingPodW * 0.54;
        const poolD = wingPodD * 0.48;
        this.addBox(
          root,
          poolW + 1.0,
          0.44,
          poolD + 1.0,
          wingPodX,
          podiumH * 0.88 + 0.85,
          wingPodZ,
          this.sharedStoneMat,
        );
        this.addBox(root, poolW, 0.52, poolD, wingPodX, podiumH * 0.88 + 0.9, wingPodZ, this.sharedPoolMat);
      }

      const towerBaseY = podiumH + 1.05;
      const t1W = envW * 0.36;
      const t1D = mainPodD * 0.68;
      const t1X = ox - envW * 0.2;
      const t1Z = mainPodZ;
      const fac1 = this.createFacadeMaterial("residential", t1W, roofH - towerBaseY);
      facadeMaterials.push(fac1);
      this.addArticulatedTowerShaft(root, t1W, towerBaseY, roofH, t1D, t1X, t1Z, fac1, false);
      this.addMechanicalPenthouseCrown(root, t1W, t1D, roofH, t1X, t1Z, 5.4, spec.floors >= 22);

      const wingH = Math.round(roofH * 0.8);
      const t2W = envW * 0.32;
      const t2D = mainPodD * 0.64;
      const t2X = ox + envW * 0.22;
      const t2Z = mainPodZ;
      const fac2 = this.createFacadeMaterial("residential", t2W, wingH - towerBaseY);
      facadeMaterials.push(fac2);
      this.addArticulatedTowerShaft(root, t2W, towerBaseY, wingH, t2D, t2X, t2Z, fac2, false);
      this.addMechanicalPenthouseCrown(root, t2W, t2D, wingH, t2X, t2Z, 4.4, false);
      return;
    }

    // Khối đế tiêu chuẩn (luôn nằm gọn 100% bên trong `(lotWidthM - 2 * setbackM) × (lotDepthM - 2 * setbackM)`)
    const plinthW = envW * 0.98;
    const plinthD = envD * 0.98;
    const podiumW = envW * 0.9;
    const podiumD = envD * 0.88;

    if (this.sharedPlinthGraniteMat) {
      this.addBox(root, plinthW, 0.72, plinthD, ox, 0, oz, this.sharedPlinthGraniteMat);
    }
    this.addColonnadePodiumBlock(root, podiumW, podiumH, podiumD, ox, 0.72, oz, podiumSideMat);

    if (this.sharedGardenMat) {
      this.addBox(
        root,
        podiumW * 0.9,
        0.38,
        podiumD * 0.88,
        ox,
        podiumH + 0.72,
        oz,
        this.sharedGardenMat,
      );
    }
    if (!isOffice && this.sharedPoolMat && this.sharedStoneMat) {
      const poolW = podiumW * 0.32;
      const poolD = podiumD * 0.22;
      const poolX = ox + podiumW * 0.22;
      const poolZ = oz + podiumD * 0.2;
      this.addBox(
        root,
        poolW + 1.0,
        0.46,
        poolD + 1.0,
        poolX,
        podiumH + 0.86,
        poolZ,
        this.sharedStoneMat,
      );
      this.addBox(root, poolW, 0.54, poolD, poolX, podiumH + 0.9, poolZ, this.sharedPoolMat);
    }

    const towerBaseY = podiumH + 1.08;

    if (isOffice) {
      // Toà tháp văn phòng hạng A giật cấp với khe loggia đứng, cột góc & tầng kỹ thuật mái
      const mainW = podiumW * 0.62;
      const mainD = podiumD * 0.66;
      const midY = Math.round(roofH * 0.68);
      const facLower = this.createFacadeMaterial("office", mainW, midY - towerBaseY);
      facadeMaterials.push(facLower);
      this.addArticulatedTowerShaft(root, mainW, towerBaseY, midY, mainD, ox, oz, facLower, true);

      const upperW = mainW * 0.82;
      const upperD = mainD * 0.82;
      const facUpper = this.createFacadeMaterial("office", upperW, roofH - midY);
      facadeMaterials.push(facUpper);
      this.addArticulatedTowerShaft(root, upperW, midY, roofH, upperD, ox, oz, facUpper, true);
      this.addMechanicalPenthouseCrown(root, upperW, upperD, roofH, ox, oz, 5.6, true);
    } else if (podiumW >= 58 && podiumD >= 36) {
      // Tổ hợp căn hộ 2 tháp (Signature + Wing) đặt dọc theo trục mặt tiền đường phố với tỷ lệ độ mảnh chuẩn
      const mainW = Math.max(14, podiumW * 0.42);
      const mainD = Math.max(13, podiumD * 0.62);
      const mainX = ox - podiumW * 0.2;
      const mainZ = oz - podiumD * 0.04;
      const clampedMainH = Math.max(
        towerBaseY + 24,
        Math.min(roofH, Math.round(Math.min(mainW, mainD) * 4.4)),
      );

      const facMain = this.createFacadeMaterial("residential", mainW, clampedMainH - towerBaseY);
      facadeMaterials.push(facMain);
      this.addArticulatedTowerShaft(root, mainW, towerBaseY, clampedMainH, mainD, mainX, mainZ, facMain, false);
      this.addMechanicalPenthouseCrown(
        root,
        mainW,
        mainD,
        clampedMainH,
        mainX,
        mainZ,
        5.0,
        spec.floors >= 22,
      );

      const wingH = Math.max(towerBaseY + 18, Math.round(clampedMainH * 0.8));
      const wingW = Math.max(13, mainW * 0.88);
      const wingD = Math.max(12, mainD * 0.88);
      const wingX = ox + podiumW * 0.21;
      const wingZ = oz + podiumD * 0.05;

      const facWing = this.createFacadeMaterial("residential", wingW, wingH - towerBaseY);
      facadeMaterials.push(facWing);
      this.addArticulatedTowerShaft(root, wingW, towerBaseY, wingH, wingD, wingX, wingZ, facWing, false);
      this.addMechanicalPenthouseCrown(root, wingW, wingD, wingH, wingX, wingZ, 4.2, false);

      const bridgeY = Math.round(clampedMainH * 0.54);
      if (bridgeY + 4 < wingH && this.sharedSilverMullionMat) {
        const spanX = Math.max(2, wingX - mainX - (mainW + wingW) * 0.42);
        this.addBox(
          root,
          spanX,
          3.4,
          mainD * 0.26,
          (mainX + wingX) / 2,
          bridgeY,
          (mainZ + wingZ) / 2,
          facWing,
        );
        this.addBox(
          root,
          spanX + 0.4,
          0.4,
          mainD * 0.3,
          (mainX + wingX) / 2,
          bridgeY + 3.4,
          (mainZ + wingZ) / 2,
          this.sharedSilverMullionMat,
        );
      }
    } else {
      // Toà căn hộ Boutique đơn khối chuẩn tỷ lệ trên lô đất độc lập (không bao giờ co ép thành tháp tăm)
      const towerW = Math.min(podiumW * 0.88, Math.max(14, podiumW * 0.74));
      const towerD = Math.min(podiumD * 0.86, Math.max(12, podiumD * 0.72));
      const clampedRoofH = Math.max(
        towerBaseY + 20,
        Math.min(roofH, Math.round(Math.min(towerW, towerD) * 4.2)),
      );
      const mainShaftTopY = Math.max(towerBaseY + 14, clampedRoofH - 6.5);
      const fac = this.createFacadeMaterial("residential", towerW, mainShaftTopY - towerBaseY);
      facadeMaterials.push(fac);
      this.addArticulatedTowerShaft(root, towerW, towerBaseY, mainShaftTopY, towerD, ox, oz, fac, false);

      // Tầng Sky Terrace giật cấp thanh lịch trên đỉnh tháp boutique
      const phW = towerW * 0.84;
      const phD = towerD * 0.84;
      const facTop = this.createFacadeMaterial("residential", phW, clampedRoofH - mainShaftTopY);
      facadeMaterials.push(facTop);
      this.addArticulatedTowerShaft(root, phW, mainShaftTopY, clampedRoofH, phD, ox, oz, facTop, false);
      this.addMechanicalPenthouseCrown(root, phW, phD, clampedRoofH, ox, oz, 3.8, spec.isVip);
      this.addBox(root, phW + 0.7, 0.4, phD + 0.7, ox, clampedRoofH + 3.9, oz, accentMat);
    }
  }

  /**
   * Biệt thự hiện đại / Đông Dương (`biet-thu`):
   * Nằm gọn 100% trong khoảng lùi thửa đất (`16m×24m`..`20m×26m`), có mái dốc đá đen + diềm gỗ Teak đua rộng + hồ bơi lap pool sân trong.
   */
  private buildModernVilla(entry: BuildingEntry): void {
    const { spec, root, facadeMaterials, accentMaterials } = entry;
    const envW = spec.buildableW;
    const envD = spec.buildableD;
    const ox = spec.offsetXM;
    const oz = spec.offsetZM;
    const roofH = spec.roofHeightM;

    const accentMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: spec.isActive ? 0xd9bf84 : 0x8a8275 }),
    );
    accentMaterials.push(accentMat);

    const glassMat = this.createFacadeMaterial("residential", 14, 10);
    facadeMaterials.push(glassMat);
    const wallMat = this.sharedVillaWallMat ?? glassMat;
    const timberMat = this.sharedTimberMat ?? wallMat;
    const slateMat = this.sharedRoofSlateMat ?? wallMat;
    const stoneMat = this.sharedStoneMat ?? wallMat;

    // 1. Nền sân vườn & lối dạo đá Travertine nằm khít trong khoảng lùi `(lotWidthM - 2 * setbackM)`
    if (this.sharedGardenMat) {
      this.addBox(root, envW * 0.98, 0.28, envD * 0.98, ox, 0, oz, this.sharedGardenMat);
    }
    this.addBox(root, envW * 0.84, 0.42, envD * 0.78, ox - envW * 0.04, 0.12, oz, stoneMat);

    // 2. Hồ bơi dài sân trong (Courtyard Lap Pool) + Sàn tắm nắng gỗ Teak
    const deckW = envW * 0.42;
    const deckD = envD * 0.48;
    const poolCenterX = ox + envW * 0.22;
    const poolCenterZ = oz + envD * 0.16;
    this.addBox(root, deckW, 0.48, deckD, poolCenterX, 0.16, poolCenterZ, timberMat);
    if (this.sharedPoolMat) {
      this.addBox(
        root,
        deckW * 0.78,
        0.54,
        deckD * 0.82,
        poolCenterX + deckW * 0.05,
        0.18,
        poolCenterZ,
        stoneMat,
      );
      this.addBox(
        root,
        deckW * 0.68,
        0.6,
        deckD * 0.74,
        poolCenterX + deckW * 0.05,
        0.2,
        poolCenterZ,
        this.sharedPoolMat,
      );
    }

    // 3. Khối chính Biệt thự (2–3 tầng) với diềm gỗ Teak đua ngang & Mái dốc đá Slate 4 mặt
    const bodyH = Math.max(7.2, roofH * 0.68);
    const fl1H = bodyH * 0.52;
    const fl2H = bodyH * 0.48;
    const mainW = envW * 0.52;
    const mainD = envD * 0.56;
    const mainX = ox - envW * 0.16;
    const mainZ = oz - envD * 0.1;

    this.addBox(root, mainW, fl1H, mainD, mainX, 0.54, mainZ, [
      wallMat,
      wallMat,
      wallMat,
      wallMat,
      glassMat,
      wallMat,
    ]);
    // Sàn hiên & diềm mái đua tầng 1 ốp gỗ Teak
    const eave1W = Math.min(envW * 0.62, mainW + 1.1);
    const eave1D = Math.min(envD * 0.66, mainD + 1.1);
    this.addBox(root, eave1W, 0.34, eave1D, mainX, 0.54 + fl1H, mainZ, timberMat);
    this.addBox(root, eave1W + 0.12, 0.18, eave1D + 0.12, mainX, 0.88 + fl1H, mainZ, wallMat);

    // Tầng lầu lùi nhẹ tạo ban công kính nhìn xuống hồ bơi
    const upperW = mainW * 0.9;
    const upperD = mainD * 0.88;
    const upperBaseY = 1.06 + fl1H;
    this.addBox(root, upperW, fl2H, upperD, mainX - mainW * 0.03, upperBaseY, mainZ, [
      glassMat,
      wallMat,
      wallMat,
      wallMat,
      glassMat,
      wallMat,
    ]);

    // Diềm mái gỗ Teak + Mái dốc đá Slate 4 mặt (Pitched Slate-and-Timber Roof Overhang)
    const roofEaveW = Math.min(envW * 0.62, upperW + 1.3);
    const roofEaveD = Math.min(envD * 0.66, upperD + 1.3);
    const eaveY = upperBaseY + fl2H;
    this.addBox(root, roofEaveW, 0.28, roofEaveD, mainX - mainW * 0.03, eaveY, mainZ, timberMat);
    const hipRise = Math.max(2.1, Math.min(3.4, roofH - eaveY));
    this.addHippedRoof(
      root,
      roofEaveW + 0.16,
      hipRise,
      roofEaveD + 0.16,
      mainX - mainW * 0.03,
      eaveY + 0.28,
      mainZ,
      slateMat,
    );

    // 4. Cánh phụ chữ L nối ra sân vườn trước & gara có mái hiên đá - gỗ giật cấp
    const wingW = envW * 0.34;
    const wingD = envD * 0.34;
    const wingX = ox + envW * 0.2;
    const wingZ = oz - envD * 0.22;
    const wingH = fl1H * 0.96;
    this.addBox(root, wingW, wingH, wingD, wingX, 0.54, wingZ, [
      wallMat,
      glassMat,
      wallMat,
      wallMat,
      glassMat,
      wallMat,
    ]);
    const wingRoofW = Math.min(envW * 0.42, wingW + 0.9);
    const wingRoofD = Math.min(envD * 0.42, wingD + 0.9);
    this.addBox(root, wingRoofW, 0.26, wingRoofD, wingX, 0.54 + wingH, wingZ, timberMat);
    this.addHippedRoof(
      root,
      wingRoofW + 0.1,
      Math.max(1.3, hipRise * 0.58),
      wingRoofD + 0.1,
      wingX,
      0.8 + wingH,
      wingZ,
      slateMat,
    );
  }

  /**
   * Nhà phố thương mại / Nhà ống đô thị (`nha-pho` — mặt tiền hẹp `5m..8m × 20m..25m`):
   * Mặt tiền kính tầng trệt, tường biên đặc hai bên, ban công âm từng tầng có trần gỗ & tum sân thượng.
   */
  private buildModernShophouse(entry: BuildingEntry): void {
    const { spec, root, facadeMaterials, accentMaterials } = entry;
    const w = spec.buildableW;
    const d = spec.buildableD;
    const ox = spec.offsetXM;
    const oz = spec.offsetZM;
    const roofH = spec.roofHeightM;
    const floors = Math.max(3, Math.min(7, spec.floors));

    const accentMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: spec.isActive ? 0xd9bf84 : 0x8a8275 }),
    );
    accentMaterials.push(accentMat);

    const shopBaseMat = this.createPodiumGlazedMaterial(Math.max(8, w * 2));
    facadeMaterials.push(shopBaseMat);
    const upperGlassMat = this.createFacadeMaterial("residential", Math.max(10, w * 2), roofH);
    facadeMaterials.push(upperGlassMat);

    const wallMat = this.sharedVillaWallMat ?? upperGlassMat;
    const darkMetal = this.sharedDarkMetalMat ?? wallMat;
    const timberMat = this.sharedTimberMat ?? wallMat;
    const roofMat = this.sharedRoofSlateMat ?? wallMat;

    // 1. Tầng trệt thương mại (cao 4.6m) với cổng đá Granite & mặt kính lùi 0.6m
    const gfH = 4.6;
    this.addBox(root, w, gfH, d * 0.94, ox, 0, oz - d * 0.03, [
      wallMat,
      wallMat,
      wallMat,
      wallMat,
      shopBaseMat,
      wallMat,
    ]);
    const pierW = Math.max(0.38, w * 0.09);
    this.addBox(root, pierW, gfH, 0.7, ox - (w - pierW) / 2, 0, oz + d * 0.46, darkMetal);
    this.addBox(root, pierW, gfH, 0.7, ox + (w - pierW) / 2, 0, oz + d * 0.46, darkMetal);
    this.addBox(root, w, 0.45, 0.85, ox, gfH - 0.45, oz + d * 0.45, darkMetal);

    // 2. Thân nhà phố với hai vách biên vươn ra mặt tiền & các tầng ban công âm (Recessed Balconies)
    const upperTotalH = Math.max(7.2, roofH - gfH - 2.4);
    const upperFloors = Math.max(2, floors - 1);
    const storyH = upperTotalH / upperFloors;
    const balconyDepth = Math.min(1.45, d * 0.08);

    // Khối thân chính lùi sau ban công trước (+z) và chừa khe thoáng giếng trời sau (-z)
    const coreD = d - balconyDepth - 1.1;
    const coreZ = oz - balconyDepth * 0.5 + 0.35;
    this.addBox(root, w - pierW * 1.4, upperTotalH, coreD, ox, gfH, coreZ, [
      wallMat,
      wallMat,
      roofMat,
      wallMat,
      upperGlassMat,
      upperGlassMat,
    ]);

    // Hai vách tường biên kiến trúc (Party-Wall Blade Fins) kẹp hai bên mặt đứng
    const finW = Math.max(0.32, w * 0.075);
    this.addBox(root, finW, upperTotalH + 0.4, d * 0.96, ox - (w - finW) / 2, gfH, oz, wallMat);
    this.addBox(root, finW, upperTotalH + 0.4, d * 0.96, ox + (w - finW) / 2, gfH, oz, wallMat);

    // Sàn ban công, trần ốp gỗ Teak & lan can kính tối ở từng tầng lầu
    const innerBalconyW = Math.max(1.2, w - finW * 2);
    const frontZ = oz + d * 0.48 - balconyDepth * 0.5;
    const railZ = oz + d * 0.48 - 0.12;
    for (let f = 0; f < upperFloors; f += 1) {
      const floorY = gfH + f * storyH;
      // Sàn đua ban công
      this.addBox(root, innerBalconyW, 0.26, balconyDepth, ox, floorY, frontZ, wallMat);
      // Lan can kính khung kim loại tối
      this.addBox(root, innerBalconyW, 0.95, 0.14, ox, floorY + 0.26, railZ, darkMetal);
      // Trần ban công ốp gỗ Teak ấm áp ở mặt dưới sàn tầng kế tiếp
      this.addBox(
        root,
        innerBalconyW,
        0.16,
        balconyDepth * 0.95,
        ox,
        floorY + storyH - 0.22,
        frontZ,
        timberMat,
      );
    }

    // Mũ mái mặt tiền & Khối tum thang sân thượng lùi sâu + dàn lam Pergola trước
    const mainTopY = gfH + upperTotalH;
    this.addBox(root, w, 0.38, d * 0.96, ox, mainTopY, oz, wallMat);

    const tumH = Math.max(2.2, roofH - mainTopY);
    this.addBox(root, w * 0.78, tumH, d * 0.44, ox, mainTopY + 0.38, oz - d * 0.08, [
      wallMat,
      wallMat,
      roofMat,
      wallMat,
      upperGlassMat,
      wallMat,
    ]);
    this.addBox(root, w * 0.84, 0.28, d * 0.48, ox, mainTopY + 0.38 + tumH, oz - d * 0.08, roofMat);

    // Khung lam che nắng sân thượng phía trước (+z)
    const pergolaZ = oz + d * 0.28;
    this.addBox(root, finW, tumH * 0.88, 0.35, ox - (w - finW) / 2, mainTopY + 0.38, pergolaZ, wallMat);
    this.addBox(root, finW, tumH * 0.88, 0.35, ox + (w - finW) / 2, mainTopY + 0.38, pergolaZ, wallMat);
    this.addBox(root, w, 0.24, d * 0.28, ox, mainTopY + 0.38 + tumH * 0.82, pergolaZ, timberMat);
  }

  /**
   * Đất nền quy hoạch đã cắm mốc (`dat-nen`):
   * Nền đất san phẳng, bó vỉa đá mặt tiền và 4 cọc mốc bê tông địa chính sơn đầu đỏ-trắng sắc nét.
   */
  private buildServicedLandPlot(entry: BuildingEntry): void {
    const { spec, root, accentMaterials } = entry;
    const w = spec.buildableW;
    const d = spec.buildableD;
    const ox = spec.offsetXM;
    const oz = spec.offsetZM;

    const accentMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: spec.isActive ? 0xd9bf84 : 0x9c9282 }),
    );
    accentMaterials.push(accentMat);

    const stoneMat = this.sharedStoneMat ?? accentMat;
    const gardenMat = this.sharedGardenMat ?? stoneMat;
    const stakeMat = this.sharedSurveyStakeMat ?? stoneMat;
    const tipMat = this.sharedSurveyTipMat ?? accentMat;

    // Nền thửa đất san phẳng & bó vỉa đá vỉa hè mặt tiền (+z)
    this.addBox(root, w, 0.26, d, ox, 0, oz, stoneMat);
    this.addBox(root, w * 0.88, 0.3, d * 0.9, ox, 0.03, oz, gardenMat);
    this.addBox(root, w, 0.38, Math.min(0.65, d * 0.06), ox, 0, oz + d * 0.48, stoneMat);

    // 4 cọc mốc bê tông địa chính (Surveyed Cadastral Boundary Stakes) tại 4 góc khoảng lùi
    const stakeSize = Math.max(0.24, Math.min(0.42, w * 0.06));
    const stakeH = 1.15;
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as [number, number][]) {
      const px = ox + sx * (w / 2 - stakeSize * 0.6);
      const pz = oz + sz * (d / 2 - stakeSize * 0.6);
      this.addBox(root, stakeSize, stakeH * 0.72, stakeSize, px, 0.24, pz, stakeMat);
      this.addBox(root, stakeSize * 1.06, stakeH * 0.28, stakeSize * 1.06, px, 0.24 + stakeH * 0.72, pz, tipMat);
    }
  }

  private rebuildEntries(): void {
    this.clearBuildingGeometries();
    const specs = buildServiced3DSpecs(this.points, this.activeId);

    for (const spec of specs) {
      const scene = new THREE.Scene();
      if (this.envTex) {
        scene.environment = this.envTex;
      }

      // Ánh sáng mặt trời chiếu từ Tây Bắc (312°) sang Đông Nam (132°), đồng bộ 100% với bóng đổ `ancu-serviced-shadow`
      const hemi = new THREE.HemisphereLight(0xdcebfa, 0x293442, 1.08);
      hemi.position.set(0, 200, 0);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.52);
      sunLight.position.set(-115, 175, -104);
      scene.add(sunLight);

      const skyRimLight = new THREE.DirectionalLight(0x9bc0e6, 0.68);
      skyRimLight.position.set(95, 115, 88);
      scene.add(skyRimLight);

      const root = new THREE.Group();
      root.rotation.y = spec.angleRad;
      scene.add(root);

      const entry: BuildingEntry = {
        spec,
        scene,
        root,
        facadeMaterials: [],
        accentMaterials: [],
        lastProjectionMatrix: new THREE.Matrix4(),
      };

      if (spec.archetype === "can-ho" || spec.archetype === "van-phong") {
        this.buildHighRiseTower(entry);
      } else if (spec.archetype === "biet-thu") {
        this.buildModernVilla(entry);
      } else if (spec.archetype === "nha-pho") {
        this.buildModernShophouse(entry);
      } else {
        this.buildServicedLandPlot(entry);
      }

      this.entries.push(entry);
    }

    this.updateActiveAppearance();
  }

  render(_gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    if (!this.enabled || !this.renderer || this.entries.length === 0) return;

    const rawMatrix =
      options?.defaultProjectionData?.mainMatrix ??
      options?.modelViewProjectionMatrix ??
      (Array.isArray(options) || ArrayBuffer.isView(options)
        ? (options as unknown as ArrayLike<number>)
        : null);

    if (!rawMatrix || rawMatrix.length < 16) return;

    const pitchRad = ((this.map?.getPitch?.() ?? 58) * Math.PI) / 180;
    const bearingRad = ((this.map?.getBearing?.() ?? -20) * Math.PI) / 180;
    const dist = 420;
    const horiz = Math.max(2, dist * Math.sin(pitchRad));
    const camUp = Math.max(45, dist * Math.cos(pitchRad));
    const camEast = -horiz * Math.sin(bearingRad);
    const camSouth = horiz * Math.cos(bearingRad);

    this.camera.position.set(camEast, camUp, camSouth);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 24, 0);
    this.camera.updateMatrixWorld(true);

    const m0 = Number(rawMatrix[0]);
    const m1 = Number(rawMatrix[1]);
    const m2 = Number(rawMatrix[2]);
    const m3 = Number(rawMatrix[3]);
    const m4 = Number(rawMatrix[4]);
    const m5 = Number(rawMatrix[5]);
    const m6 = Number(rawMatrix[6]);
    const m7 = Number(rawMatrix[7]);
    const m8 = Number(rawMatrix[8]);
    const m9 = Number(rawMatrix[9]);
    const m10 = Number(rawMatrix[10]);
    const m11 = Number(rawMatrix[11]);
    const m12 = Number(rawMatrix[12]);
    const m13 = Number(rawMatrix[13]);
    const m14 = Number(rawMatrix[14]);
    const m15 = Number(rawMatrix[15]);

    const modelToClip = new THREE.Matrix4();

    this.renderer.resetState();

    for (const entry of this.entries) {
      const { mercatorX: tx, mercatorY: ty, mercatorZ: tz, meterScale: s } = entry.spec;

      // Nhân ma trận trực tiếp ở độ chính xác Float64 để triệt tiêu 100% hiện tượng rung đỉnh (Float32 jitter)
      modelToClip.set(
        m0 * s,
        m8 * s,
        m4 * s,
        m0 * tx + m4 * ty + m8 * tz + m12,
        m1 * s,
        m9 * s,
        m5 * s,
        m1 * tx + m5 * ty + m9 * tz + m13,
        m2 * s,
        m10 * s,
        m6 * s,
        m2 * tx + m6 * ty + m10 * tz + m14,
        m3 * s,
        m11 * s,
        m7 * s,
        m3 * tx + m7 * ty + m11 * tz + m15,
      );

      entry.lastProjectionMatrix.copy(modelToClip);
      this.camera.projectionMatrix.multiplyMatrices(modelToClip, this.camera.matrixWorld);
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();

      this.renderer.render(entry.scene, this.camera);
    }

    this.renderer.resetState();
  }

  /** Raycast chính xác vào thân công trình 3D khi người dùng click / hover */
  pickBuildingAtScreenPoint(
    xPx: number,
    yPx: number,
    canvasWidthCss: number,
    canvasHeightCss: number,
  ): string | null {
    if (!this.enabled || this.entries.length === 0 || canvasWidthCss <= 0 || canvasHeightCss <= 0) {
      return null;
    }

    const ndcX = (xPx / canvasWidthCss) * 2 - 1;
    const ndcY = -(yPx / canvasHeightCss) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    const invProj = new THREE.Matrix4();
    const nearPt = new THREE.Vector3();
    const farPt = new THREE.Vector3();

    let closestId: string | null = null;
    let closestT = Infinity;

    for (const entry of this.entries) {
      const det = entry.lastProjectionMatrix.determinant();
      if (!Number.isFinite(det) || Math.abs(det) < 1e-24) continue;

      invProj.copy(entry.lastProjectionMatrix).invert();
      nearPt.set(ndcX, ndcY, -1).applyMatrix4(invProj);
      farPt.set(ndcX, ndcY, 1).applyMatrix4(invProj);

      const dir = farPt.sub(nearPt);
      const segLen = dir.length();
      if (segLen < 1e-6) continue;
      dir.divideScalar(segLen);

      raycaster.ray.set(nearPt, dir);
      entry.root.updateMatrixWorld(true);
      const hits = raycaster.intersectObject(entry.root, true);
      if (hits.length > 0) {
        const tNorm = hits[0].distance / segLen;
        if (tNorm < closestT) {
          closestT = tNorm;
          closestId = entry.spec.id;
        }
      }
    }

    return closestId;
  }

  onRemove(): void {
    this.clearBuildingGeometries();

    this.geometries.forEach((g) => g.dispose());
    this.geometries.clear();

    this.materials.forEach((m) => m.dispose());
    this.materials.clear();

    this.textures.forEach((t) => t.dispose());
    this.textures.clear();

    this.envTex = null;
    this.resTex = null;
    this.offTex = null;
    this.podiumTex = null;
    this.louverTex = null;
    this.helipadTex = null;
    this.sharedPlinthGraniteMat = null;
    this.sharedStoneMat = null;
    this.sharedPilasterMat = null;
    this.sharedDarkMetalMat = null;
    this.sharedRecessedLoggiaMat = null;
    this.sharedSilverMullionMat = null;
    this.sharedLouverScreenMat = null;
    this.sharedGardenMat = null;
    this.sharedPoolMat = null;
    this.sharedVillaWallMat = null;
    this.sharedTimberMat = null;
    this.sharedRoofSlateMat = null;
    this.sharedSurveyStakeMat = null;
    this.sharedSurveyTipMat = null;
    this.sharedHelipadMat = null;

    this.renderer?.dispose();
    this.renderer = null;
    this.map = null;
  }
}

const mapWebGLLayerRegistry = new WeakMap<MLMap, ServicedWebGL3DLayer>();

export function pickServiced3DBuilding(
  map: MLMap,
  point: { x: number; y: number },
): string | null {
  const customLayer = mapWebGLLayerRegistry.get(map);
  if (!customLayer) return null;
  const canvas = map.getCanvas?.();
  const rect = canvas?.getBoundingClientRect?.();
  const w = rect?.width || canvas?.clientWidth || 0;
  const h = rect?.height || canvas?.clientHeight || 0;
  return customLayer.pickBuildingAtScreenPoint(point.x, point.y, w, h);
}

const WORLD_DIMMER_GEOJSON: GeoJSON.FeatureCollection<GeoJSON.Polygon> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-180, -85],
            [180, -85],
            [180, 85],
            [-180, 85],
            [-180, -85],
          ],
        ],
      },
    },
  ],
};

const flattenedBaseStyleMaps = new WeakSet<MLMap>();
const sanitizedBasemapMaps = new WeakSet<MLMap>();

interface ServicedMapSyncState {
  legacyCleaned: boolean;
  skySig: string;
  dimmerOpacity: number;
  dimmerVisible: boolean | null;
  shadowVisible: boolean | null;
  geojsonSig: string;
  webglVisible: boolean | null;
}

const mapSyncStateRegistry = new WeakMap<MLMap, ServicedMapSyncState>();

/**
 * Ẩn và làm phẳng TUYỆT ĐỐI mọi lớp `fill-extrusion` mặc định của nền bản đồ (OpenFreeMap)
 * CHỈ MỘT LẦN duy nhất trên mỗi bản đồ để không huỷ/tải lại vector tiles khi đang `flyTo`.
 */
export function flattenNonServicedBuildings(map: MLMap): void {
  if (flattenedBaseStyleMaps.has(map)) return;
  const layers = map.getStyle()?.layers ?? [];
  if (layers.length === 0) return;
  flattenedBaseStyleMaps.add(map);

  for (const layer of layers) {
    if (layer.type === "fill-extrusion") {
      const curVis = (layer as { layout?: Record<string, unknown> }).layout?.visibility;
      if (curVis !== "none") {
        try {
          map.setLayoutProperty(layer.id, "visibility", "none");
        } catch {
          /* bỏ qua */
        }
      }
      try {
        map.setPaintProperty(layer.id, "fill-extrusion-height", 0);
        map.setPaintProperty(layer.id, "fill-extrusion-opacity", 0);
      } catch {
        /* bỏ qua */
      }
    }
  }
}

const NUMERIC_COMPARE_OPS = new Set(["<", "<=", ">", ">="]);

function sanitizeFilterExpression(expr: unknown): unknown {
  if (!Array.isArray(expr) || expr.length === 0) return expr;
  const op = expr[0];

  // Bọc điều kiện so sánh số có dùng ["get", ...] bằng kiểm tra kiểu "number" để không sinh cảnh báo khi thuộc tính là null
  if (
    typeof op === "string" &&
    NUMERIC_COMPARE_OPS.has(op) &&
    expr.length === 3 &&
    Array.isArray(expr[1]) &&
    expr[1][0] === "get" &&
    typeof expr[1][1] === "string" &&
    typeof expr[2] === "number"
  ) {
    return ["all", ["==", ["typeof", expr[1]], "number"], expr];
  }

  if (op === "all" || op === "any" || op === "!") {
    return [op, ...expr.slice(1).map((child) => sanitizeFilterExpression(child))];
  }

  return expr;
}

/**
 * Chuẩn hoá Style JSON của OpenFreeMap (ví dụ `liberty`) TRƯỚC khi MapLibre biên dịch layer:
 * - Loại bỏ các lớp biển hiệu quốc lộ Mỹ (`highway-shield-non-us`, `highway-shield-us-interstate`, `road_shield_us`)
 *   có biểu thức lọc `ref_length <= 6` dễ phát cảnh báo null và tham chiếu sprite không dùng tại Việt Nam.
 * - Làm phẳng sẵn các lớp `fill-extrusion` mặc định của nền bản đồ để chỉ hiển thị khối kiến trúc 3D dịch vụ.
 * - Bảo vệ mọi biểu thức so sánh số (`<`, `<=`, `>`, `>=`) khỏi giá trị thuộc tính `null` để log console luôn bằng 0 cảnh báo.
 */
export function sanitizeBasemapStyleSpec<T extends { layers?: unknown[] }>(style: T): T {
  if (!style || !Array.isArray(style.layers)) return style;

  const nextLayers: unknown[] = [];
  for (const rawLayer of style.layers) {
    if (!rawLayer || typeof rawLayer !== "object") {
      nextLayers.push(rawLayer);
      continue;
    }
    const layer = rawLayer as {
      id?: string;
      type?: string;
      filter?: unknown;
      layout?: Record<string, unknown>;
      paint?: Record<string, unknown>;
    };
    const id = layer.id ?? "";

    if (layer.type === "symbol" && !id.startsWith(SERVICED_LAYER_PREFIX)) {
      const iconExpr = JSON.stringify(layer.layout?.["icon-image"] ?? "");
      const isBrokenShield =
        /(?:road|highway)[-_]?shield|shield[-_]?us|us[-_]?interstate/i.test(id) ||
        /road_shield|us[-_]?interstate/i.test(iconExpr);
      if (isBrokenShield) {
        continue;
      }
    }

    if (layer.type === "fill-extrusion" && !id.startsWith(SERVICED_LAYER_PREFIX)) {
      nextLayers.push({
        ...layer,
        layout: {
          ...(layer.layout ?? {}),
          visibility: "none",
        },
        paint: {
          ...(layer.paint ?? {}),
          "fill-extrusion-height": 0,
          "fill-extrusion-opacity": 0,
        },
      });
      continue;
    }

    if (Array.isArray(layer.filter)) {
      nextLayers.push({
        ...layer,
        filter: sanitizeFilterExpression(layer.filter),
      });
      continue;
    }

    nextLayers.push(layer);
  }

  return {
    ...style,
    layers: nextLayers,
  } as T;
}

/**
 * Dọn sạch một lần các layer biển hiệu quốc lộ Mỹ (`road_shield_us` / `us-interstate`) bị lỗi biểu thức lọc
 * hoặc thiếu sprite trên style OpenFreeMap khi khởi tạo bản đồ Việt Nam.
 */
export function sanitizeBasemapStyleOnce(map: MLMap): void {
  if (sanitizedBasemapMaps.has(map)) return;
  const layers = map.getStyle()?.layers ?? [];
  if (layers.length === 0) return;
  sanitizedBasemapMaps.add(map);

  const maybeRemove = (map as MLMap & { removeLayer?: (id: string) => void }).removeLayer;
  if (typeof maybeRemove !== "function") return;

  for (const layer of layers) {
    if (layer.type !== "symbol" || layer.id.startsWith(SERVICED_LAYER_PREFIX)) continue;
    const iconExpr = JSON.stringify(
      (layer as { layout?: Record<string, unknown> }).layout?.["icon-image"] ?? "",
    );
    const isBrokenShield =
      /(?:road|highway)[-_]?shield|shield[-_]?us|us[-_]?interstate/i.test(layer.id) ||
      /road_shield|us[-_]?interstate/i.test(iconExpr);
    if (isBrokenShield) {
      try {
        map.removeLayer(layer.id);
      } catch {
        /* bỏ qua */
      }
    }
  }
}

/** Tìm layer symbol đầu tiên để chèn lớp phủ vệ tinh / bóng đổ nằm dưới tên đường & địa danh */
export function findFirstSymbolLayerId(map: MLMap): string | undefined {
  const layers = map.getStyle()?.layers ?? [];
  for (const layer of layers) {
    if (layer.type === "symbol" && !layer.id.startsWith(SERVICED_LAYER_PREFIX)) {
      return layer.id;
    }
  }
  return undefined;
}

/**
 * Đồng bộ hệ thống lớp Sa Bàn 3D thực tế:
 * - Khoá phẳng 100% khối nhà đại trà ngoài dịch vụ (chỉ chạy 1 lần trên mỗi style nền)
 * - Bóng đổ mặt trời chiếu xuống mặt đất vệ tinh (`ancu-serviced-shadow`, `#04070D`, `fill-opacity: 0.34`)
 * - Viền ranh đất GIS sắc nét (`ancu-serviced-parcel-glow` + `ancu-serviced-parcel-line` + `ancu-serviced-parcel-sublot`)
 * - Footprint click ẩn (`ancu-serviced-hit`, `fill-opacity: 0.01`)
 * - Lớp Three.js WebGL 3D kiến trúc thực tế (`ancu-serviced-webgl-3d`)
 */
export function syncServiced3DLayers(
  map: MLMap,
  options: {
    points: MapPoint[];
    activeId?: string | null;
    is3d: boolean;
    darkAtmosphere: boolean;
    satelliteActive?: boolean;
  },
): void {
  const { points, activeId, is3d, darkAtmosphere, satelliteActive = false } = options;

  flattenNonServicedBuildings(map);
  sanitizeBasemapStyleOnce(map);

  let syncState = mapSyncStateRegistry.get(map);
  if (!syncState) {
    syncState = {
      legacyCleaned: false,
      skySig: "",
      dimmerOpacity: -1,
      dimmerVisible: null,
      shadowVisible: null,
      geojsonSig: "",
      webglVisible: null,
    };
    mapSyncStateRegistry.set(map, syncState);
  }

  if (!syncState.legacyCleaned) {
    syncState.legacyCleaned = true;
    for (const legacyId of LEGACY_EXTRUDED_OR_BEACON_LAYERS) {
      if (map.getLayer(legacyId)) {
        try {
          map.setLayoutProperty(legacyId, "visibility", "none");
        } catch {
          /* bỏ qua */
        }
      }
    }
  }

  const beforeSymbolId = findFirstSymbolLayerId(map);

  const nextSkySig = is3d ? (satelliteActive || darkAtmosphere ? "3d-dark" : "3d-light") : "2d";
  if (is3d && syncState.skySig !== nextSkySig) {
    syncState.skySig = nextSkySig;
    try {
      const mapWithSky = map as MLMap & {
        setSky?: (sky: Record<string, unknown>) => void;
      };
      if (satelliteActive || darkAtmosphere) {
        mapWithSky.setSky?.({
          "sky-color": "#08111f",
          "horizon-color": "#1d324f",
          "fog-color": "#0d1726",
          "sky-horizon-blend": 0.62,
          "horizon-fog-blend": 0.68,
          "fog-ground-blend": 0.35,
        });
      } else {
        mapWithSky.setSky?.({
          "sky-color": "#dbeafe",
          "horizon-color": "#f4f1ea",
          "fog-color": "#efeae0",
          "sky-horizon-blend": 0.5,
          "horizon-fog-blend": 0.5,
          "fog-ground-blend": 0.22,
        });
      }
    } catch {
      /* bỏ qua nếu trình duyệt không hỗ trợ sky */
    }
  } else if (!is3d) {
    syncState.skySig = nextSkySig;
  }

  // 1. Lớp phủ cân bằng độ tương phản nền
  const dimmerOpacity = satelliteActive
    ? is3d
      ? 0.1
      : 0.06
    : darkAtmosphere
      ? is3d
        ? 0.56
        : 0.36
      : 0;
  const nextDimmerVis = dimmerOpacity > 0.01;

  if (!map.getSource(SERVICED_IDS.atmosphereSource)) {
    map.addSource(SERVICED_IDS.atmosphereSource, {
      type: "geojson",
      data: WORLD_DIMMER_GEOJSON,
    });
  }
  if (!map.getLayer(SERVICED_IDS.dimmerLayer)) {
    map.addLayer(
      {
        id: SERVICED_IDS.dimmerLayer,
        type: "fill",
        source: SERVICED_IDS.atmosphereSource,
        paint: {
          "fill-color": "#070b14",
          "fill-opacity": dimmerOpacity,
        },
      },
      beforeSymbolId,
    );
    if (!nextDimmerVis) {
      map.setLayoutProperty(SERVICED_IDS.dimmerLayer, "visibility", "none");
    }
    syncState.dimmerOpacity = dimmerOpacity;
    syncState.dimmerVisible = nextDimmerVis;
  } else {
    if (syncState.dimmerOpacity !== dimmerOpacity) {
      map.setPaintProperty(SERVICED_IDS.dimmerLayer, "fill-opacity", dimmerOpacity);
      syncState.dimmerOpacity = dimmerOpacity;
    }
    if (syncState.dimmerVisible !== nextDimmerVis) {
      map.setLayoutProperty(
        SERVICED_IDS.dimmerLayer,
        "visibility",
        nextDimmerVis ? "visible" : "none",
      );
      syncState.dimmerVisible = nextDimmerVis;
    }
  }

  // 2. Nguồn dữ liệu Ranh giới khu đất GIS & Bóng đổ mặt trời
  const geojsonSig = `${activeId ?? ""}::${points
    .map(
      (p) =>
        `${p.id}:${p.lng.toFixed(6)},${p.lat.toFixed(6)}:${p.propertyType ?? ""}:${p.floors ?? ""}:${p.area ?? ""}:${p.vip ? 1 : 0}:${p.projectSlug ?? ""}:${p.projectName ?? ""}:${p.href ?? ""}:${p.bearingDeg ?? ""}:${p.lotWidthM ?? ""}:${p.lotDepthM ?? ""}:${(p.customTowers ?? []).map((t) => `${t.name}@${t.floors}`).join(",")}`,
    )
    .join("|")}`;

  const existingParcelSrc = map.getSource(SERVICED_IDS.parcelSource) as
    | { setData: (data: GeoJSON.FeatureCollection) => void }
    | undefined;
  if (!existingParcelSrc) {
    const scene = buildServiced3DGeoJSON(points, activeId);
    map.addSource(SERVICED_IDS.parcelSource, {
      type: "geojson",
      data: scene.parcels,
    });
    syncState.geojsonSig = geojsonSig;
  } else if (syncState.geojsonSig !== geojsonSig) {
    const scene = buildServiced3DGeoJSON(points, activeId);
    existingParcelSrc.setData(scene.parcels);
    syncState.geojsonSig = geojsonSig;
  }

  // 2a. Bóng đổ mặt trời hướng Đông Nam (`ancu-serviced-shadow`) nằm trực tiếp trên nền ảnh vệ tinh dưới chân khối đế
  if (!map.getLayer(SERVICED_IDS.shadowLayer)) {
    map.addLayer(
      {
        id: SERVICED_IDS.shadowLayer,
        type: "fill",
        source: SERVICED_IDS.parcelSource,
        filter: ["==", ["get", "kind"], "shadow"],
        paint: {
          "fill-color": "#04070D",
          "fill-opacity": 0.34,
          "fill-antialias": true,
        },
      },
      beforeSymbolId,
    );
    if (!is3d) {
      map.setLayoutProperty(SERVICED_IDS.shadowLayer, "visibility", "none");
    }
    syncState.shadowVisible = is3d;
  } else if (syncState.shadowVisible !== is3d) {
    map.setLayoutProperty(SERVICED_IDS.shadowLayer, "visibility", is3d ? "visible" : "none");
    syncState.shadowVisible = is3d;
  }

  if (!map.getLayer(SERVICED_IDS.hitLayer)) {
    map.addLayer({
      id: SERVICED_IDS.hitLayer,
      type: "fill",
      source: SERVICED_IDS.parcelSource,
      filter: ["==", ["get", "kind"], "parcel"],
      paint: {
        "fill-color": "#0f172a",
        "fill-opacity": 0.01,
      },
    });
  }

  if (!map.getLayer(SERVICED_IDS.parcelGlow)) {
    map.addLayer({
      id: SERVICED_IDS.parcelGlow,
      type: "line",
      source: SERVICED_IDS.parcelSource,
      filter: ["==", ["get", "kind"], "parcel"],
      paint: {
        "line-color": [
          "case",
          ["boolean", ["get", "isActive"], false],
          "#ffe7a8",
          "#e5c17b",
        ],
        "line-width": [
          "case",
          ["boolean", ["get", "isActive"], false],
          5.0,
          3.2,
        ],
        "line-blur": 2.8,
        "line-opacity": [
          "case",
          ["boolean", ["get", "isActive"], false],
          0.7,
          0.42,
        ],
      },
    });
  }

  if (!map.getLayer(SERVICED_IDS.parcelLine)) {
    map.addLayer({
      id: SERVICED_IDS.parcelLine,
      type: "line",
      source: SERVICED_IDS.parcelSource,
      filter: ["==", ["get", "kind"], "parcel"],
      paint: {
        "line-color": [
          "case",
          ["boolean", ["get", "isActive"], false],
          "#fff8e3",
          "#f2d699",
        ],
        "line-width": [
          "case",
          ["boolean", ["get", "isActive"], false],
          2.2,
          1.65,
        ],
        "line-opacity": 0.94,
      },
    });
  }

  if (!map.getLayer(SERVICED_IDS.parcelSublotLine)) {
    map.addLayer({
      id: SERVICED_IDS.parcelSublotLine,
      type: "line",
      source: SERVICED_IDS.parcelSource,
      filter: ["==", ["get", "kind"], "sublot"],
      paint: {
        "line-color": "#f6e1ae",
        "line-width": 1.25,
        "line-dasharray": [2.2, 2],
        "line-opacity": 0.84,
      },
    });
  }

  // 3. Lớp Three.js WebGL 3D CustomLayerInterface (`ancu-serviced-webgl-3d`)
  let customLayer = mapWebGLLayerRegistry.get(map);
  if (!customLayer || !map.getLayer(SERVICED_IDS.webgl3dLayer)) {
    customLayer = new ServicedWebGL3DLayer();
    mapWebGLLayerRegistry.set(map, customLayer);
    map.addLayer(customLayer as unknown as Parameters<MLMap["addLayer"]>[0]);
    syncState.webglVisible = null;
  }

  customLayer.setData({
    points,
    activeId,
    is3d,
    darkAtmosphere: darkAtmosphere || satelliteActive,
  });

  if (syncState.webglVisible !== is3d) {
    try {
      map.setLayoutProperty(SERVICED_IDS.webgl3dLayer, "visibility", is3d ? "visible" : "none");
      syncState.webglVisible = is3d;
    } catch {
      /* bỏ qua trên mock map không cài đầy đủ custom layer style */
    }
  }
}
