"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Map as MLMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  ArrowUpRight,
  Box,
  Building2,
  Compass,
  Flame,
  Layers,
  Loader2,
  MapPinOff,
  Moon,
  Orbit,
  Radar,
  ScanSearch,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { AREA_MARKET_STATS } from "@/lib/data/market";
import { resolveParcelFootprint } from "@/lib/data/parcel-footprints";
import { createCirclePolygon, type MapBounds, type RadiusFilter } from "@/lib/geo";
import { cn } from "@/lib/utils";
import {
  computeServicedRoofHeight,
  findFirstSymbolLayerId,
  flattenNonServicedBuildings,
  INTERACTIVE_SERVICED_LAYERS,
  pickServiced3DBuilding,
  resolveEffectiveMapPointCoords,
  resolveMapPointProjectArchitecture,
  sanitizeBasemapStyleOnce,
  sanitizeBasemapStyleSpec,
  SERVICED_IDS,
  syncServiced3DLayers,
} from "./serviced-3d-layer";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  transaction?: "ban" | "thue";
  kind?: "listing" | "project";
  vip?: boolean;
  title?: string;
  subtitle?: string;
  image?: string;
  href?: string;
  propertyType?: string; // "can-ho" | "biet-thu" | "nha-pho" | "van-phong" | "dat-nen"
  floors?: number;
  area?: number;
  projectName?: string;
  projectSlug?: string;
  districtSlug?: string;
  bearingDeg?: number;
  lotWidthM?: number;
  lotDepthM?: number;
  customTowers?: Array<{ name: string; floors: number }>;
}

export type BasemapMode = "satellite" | "dark" | "light";

export const SATELLITE_SOURCE_ID = "ancu-satellite-src";
export const SATELLITE_LAYER_ID = "ancu-satellite-raster";
const SATELLITE_TILES_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";
const WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

const DEFAULT_3D_PITCH = 56;
const COASTAL_3D_PITCH = 48;
const MAX_3D_PITCH = 64;
const DEFAULT_3D_BEARING = -20;

function isNearCoastalHorizon(lat: number, lng: number): boolean {
  // Vùng duyên hải Đà Nẵng hướng trực diện Biển Đông dễ lộ biên tile khi nghiêng góc quá lớn
  return lat >= 15.9 && lat <= 16.2 && lng >= 108.18;
}

function safe3DPitchForCoords(lat: number, lng: number, desired = DEFAULT_3D_PITCH): number {
  return isNearCoastalHorizon(lat, lng) ? Math.min(desired, COASTAL_3D_PITCH) : Math.min(desired, MAX_3D_PITCH);
}

const ARCHETYPE_FULL_LABEL: Record<string, string> = {
  "can-ho": "Căn hộ cao tầng",
  "van-phong": "Toà nhà văn phòng",
  "biet-thu": "Biệt thự compound",
  "nha-pho": "Nhà phố thương mại",
  "dat-nen": "Đất nền quy hoạch",
};

const HEATMAP_RING_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0.0042, 0.0016],
  [-0.0042, 0.0018],
  [0.0022, 0.0042],
  [-0.0024, -0.004],
  [0.004, -0.0022],
  [-0.0038, -0.0018],
];

function buildSaleHeatmapGeoJSON(): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (const a of AREA_MARKET_STATS) {
    const coreWeight = Math.max(0.24, Math.min(1, (a.avgPerM2 - 44) / 141));
    features.push({
      type: "Feature",
      properties: { avgPerM2: a.avgPerM2, weight: coreWeight },
      geometry: { type: "Point", coordinates: [a.lng, a.lat] },
    });
    for (const [dLng, dLat] of HEATMAP_RING_OFFSETS) {
      features.push({
        type: "Feature",
        properties: { avgPerM2: a.avgPerM2, weight: Math.round(coreWeight * 0.72 * 100) / 100 },
        geometry: { type: "Point", coordinates: [a.lng + dLng, a.lat + dLat] },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

const SALE_HEATMAP_GEOJSON: GeoJSON.FeatureCollection<GeoJSON.Point> = buildSaleHeatmapGeoJSON();

function parseMonthlyRentMillions(label: string): number | null {
  const m = label.match(/(\d+(?:[.,]\d+)?)\s*tr/i);
  if (!m) return null;
  const val = Number(m[1].replace(",", "."));
  return Number.isFinite(val) && val > 0 ? val : null;
}

function buildRentalHeatmapGeoJSON(points: MapPoint[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];

  for (const a of AREA_MARKET_STATS) {
    // Ước tính giá thuê trung bình căn hộ 80m² theo đơn giá bán & tỷ suất cho thuê khu vực (10–75 tr/tháng)
    const estimatedMonthlyRentTr = Math.round((a.avgPerM2 * 80 * (a.rentalYield / 100)) / 12);
    const coreWeight = Math.max(0.22, Math.min(0.92, (estimatedMonthlyRentTr - 8) / 56));
    features.push({
      type: "Feature",
      properties: { monthlyRentTr: estimatedMonthlyRentTr, weight: coreWeight },
      geometry: { type: "Point", coordinates: [a.lng, a.lat] },
    });
    for (const [dLng, dLat] of HEATMAP_RING_OFFSETS) {
      features.push({
        type: "Feature",
        properties: {
          monthlyRentTr: estimatedMonthlyRentTr,
          weight: Math.round(coreWeight * 0.64 * 100) / 100,
        },
        geometry: { type: "Point", coordinates: [a.lng + dLng, a.lat + dLat] },
      });
    }
  }

  // Hoà trộn thêm cụm mật độ thực tế từ các tin cho thuê đang hiển thị trên bản đồ
  for (const p of points) {
    const isRentalPt = p.transaction === "thue" || /\/th\b|\/tháng/i.test(p.label);
    if (!isRentalPt) continue;
    const rentTr = parseMonthlyRentMillions(p.label) ?? 25;
    const eff = resolveEffectiveMapPointCoords(p);
    const ptWeight = Math.max(0.26, Math.min(1, (rentTr - 6) / 64));
    features.push({
      type: "Feature",
      properties: { monthlyRentTr: rentTr, weight: ptWeight },
      geometry: { type: "Point", coordinates: [eff.lng, eff.lat] },
    });
    for (const [dLng, dLat] of HEATMAP_RING_OFFSETS.slice(0, 4)) {
      features.push({
        type: "Feature",
        properties: { monthlyRentTr: rentTr, weight: Math.round(ptWeight * 0.76 * 100) / 100 },
        geometry: { type: "Point", coordinates: [eff.lng + dLng * 0.55, eff.lat + dLat * 0.55] },
      });
    }
  }

  return { type: "FeatureCollection", features };
}

interface RegionCluster {
  key: string;
  label: string;
  points: MapPoint[];
}

function regionKeyForLat(lat: number): "hcm" | "dn" | "hn" {
  if (lat < 13.5) return "hcm";
  if (lat < 18.5) return "dn";
  return "hn";
}

function isAbortLikeError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === "string") return /abort/i.test(err);
  if (typeof err === "object") {
    const e = err as { name?: string; message?: string; cause?: unknown };
    if (e.name === "AbortError") return true;
    if (typeof e.message === "string" && /abort|cancelled|canceled/i.test(e.message)) return true;
    if (e.cause && isAbortLikeError(e.cause)) return true;
  }
  return false;
}

function isBenignConsoleAbortArg(arg: unknown): boolean {
  if (!arg) return false;
  if (typeof arg === "string") {
    return arg.includes("AbortError") || arg.includes("signal is aborted without reason");
  }
  if (typeof DOMException !== "undefined" && arg instanceof DOMException) {
    return arg.name === "AbortError";
  }
  if (arg instanceof Error) {
    return (
      arg.name === "AbortError" ||
      arg.message.includes("AbortError") ||
      arg.message.includes("signal is aborted without reason")
    );
  }
  if (typeof arg === "object") {
    const rec = arg as { name?: unknown; message?: unknown; error?: unknown; cause?: unknown };
    if (rec.name === "AbortError") return true;
    if (
      typeof rec.message === "string" &&
      (rec.message.includes("AbortError") ||
        rec.message.includes("signal is aborted without reason"))
    ) {
      return true;
    }
    if (rec.error && isBenignConsoleAbortArg(rec.error)) return true;
    if (rec.cause && isBenignConsoleAbortArg(rec.cause)) return true;
  }
  return false;
}

function installMapLibreAbortErrorFilter(): void {
  if (typeof window === "undefined") return;
  const win = window as Window & { __ancuAbortErrorFilterInstalled?: boolean };
  if (win.__ancuAbortErrorFilterInstalled) return;
  win.__ancuAbortErrorFilterInstalled = true;

  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    if (args.some(isBenignConsoleAbortArg)) return;
    origConsoleError.apply(console, args);
  };
}

if (typeof window !== "undefined") {
  installMapLibreAbortErrorFilter();
}

function computeRegionClusters(points: MapPoint[]): RegionCluster[] {
  const buckets: Record<string, { label: string; pts: MapPoint[] }> = {
    hcm: { label: "TP.HCM", pts: [] },
    dn: { label: "Đà Nẵng", pts: [] },
    hn: { label: "Hà Nội", pts: [] },
  };

  for (const p of points) {
    buckets[regionKeyForLat(p.lat)].pts.push(p);
  }

  return Object.entries(buckets)
    .filter(([, v]) => v.pts.length > 0)
    .map(([key, v]) => ({ key, label: v.label, points: v.pts }))
    .sort((a, b) => b.points.length - a.points.length);
}

function stemHeightPx(pt: MapPoint): number {
  const t = pt.propertyType;
  if (t === "dat-nen") return 14;
  if (t === "biet-thu") return 20;
  if (t === "nha-pho") return 24;
  if (pt.vip || pt.projectName) return 34;
  return 28;
}

function target3DZoomForPoint(pt: MapPoint, baseMin = 16.6): number {
  const t = pt.propertyType;
  if (t === "dat-nen" || t === "nha-pho") return Math.max(baseMin, 17.2);
  if (t === "biet-thu") return Math.max(baseMin, 16.9);
  return baseMin;
}

function obliqueBearingForParcel(bearingDeg: number): number {
  // Chuẩn hoá về góc nhìn nghiêng nhẹ hướng Bắc-lên-trên (-28°..+18°) để sa bàn 3D luôn dễ đọc
  const mod90 = ((((bearingDeg % 90) + 135) % 90) - 45);
  return Math.max(-28, Math.min(18, Math.round(mod90 * 0.55 - 8)));
}

function applyMarkerAppearance(
  entry: {
    wrapper: HTMLDivElement;
    btn: HTMLButtonElement;
    statusDot: HTMLSpanElement;
    stem: HTMLDivElement;
    dot: HTMLDivElement;
    point: MapPoint;
  },
  opts: { active: boolean; is3d: boolean },
) {
  const { wrapper, btn, statusDot, stem, dot, point } = entry;
  const { active, is3d } = opts;
  const isVip = Boolean(point.vip);

  btn.dataset.active = String(active);
  btn.dataset.vip = String(isVip);
  btn.dataset.mode = is3d ? "3d" : "2d";
  wrapper.style.zIndex = active ? "30" : isVip ? "15" : "5";

  // Ghim kính Frosted-Obsidian hiện đại sắc nét (không tô vàng cả viên thuốc, không nhãn đồ chơi)
  if (active) {
    btn.style.backgroundColor = "#101827";
    btn.style.color = "#FFE8A8";
    btn.style.borderColor = "#F5C469";
    btn.style.boxShadow =
      "0 10px 24px rgba(0,0,0,0.58), 0 0 0 2.5px rgba(245, 196, 105, 0.52)";
    btn.style.transform = "translateY(-2px) scale(1.07)";
    statusDot.style.display = "inline-block";
    statusDot.style.backgroundColor = "#FFE49E";
    statusDot.style.boxShadow = "0 0 6px rgba(255, 228, 158, 0.9)";
  } else if (isVip) {
    btn.style.backgroundColor = "#0C121E";
    btn.style.color = "#FFF4D8";
    btn.style.borderColor = "rgba(232, 196, 126, 0.68)";
    btn.style.boxShadow = "0 8px 20px rgba(0,0,0,0.48)";
    btn.style.transform = "scale(1)";
    statusDot.style.display = "inline-block";
    statusDot.style.backgroundColor = "#E8C47E";
    statusDot.style.boxShadow = "none";
  } else {
    btn.style.backgroundColor = "#0B0F17";
    btn.style.color = "#F8F6F0";
    btn.style.borderColor = "rgba(203, 213, 225, 0.34)";
    btn.style.boxShadow = "0 6px 16px rgba(0,0,0,0.44)";
    btn.style.transform = "scale(1)";
    statusDot.style.display = "none";
  }

  stem.style.display = is3d ? "block" : "none";
  dot.style.display = is3d ? "block" : "none";
  if (is3d) {
    stem.style.height = `${stemHeightPx(point)}px`;
    stem.style.background = active
      ? "linear-gradient(to bottom, #F5C469 0%, rgba(245,196,105,0.65) 70%, rgba(245,196,105,0.18) 100%)"
      : "linear-gradient(to bottom, rgba(226,232,240,0.8) 0%, rgba(229,193,123,0.45) 70%, rgba(229,193,123,0.1) 100%)";
    dot.style.backgroundColor = active ? "#FFE8A8" : "#E5C17B";
    dot.style.boxShadow = active
      ? "0 0 10px 2px rgba(245, 196, 105, 0.85)"
      : "0 0 5px 1px rgba(229, 193, 123, 0.5)";
  }
}

export function ListingMap({
  points,
  activeId,
  focusRequest,
  onSelect,
  onHover,
  onSearchArea,
  radiusFilter,
  onRadiusChange,
  className,
  zoom = 14.5,
  interactive = true,
  defaultHeatmap = false,
  compact = false,
}: {
  points: MapPoint[];
  activeId?: string | null;
  focusRequest?: { id: string; seq: number } | null;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  onSearchArea?: (bounds: MapBounds) => void;
  radiusFilter?: RadiusFilter | null;
  onRadiusChange?: (r: RadiusFilter | null) => void;
  className?: string;
  zoom?: number;
  interactive?: boolean;
  defaultHeatmap?: boolean;
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const savedSymbolPaintsRef = useRef<
    Map<string, { color: unknown; haloColor: unknown; haloWidth: unknown }>
  >(new Map());
  const lastInkModeRef = useRef<"light" | "orig" | null>(null);
  const lastHoverIdRef = useRef<string | null>(null);
  const lastCameraSigRef = useRef<string>("");

  const markersRef = useRef<
    Map<
      string,
      {
        marker: Marker;
        wrapper: HTMLDivElement;
        btn: HTMLButtonElement;
        statusDot: HTMLSpanElement;
        priceSpan: HTMLSpanElement;
        stem: HTMLDivElement;
        dot: HTMLDivElement;
        point: MapPoint;
      }
    >
  >(new Map());

  const callbacksRef = useRef({ onSelect, onHover, onSearchArea, onRadiusChange });
  const radiusRef = useRef<RadiusFilter | null>(radiusFilter ?? null);
  const pointsRef = useRef<MapPoint[]>(points);
  const is3dRef = useRef<boolean>(true);

  const [ready, setReady] = useState(false);
  const [styleLoaded, setStyleLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [movedByUser, setMovedByUser] = useState(false);
  const [is3d, setIs3d] = useState(true);
  // Mặc định bật Vệ tinh thực tế (Aerial Satellite Hybrid) khi ở chế độ Sa bàn 3D
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("satellite");
  const [satelliteUnavailable, setSatelliteUnavailable] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(defaultHeatmap);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [internalHoverId, setInternalHoverId] = useState<string | null>(null);
  const [activeRegionKey, setActiveRegionKey] = useState<string | null>(null);
  const [autoCompact, setAutoCompact] = useState(false);

  const isCompact = Boolean(compact) || autoCompact;
  const isCompactRef = useRef(isCompact);

  const effectiveBasemap: BasemapMode =
    basemapMode === "satellite" && satelliteUnavailable ? "dark" : basemapMode;
  const showSatellite = effectiveBasemap === "satellite";
  const darkAtmosphere = effectiveBasemap !== "light";

  const effectiveActiveId = activeId ?? internalHoverId ?? inspectedId;

  const regionClusters = useMemo(() => computeRegionClusters(points), [points]);
  const isMultiRegion = regionClusters.length > 1;

  const isRentalHeatmap = useMemo(() => {
    if (points.length === 0) return false;
    let rentalCount = 0;
    let classifiedCount = 0;
    for (const p of points) {
      if (p.transaction === "thue") {
        rentalCount += 1;
        classifiedCount += 1;
      } else if (p.transaction === "ban") {
        classifiedCount += 1;
      } else if (/\/th\b|\/tháng/i.test(p.label)) {
        rentalCount += 1;
        classifiedCount += 1;
      } else if (/tỷ|\/m²/i.test(p.label)) {
        classifiedCount += 1;
      }
    }
    return classifiedCount > 0 && rentalCount / classifiedCount >= 0.5;
  }, [points]);

  const activeHeatmapGeoJSON = useMemo(
    () => (isRentalHeatmap ? buildRentalHeatmapGeoJSON(points) : SALE_HEATMAP_GEOJSON),
    [isRentalHeatmap, points],
  );

  const displayedRegionKey = useMemo(() => {
    if (activeRegionKey) {
      if (activeRegionKey === "all") return "all";
      if (regionClusters.some((c) => c.key === activeRegionKey)) return activeRegionKey;
    }
    if (!isMultiRegion) return regionClusters[0]?.key ?? null;
    if (effectiveActiveId) {
      const refPt = points.find((p) => p.id === effectiveActiveId);
      if (refPt) return regionKeyForLat(refPt.lat);
    }
    // Mặc định ưu tiên cụm đô thị có số lượng BĐS lớn nhất (VD: TP.HCM (4) thay vì points[0] ở Hà Nội)
    return regionClusters[0]?.key ?? null;
  }, [activeRegionKey, isMultiRegion, regionClusters, effectiveActiveId, points]);

  const inspectedPoint = useMemo(() => {
    if (!inspectedId) return null;
    return points.find((p) => p.id === inspectedId) ?? null;
  }, [points, inspectedId]);

  const inspectedFootprint = useMemo(() => {
    if (!inspectedPoint) return null;
    return resolveParcelFootprint(inspectedPoint);
  }, [inspectedPoint]);

  const inspectedProjectArch = useMemo(() => {
    if (!inspectedPoint) return null;
    return resolveMapPointProjectArchitecture(inspectedPoint);
  }, [inspectedPoint]);

  useEffect(() => {
    isCompactRef.current = isCompact;
  }, [isCompact]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height ?? el.clientHeight;
      setAutoCompact(h > 0 && h < 380);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    callbacksRef.current = { onSelect, onHover, onSearchArea, onRadiusChange };
    radiusRef.current = radiusFilter ?? null;
  }, [onSelect, onHover, onSearchArea, onRadiusChange, radiusFilter]);

  useEffect(() => {
    pointsRef.current = points;
  }, [points]);

  useEffect(() => {
    is3dRef.current = is3d;
  }, [is3d]);

  const flyToServicedPoint = useCallback((pt: MapPoint) => {
    setOrbiting(false);
    setInspectedId(pt.id);
    setActiveRegionKey(regionKeyForLat(pt.lat));
    callbacksRef.current.onSelect?.(pt.id);

    const map = mapRef.current;
    if (!map) return;
    const eff = resolveEffectiveMapPointCoords(pt);
    try {
      if (is3dRef.current) {
        const fp = resolveParcelFootprint(pt);
        map.flyTo({
          center: [eff.lng, eff.lat],
          zoom: Math.max(map.getZoom(), target3DZoomForPoint(pt, 16.6)),
          pitch: safe3DPitchForCoords(eff.lat, eff.lng, 58),
          bearing: obliqueBearingForParcel(fp.bearingDeg),
          duration: 1050,
          essential: true,
        });
      } else {
        map.easeTo({
          center: [eff.lng, eff.lat],
          zoom: Math.max(map.getZoom(), 15.4),
          duration: 650,
        });
      }
    } catch {
      /* bỏ qua nếu bản đồ đang khởi tạo */
    }
  }, []);

  useEffect(() => {
    if (!focusRequest || !ready) return;
    const pt = pointsRef.current.find((p) => p.id === focusRequest.id);
    if (pt) {
      queueMicrotask(() => flyToServicedPoint(pt));
    }
  }, [focusRequest, ready, flyToServicedPoint]);

  // Khởi tạo MapLibre GL một lần ở góc nghiêng Sa Bàn 3D chuẩn
  useEffect(() => {
    installMapLibreAbortErrorFilter();
    let cancelled = false;
    let map: MLMap | null = null;
    const markers = markersRef.current;
    const savedSymbols = savedSymbolPaintsRef.current;

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isAbortLikeError(event.reason)) {
        event.preventDefault();
      }
    };
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    import("maplibre-gl").then((maplibregl) => {
      if (cancelled || !containerRef.current) return;
      maplibregl.setWorkerUrl(WORKER_URL);

      const initialClusters = computeRegionClusters(points);
      const first = initialClusters[0]?.points[0] ?? points[0];
      const firstCoords = first ? resolveEffectiveMapPointCoords(first) : null;
      const initLat = firstCoords?.lat ?? 10.77894;
      const initLng = firstCoords?.lng ?? 106.71333;
      const m = new maplibregl.Map({
        container: containerRef.current,
        center: [initLng, initLat],
        zoom: points.length === 1 ? Math.max(zoom, 15.8) : zoom,
        pitch: safe3DPitchForCoords(initLat, initLng, DEFAULT_3D_PITCH),
        bearing: DEFAULT_3D_BEARING,
        maxPitch: MAX_3D_PITCH,
        attributionControl: false,
        cooperativeGestures: !interactive,
        transformStyle: (_prev, next) => sanitizeBasemapStyleSpec(next),
      });
      map = m;
      m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
      m.addControl(
        new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
        "top-right",
      );

      // Cung cấp pixel rỗng 1×1 cho mọi sprite còn thiếu của OpenFreeMap (ví dụ office, gate, lift_gate, atm...)
      // qua cả setMissingStyleImageResolver (chặn cảnh báo MapLibre 6.x trước khi log) lẫn styleimagemissing fallback
      const ensureMissingSprite = (missingId?: string) => {
        if (!missingId || cancelled) return;
        try {
          if (!m.hasImage(missingId)) {
            m.addImage(missingId, { width: 1, height: 1, data: new Uint8Array(4) });
          }
        } catch {
          /* bỏ qua nếu sprite vừa được đăng ký */
        }
      };

      if (typeof m.setMissingStyleImageResolver === "function") {
        m.setMissingStyleImageResolver((missingId) => {
          ensureMissingSprite(missingId);
        });
      }

      m.on("styleimagemissing", (ev: { id?: string }) => {
        ensureMissingSprite(ev?.id);
      });

      const resolveHoveredOrClickedPointId = (ptScreen: { x: number; y: number }): string | undefined => {
        if (is3dRef.current) {
          const picked3d = pickServiced3DBuilding(m, ptScreen);
          if (picked3d) return picked3d;
        }
        const availableLayers = INTERACTIVE_SERVICED_LAYERS.filter((id) => Boolean(m.getLayer(id)));
        if (!availableLayers.length) return undefined;
        const hits = m.queryRenderedFeatures([ptScreen.x, ptScreen.y], {
          layers: [...availableLayers],
        });
        return hits[0]?.properties?.pointId as string | undefined;
      };

      let loaded = false;
      m.on("load", () => {
        if (cancelled) return;
        loaded = true;
        flattenNonServicedBuildings(m);
        sanitizeBasemapStyleOnce(m);
        setReady(true);
        setStyleLoaded(true);
      });

      m.on("dragstart", () => setOrbiting(false));
      m.on("dragend", () => setMovedByUser(true));
      m.on("zoomend", (e) => {
        if (e.originalEvent) setMovedByUser(true);
      });
      m.on("moveend", () => {
        if (cancelled) return;
        const clusters = computeRegionClusters(pointsRef.current);
        if (clusters.length <= 1) return;
        const z = m.getZoom();
        if (z < 8.2) {
          setActiveRegionKey((prev) => (prev === "all" ? prev : "all"));
          return;
        }
        if (z >= 9.5) {
          const centerKey = regionKeyForLat(m.getCenter().lat);
          if (clusters.some((c) => c.key === centerKey)) {
            setActiveRegionKey((prev) => (prev === centerKey ? prev : centerKey));
          }
        }
      });

      m.on("mousemove", (e) => {
        if (m.isMoving() || m.isZooming() || m.isRotating()) return;
        const hitId = resolveHoveredOrClickedPointId(e.point) ?? null;
        if (hitId) {
          m.getCanvas().style.cursor = "pointer";
          if (lastHoverIdRef.current !== hitId) {
            lastHoverIdRef.current = hitId;
            setInternalHoverId(hitId);
            callbacksRef.current.onHover?.(hitId);
          }
        } else {
          m.getCanvas().style.cursor = "";
          if (lastHoverIdRef.current !== null) {
            lastHoverIdRef.current = null;
            setInternalHoverId(null);
            callbacksRef.current.onHover?.(null);
          }
        }
      });

      m.on("click", (e) => {
        const hitId = resolveHoveredOrClickedPointId(e.point);
        if (hitId) {
          const targetPt = pointsRef.current.find((p) => p.id === hitId);
          if (targetPt) {
            flyToServicedPoint(targetPt);
            return;
          }
        }

        if (radiusRef.current && callbacksRef.current.onRadiusChange) {
          callbacksRef.current.onRadiusChange({
            lat: e.lngLat.lat,
            lng: e.lngLat.lng,
            radiusKm: radiusRef.current.radiusKm,
          });
        }
      });

      m.on("error", (ev) => {
        const rawErr = (ev as unknown as { error?: unknown })?.error ?? ev;
        if (isAbortLikeError(rawErr)) {
          return;
        }
        const errSourceId = (ev as unknown as { sourceId?: string })?.sourceId;
        // Tự động chuyển êm sang nền vector nếu không tải được tile vệ tinh ngoại tuyến
        if (errSourceId === SATELLITE_SOURCE_ID) {
          if (!cancelled) {
            setSatelliteUnavailable(true);
            setBasemapMode((prev) => (prev === "satellite" ? "dark" : prev));
            try {
              if (m.getLayer(SATELLITE_LAYER_ID)) {
                m.setLayoutProperty(SATELLITE_LAYER_ID, "visibility", "none");
              }
            } catch {
              /* bỏ qua */
            }
          }
          return;
        }
        if (!loaded) setTimeout(() => !loaded && !cancelled && setFailed(true), 4000);
      });

      m.setStyle(STYLE_URL, {
        transformStyle: (_prev, next) => sanitizeBasemapStyleSpec(next),
      });

      mapRef.current = m;
      setReady(true);
    });

    return () => {
      cancelled = true;
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
      lastInkModeRef.current = null;
      lastHoverIdRef.current = null;
      lastCameraSigRef.current = "";
      savedSymbols.clear();
      markers.forEach(({ marker }) => marker.remove());
      markers.clear();
      try {
        map?.remove();
      } catch {
        /* bỏ qua lỗi huỷ tile khi unmount */
      }
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đồng bộ lớp Ảnh Vệ Tinh Thực Tế (`ancu-satellite-raster`) chèn dưới lớp tên đường/địa danh
  useEffect(() => {
    const map = mapRef.current;
    if (!styleLoaded || !map) return;

    try {
      const beforeId = map.getLayer(SERVICED_IDS.dimmerLayer)
        ? SERVICED_IDS.dimmerLayer
        : map.getLayer(SERVICED_IDS.shadowLayer)
          ? SERVICED_IDS.shadowLayer
          : findFirstSymbolLayerId(map);

      if (showSatellite && !satelliteUnavailable) {
        if (!map.getSource(SATELLITE_SOURCE_ID)) {
          map.addSource(SATELLITE_SOURCE_ID, {
            type: "raster",
            tiles: [SATELLITE_TILES_URL],
            tileSize: 256,
            maxzoom: 18,
            attribution: "Ảnh vệ tinh © Esri, Maxar",
          });
        }
        if (!map.getLayer(SATELLITE_LAYER_ID)) {
          map.addLayer(
            {
              id: SATELLITE_LAYER_ID,
              type: "raster",
              source: SATELLITE_SOURCE_ID,
              paint: {
                "raster-opacity": 1,
                "raster-contrast": 0.06,
                "raster-saturation": -0.06,
                "raster-brightness-max": 0.95,
              },
            },
            beforeId,
          );
        } else if (map.getLayoutProperty(SATELLITE_LAYER_ID, "visibility") !== "visible") {
          map.setLayoutProperty(SATELLITE_LAYER_ID, "visibility", "visible");
          map.setPaintProperty(SATELLITE_LAYER_ID, "raster-opacity", 1);
        }
      } else if (
        map.getLayer(SATELLITE_LAYER_ID) &&
        map.getLayoutProperty(SATELLITE_LAYER_ID, "visibility") !== "none"
      ) {
        map.setLayoutProperty(SATELLITE_LAYER_ID, "visibility", "none");
      }

      // Làm mềm đường chân trời bầu trời/sương mù khí quyển để vùng ven biển không bao giờ lộ dải đen/be
      if (typeof map.setSky === "function") {
        try {
          map.setSky(
            showSatellite || darkAtmosphere
              ? {
                  "sky-color": "#0F1B2D",
                  "horizon-color": "#1E3048",
                  "fog-color": "#152336",
                  "sky-horizon-blend": 0.62,
                  "horizon-fog-blend": 0.74,
                  "fog-ground-blend": 0.84,
                }
              : {
                  "sky-color": "#9BC2E6",
                  "horizon-color": "#D7E6F5",
                  "fog-color": "#E6EEF7",
                  "sky-horizon-blend": 0.55,
                  "horizon-fog-blend": 0.7,
                  "fog-ground-blend": 0.85,
                },
          );
        } catch {
          /* bỏ qua nếu phiên bản WebGL/MapLibre không hỗ trợ sky */
        }
      }

      // Cân chỉnh viền chữ tên đường trắng sắc nét trên nền Vệ tinh / Bản đồ tối, trả về nguyên gốc ở Bản đồ sáng
      const nextInkMode: "light" | "orig" = showSatellite || darkAtmosphere ? "light" : "orig";
      if (lastInkModeRef.current !== nextInkMode) {
        lastInkModeRef.current = nextInkMode;
        const styleLayers = map.getStyle()?.layers ?? [];
        const saved = savedSymbolPaintsRef.current;
        const useLightInkLabels = nextInkMode === "light";

        for (const layer of styleLayers) {
          if (layer.type !== "symbol" || layer.id.startsWith("ancu-")) continue;
          const hasText = Boolean(
            (layer as { layout?: Record<string, unknown> }).layout?.["text-field"],
          );
          if (!hasText) continue;

          if (!saved.has(layer.id)) {
            saved.set(layer.id, {
              color: map.getPaintProperty(layer.id, "text-color"),
              haloColor: map.getPaintProperty(layer.id, "text-halo-color"),
              haloWidth: map.getPaintProperty(layer.id, "text-halo-width"),
            });
          }

          if (useLightInkLabels) {
            try {
              map.setPaintProperty(layer.id, "text-color", "#F8FAFC");
              map.setPaintProperty(layer.id, "text-halo-color", "rgba(8, 12, 20, 0.92)");
              map.setPaintProperty(layer.id, "text-halo-width", 1.5);
            } catch {
              /* bỏ qua layer symbol đặc biệt */
            }
          } else {
            const orig = saved.get(layer.id);
            if (orig) {
              const untypedMap = map as unknown as {
                setPaintProperty: (layerId: string, name: string, value: unknown) => void;
              };
              try {
                if (orig.color !== undefined) {
                  untypedMap.setPaintProperty(layer.id, "text-color", orig.color);
                }
                if (orig.haloColor !== undefined) {
                  untypedMap.setPaintProperty(layer.id, "text-halo-color", orig.haloColor);
                }
                if (orig.haloWidth !== undefined) {
                  untypedMap.setPaintProperty(layer.id, "text-halo-width", orig.haloWidth);
                }
              } catch {
                /* bỏ qua */
              }
            }
          }
        }
      }
    } catch {
      /* bỏ qua nếu style đang nạp */
    }
  }, [showSatellite, satelliteUnavailable, darkAtmosphere, styleLoaded]);

  // Đồng bộ lớp Three.js WebGL 3D (`ancu-serviced-webgl-3d`) + Viền ranh đất GEOlayers
  useEffect(() => {
    const map = mapRef.current;
    if (!styleLoaded || !map) return;
    try {
      syncServiced3DLayers(map, {
        points,
        activeId: effectiveActiveId,
        is3d,
        darkAtmosphere,
        satelliteActive: showSatellite,
      });
    } catch {
      /* bỏ qua nếu style đang chuyển trạng thái */
    }
  }, [points, effectiveActiveId, is3d, darkAtmosphere, showSatellite, styleLoaded]);

  // Chuyển góc nghiêng camera khi bật / tắt Sa bàn 3D
  const mountedPitchSyncRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!styleLoaded || !map) return;
    if (!mountedPitchSyncRef.current) {
      mountedPitchSyncRef.current = true;
      return;
    }
    try {
      const c = map.getCenter();
      map.easeTo({
        pitch: is3d ? safe3DPitchForCoords(c.lat, c.lng, DEFAULT_3D_PITCH) : 0,
        bearing: is3d ? DEFAULT_3D_BEARING : 0,
        duration: 650,
      });
    } catch {
      /* bỏ qua */
    }
  }, [is3d, styleLoaded]);

  // Hiệu ứng Bay quanh 3D (Orbital Camera Preview)
  useEffect(() => {
    if (!orbiting || !is3d || !styleLoaded) return;
    const map = mapRef.current;
    if (!map) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(64, now - lastTime);
      lastTime = now;
      try {
        map.rotateTo((map.getBearing() + dt * 0.014) % 360, { duration: 0 });
      } catch {
        /* bỏ qua */
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [orbiting, is3d, styleLoaded]);

  // Bật / tắt lớp Heatmap mặt bằng giá khu vực (tự động nhận diện Giá bán vs Giá thuê & cụm mật độ)
  useEffect(() => {
    const map = mapRef.current;
    if (!styleLoaded || !map) return;
    try {
      const sourceId = "ancu-price-heat";
      const layerId = "ancu-price-heat-layer";
      if (showHeatmap) {
        const existingSrc = map.getSource(sourceId) as
          | { setData: (data: GeoJSON.FeatureCollection<GeoJSON.Point>) => void }
          | undefined;
        if (existingSrc) {
          existingSrc.setData(activeHeatmapGeoJSON);
        } else {
          map.addSource(sourceId, { type: "geojson", data: activeHeatmapGeoJSON });
        }
        if (!map.getLayer(layerId)) {
          map.addLayer({
            id: layerId,
            type: "heatmap",
            source: sourceId,
            paint: {
              "heatmap-weight": ["get", "weight"],
              "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 9, 1.3, 12, 1.85, 15, 2.45],
              "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 9, 36, 12, 58, 15, 84],
              "heatmap-opacity": 0.72,
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(16, 185, 129, 0)",
                0.18,
                "rgba(16, 185, 129, 0.56)",
                0.42,
                "rgba(245, 196, 105, 0.76)",
                0.68,
                "rgba(249, 115, 22, 0.85)",
                0.88,
                "rgba(239, 68, 68, 0.92)",
              ],
            },
          });
        } else {
          map.setLayoutProperty(layerId, "visibility", "visible");
        }
      } else if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", "none");
      }
    } catch {
      /* bỏ qua nếu style đang nạp lại */
    }
  }, [showHeatmap, styleLoaded, activeHeatmapGeoJSON]);

  // Vẽ vòng tròn lọc theo bán kính di chuyển
  useEffect(() => {
    const map = mapRef.current;
    if (!styleLoaded || !map) return;
    const sourceId = "ancu-radius-source";
    const fillId = "ancu-radius-fill";
    const lineId = "ancu-radius-line";
    try {
      if (radiusFilter) {
        const geojson: GeoJSON.FeatureCollection = {
          type: "FeatureCollection",
          features: [createCirclePolygon(radiusFilter.lat, radiusFilter.lng, radiusFilter.radiusKm)],
        };
        const existing = map.getSource(sourceId) as
          | { setData: (data: GeoJSON.FeatureCollection) => void }
          | undefined;
        if (existing) {
          existing.setData(geojson);
        } else {
          map.addSource(sourceId, { type: "geojson", data: geojson });
          map.addLayer({
            id: fillId,
            type: "fill",
            source: sourceId,
            paint: { "fill-color": "#D9A74A", "fill-opacity": 0.14 },
          });
          map.addLayer({
            id: lineId,
            type: "line",
            source: sourceId,
            paint: { "line-color": "#FFE099", "line-width": 2, "line-dasharray": [2, 2] },
          });
        }
        map.setLayoutProperty(fillId, "visibility", "visible");
        map.setLayoutProperty(lineId, "visibility", "visible");
      } else {
        if (map.getLayer(fillId)) map.setLayoutProperty(fillId, "visibility", "none");
        if (map.getLayer(lineId)) map.setLayoutProperty(lineId, "visibility", "none");
      }
    } catch {
      /* bỏ qua nếu style đang nạp */
    }
  }, [radiusFilter, styleLoaded]);

  // Đồng bộ ghim giá Frosted-Obsidian mảnh gọn & khung nhìn Sa Bàn
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let cancelled = false;

    import("maplibre-gl").then((maplibregl) => {
      if (cancelled) return;
      const markers = markersRef.current;
      const ids = new Set(points.map((p) => p.id));

      markers.forEach((m, id) => {
        if (!ids.has(id)) {
          m.marker.remove();
          markers.delete(id);
        }
      });

      for (const p of points) {
        const eff = resolveEffectiveMapPointCoords(p);
        const existing = markers.get(p.id);
        if (existing) {
          existing.point = p;
          existing.priceSpan.textContent = p.label;
          existing.marker.setLngLat([eff.lng, eff.lat]);
          applyMarkerAppearance(existing, {
            active: p.id === effectiveActiveId,
            is3d: is3dRef.current,
          });
          continue;
        }

        const wrapper = document.createElement("div");
        wrapper.className = "saban-callout-wrapper";
        wrapper.style.display = "flex";
        wrapper.style.flexDirection = "column";
        wrapper.style.alignItems = "center";
        wrapper.style.pointerEvents = "none";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "saban-callout-badge";
        btn.style.pointerEvents = "auto";
        btn.style.cursor = "pointer";
        btn.style.display = "inline-flex";
        btn.style.alignItems = "center";
        btn.style.gap = "5px";
        btn.style.borderRadius = "999px";
        btn.style.padding = "4px 10px";
        btn.style.borderWidth = "1px";
        btn.style.borderStyle = "solid";
        btn.style.backdropFilter = "blur(10px)";
        btn.style.fontFamily = "var(--font-sans)";
        btn.style.fontSize = "11.5px";
        btn.style.fontWeight = "700";
        btn.style.letterSpacing = "-0.01em";
        btn.style.lineHeight = "1.15";
        btn.style.whiteSpace = "nowrap";
        btn.style.fontVariantNumeric = "tabular-nums";
        btn.style.transition =
          "transform 160ms ease, background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease";

        const srPrefix = document.createElement("span");
        srPrefix.className = "sr-only";
        srPrefix.textContent = "Xem BĐS ";

        const statusDot = document.createElement("span");
        statusDot.setAttribute("aria-hidden", "true");
        statusDot.style.width = "5px";
        statusDot.style.height = "5px";
        statusDot.style.borderRadius = "999px";
        statusDot.style.flexShrink = "0";

        const priceSpan = document.createElement("span");
        priceSpan.textContent = p.label;

        btn.appendChild(srPrefix);
        btn.appendChild(statusDot);
        btn.appendChild(priceSpan);

        const stem = document.createElement("div");
        stem.setAttribute("aria-hidden", "true");
        stem.style.width = "1.5px";
        stem.style.pointerEvents = "none";
        stem.style.borderRadius = "999px";

        const dot = document.createElement("div");
        dot.setAttribute("aria-hidden", "true");
        dot.style.width = "5.5px";
        dot.style.height = "5.5px";
        dot.style.borderRadius = "999px";
        dot.style.border = "1px solid #0B0F17";
        dot.style.pointerEvents = "none";
        dot.style.marginTop = "-1px";

        wrapper.appendChild(btn);
        wrapper.appendChild(stem);
        wrapper.appendChild(dot);

        const entry = {
          marker: null as unknown as Marker,
          wrapper,
          btn,
          statusDot,
          priceSpan,
          stem,
          dot,
          point: p,
        };

        applyMarkerAppearance(entry, {
          active: p.id === effectiveActiveId,
          is3d: is3dRef.current,
        });

        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const currentPt = markersRef.current.get(p.id)?.point ?? p;
          flyToServicedPoint(currentPt);
        });
        btn.addEventListener("mouseenter", () => {
          setInternalHoverId(p.id);
          callbacksRef.current.onHover?.(p.id);
        });
        btn.addEventListener("mouseleave", () => {
          setInternalHoverId((prev) => (prev === p.id ? null : prev));
          callbacksRef.current.onHover?.(null);
        });

        const marker = new maplibregl.Marker({ element: wrapper, anchor: "bottom" })
          .setLngLat([eff.lng, eff.lat])
          .addTo(map);
        entry.marker = marker;
        markers.set(p.id, entry);
      }

      const cameraSig = `${zoom}:${defaultHeatmap ? 1 : 0}::${points
        .map((p) => `${p.id}:${p.lat.toFixed(5)},${p.lng.toFixed(5)}:${p.bearingDeg ?? ""}`)
        .join("|")}`;
      if (lastCameraSigRef.current === cameraSig) return;
      lastCameraSigRef.current = cameraSig;

      const pad = isCompactRef.current
        ? { top: 68, bottom: 64, left: 44, right: 48 }
        : { top: 88, bottom: 76, left: 64, right: 64 };

      if (points.length === 1) {
        const fp = resolveParcelFootprint(points[0]);
        const eff0 = resolveEffectiveMapPointCoords(points[0]);
        map.jumpTo({
          center: [eff0.lng, eff0.lat],
          zoom: Math.max(zoom, target3DZoomForPoint(points[0], 16.1)),
          pitch: is3dRef.current ? safe3DPitchForCoords(eff0.lat, eff0.lng, DEFAULT_3D_PITCH) : 0,
          bearing: is3dRef.current ? obliqueBearingForParcel(fp.bearingDeg) : 0,
        });
        setActiveRegionKey(regionKeyForLat(eff0.lat));
      } else if (points.length > 1) {
        const lats = points.map((p) => resolveEffectiveMapPointCoords(p).lat);
        const lngs = points.map((p) => resolveEffectiveMapPointCoords(p).lng);
        const spanLat = Math.max(...lats) - Math.min(...lats);
        const spanLng = Math.max(...lngs) - Math.min(...lngs);

        let targetCluster = points;
        if (!defaultHeatmap && (spanLat > 1.2 || spanLng > 1.2)) {
          // Ưu tiên cụm đô thị có số lượng tin lớn nhất (đã sắp xếp giảm dần theo points.length)
          const clusters = computeRegionClusters(points);
          const preferredCluster =
            (activeId ? clusters.find((c) => c.points.some((cp) => cp.id === activeId)) : undefined) ??
            clusters[0];
          targetCluster = preferredCluster?.points.length ? preferredCluster.points : points;
          setActiveRegionKey(preferredCluster?.key ?? clusters[0]?.key ?? null);
        } else if (spanLat > 1.2 || spanLng > 1.2) {
          setActiveRegionKey("all");
        } else {
          setActiveRegionKey(regionKeyForLat(points[0].lat));
        }

        if (targetCluster.length === 1) {
          const tc = resolveEffectiveMapPointCoords(targetCluster[0]);
          map.easeTo({
            center: [tc.lng, tc.lat],
            zoom: 15.4,
            pitch: is3dRef.current ? safe3DPitchForCoords(tc.lat, tc.lng, DEFAULT_3D_PITCH) : 0,
            bearing: is3dRef.current ? DEFAULT_3D_BEARING : 0,
            duration: 650,
          });
        } else {
          const bounds = new maplibregl.LngLatBounds();
          let sumLat = 0;
          let sumLng = 0;
          targetCluster.forEach((p) => {
            const c = resolveEffectiveMapPointCoords(p);
            bounds.extend([c.lng, c.lat]);
            sumLat += c.lat;
            sumLng += c.lng;
          });
          const avgLat = sumLat / targetCluster.length;
          const avgLng = sumLng / targetCluster.length;
          map.fitBounds(bounds, {
            padding: pad,
            maxZoom: 15.5,
            pitch: is3dRef.current ? safe3DPitchForCoords(avgLat, avgLng, DEFAULT_3D_PITCH) : 0,
            bearing: is3dRef.current ? DEFAULT_3D_BEARING : 0,
            duration: 650,
          });
        }
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, ready, zoom, defaultHeatmap]);

  // Đồng bộ diện mạo Marker khi đổi activeId hoặc chế độ 3D / 2D
  useEffect(() => {
    markersRef.current.forEach((entry, id) => {
      applyMarkerAppearance(entry, {
        active: id === effectiveActiveId,
        is3d,
      });
    });
  }, [effectiveActiveId, is3d, points, ready]);

  function focusCluster(clusterKey: string) {
    const map = mapRef.current;
    if (!map) return;
    setOrbiting(false);
    setInspectedId(null);
    setInternalHoverId(null);
    lastHoverIdRef.current = null;
    setActiveRegionKey(clusterKey);

    const pad = isCompactRef.current
      ? { top: 68, bottom: 64, left: 44, right: 48 }
      : { top: 88, bottom: 76, left: 64, right: 64 };

    import("maplibre-gl").then((maplibregl) => {
      if (clusterKey === "all") {
        const bounds = new maplibregl.LngLatBounds();
        points.forEach((p) => {
          const c = resolveEffectiveMapPointCoords(p);
          bounds.extend([c.lng, c.lat]);
        });
        map.fitBounds(bounds, {
          padding: 56,
          maxZoom: 14.8,
          pitch: is3d ? 38 : 0,
          bearing: 0,
          duration: 900,
        });
        return;
      }

      const found = regionClusters.find((c) => c.key === clusterKey);
      if (!found || found.points.length === 0) return;
      if (found.points.length === 1) {
        const fc = resolveEffectiveMapPointCoords(found.points[0]);
        map.flyTo({
          center: [fc.lng, fc.lat],
          zoom: 15.6,
          pitch: is3d ? safe3DPitchForCoords(fc.lat, fc.lng, DEFAULT_3D_PITCH) : 0,
          bearing: is3d ? DEFAULT_3D_BEARING : 0,
          duration: 950,
        });
        return;
      }

      const bounds = new maplibregl.LngLatBounds();
      let sumLat = 0;
      let sumLng = 0;
      found.points.forEach((p) => {
        const c = resolveEffectiveMapPointCoords(p);
        bounds.extend([c.lng, c.lat]);
        sumLat += c.lat;
        sumLng += c.lng;
      });
      const avgLat = sumLat / found.points.length;
      const avgLng = sumLng / found.points.length;
      map.fitBounds(bounds, {
        padding: pad,
        maxZoom: 15.4,
        pitch: is3d ? safe3DPitchForCoords(avgLat, avgLng, DEFAULT_3D_PITCH) : 0,
        bearing: is3d ? DEFAULT_3D_BEARING : 0,
        duration: 950,
      });
    });
  }

  function triggerAreaSearch() {
    const map = mapRef.current;
    if (!map || !callbacksRef.current.onSearchArea) return;
    const b = map.getBounds();
    callbacksRef.current.onSearchArea({
      north: b.getNorth(),
      south: b.getSouth(),
      east: b.getEast(),
      west: b.getWest(),
    });
    setMovedByUser(false);
  }

  return (
    <div
      data-saban-3d={is3d ? "serviced-only" : "flat-2d"}
      data-basemap={effectiveBasemap}
      className={cn("relative overflow-hidden bg-[#0B0F17]", className)}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Trạng thái đang tải tinh gọn trong lúc chờ bản đồ nền & vệ tinh 3D sẵn sàng (tránh khung trống màu kem) */}
      {!styleLoaded && !failed && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-[#0B0F17]/88 backdrop-blur-[2px]"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#333D4F] bg-[#0E131D]/95 px-3.5 py-2 text-xs font-semibold text-[#F5F2EB] shadow-card">
            <Loader2 className="size-3.5 animate-spin text-[#F5C469]" aria-hidden="true" />
            <span>Đang tải bản đồ vệ tinh 3D…</span>
          </div>
        </div>
      )}

      {/* Thanh điều khiển HUD Sa Bàn 3D & Vệ Tinh Thực Tế */}
      {styleLoaded && (
        <div
          className={cn(
            "pointer-events-none absolute left-2.5 right-12 top-2.5 z-20 flex flex-col items-start gap-1.5",
            !isCompact && "sm:left-3 sm:top-3",
          )}
        >
          <div
            className={cn(
              "pointer-events-auto flex max-w-full flex-wrap items-center",
              isCompact ? "gap-1" : "gap-1.5",
            )}
          >
            <button
              type="button"
              aria-pressed={is3d}
              onClick={() =>
                setIs3d((v) => {
                  const next = !v;
                  if (!next) setOrbiting(false);
                  return next;
                })
              }
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-bold shadow-card transition",
                isCompact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs",
                is3d
                  ? "border-[#FFF3CC] bg-[#F5C469] text-[#0B0F17]"
                  : "border-[#333D4F] bg-[#0E131D] text-[#F5F2EB] hover:border-[#D9A74A]",
              )}
            >
              <Box className="size-3.5 shrink-0" aria-hidden="true" />
              {is3d ? "Sa bàn 3D" : "Bản đồ 2D"}
            </button>

            {/* Cụm chuyển trực tiếp Vệ tinh 3D / Tối / Sáng làm nổi bật rõ trạng thái đang bật */}
            <div
              role="group"
              aria-label="Chế độ nền bản đồ"
              className="inline-flex items-center gap-0.5 rounded-full border border-[#333D4F] bg-[#0E131D] p-0.5 shadow-card"
            >
              {!satelliteUnavailable && (
                <button
                  type="button"
                  aria-pressed={effectiveBasemap === "satellite"}
                  onClick={() => setBasemapMode("satellite")}
                  className={cn(
                    "inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold transition",
                    isCompact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
                    effectiveBasemap === "satellite"
                      ? "bg-[#F5C469] font-bold text-[#0B0F17] shadow-card"
                      : "text-[#E6E1D6] hover:bg-[#1A2232] hover:text-white",
                  )}
                >
                  <Layers className="size-3 shrink-0" aria-hidden="true" />
                  <span>{isCompact ? "Vệ tinh" : "Vệ tinh 3D"}</span>
                </button>
              )}
              <button
                type="button"
                aria-pressed={effectiveBasemap === "dark"}
                onClick={() => setBasemapMode("dark")}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold transition",
                  isCompact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
                  effectiveBasemap === "dark"
                    ? "bg-[#F5C469] font-bold text-[#0B0F17] shadow-card"
                    : "text-[#E6E1D6] hover:bg-[#1A2232] hover:text-white",
                )}
              >
                <Moon className="size-3 shrink-0" aria-hidden="true" />
                <span>Tối</span>
              </button>
              <button
                type="button"
                aria-pressed={effectiveBasemap === "light"}
                onClick={() => setBasemapMode("light")}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold transition",
                  isCompact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
                  effectiveBasemap === "light"
                    ? "bg-[#F5C469] font-bold text-[#0B0F17] shadow-card"
                    : "text-[#E6E1D6] hover:bg-[#1A2232] hover:text-white",
                )}
              >
                <Sun className="size-3 shrink-0" aria-hidden="true" />
                <span>Sáng</span>
              </button>
            </div>

            {is3d && interactive && !isCompact && (
              <button
                type="button"
                aria-pressed={orbiting}
                onClick={() => setOrbiting((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold shadow-card transition",
                  orbiting
                    ? "border-[#FFF3CC] bg-[#F5C469] text-[#0B0F17]"
                    : "border-[#333D4F] bg-[#0E131D] text-[#F5F2EB] hover:border-[#D9A74A]",
                )}
              >
                <Orbit className={cn("size-3.5", orbiting && "animate-spin")} aria-hidden="true" />
                {orbiting ? "Dừng xoay" : "Bay quanh 3D"}
              </button>
            )}

            <button
              type="button"
              aria-pressed={showHeatmap}
              onClick={() => setShowHeatmap((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-semibold shadow-card transition",
                isCompact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs",
                showHeatmap
                  ? "border-[#FFF3CC] bg-[#F59E0B] text-[#0B0F17]"
                  : "border-[#333D4F] bg-[#0E131D] text-[#F5F2EB] hover:border-[#D9A74A]",
              )}
            >
              <Flame className="size-3.5 shrink-0" aria-hidden="true" />{" "}
              {isCompact ? "Heatmap" : isRentalHeatmap ? "Heatmap giá thuê" : "Heatmap giá bán"}
            </button>

            {onRadiusChange && (
              <button
                type="button"
                aria-pressed={Boolean(radiusFilter)}
                onClick={() => {
                  if (radiusFilter) {
                    onRadiusChange(null);
                    return;
                  }
                  const c = mapRef.current?.getCenter();
                  onRadiusChange({
                    lat: c?.lat ?? points[0]?.lat ?? 10.78,
                    lng: c?.lng ?? points[0]?.lng ?? 106.7,
                    radiusKm: 5,
                  });
                }}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold shadow-card transition",
                  radiusFilter
                    ? "border-[#FFF3CC] bg-[#F5C469] text-[#0B0F17]"
                    : "border-[#333D4F] bg-[#0E131D] text-[#F5F2EB] hover:border-[#D9A74A]",
                )}
              >
                <Radar className="size-3.5 shrink-0" aria-hidden="true" /> Bán kính
              </button>
            )}
          </div>

          {/* Chuyển nhanh cụm Sa Bàn đô thị khi danh sách trải nhiều thành phố */}
          {isMultiRegion && interactive && !isCompact && (
            <div
              role="group"
              aria-label="Chuyển vùng Sa bàn 3D"
              className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-[#333D4F] bg-[#0B0F17]/95 px-2 py-1 text-[11px] text-[#F5F2EB] shadow-card sm:rounded-full"
            >
              <Compass className="mr-0.5 size-3.5 shrink-0 text-[#F5C469]" aria-hidden="true" />
              {regionClusters.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={displayedRegionKey === c.key}
                  onClick={() => focusCluster(c.key)}
                  className={cn(
                    "whitespace-nowrap rounded-full px-2 py-0.5 font-semibold transition",
                    displayedRegionKey === c.key
                      ? "bg-[#F5C469] text-[#0B0F17]"
                      : "text-[#E6E1D6] hover:bg-[#1A2232]",
                  )}
                >
                  {c.label} ({c.points.length})
                </button>
              ))}
              <button
                type="button"
                aria-pressed={displayedRegionKey === "all"}
                onClick={() => focusCluster("all")}
                className={cn(
                  "whitespace-nowrap rounded-full px-2 py-0.5 font-semibold transition",
                  displayedRegionKey === "all"
                    ? "bg-[#F5C469] text-[#0B0F17]"
                    : "text-[#E6E1D6] hover:bg-[#1A2232]",
                )}
              >
                Toàn quốc
              </button>
            </div>
          )}

          {/* Thanh chọn mức bán kính 2/5/10km khi đang bật lọc bán kính */}
          {radiusFilter && onRadiusChange && (
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[#D9A74A] bg-[#0B0F17] px-2.5 py-1.5 text-[11px] text-[#F5F2EB] shadow-float">
              <span className="font-semibold text-[#D6D0C4]">Bán kính:</span>
              {[2, 5, 10].map((km) => (
                <button
                  key={km}
                  type="button"
                  aria-pressed={radiusFilter.radiusKm === km}
                  onClick={() => onRadiusChange({ ...radiusFilter, radiusKm: km })}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-bold transition",
                    radiusFilter.radiusKm === km
                      ? "bg-[#F5C469] text-[#0B0F17]"
                      : "text-[#F5F2EB] hover:bg-[#1A2232]",
                  )}
                >
                  {km} km
                </button>
              ))}
              <span className="hidden text-[#C7C1B4] sm:inline">· Bấm nền bản đồ để dời tâm</span>
            </div>
          )}
        </div>
      )}

      {/* Nút Tìm trong vùng bản đồ khi người dùng kéo/zoom */}
      {movedByUser && onSearchArea && (
        <button
          type="button"
          onClick={triggerAreaSearch}
          className="absolute bottom-14 left-1/2 z-20 inline-flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 truncate rounded-full border border-[#FFF3CC] bg-[#0B0F17] px-4 py-2 text-xs font-bold text-[#FFE49E] shadow-float transition hover:bg-[#161D2B]"
        >
          <ScanSearch className="size-3.5 shrink-0 text-[#F5C469]" aria-hidden="true" />
          <span className="truncate">Tìm trong vùng bản đồ này</span>
        </button>
      )}

      {/* Nhãn trạng thái Sa bàn 3D chỉ dựng mô hình kiến trúc cho BĐS dịch vụ */}
      {styleLoaded && is3d && !inspectedPoint && !showHeatmap && (
        <div
          className={cn(
            "pointer-events-none absolute left-3 z-10 inline-flex max-w-[calc(100%-5rem)] items-center gap-1.5 rounded-full border border-[#3B4659] bg-[#0B0F17]/95 font-medium text-[#EFECE6] shadow-card",
            isCompact
              ? "bottom-12 px-2.5 py-0.5 text-[10.5px]"
              : "bottom-8 px-3 py-1 text-[11px] sm:bottom-3.5",
          )}
        >
          <Sparkles className="size-3 shrink-0 text-[#F5C469]" aria-hidden="true" />
          <span className="truncate">
            {showSatellite ? "Vệ tinh & Mô hình 3D" : "Sa bàn 3D"} · <strong>{points.length}</strong>{" "}
            BĐS dịch vụ
          </span>
        </div>
      )}

      {/* Chú giải Heatmap (đặt ở bottom-12 trong chế độ gọn để tách thoáng trên thanh bản quyền MapLibre) */}
      {showHeatmap && styleLoaded && !inspectedPoint && (
        <div
          className={cn(
            "pointer-events-none absolute left-3 z-10 flex items-center gap-2 rounded-full border border-[#333D4F] bg-[#0B0F17] font-semibold text-[#F5F2EB] shadow-card",
            isCompact
              ? "bottom-12 px-2.5 py-1 text-[10.5px]"
              : "bottom-8 px-3 py-1.5 text-[11px] sm:bottom-3.5",
          )}
        >
          <span className="text-[#FFE29A]">{isRentalHeatmap ? "Giá thuê TB" : "Giá bán TB"}</span>
          <span>{isRentalHeatmap ? "10tr" : "60tr"}</span>
          <span className="h-2 w-14 rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500 sm:w-16" />
          <span>{isRentalHeatmap ? "75tr/tháng" : "185tr/m²"}</span>
        </div>
      )}

      {/* Thẻ Quick-Inspect khi bấm vào toà nhà 3D hoặc ghim giá */}
      {inspectedPoint && !isCompact && (
        <div
          role="region"
          aria-label="Thông tin nhanh BĐS trên Sa bàn 3D"
          className="absolute bottom-3 left-2.5 right-2.5 z-20 max-w-md rounded-2xl border border-[#D9A74A]/80 bg-[#0B0F17]/95 p-3 text-[#F5F2EB] shadow-float backdrop-blur-md sm:left-3 sm:right-12"
        >
          <div className="flex items-start gap-3">
            {inspectedPoint.image ? (
              <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-[#2D3648] bg-[#161D2B]">
                <Image
                  src={inspectedPoint.image}
                  alt={inspectedPoint.title ?? inspectedPoint.label}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="grid size-16 shrink-0 place-items-center rounded-xl border border-[#2D3648] bg-[#161D2B] text-[#F5C469]">
                <Building2 className="size-7" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[#1C2434] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFE29A]">
                  {inspectedPoint.projectName ??
                    ARCHETYPE_FULL_LABEL[inspectedPoint.propertyType ?? "can-ho"] ??
                    "BĐS Dịch vụ"}
                </span>
                {is3d && (
                  <span className="text-[10px] font-medium text-[#C8C2B6]">
                    {inspectedProjectArch ? `${inspectedProjectArch.towers.length} tháp · ` : ""}
                    Cao độ ~{computeServicedRoofHeight(inspectedPoint)}m
                    {inspectedFootprint
                      ? ` · Lô ${inspectedFootprint.lotWidthM}×${inspectedFootprint.lotDepthM}m`
                      : ""}
                  </span>
                )}
              </div>

              <p className="mt-1 text-base font-extrabold text-[#FFE29A]">{inspectedPoint.label}</p>

              {inspectedPoint.title && (
                <p className="line-clamp-2 text-xs font-semibold leading-snug text-[#F5F2EB]">
                  {inspectedPoint.title}
                </p>
              )}

              {(inspectedPoint.area || inspectedPoint.floors || inspectedPoint.subtitle) && (
                <p className="mt-1 truncate text-[11px] text-[#C8C2B6]">
                  {[
                    inspectedPoint.area ? `${inspectedPoint.area} m²` : null,
                    inspectedPoint.floors ? `${inspectedPoint.floors} tầng` : null,
                    inspectedPoint.subtitle ?? null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              {inspectedPoint.href && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Link
                    href={inspectedPoint.href}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5C469] px-3 py-1 text-[11px] font-bold text-[#0B0F17] transition hover:bg-[#FFE099]"
                  >
                    Xem chi tiết &amp; 3D/360°
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                  {is3d && interactive && (
                    <button
                      type="button"
                      onClick={() => setOrbiting((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#3B4659] bg-[#161D2B] px-2.5 py-1 text-[11px] font-semibold text-[#FFE29A] transition hover:border-[#F5C469]"
                    >
                      <Orbit className="size-3" aria-hidden="true" />
                      {orbiting ? "Dừng xoay" : "Xoay 360°"}
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInspectedId(null)}
              aria-label="Đóng thông tin nhanh"
              className="grid size-7 shrink-0 place-items-center rounded-full border border-[#2C3545] bg-[#161D2B] text-[#E6E1D6] transition hover:border-[#F5C469] hover:text-[#FFE29A]"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-[#0B0F17] p-6 pb-24 text-center text-sm text-[#C8C2B6] lg:pb-6">
          <div className="flex flex-col items-center gap-2">
            <MapPinOff className="size-6 text-[#F5C469]" aria-hidden="true" />
            Không tải được bản đồ. Vui lòng kiểm tra kết nối mạng.
          </div>
        </div>
      )}
    </div>
  );
}
