"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AppWindow,
  DoorOpen,
  Eraser,
  Eye,
  EyeOff,
  MousePointer2,
  PenTool,
  SquarePlus,
  Undo2,
} from "lucide-react";
import {
  computeLargestInscribedRect,
  computePolygonAreaM2,
  computeSvgTransform,
  pointInPolygon,
  rebuildFixturesForLevel,
  type BlueprintCropBox,
  type BlueprintDoor,
  type BlueprintFloorLevel,
  type BlueprintFloorMaterial,
  type BlueprintPoint2D,
  type BlueprintRoom,
  type BlueprintWallSegment,
  type BlueprintWindow,
  type BlueprintZone,
} from "@/lib/floor-plan";
import { cn } from "@/lib/utils";

export type CadEditorTool =
  | "select"
  | "draw-wall"
  | "erase-wall"
  | "add-door"
  | "add-window"
  | "draw-room";

export interface BlueprintCadCanvasProps {
  level: BlueprintFloorLevel;
  floorImageUrl?: string;
  cropBox?: BlueprintCropBox;
  selectedRoomId: string | null;
  canUndo: boolean;
  undoCount: number;
  onSelectRoom: (room: BlueprintRoom | null) => void;
  onUpdateLevel: (nextLevel: BlueprintFloorLevel, actionNotice?: string) => void;
  onUndo: () => void;
}

type ResizeHandleId = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

interface ZoneVisualStyle {
  zone: BlueprintZone;
  fill: string;
  stroke: string;
  defaultName: string;
  shortLabel: string;
  floorMaterial: BlueprintFloorMaterial;
  isWetZone: boolean;
  isExterior: boolean;
  note: string;
}

const ZONE_VISUALS: Record<BlueprintZone, ZoneVisualStyle> = {
  living: {
    zone: "living",
    fill: "rgba(217, 119, 6, 0.17)",
    stroke: "#B45309",
    defaultName: "Phòng khách",
    shortLabel: "Phòng khách",
    floorMaterial: "oak_herringbone",
    isWetZone: false,
    isExterior: false,
    note: "Không gian tiếp khách trung tâm với sofa, bàn trà đá & hệ TV đồng bộ",
  },
  kitchen: {
    zone: "kitchen",
    fill: "rgba(234, 88, 12, 0.16)",
    stroke: "#C2410C",
    defaultName: "Bếp & Bàn ăn",
    shortLabel: "Bếp & Ăn",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Khu bếp nấu đá thạch anh kết hợp bàn ăn gia đình tiện nghi",
  },
  bedroom: {
    zone: "bedroom",
    fill: "rgba(79, 70, 229, 0.16)",
    stroke: "#4338CA",
    defaultName: "Phòng ngủ",
    shortLabel: "Phòng ngủ",
    floorMaterial: "oak_herringbone",
    isWetZone: false,
    isExterior: false,
    note: "Phòng ngủ riêng tư sàn gỗ sồi, giường bọc nỉ & tủ áo kịch trần",
  },
  wet: {
    zone: "wet",
    fill: "rgba(2, 132, 199, 0.18)",
    stroke: "#0369A1",
    defaultName: "Phòng tắm & WC",
    shortLabel: "WC",
    floorMaterial: "porcelain_wet",
    isWetZone: true,
    isExterior: false,
    note: "Khu vệ sinh lát gạch Porcelain chống trượt, vách kính tắm đứng & lavabo đá",
  },
  outdoor: {
    zone: "outdoor",
    fill: "rgba(5, 150, 105, 0.16)",
    stroke: "#047857",
    defaultName: "Ban công / Sân vườn",
    shortLabel: "Ban công",
    floorMaterial: "teak_deck",
    isWetZone: true,
    isExterior: true,
    note: "Không gian bán ngoài trời sàn gỗ Teak đón sáng & gió tự nhiên",
  },
  workspace: {
    zone: "workspace",
    fill: "rgba(124, 58, 237, 0.16)",
    stroke: "#6D28D9",
    defaultName: "Phòng làm việc",
    shortLabel: "Làm việc",
    floorMaterial: "carpet_tile",
    isWetZone: false,
    isExterior: false,
    note: "Góc làm việc yên tĩnh với bàn công thái học & ánh sáng tự nhiên",
  },
  entry: {
    zone: "entry",
    fill: "rgba(87, 83, 78, 0.16)",
    stroke: "#44403C",
    defaultName: "Sảnh đón",
    shortLabel: "Sảnh đón",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Sảnh đệm vào nhà kết hợp tủ giày âm tường & gương soi",
  },
  circulation: {
    zone: "circulation",
    fill: "rgba(13, 148, 136, 0.16)",
    stroke: "#0F766E",
    defaultName: "Cầu thang & Sảnh tầng",
    shortLabel: "Cầu thang",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Trục giao thông kết nối các phòng & liên tầng thông thoáng",
  },
};

interface ToolConfig {
  id: CadEditorTool;
  label: string;
  hint: string;
  danger?: boolean;
}

const CAD_TOOLS: ToolConfig[] = [
  {
    id: "select",
    label: "Chọn phòng",
    hint: "Bấm chọn phòng để sửa tên/công năng, hoặc kéo 4 cạnh / 4 góc để căn khít tường trên bản vẽ.",
  },
  {
    id: "draw-wall",
    label: "Vẽ tường",
    hint: "Nhấn giữ & kéo trên bản vẽ để vẽ tường kết cấu (tự bắt thẳng góc 90° & hít đầu tường gần trong 0,35m).",
  },
  {
    id: "erase-wall",
    label: "Xoá tường",
    hint: "Bấm vào đoạn tường (hoặc cửa đi / cửa sổ) bất kỳ để xoá trực tiếp khỏi bản vẽ 2D và 3D.",
    danger: true,
  },
  {
    id: "add-door",
    label: "Đặt cửa đi",
    hint: "Di chuột & bấm lên đoạn tường bất kỳ để đục cửa đi rộng 0,9m (tự động mở lỗ tường 3D).",
  },
  {
    id: "add-window",
    label: "Đặt cửa sổ",
    hint: "Di chuột & bấm lên đoạn tường bất kỳ để đục cửa sổ kính rộng 1,5m (tự động khoét ô kính 3D).",
  },
  {
    id: "draw-room",
    label: "Vẽ phòng",
    hint: "Nhấn giữ & kéo khung chữ nhật trên vùng phòng bị sót (VD: WC, cầu thang) để tạo phòng mới ngay.",
  },
];

const WALL_ENDPOINT_SNAP_RADIUS_M = 0.35;
const EDGE_WALL_SNAP_RADIUS_M = 0.22;
const WALL_HIT_RADIUS_M = 0.55;
const MIN_ROOM_SIDE_M = 0.6;
const MIN_WALL_LENGTH_M = 0.25;

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function roundStep(n: number, step = 0.05): number {
  return round2(Math.round(n / step) * step);
}

function deriveShortLabel(name: string, fallback: string): string {
  const clean = name.trim();
  if (!clean) return fallback;
  if (clean.length <= 15) return clean;
  return `${clean.slice(0, 13).trim()}…`;
}

function rectToPolygon(mx: number, my: number, mw: number, md: number): BlueprintPoint2D[] {
  const x1 = round2(mx);
  const y1 = round2(my);
  const x2 = round2(mx + mw);
  const y2 = round2(my + md);
  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
}

function safePolygonAreaM2(pts: BlueprintPoint2D[]): number {
  return Math.max(0.5, round1(computePolygonAreaM2(pts)));
}

function pointInRoom(x: number, y: number, room: BlueprintRoom): boolean {
  if (room.polygon && room.polygon.length >= 3) {
    return pointInPolygon({ x, y }, room.polygon, true);
  }
  return x >= room.mx && x <= room.mx + room.mw && y >= room.my && y <= room.my + room.md;
}

function truncatePillText(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(2, maxChars - 1)).trim()}…`;
}

function deriveMicroRoomCode(room: BlueprintRoom): string {
  const src = `${room.name} ${room.shortLabel}`.toLowerCase();
  if (/wc|toilet|vệ sinh|tắm|bath/.test(src)) return "WC";
  if (/cầu thang|stair|thang/.test(src)) return "CT";
  if (/tiền sảnh/.test(src)) return "TS";
  if (/sảnh|foyer|đệm|entry/.test(src)) return "SĐ";
  if (/bếp|kitchen|ăn/.test(src)) return "Bếp";
  if (/khách|living/.test(src)) return "PK";
  if (/ngủ|master|bed/.test(src)) return "PN";
  if (/kho|giặt|phơi|laundry|storage/.test(src)) return "Kho";
  if (/sân ướt|sân vườn|sân/.test(src)) return "Sân";
  if (/ban công|logia|terrace|balcony/.test(src)) return "BC";
  if (/làm việc|office|work/.test(src)) return "LV";
  if (/gara|garage/.test(src)) return "GR";
  if (room.zone === "wet") return "WC";
  if (room.zone === "circulation") return "CT";
  if (room.zone === "outdoor") return "BC";
  if (room.zone === "kitchen") return "Bếp";
  if (room.zone === "bedroom") return "PN";
  if (room.zone === "living") return "PK";
  const words = (room.shortLabel || room.name || "P").trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
  }
  return (words[0] ?? "P").slice(0, 3).toUpperCase();
}

type CadLabelTier = "full" | "compact" | "micro" | "pin";

interface CadPlacedRoomLabel {
  room: BlueprintRoom;
  tier: CadLabelTier;
  x: number;
  y: number;
  w: number;
  h: number;
  titleText: string;
  areaText: string;
  fullLabelText: string;
  strokeColor: string;
  isSelected: boolean;
  isHovered: boolean;
}

interface CadBBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: CadBBox, b: CadBBox, gap: number): boolean {
  return a.x1 < b.x2 + gap && a.x2 + gap > b.x1 && a.y1 < b.y2 + gap && a.y2 + gap > b.y1;
}

function computeCadRoomLabelLayout(
  rooms: BlueprintRoom[],
  selectedRoomId: string | null,
  hoveredRoomId: string | null,
  viewW: number,
  viewH: number,
  mPerPx: number,
): CadPlacedRoomLabel[] {
  const gap = mPerPx * 3.0;
  const edgePad = mPerPx * 3.0;
  const placedBoxes: CadBBox[] = [];
  const results: CadPlacedRoomLabel[] = [];

  // Deterministic priority: selected -> hovered -> descending area -> stable room id
  const ordered = [...rooms].sort((a, b) => {
    const aSel = a.id === selectedRoomId ? 1 : 0;
    const bSel = b.id === selectedRoomId ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;
    const aHov = a.id === hoveredRoomId ? 1 : 0;
    const bHov = b.id === hoveredRoomId ? 1 : 0;
    if (aHov !== bHov) return bHov - aHov;
    if (Math.abs(b.areaM2 - a.areaM2) > 0.05) return b.areaM2 - a.areaM2;
    return a.id.localeCompare(b.id);
  });

  for (const room of ordered) {
    const isSelected = room.id === selectedRoomId;
    const isHovered = room.id === hoveredRoomId;
    const isPrioritized = isSelected || isHovered;
    const zStyle = ZONE_VISUALS[room.zone] ?? ZONE_VISUALS.living;
    const safeBox = computeLargestInscribedRect(room.polygon, {
      mx: room.mx,
      my: room.my,
      mw: room.mw,
      md: room.md,
    });
    const cx = safeBox.mx + safeBox.mw / 2;
    const cy = safeBox.my + safeBox.md / 2;
    const availW = safeBox.mw;
    const availH = safeBox.md;

    const rawLabel = (room.shortLabel || room.name || zStyle.shortLabel).trim();
    const fullTitle = truncatePillText(rawLabel, 15);
    const compactTitle = truncatePillText(rawLabel, 11);
    const microCode = deriveMicroRoomCode(room);
    const areaText = `${room.areaM2} m²`;

    const fullW = clamp(
      Math.max(fullTitle.length * 6.1, areaText.length * 5.4) + 16,
      50,
      128,
    ) * mPerPx;
    const fullH = 25 * mPerPx;

    const compactW = clamp(compactTitle.length * 5.8 + 14, 34, 92) * mPerPx;
    const compactH = 16.5 * mPerPx;

    const microW = clamp(microCode.length * 5.9 + 10, 22, 40) * mPerPx;
    const microH = 14.5 * mPerPx;

    const tiers: Array<{
      tier: "full" | "compact" | "micro";
      w: number;
      h: number;
      title: string;
      minWFactor: number;
      minHFactor: number;
    }> = [
      {
        tier: "full",
        w: fullW,
        h: fullH,
        title: fullTitle,
        minWFactor: isPrioritized ? 0.56 : 0.76,
        minHFactor: isPrioritized ? 0.62 : 0.8,
      },
      {
        tier: "compact",
        w: compactW,
        h: compactH,
        title: compactTitle,
        minWFactor: isPrioritized ? 0.48 : 0.64,
        minHFactor: isPrioritized ? 0.54 : 0.7,
      },
      {
        tier: "micro",
        w: microW,
        h: microH,
        title: microCode,
        minWFactor: 0.48,
        minHFactor: 0.55,
      },
    ];

    let placed: CadPlacedRoomLabel | null = null;

    for (const cand of tiers) {
      if (availW < cand.w * cand.minWFactor || availH < cand.h * cand.minHFactor) {
        continue;
      }

      const maxDx = Math.max(0, (availW - cand.w) * 0.46);
      const maxDy = Math.max(0, (availH - cand.h) * 0.46);
      const nudgeX = maxDx > mPerPx * 3 ? maxDx : Math.min(availW * 0.22, mPerPx * 14);
      const nudgeY = maxDy > mPerPx * 3 ? maxDy : Math.min(availH * 0.22, mPerPx * 12);

      const candidateAnchors: Array<[number, number]> = [
        [cx, cy],
        [cx, cy - nudgeY],
        [cx, cy + nudgeY],
        [cx - nudgeX, cy],
        [cx + nudgeX, cy],
        [cx - nudgeX, cy - nudgeY],
        [cx + nudgeX, cy - nudgeY],
        [cx - nudgeX, cy + nudgeY],
        [cx + nudgeX, cy + nudgeY],
      ];

      for (const [rawAx, rawAy] of candidateAnchors) {
        if (!pointInRoom(rawAx, rawAy, room)) continue;
        const ax = clamp(rawAx, edgePad + cand.w / 2, Math.max(edgePad + cand.w / 2, viewW - edgePad - cand.w / 2));
        const ay = clamp(rawAy, edgePad + cand.h / 2, Math.max(edgePad + cand.h / 2, viewH - edgePad - cand.h / 2));
        const bbox: CadBBox = {
          x1: ax - cand.w / 2,
          y1: ay - cand.h / 2,
          x2: ax + cand.w / 2,
          y2: ay + cand.h / 2,
        };
        if (placedBoxes.some((b) => boxesOverlap(bbox, b, gap))) {
          continue;
        }
        placedBoxes.push(bbox);
        placed = {
          room,
          tier: cand.tier,
          x: ax,
          y: ay,
          w: cand.w,
          h: cand.h,
          titleText: cand.title,
          areaText,
          fullLabelText: rawLabel,
          strokeColor: zStyle.stroke,
          isSelected,
          isHovered,
        };
        break;
      }
      if (placed) break;
    }

    if (!placed) {
      // Fallback: subtle interactive pin dot strictly inside room bounds without piling on another dot
      const pinSize = 9.5 * mPerPx;
      const pinStep = 6 * mPerPx;
      const pinAnchors: Array<[number, number]> = [
        [cx, cy],
        [cx, cy - Math.min(availH * 0.25, pinStep)],
        [cx, cy + Math.min(availH * 0.25, pinStep)],
        [cx - Math.min(availW * 0.25, pinStep), cy],
        [cx + Math.min(availW * 0.25, pinStep), cy],
      ];
      let pinX = cx;
      let pinY = cy;
      for (const [px, py] of pinAnchors) {
        if (!pointInRoom(px, py, room)) continue;
        const pBox: CadBBox = {
          x1: px - pinSize / 2,
          y1: py - pinSize / 2,
          x2: px + pinSize / 2,
          y2: py + pinSize / 2,
        };
        if (!placedBoxes.some((b) => boxesOverlap(pBox, b, mPerPx * 1.5))) {
          pinX = px;
          pinY = py;
          placedBoxes.push(pBox);
          break;
        }
      }
      placed = {
        room,
        tier: "pin",
        x: clamp(pinX, edgePad + pinSize / 2, Math.max(edgePad + pinSize / 2, viewW - edgePad - pinSize / 2)),
        y: clamp(pinY, edgePad + pinSize / 2, Math.max(edgePad + pinSize / 2, viewH - edgePad - pinSize / 2)),
        w: pinSize,
        h: pinSize,
        titleText: microCode,
        areaText,
        fullLabelText: rawLabel,
        strokeColor: zStyle.stroke,
        isSelected,
        isHovered,
      };
    }

    results.push(placed);
  }

  return results;
}

function buildWallQuadPoints(
  x1M: number,
  y1M: number,
  x2M: number,
  y2M: number,
  halfThickM: number,
): string | null {
  const dx = x2M - x1M;
  const dy = y2M - y1M;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return null;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * halfThickM;
  const ny = ux * halfThickM;
  // Crisp square corner miter extension matching half wall thickness so T/L corners meet flush
  const ext = halfThickM * 0.65;
  const ax = x1M - ux * ext;
  const ay = y1M - uy * ext;
  const bx = x2M + ux * ext;
  const by = y2M + uy * ext;
  return `${(ax + nx).toFixed(3)},${(ay + ny).toFixed(3)} ${(bx + nx).toFixed(3)},${(by + ny).toFixed(3)} ${(bx - nx).toFixed(3)},${(by - ny).toFixed(3)} ${(ax - nx).toFixed(3)},${(ay - ny).toFixed(3)}`;
}

function remapRoomPolygon(
  room: BlueprintRoom,
  nextMx: number,
  nextMy: number,
  nextMw: number,
  nextMd: number,
  viewW: number,
  viewH: number,
): BlueprintPoint2D[] {
  const poly = room.polygon;
  if (poly && poly.length >= 5 && room.mw > 0.05 && room.md > 0.05) {
    return poly.map((pt) => {
      const ux = (pt.x - room.mx) / room.mw;
      const uy = (pt.y - room.my) / room.md;
      return {
        x: round2(clamp(nextMx + ux * nextMw, 0, viewW)),
        y: round2(clamp(nextMy + uy * nextMd, 0, viewH)),
      };
    });
  }
  return rectToPolygon(nextMx, nextMy, nextMw, nextMd);
}

function snapToWallEndpoints(
  x: number,
  y: number,
  walls: BlueprintWallSegment[],
  radiusM = WALL_ENDPOINT_SNAP_RADIUS_M,
): { x: number; y: number; snapped: boolean } {
  let bestDist = radiusM;
  let bestX = x;
  let bestY = y;
  let snapped = false;

  for (const w of walls) {
    const d1 = Math.hypot(x - w.x1M, y - w.y1M);
    if (d1 <= bestDist) {
      bestDist = d1;
      bestX = w.x1M;
      bestY = w.y1M;
      snapped = true;
    }
    const d2 = Math.hypot(x - w.x2M, y - w.y2M);
    if (d2 <= bestDist) {
      bestDist = d2;
      bestX = w.x2M;
      bestY = w.y2M;
      snapped = true;
    }
  }

  return { x: round2(bestX), y: round2(bestY), snapped };
}

function snapAxisToGuides(
  value: number,
  axis: "x" | "y",
  walls: BlueprintWallSegment[],
  rooms: BlueprintRoom[],
  excludeRoomId: string | null,
  radiusM = EDGE_WALL_SNAP_RADIUS_M,
): { value: number; guideCoord: number | null } {
  const candidates: number[] = [];

  for (const w of walls) {
    const isHoriz = Math.abs(w.x2M - w.x1M) >= Math.abs(w.y2M - w.y1M);
    if (axis === "x" && !isHoriz) {
      candidates.push((w.x1M + w.x2M) * 0.5);
    } else if (axis === "y" && isHoriz) {
      candidates.push((w.y1M + w.y2M) * 0.5);
    } else {
      candidates.push(axis === "x" ? w.x1M : w.y1M);
      candidates.push(axis === "x" ? w.x2M : w.y2M);
    }
  }

  for (const r of rooms) {
    if (r.id === excludeRoomId) continue;
    if (axis === "x") {
      candidates.push(r.mx, r.mx + r.mw);
    } else {
      candidates.push(r.my, r.my + r.md);
    }
  }

  let bestDist = radiusM;
  let bestVal: number | null = null;
  for (const c of candidates) {
    const d = Math.abs(value - c);
    if (d <= bestDist) {
      bestDist = d;
      bestVal = c;
    }
  }

  if (bestVal !== null) {
    return { value: round2(bestVal), guideCoord: round2(bestVal) };
  }
  return { value: roundStep(value, 0.05), guideCoord: null };
}

interface WallProjectionHit {
  wall: BlueprintWallSegment;
  mx: number;
  my: number;
  orientation: "h" | "v";
  effectiveWidthM: number;
  dist: number;
}

function findNearestWallProjection(
  px: number,
  py: number,
  walls: BlueprintWallSegment[],
  targetWidthM: number,
  maxDistM = WALL_HIT_RADIUS_M,
): WallProjectionHit | null {
  let best: WallProjectionHit | null = null;

  for (const wall of walls) {
    const dx = wall.x2M - wall.x1M;
    const dy = wall.y2M - wall.y1M;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.04) continue;
    const len = Math.sqrt(lenSq);
    const rawT = clamp(((px - wall.x1M) * dx + (py - wall.y1M) * dy) / lenSq, 0, 1);
    const projX = wall.x1M + rawT * dx;
    const projY = wall.y1M + rawT * dy;
    const dist = Math.hypot(px - projX, py - projY);
    if (dist > maxDistM) continue;

    const effectiveWidthM = round2(Math.min(targetWidthM, Math.max(0.55, len * 0.86)));
    const halfMarginT = Math.min(0.45, (effectiveWidthM * 0.5) / len);
    const clampedT = clamp(rawT, halfMarginT, 1 - halfMarginT);
    const mx = round2(wall.x1M + clampedT * dx);
    const my = round2(wall.y1M + clampedT * dy);
    const orientation: "h" | "v" = Math.abs(dx) >= Math.abs(dy) ? "h" : "v";

    if (!best || dist < best.dist) {
      best = { wall, mx, my, orientation, effectiveWidthM, dist };
    }
  }

  return best;
}

function findRoomAtPoint(x: number, y: number, rooms: BlueprintRoom[]): BlueprintRoom | null {
  let smallest: BlueprintRoom | null = null;
  for (const r of rooms) {
    if (pointInRoom(x, y, r)) {
      if (!smallest || r.areaM2 < smallest.areaM2) {
        smallest = r;
      }
    }
  }
  return smallest;
}

function findNearestRoom(x: number, y: number, rooms: BlueprintRoom[]): BlueprintRoom | null {
  let best: BlueprintRoom | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const r of rooms) {
    const cx = r.mx + r.mw / 2;
    const cy = r.my + r.md / 2;
    const d = Math.hypot(x - cx, y - cy);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function resolveDoorMetric(
  door: BlueprintDoor,
  level: BlueprintFloorLevel,
): { mx: number; my: number; widthM: number } {
  const geom = computeSvgTransform(level.widthM, level.depthM);
  const mx =
    typeof door.mx === "number" && Number.isFinite(door.mx)
      ? door.mx
      : round2((door.x - geom.originX) / geom.pxPerMeter);
  const my =
    typeof door.my === "number" && Number.isFinite(door.my)
      ? door.my
      : round2((door.y - geom.originY) / geom.pxPerMeter);
  const widthM =
    typeof door.widthM === "number" && Number.isFinite(door.widthM)
      ? door.widthM
      : Math.max(0.6, round2(door.width / geom.pxPerMeter));
  return { mx, my, widthM };
}

function resolveWindowMetric(
  win: BlueprintWindow,
  level: BlueprintFloorLevel,
): { mx: number; my: number; widthM: number; orientation: "h" | "v" } {
  const geom = computeSvgTransform(level.widthM, level.depthM);
  const mx =
    typeof win.mx === "number" && Number.isFinite(win.mx)
      ? win.mx
      : round2((win.x - geom.originX) / geom.pxPerMeter);
  const my =
    typeof win.my === "number" && Number.isFinite(win.my)
      ? win.my
      : round2((win.y - geom.originY) / geom.pxPerMeter);
  const widthM =
    typeof win.widthM === "number" && Number.isFinite(win.widthM)
      ? win.widthM
      : typeof win.lengthM === "number" && Number.isFinite(win.lengthM)
        ? win.lengthM
        : Math.max(0.5, round2(win.length / geom.pxPerMeter));
  const orientation: "h" | "v" = win.wallOrientation ?? win.orientation ?? "h";
  return { mx, my, widthM, orientation };
}

function renderDoorSwingGeometry(
  mx: number,
  my: number,
  widthM: number,
  orientation: "h" | "v",
  hingeSide: "start" | "end",
  swingSign: 1 | -1,
  maxSwingRadiusM = widthM,
) {
  const half = widthM / 2;
  const swingR = Math.max(0.18, Math.min(widthM, maxSwingRadiusM));
  if (orientation === "h") {
    const startX = mx - half;
    const endX = mx + half;
    const hingeX = hingeSide === "start" ? startX : endX;
    const arcLatchX = hingeSide === "start" ? hingeX + swingR : hingeX - swingR;
    const leafEndY = my + swingSign * swingR;
    const sweepFlag =
      (hingeSide === "start" && swingSign === 1) || (hingeSide === "end" && swingSign === -1)
        ? 1
        : 0;
    return {
      gapX1: startX,
      gapY1: my,
      gapX2: endX,
      gapY2: my,
      hingeX,
      hingeY: my,
      leafX: hingeX,
      leafY: leafEndY,
      arcPath: `M ${arcLatchX} ${my} A ${swingR} ${swingR} 0 0 ${sweepFlag} ${hingeX} ${leafEndY}`,
    };
  }

  const startY = my - half;
  const endY = my + half;
  const hingeY = hingeSide === "start" ? startY : endY;
  const arcLatchY = hingeSide === "start" ? hingeY + swingR : hingeY - swingR;
  const leafEndX = mx + swingSign * swingR;
  const sweepFlag =
    (hingeSide === "start" && swingSign === -1) || (hingeSide === "end" && swingSign === 1)
      ? 1
      : 0;
  return {
    gapX1: mx,
    gapY1: startY,
    gapX2: mx,
    gapY2: endY,
    hingeX: mx,
    hingeY,
    leafX: leafEndX,
    leafY: hingeY,
    arcPath: `M ${mx} ${arcLatchY} A ${swingR} ${swingR} 0 0 ${sweepFlag} ${leafEndX} ${hingeY}`,
  };
}

function ToolIcon({ tool }: { tool: CadEditorTool }) {
  switch (tool) {
    case "select":
      return <MousePointer2 className="size-3.5 shrink-0" aria-hidden />;
    case "draw-wall":
      return <PenTool className="size-3.5 shrink-0" aria-hidden />;
    case "erase-wall":
      return <Eraser className="size-3.5 shrink-0" aria-hidden />;
    case "add-door":
      return <DoorOpen className="size-3.5 shrink-0" aria-hidden />;
    case "add-window":
      return <AppWindow className="size-3.5 shrink-0" aria-hidden />;
    case "draw-room":
      return <SquarePlus className="size-3.5 shrink-0" aria-hidden />;
  }
}

export function BlueprintCadCanvas({
  level,
  floorImageUrl,
  cropBox,
  selectedRoomId,
  canUndo,
  undoCount,
  onSelectRoom,
  onUpdateLevel,
  onUndo,
}: BlueprintCadCanvasProps) {
  const hydrated = useHydrated();
  const opacitySliderId = useId();
  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [activeTool, setActiveTool] = useState<CadEditorTool>("select");
  const [showOverlay, setShowOverlay] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(88);
  const [containerWidthPx, setContainerWidthPx] = useState(520);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Trạng thái tương tác kéo/di chuột trực tiếp trên SVG
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [hoveredWallId, setHoveredWallId] = useState<string | null>(null);
  const [hoveredOpening, setHoveredOpening] = useState<{
    kind: "door" | "window";
    id: string;
  } | null>(null);
  const [hoverSnapPoint, setHoverSnapPoint] = useState<{
    x: number;
    y: number;
    snapped: boolean;
  } | null>(null);
  const [openingPreview, setOpeningPreview] = useState<WallProjectionHit | null>(null);

  const [wallDraft, setWallDraft] = useState<{
    x1M: number;
    y1M: number;
    x2M: number;
    y2M: number;
    snappedStart: boolean;
    snappedEnd: boolean;
    orthoAxis: "h" | "v" | "free";
  } | null>(null);

  const [roomDraft, setRoomDraft] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    guideX: number | null;
    guideY: number | null;
  } | null>(null);

  const [resizeDraft, setResizeDraft] = useState<{
    roomId: string;
    handle: ResizeHandleId;
    mx: number;
    my: number;
    mw: number;
    md: number;
    guideX: number | null;
    guideY: number | null;
  } | null>(null);

  const viewW = Math.max(2, level.widthM);
  const viewH = Math.max(2, level.depthM);
  const aspect = viewW / viewH;

  useEffect(() => {
    const el = canvasBoxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 60) setContainerWidthPx(w);
    };
    sync();
    const obs = new ResizeObserver(sync);
    obs.observe(el);
    return () => obs.disconnect();
  }, [viewW, viewH]);

  // Huỷ nét đang vẽ dở bằng phím Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setWallDraft(null);
        setRoomDraft(null);
        setResizeDraft(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Đơn vị mét tương đương 1px hiển thị để nhãn, tay nắm và viền luôn sắc nét ở mọi tỷ lệ nhà
  const mPerPx = viewW / Math.max(240, containerWidthPx);

  const cropX = cropBox && cropBox.w > 0.02 ? cropBox.x : 0;
  const cropY = cropBox && cropBox.h > 0.02 ? cropBox.y : 0;
  const cropW = cropBox && cropBox.w > 0.02 ? cropBox.w : 1;
  const cropH = cropBox && cropBox.h > 0.02 ? cropBox.h : 1;
  const svgImgW = viewW / cropW;
  const svgImgH = viewH / cropH;
  const svgImgX = -cropX * svgImgW;
  const svgImgY = -cropY * svgImgH;

  const activeToolConfig = useMemo(
    () => CAD_TOOLS.find((t) => t.id === activeTool) ?? CAD_TOOLS[0],
    [activeTool],
  );

  const selectedRoom = useMemo(
    () => (selectedRoomId ? level.rooms.find((r) => r.id === selectedRoomId) ?? null : null),
    [level.rooms, selectedRoomId],
  );

  function toMetricCoords(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: round2(clamp(rx * viewW, 0, viewW)),
      y: round2(clamp(ry * viewH, 0, viewH)),
    };
  }

  function handleSelectTool(nextTool: CadEditorTool) {
    setActiveTool(nextTool);
    setWallDraft(null);
    setRoomDraft(null);
    setResizeDraft(null);
    setHoveredRoomId(null);
    setHoveredWallId(null);
    setHoveredOpening(null);
    setHoverSnapPoint(null);
    setOpeningPreview(null);
    setStatusMessage(null);
    if (!showOverlay) {
      setShowOverlay(true);
    }
  }

  function handlePunchDoor(hit: WallProjectionHit) {
    const geom = computeSvgTransform(level.widthM, level.depthM);
    const probeDist = 0.45;
    const sideA =
      hit.orientation === "h"
        ? findRoomAtPoint(hit.mx, clamp(hit.my - probeDist, 0, viewH), level.rooms)
        : findRoomAtPoint(clamp(hit.mx - probeDist, 0, viewW), hit.my, level.rooms);
    const sideB =
      hit.orientation === "h"
        ? findRoomAtPoint(hit.mx, clamp(hit.my + probeDist, 0, viewH), level.rooms)
        : findRoomAtPoint(clamp(hit.mx + probeDist, 0, viewW), hit.my, level.rooms);

    let connects: [string, string];
    let kind: BlueprintDoor["kind"] = hit.wall.isExterior ? "entry" : "swing";
    if (sideA && sideB && sideA.id !== sideB.id) {
      connects = [sideA.id, sideB.id];
      kind = "swing";
    } else if (sideA && !sideB) {
      connects = ["exterior", sideA.id];
      kind = "entry";
    } else if (!sideA && sideB) {
      connects = ["exterior", sideB.id];
      kind = "entry";
    } else {
      const nearest = sideA ?? sideB ?? findNearestRoom(hit.mx, hit.my, level.rooms);
      connects = ["exterior", nearest?.id ?? level.rooms[0]?.id ?? "room_1"];
    }

    const swingSign: 1 | -1 =
      hit.orientation === "h"
        ? hit.my <= viewH * 0.5
          ? 1
          : -1
        : hit.mx <= viewW * 0.5
          ? 1
          : -1;

    const newDoor: BlueprintDoor = {
      id: `door_cad_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 4)}`,
      mx: hit.mx,
      my: hit.my,
      widthM: hit.effectiveWidthM,
      x: round2(geom.originX + hit.mx * geom.pxPerMeter),
      y: round2(geom.originY + hit.my * geom.pxPerMeter),
      width: round2(hit.effectiveWidthM * geom.pxPerMeter),
      orientation: hit.orientation,
      kind,
      hingeSide: "start",
      swingSign,
      connects,
    };

    const nextLevel = rebuildFixturesForLevel({
      ...level,
      doors: [...level.doors, newDoor],
    });
    const msg = `Đã đặt cửa đi rộng ${hit.effectiveWidthM.toFixed(2)}m tại (${hit.mx.toFixed(1)}m, ${hit.my.toFixed(1)}m).`;
    setStatusMessage(msg);
    onUpdateLevel(nextLevel, msg);
  }

  function handlePunchWindow(hit: WallProjectionHit) {
    const geom = computeSvgTransform(level.widthM, level.depthM);
    const probeDist = 0.45;
    const sideA =
      hit.orientation === "h"
        ? findRoomAtPoint(hit.mx, clamp(hit.my - probeDist, 0, viewH), level.rooms)
        : findRoomAtPoint(clamp(hit.mx - probeDist, 0, viewW), hit.my, level.rooms);
    const sideB =
      hit.orientation === "h"
        ? findRoomAtPoint(hit.mx, clamp(hit.my + probeDist, 0, viewH), level.rooms)
        : findRoomAtPoint(clamp(hit.mx + probeDist, 0, viewW), hit.my, level.rooms);
    const targetRoom = sideA ?? sideB ?? findNearestRoom(hit.mx, hit.my, level.rooms) ?? level.rooms[0];

    const wallSide: BlueprintWindow["wallSide"] =
      hit.orientation === "h"
        ? hit.my <= viewH * 0.5
          ? "north"
          : "south"
        : hit.mx <= viewW * 0.5
          ? "west"
          : "east";

    const newWin: BlueprintWindow = {
      id: `win_cad_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 4)}`,
      roomId: targetRoom?.id ?? "room_1",
      mx: hit.mx,
      my: hit.my,
      lengthM: hit.effectiveWidthM,
      widthM: hit.effectiveWidthM,
      x: round2(geom.originX + hit.mx * geom.pxPerMeter),
      y: round2(geom.originY + hit.my * geom.pxPerMeter),
      length: round2(hit.effectiveWidthM * geom.pxPerMeter),
      sillHeightM: 0.9,
      headHeightM: 2.18,
      orientation: hit.orientation,
      wallOrientation: hit.orientation,
      wallSide,
    };

    const nextLevel = rebuildFixturesForLevel({
      ...level,
      windows: [...level.windows, newWin],
    });
    const msg = `Đã đặt cửa sổ kính rộng ${hit.effectiveWidthM.toFixed(2)}m trên tường ${hit.orientation === "h" ? "ngang" : "dọc"}.`;
    setStatusMessage(msg);
    onUpdateLevel(nextLevel, msg);
  }

  function handleEraseWall(wallId: string) {
    const nextWalls = level.customWalls.filter((w) => w.id !== wallId);
    if (nextWalls.length === level.customWalls.length) return;
    const nextLevel = rebuildFixturesForLevel({
      ...level,
      customWalls: nextWalls,
    });
    setHoveredWallId(null);
    const msg = `Đã xoá 1 đoạn tường (còn ${nextWalls.length} đoạn tường trên ${level.label}).`;
    setStatusMessage(msg);
    onUpdateLevel(nextLevel, msg);
  }

  function handleEraseOpening(kind: "door" | "window", id: string) {
    if (kind === "door") {
      const nextDoors = level.doors.filter((d) => d.id !== id);
      if (nextDoors.length === level.doors.length) return;
      const nextLevel = rebuildFixturesForLevel({ ...level, doors: nextDoors });
      setHoveredOpening(null);
      const msg = "Đã xoá 1 cửa đi khỏi mặt bằng.";
      setStatusMessage(msg);
      onUpdateLevel(nextLevel, msg);
      return;
    }
    const nextWindows = level.windows.filter((w) => w.id !== id);
    if (nextWindows.length === level.windows.length) return;
    const nextLevel = rebuildFixturesForLevel({ ...level, windows: nextWindows });
    setHoveredOpening(null);
    const msg = "Đã xoá 1 cửa sổ khỏi mặt bằng.";
    setStatusMessage(msg);
    onUpdateLevel(nextLevel, msg);
  }

  function handleStartResize(
    e: React.PointerEvent<SVGElement>,
    room: BlueprintRoom,
    handle: ResizeHandleId,
  ) {
    e.stopPropagation();
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    setResizeDraft({
      roomId: room.id,
      handle,
      mx: room.mx,
      my: room.my,
      mw: room.mw,
      md: room.md,
      guideX: null,
      guideY: null,
    });
  }

  function handleSvgPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !showOverlay) return;
    const pt = toMetricCoords(e.clientX, e.clientY);

    if (activeTool === "draw-wall") {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const snapped = snapToWallEndpoints(pt.x, pt.y, level.customWalls);
      setWallDraft({
        x1M: snapped.x,
        y1M: snapped.y,
        x2M: snapped.x,
        y2M: snapped.y,
        snappedStart: snapped.snapped,
        snappedEnd: false,
        orthoAxis: "h",
      });
      return;
    }

    if (activeTool === "draw-room") {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const sx = snapAxisToGuides(pt.x, "x", level.customWalls, level.rooms, null);
      const sy = snapAxisToGuides(pt.y, "y", level.customWalls, level.rooms, null);
      setRoomDraft({
        startX: sx.value,
        startY: sy.value,
        endX: sx.value,
        endY: sy.value,
        guideX: sx.guideCoord,
        guideY: sy.guideCoord,
      });
      return;
    }

    if (activeTool === "add-door") {
      e.preventDefault();
      const hit = findNearestWallProjection(pt.x, pt.y, level.customWalls, 0.9);
      if (hit) {
        handlePunchDoor(hit);
      } else {
        setStatusMessage("Hãy bấm gần một đoạn tường (trong 0,55m) để đục cửa đi.");
      }
      return;
    }

    if (activeTool === "add-window") {
      e.preventDefault();
      const hit = findNearestWallProjection(pt.x, pt.y, level.customWalls, 1.5);
      if (hit) {
        handlePunchWindow(hit);
      } else {
        setStatusMessage("Hãy bấm gần một đoạn tường (trong 0,55m) để đục cửa sổ.");
      }
      return;
    }

    if (activeTool === "erase-wall") {
      e.preventDefault();
      // Kiểm tra nếu bấm trúng cửa đi / cửa sổ trước (trong bán kính 0.24m)
      for (const door of level.doors) {
        const dm = resolveDoorMetric(door, level);
        if (Math.hypot(pt.x - dm.mx, pt.y - dm.my) <= 0.24) {
          handleEraseOpening("door", door.id);
          return;
        }
      }
      for (const win of level.windows) {
        const wm = resolveWindowMetric(win, level);
        if (Math.hypot(pt.x - wm.mx, pt.y - wm.my) <= 0.24) {
          handleEraseOpening("window", win.id);
          return;
        }
      }
      const wallHit = findNearestWallProjection(pt.x, pt.y, level.customWalls, 0.5, 0.45);
      if (wallHit) {
        handleEraseWall(wallHit.wall.id);
      }
      return;
    }

    if (activeTool === "select") {
      const hitRoom = findRoomAtPoint(pt.x, pt.y, level.rooms);
      onSelectRoom(hitRoom);
    }
  }

  function handleSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!showOverlay) return;
    const pt = toMetricCoords(e.clientX, e.clientY);

    // 1. Đang kéo tay nắm thay đổi kích thước phòng
    if (resizeDraft) {
      const targetRoom = level.rooms.find((r) => r.id === resizeDraft.roomId);
      if (!targetRoom) return;

      let left = targetRoom.mx;
      let right = targetRoom.mx + targetRoom.mw;
      let top = targetRoom.my;
      let bottom = targetRoom.my + targetRoom.md;
      let guideX: number | null = null;
      let guideY: number | null = null;

      const h = resizeDraft.handle;
      if (h.includes("w")) {
        const snapped = snapAxisToGuides(pt.x, "x", level.customWalls, level.rooms, targetRoom.id);
        left = clamp(snapped.value, 0, right - MIN_ROOM_SIDE_M);
        guideX = snapped.guideCoord;
      }
      if (h.includes("e")) {
        const snapped = snapAxisToGuides(pt.x, "x", level.customWalls, level.rooms, targetRoom.id);
        right = clamp(snapped.value, left + MIN_ROOM_SIDE_M, viewW);
        guideX = snapped.guideCoord;
      }
      if (h.includes("n")) {
        const snapped = snapAxisToGuides(pt.y, "y", level.customWalls, level.rooms, targetRoom.id);
        top = clamp(snapped.value, 0, bottom - MIN_ROOM_SIDE_M);
        guideY = snapped.guideCoord;
      }
      if (h.includes("s")) {
        const snapped = snapAxisToGuides(pt.y, "y", level.customWalls, level.rooms, targetRoom.id);
        bottom = clamp(snapped.value, top + MIN_ROOM_SIDE_M, viewH);
        guideY = snapped.guideCoord;
      }

      setResizeDraft({
        ...resizeDraft,
        mx: round2(left),
        my: round2(top),
        mw: round2(Math.max(MIN_ROOM_SIDE_M, right - left)),
        md: round2(Math.max(MIN_ROOM_SIDE_M, bottom - top)),
        guideX,
        guideY,
      });
      return;
    }

    // 2. Đang kéo vẽ đoạn tường mới (bắt thẳng 90° + hít đầu tường <= 0.35m)
    if (wallDraft) {
      let x2 = pt.x;
      let y2 = pt.y;
      let orthoAxis: "h" | "v" | "free" = "free";

      if (!e.shiftKey) {
        if (Math.abs(pt.x - wallDraft.x1M) >= Math.abs(pt.y - wallDraft.y1M)) {
          y2 = wallDraft.y1M;
          orthoAxis = "h";
        } else {
          x2 = wallDraft.x1M;
          orthoAxis = "v";
        }
      }

      const endSnap = snapToWallEndpoints(x2, y2, level.customWalls);
      if (endSnap.snapped) {
        if (orthoAxis === "h" && Math.abs(endSnap.y - wallDraft.y1M) <= WALL_ENDPOINT_SNAP_RADIUS_M) {
          x2 = endSnap.x;
          y2 = wallDraft.y1M;
        } else if (
          orthoAxis === "v" &&
          Math.abs(endSnap.x - wallDraft.x1M) <= WALL_ENDPOINT_SNAP_RADIUS_M
        ) {
          x2 = wallDraft.x1M;
          y2 = endSnap.y;
        } else if (e.shiftKey) {
          x2 = endSnap.x;
          y2 = endSnap.y;
        }
      } else {
        x2 = roundStep(x2, 0.05);
        y2 = roundStep(y2, 0.05);
      }

      setWallDraft({
        ...wallDraft,
        x2M: round2(clamp(x2, 0, viewW)),
        y2M: round2(clamp(y2, 0, viewH)),
        snappedEnd: endSnap.snapped,
        orthoAxis,
      });
      return;
    }

    // 3. Đang kéo vẽ phòng mới
    if (roomDraft) {
      const sx = snapAxisToGuides(pt.x, "x", level.customWalls, level.rooms, null);
      const sy = snapAxisToGuides(pt.y, "y", level.customWalls, level.rooms, null);
      setRoomDraft({
        ...roomDraft,
        endX: clamp(sx.value, 0, viewW),
        endY: clamp(sy.value, 0, viewH),
        guideX: sx.guideCoord,
        guideY: sy.guideCoord,
      });
      return;
    }

    // 4. Hiệu ứng hover trực quan trước khi bấm
    if (activeTool === "draw-wall") {
      const snapped = snapToWallEndpoints(pt.x, pt.y, level.customWalls);
      setHoverSnapPoint(snapped);
      setOpeningPreview(null);
      setHoveredWallId(null);
      setHoveredOpening(null);
      return;
    }

    if (activeTool === "add-door" || activeTool === "add-window") {
      const targetW = activeTool === "add-door" ? 0.9 : 1.5;
      const hit = findNearestWallProjection(pt.x, pt.y, level.customWalls, targetW);
      setOpeningPreview(hit);
      setHoveredWallId(hit?.wall.id ?? null);
      setHoverSnapPoint(null);
      setHoveredOpening(null);
      return;
    }

    if (activeTool === "erase-wall") {
      setOpeningPreview(null);
      setHoverSnapPoint(null);
      for (const door of level.doors) {
        const dm = resolveDoorMetric(door, level);
        if (Math.hypot(pt.x - dm.mx, pt.y - dm.my) <= 0.24) {
          setHoveredOpening({ kind: "door", id: door.id });
          setHoveredWallId(null);
          return;
        }
      }
      for (const win of level.windows) {
        const wm = resolveWindowMetric(win, level);
        if (Math.hypot(pt.x - wm.mx, pt.y - wm.my) <= 0.24) {
          setHoveredOpening({ kind: "window", id: win.id });
          setHoveredWallId(null);
          return;
        }
      }
      setHoveredOpening(null);
      const wallHit = findNearestWallProjection(pt.x, pt.y, level.customWalls, 0.5, 0.45);
      setHoveredWallId(wallHit?.wall.id ?? null);
      return;
    }

    setHoverSnapPoint(null);
    setOpeningPreview(null);
    setHoveredWallId(null);
    setHoveredOpening(null);
  }

  function handleSvgPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // 1. Chốt thay đổi kích thước phòng (polygon + mx/my/mw/md + x/y/w/h + areaM2 + rebuildFixturesForLevel)
    if (resizeDraft) {
      const draft = resizeDraft;
      setResizeDraft(null);
      const original = level.rooms.find((r) => r.id === draft.roomId);
      if (!original) return;
      const changed =
        Math.abs(original.mx - draft.mx) > 0.01 ||
        Math.abs(original.my - draft.my) > 0.01 ||
        Math.abs(original.mw - draft.mw) > 0.01 ||
        Math.abs(original.md - draft.md) > 0.01;
      if (!changed) return;

      const geom = computeSvgTransform(level.widthM, level.depthM);
      const nextPoly = remapRoomPolygon(
        original,
        draft.mx,
        draft.my,
        draft.mw,
        draft.md,
        viewW,
        viewH,
      );
      const nextArea = safePolygonAreaM2(nextPoly);

      const nextRooms = level.rooms.map((r) => {
        if (r.id !== draft.roomId) return r;
        return {
          ...r,
          mx: draft.mx,
          my: draft.my,
          mw: draft.mw,
          md: draft.md,
          polygon: nextPoly,
          areaM2: nextArea,
          widthM: Math.max(0.6, round1(Math.min(draft.mw, draft.md))),
          lengthM: Math.max(0.6, round1(Math.max(draft.mw, draft.md))),
          x: round2(geom.originX + draft.mx * geom.pxPerMeter),
          y: round2(geom.originY + draft.my * geom.pxPerMeter),
          w: Math.max(8, round2(draft.mw * geom.pxPerMeter)),
          h: Math.max(8, round2(draft.md * geom.pxPerMeter)),
        };
      });

      const nextLevel = rebuildFixturesForLevel({
        ...level,
        rooms: nextRooms,
      });
      const msg = `Đã căn chỉnh "${original.name}" thành ${round1(draft.mw)}m × ${round1(draft.md)}m (${nextArea} m²).`;
      setStatusMessage(msg);
      onUpdateLevel(nextLevel, msg);
      return;
    }

    // 2. Chốt vẽ đoạn tường mới
    if (wallDraft) {
      const draft = wallDraft;
      setWallDraft(null);
      const len = Math.hypot(draft.x2M - draft.x1M, draft.y2M - draft.y1M);
      if (len < MIN_WALL_LENGTH_M) {
        setStatusMessage("Đoạn tường quá ngắn (< 0,25m). Hãy nhấn giữ & kéo dài hơn để vẽ tường.");
        return;
      }

      const nearPerimeter =
        (draft.x1M <= 0.35 && draft.x2M <= 0.35) ||
        (draft.x1M >= viewW - 0.35 && draft.x2M >= viewW - 0.35) ||
        (draft.y1M <= 0.35 && draft.y2M <= 0.35) ||
        (draft.y1M >= viewH - 0.35 && draft.y2M >= viewH - 0.35);

      const newWall: BlueprintWallSegment = {
        id: `wall_cad_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 4)}`,
        x1M: draft.x1M,
        y1M: draft.y1M,
        x2M: draft.x2M,
        y2M: draft.y2M,
        thicknessM: nearPerimeter ? 0.2 : 0.12,
        isExterior: nearPerimeter,
      };

      const nextLevel = rebuildFixturesForLevel({
        ...level,
        customWalls: [...level.customWalls, newWall],
      });
      const msg = `Đã vẽ thêm 1 đoạn ${nearPerimeter ? "tường bao" : "vách ngăn"} dài ${round1(len)}m.`;
      setStatusMessage(msg);
      onUpdateLevel(nextLevel, msg);
      return;
    }

    // 3. Chốt vẽ khung phòng mới
    if (roomDraft) {
      const draft = roomDraft;
      setRoomDraft(null);
      const mx = round2(Math.min(draft.startX, draft.endX));
      const my = round2(Math.min(draft.startY, draft.endY));
      const mw = round2(Math.abs(draft.endX - draft.startX));
      const md = round2(Math.abs(draft.endY - draft.startY));
      if (mw < MIN_ROOM_SIDE_M || md < MIN_ROOM_SIDE_M) {
        setStatusMessage("Khung phòng cần tối thiểu 0,6m × 0,6m. Hãy kéo rộng hơn để tạo phòng.");
        return;
      }

      const areaM2 = Math.max(0.5, round1(mw * md));
      const aspectRatio = Math.max(mw, md) / Math.max(0.1, Math.min(mw, md));
      const hasLiving = level.rooms.some((r) => r.zone === "living");
      let zone: BlueprintZone = "bedroom";
      if (areaM2 <= 5.5) zone = "wet";
      else if (aspectRatio >= 2.5 && areaM2 <= 12) zone = "circulation";
      else if (!hasLiving) zone = "living";

      const zStyle = ZONE_VISUALS[zone];
      const nextNum = level.rooms.length + 1;
      const roomName =
        zone === "wet"
          ? `WC ${level.rooms.filter((r) => r.zone === "wet").length + 1}`
          : zone === "circulation"
            ? "Cầu thang / Hành lang"
            : zone === "living"
              ? "Phòng khách"
              : `Phòng mới ${nextNum}`;

      const geom = computeSvgTransform(level.widthM, level.depthM);
      const newRoom: BlueprintRoom = {
        id: `room_f${level.level}_cad_${Date.now().toString(36).slice(-5)}`,
        name: roomName,
        shortLabel: deriveShortLabel(roomName, zStyle.shortLabel),
        zone,
        floorMaterial: zStyle.floorMaterial,
        isWetZone: zStyle.isWetZone,
        isExterior: zStyle.isExterior,
        note: zStyle.note,
        mx,
        my,
        mw,
        md,
        polygon: rectToPolygon(mx, my, mw, md),
        areaM2,
        widthM: Math.max(0.6, round1(Math.min(mw, md))),
        lengthM: Math.max(0.6, round1(Math.max(mw, md))),
        x: round2(geom.originX + mx * geom.pxPerMeter),
        y: round2(geom.originY + my * geom.pxPerMeter),
        w: Math.max(8, round2(mw * geom.pxPerMeter)),
        h: Math.max(8, round2(md * geom.pxPerMeter)),
      };

      const nextLevel = rebuildFixturesForLevel({
        ...level,
        rooms: [...level.rooms, newRoom],
      });
      const rebuiltCreated = nextLevel.rooms.find((r) => r.id === newRoom.id) ?? newRoom;
      const msg = `Đã tạo phòng "${roomName}" (${round1(mw)}m × ${round1(md)}m · ${areaM2} m²).`;
      setStatusMessage(msg);
      onUpdateLevel(nextLevel, msg);
      onSelectRoom(rebuiltCreated);
    }
  }

  function handleSvgPointerLeave() {
    if (!wallDraft && !roomDraft && !resizeDraft) {
      setHoveredRoomId(null);
      setHoverSnapPoint(null);
      setOpeningPreview(null);
      setHoveredWallId(null);
      setHoveredOpening(null);
    }
  }

  const svgCursorClass =
    activeTool === "draw-wall" || activeTool === "draw-room"
      ? "cursor-crosshair"
      : activeTool === "erase-wall" || activeTool === "add-door" || activeTool === "add-window"
        ? "cursor-pointer"
        : "cursor-default";

  // Dữ liệu hiển thị của phòng đang chọn (ưu tiên bản nháp đang kéo tay nắm)
  const activeResizeTarget =
    selectedRoom && resizeDraft && resizeDraft.roomId === selectedRoom.id
      ? {
          mx: resizeDraft.mx,
          my: resizeDraft.my,
          mw: resizeDraft.mw,
          md: resizeDraft.md,
        }
      : selectedRoom
        ? {
            mx: selectedRoom.mx,
            my: selectedRoom.my,
            mw: selectedRoom.mw,
            md: selectedRoom.md,
          }
        : null;

  const badgeFontSize = mPerPx * 10;
  const compactFontSize = mPerPx * 9;
  const microFontSize = mPerPx * 8.2;
  const subFontSize = mPerPx * 8.2;
  const handleHit = mPerPx * 18;
  const edgeBarLen = mPerPx * 22;
  const edgeBarThick = mPerPx * 7;
  const cornerSize = mPerPx * 9;
  const maxDoorSwingRadiusM = mPerPx * 46;

  // Chuẩn bị danh sách phòng hiển thị (áp dụng bản nháp kéo kích thước nếu đang resize)
  const displayRooms = useMemo(() => {
    return level.rooms.map((room) => {
      const isResizingThis = resizeDraft?.roomId === room.id;
      const dispMx = isResizingThis ? resizeDraft.mx : room.mx;
      const dispMy = isResizingThis ? resizeDraft.my : room.my;
      const dispMw = isResizingThis ? resizeDraft.mw : room.mw;
      const dispMd = isResizingThis ? resizeDraft.md : room.md;
      const dispPoly = isResizingThis
        ? remapRoomPolygon(room, dispMx, dispMy, dispMw, dispMd, viewW, viewH)
        : room.polygon && room.polygon.length >= 3
          ? room.polygon
          : null;
      const dispRoom: BlueprintRoom = {
        ...room,
        mx: dispMx,
        my: dispMy,
        mw: dispMw,
        md: dispMd,
        polygon: dispPoly ?? undefined,
        areaM2: isResizingThis
          ? dispPoly
            ? safePolygonAreaM2(dispPoly)
            : round1(dispMw * dispMd)
          : room.areaM2,
      };
      return { room, dispRoom, dispPoly };
    });
  }, [level.rooms, resizeDraft, viewW, viewH]);

  // Bố trí nhãn phòng chống đè hoàn toàn (deterministic greedy collision-aware: full -> compact -> micro -> pin)
  const placedRoomLabels = useMemo(
    () =>
      computeCadRoomLabelLayout(
        displayRooms.map((item) => item.dispRoom),
        selectedRoomId,
        hoveredRoomId,
        viewW,
        viewH,
        mPerPx,
      ),
    [displayRooms, selectedRoomId, hoveredRoomId, viewW, viewH, mPerPx],
  );

  // Tooltip nổi sắc nét khi di chuột hoặc chọn phòng nhỏ bị thu gọn thành micro/pin
  const activeFloatingTooltip = useMemo(() => {
    const focusId = hoveredRoomId ?? selectedRoomId;
    if (!focusId) return null;
    const placed = placedRoomLabels.find((item) => item.room.id === focusId);
    if (!placed || placed.tier === "full") return null;
    return placed;
  }, [hoveredRoomId, selectedRoomId, placedRoomLabels]);

  return (
    <div
      data-cad-editor="true"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
          if (canUndo) {
            e.preventDefault();
            setWallDraft(null);
            setRoomDraft(null);
            setResizeDraft(null);
            setStatusMessage("Đã hoàn tác thao tác CAD gần nhất.");
            onUndo();
          }
        }
      }}
      className="overflow-hidden rounded-xl border border-border bg-[#FAF7F0] dark:bg-[#141923]"
    >
      {/* Thanh tiêu đề Mini-CAD + Hoàn tác + Bật/tắt lớp phủ & Độ rõ */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface-2/85 px-3 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-foreground">
            {level.label} · {round1(level.widthM)}m × {round1(level.depthM)}m ·{" "}
            {round1(level.areaM2)} m²
          </p>
          <p className="text-[10px] font-medium text-muted">
            {level.customWalls.length} đoạn tường · {level.doors.length} cửa đi ·{" "}
            {level.windows.length} cửa sổ · Chỉnh trực tiếp đồng bộ 2D &amp; 3D
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => {
              setWallDraft(null);
              setRoomDraft(null);
              setResizeDraft(null);
              setStatusMessage("Đã hoàn tác thao tác CAD gần nhất.");
              onUndo();
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
              canUndo
                ? "border-brand/45 bg-surface text-foreground hover:border-brand hover:text-brand-strong"
                : "cursor-not-allowed border-border bg-surface/60 text-muted opacity-55",
            )}
          >
            <Undo2 className="size-3 shrink-0" aria-hidden />
            <span>Hoàn tác</span>
            {undoCount > 0 && (
              <span className="rounded-full bg-[#FFF8E7] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#1E1910]">
                {undoCount}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={showOverlay}
            onClick={() => setShowOverlay((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
              showOverlay
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-border bg-surface text-foreground hover:border-brand/60 hover:text-brand-strong",
            )}
          >
            {showOverlay ? (
              <Eye className="size-3 shrink-0" aria-hidden />
            ) : (
              <EyeOff className="size-3 shrink-0" aria-hidden />
            )}
            <span>Hiện tường &amp; phòng</span>
          </button>
        </div>
      </div>

      {/* Thanh công cụ Mini-CAD 6 chế độ + Thanh trượt độ mờ lớp phủ */}
      <div className="border-b border-border/75 bg-surface px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Công cụ Mini-CAD chỉnh sửa bản vẽ 2D"
            className="flex flex-wrap items-center gap-1.5"
          >
            {CAD_TOOLS.map((tool) => {
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  data-cad-tool={tool.id}
                  aria-pressed={isActive}
                  aria-label={tool.label}
                  onClick={() => handleSelectTool(tool.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                    isActive
                      ? tool.danger
                        ? "border-danger bg-danger text-white shadow-xs"
                        : "border-brand bg-brand text-white shadow-xs"
                      : "border-border bg-surface-2/75 text-foreground hover:border-brand/60 hover:bg-surface hover:text-brand-strong",
                  )}
                >
                  <ToolIcon tool={tool.id} />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          {showOverlay && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2/70 px-2.5 py-1">
              <label
                htmlFor={opacitySliderId}
                className="text-[11px] font-semibold text-foreground whitespace-nowrap"
              >
                Độ rõ CAD
              </label>
              {hydrated ? (
                <input
                  id={opacitySliderId}
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="h-1.5 w-20 cursor-pointer accent-brand"
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              ) : (
                <span className="inline-block h-1.5 w-20 rounded-full bg-border" aria-hidden="true" />
              )}
              <span className="w-8 text-right font-mono text-[10px] font-bold text-foreground">
                {overlayOpacity}%
              </span>
            </div>
          )}
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-[11px] leading-snug text-muted"
        >
          <span className="font-bold text-foreground">{activeToolConfig.label}:</span>{" "}
          {statusMessage || activeToolConfig.hint}
        </p>
      </div>

      {/* Khung vẽ SVG tương tác trực tiếp trên ảnh bản vẽ đã cắt cropBox */}
      <div className="flex items-center justify-center p-2.5 sm:p-3.5">
        <div
          ref={canvasBoxRef}
          className="relative overflow-hidden rounded-lg border border-border/90 bg-white shadow-xs"
          style={{
            aspectRatio: `${viewW} / ${viewH}`,
            width: `min(100%, calc(400px * ${aspect.toFixed(4)}))`,
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${viewW} ${viewH}`}
            preserveAspectRatio="none"
            aria-label={`Khung vẽ Mini-CAD 2D tương tác cho ${level.label}`}
            className={cn("block h-full w-full select-none touch-none", svgCursorClass)}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            onPointerLeave={handleSvgPointerLeave}
          >
            {/* 1. Ảnh bản vẽ gốc cắt khớp cropBox */}
            {floorImageUrl && (
              <image
                href={floorImageUrl}
                x={svgImgX}
                y={svgImgY}
                width={svgImgW}
                height={svgImgH}
                preserveAspectRatio="none"
                opacity={showOverlay ? Math.max(0.76, 1 - (overlayOpacity / 100) * 0.16) : 1}
              />
            )}

            {/* 2. Toàn bộ lớp phủ CAD tương tác */}
            {showOverlay && (
              <g opacity={overlayOpacity / 100}>
                {/* 2a. Lưới hỗ trợ căn chỉnh 1m khi đang vẽ hoặc kéo mép */}
                {(activeTool === "draw-wall" ||
                  activeTool === "draw-room" ||
                  Boolean(resizeDraft)) && (
                  <g pointerEvents="none" opacity={0.28}>
                    {Array.from({ length: Math.max(0, Math.floor(viewW)) }, (_, idx) => idx + 1).map(
                      (gx) => (
                        <line
                          key={`grid-x-${gx}`}
                          x1={gx}
                          y1={0}
                          x2={gx}
                          y2={viewH}
                          stroke="#94A3B8"
                          strokeWidth={mPerPx * 0.8}
                          strokeDasharray={`${mPerPx * 3} ${mPerPx * 4}`}
                        />
                      ),
                    )}
                    {Array.from({ length: Math.max(0, Math.floor(viewH)) }, (_, idx) => idx + 1).map(
                      (gy) => (
                        <line
                          key={`grid-y-${gy}`}
                          x1={0}
                          y1={gy}
                          x2={viewW}
                          y2={gy}
                          stroke="#94A3B8"
                          strokeWidth={mPerPx * 0.8}
                          strokeDasharray={`${mPerPx * 3} ${mPerPx * 4}`}
                        />
                      ),
                    )}
                  </g>
                )}

                {/* 2b. Đa giác các phòng (nền màu nhẹ giữ rõ chữ bản vẽ gốc phía dưới) */}
                <g>
                  {displayRooms.map(({ room, dispRoom, dispPoly }) => {
                    const isSelected = room.id === selectedRoomId;
                    const isHovered = room.id === hoveredRoomId && activeTool === "select";
                    const zStyle = ZONE_VISUALS[room.zone] ?? ZONE_VISUALS.living;
                    const fillVal = isSelected
                      ? "rgba(180, 83, 9, 0.24)"
                      : isHovered
                        ? "rgba(217, 119, 6, 0.21)"
                        : zStyle.fill;
                    const strokeVal = isSelected ? "#92400E" : zStyle.stroke;
                    const strokeW = isSelected
                      ? mPerPx * 2.1
                      : isHovered
                        ? mPerPx * 1.6
                        : mPerPx * 1.05;
                    const strokeOp = isSelected ? 0.96 : isHovered ? 0.85 : 0.65;

                    return (
                      <g
                        key={room.id}
                        data-cad-room-id={room.id}
                        onPointerEnter={() => {
                          if (activeTool === "select") setHoveredRoomId(room.id);
                        }}
                        onPointerLeave={() => {
                          setHoveredRoomId((prev) => (prev === room.id ? null : prev));
                        }}
                      >
                        {dispPoly ? (
                          <polygon
                            points={dispPoly.map((p) => `${p.x},${p.y}`).join(" ")}
                            fill={fillVal}
                            stroke={strokeVal}
                            strokeOpacity={strokeOp}
                            strokeWidth={strokeW}
                            strokeLinejoin="round"
                            className={activeTool === "select" ? "cursor-pointer" : undefined}
                          />
                        ) : (
                          <rect
                            x={dispRoom.mx}
                            y={dispRoom.my}
                            width={dispRoom.mw}
                            height={dispRoom.md}
                            fill={fillVal}
                            stroke={strokeVal}
                            strokeOpacity={strokeOp}
                            strokeWidth={strokeW}
                            className={activeTool === "select" ? "cursor-pointer" : undefined}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* 2c. Các đoạn tường kết cấu (poché kiến trúc bán trong suốt + viền tối sắc nét để đối chiếu 1:1 ảnh gốc) */}
                <g>
                  {level.customWalls.map((wall) => {
                    const isHovered = hoveredWallId === wall.id;
                    const rawThick = Math.max(
                      wall.isExterior ? 0.16 : 0.09,
                      Math.min(wall.isExterior ? 0.24 : 0.15, wall.thicknessM || (wall.isExterior ? 0.18 : 0.1)),
                    );
                    const halfThickM = clamp(
                      rawThick * 0.48,
                      mPerPx * (wall.isExterior ? 1.55 : 1.0),
                      mPerPx * (wall.isExterior ? 4.2 : 2.8),
                    );
                    const quadPts = buildWallQuadPoints(
                      wall.x1M,
                      wall.y1M,
                      wall.x2M,
                      wall.y2M,
                      halfThickM,
                    );
                    if (!quadPts) return null;

                    const isEraseHover = isHovered && activeTool === "erase-wall";
                    const isOpeningHover =
                      isHovered && (activeTool === "add-door" || activeTool === "add-window");

                    const outlineStroke = isEraseHover
                      ? "#DC2626"
                      : isOpeningHover
                        ? activeTool === "add-door"
                          ? "#0891B2"
                          : "#0284C7"
                        : wall.isExterior
                          ? "#292524"
                          : "#57534E";

                    const pocheFill = isEraseHover
                      ? "rgba(239, 68, 68, 0.42)"
                      : isOpeningHover
                        ? "rgba(14, 165, 233, 0.34)"
                        : wall.isExterior
                          ? "rgba(217, 119, 6, 0.40)"
                          : "rgba(234, 88, 12, 0.26)";

                    return (
                      <g key={wall.id} data-cad-wall-id={wall.id}>
                        {(isEraseHover || isOpeningHover) && (
                          <line
                            x1={wall.x1M}
                            y1={wall.y1M}
                            x2={wall.x2M}
                            y2={wall.y2M}
                            stroke={outlineStroke}
                            strokeWidth={halfThickM * 2 + mPerPx * 6.5}
                            strokeLinecap="square"
                            strokeOpacity={0.28}
                          />
                        )}
                        <polygon
                          points={quadPts}
                          fill={pocheFill}
                          stroke={outlineStroke}
                          strokeOpacity={isEraseHover || isOpeningHover ? 0.96 : wall.isExterior ? 0.88 : 0.74}
                          strokeWidth={mPerPx * (wall.isExterior ? 1.15 : 0.95)}
                          strokeLinejoin="miter"
                        />
                      </g>
                    );
                  })}
                </g>

                {/* 2d. Cửa đi (cánh + cung mở màu Cyan gọn nét, kẹp bán kính <= min(doorWidthPx, 46px)) */}
                <g>
                  {level.doors.map((door) => {
                    const dm = resolveDoorMetric(door, level);
                    const g = renderDoorSwingGeometry(
                      dm.mx,
                      dm.my,
                      dm.widthM,
                      door.orientation,
                      door.hingeSide,
                      door.swingSign,
                      maxDoorSwingRadiusM,
                    );
                    const isEraseHover =
                      activeTool === "erase-wall" &&
                      hoveredOpening?.kind === "door" &&
                      hoveredOpening.id === door.id;
                    const strokeMain = isEraseHover ? "#DC2626" : "#0E7490";
                    const strokeArc = isEraseHover ? "#EF4444" : "#0891B2";

                    if (door.kind === "open") {
                      return (
                        <g key={door.id} data-cad-door-id={door.id} pointerEvents="none">
                          <line
                            x1={g.gapX1}
                            y1={g.gapY1}
                            x2={g.gapX2}
                            y2={g.gapY2}
                            stroke="#FFFFFF"
                            strokeWidth={Math.max(0.18, mPerPx * 3.4)}
                            strokeLinecap="butt"
                          />
                          <line
                            x1={g.gapX1}
                            y1={g.gapY1}
                            x2={g.gapX2}
                            y2={g.gapY2}
                            stroke={strokeArc}
                            strokeOpacity={0.72}
                            strokeWidth={mPerPx * 1.2}
                            strokeDasharray={`${mPerPx * 3} ${mPerPx * 2.5}`}
                          />
                        </g>
                      );
                    }

                    if (door.kind === "sliding") {
                      return (
                        <g key={door.id} data-cad-door-id={door.id} pointerEvents="none">
                          <line
                            x1={g.gapX1}
                            y1={g.gapY1}
                            x2={g.gapX2}
                            y2={g.gapY2}
                            stroke="#FFFFFF"
                            strokeWidth={Math.max(0.18, mPerPx * 3.8)}
                            strokeLinecap="butt"
                          />
                          <line
                            x1={g.gapX1}
                            y1={g.gapY1}
                            x2={g.gapX2}
                            y2={g.gapY2}
                            stroke={strokeMain}
                            strokeWidth={mPerPx * 2.2}
                            strokeLinecap="butt"
                          />
                        </g>
                      );
                    }

                    return (
                      <g key={door.id} data-cad-door-id={door.id} pointerEvents="none">
                        {/* Khoảng mở trên tường */}
                        <line
                          x1={g.gapX1}
                          y1={g.gapY1}
                          x2={g.gapX2}
                          y2={g.gapY2}
                          stroke="#FFFFFF"
                          strokeOpacity={0.92}
                          strokeWidth={Math.max(0.18, mPerPx * 3.4)}
                          strokeLinecap="butt"
                        />
                        {/* Cung mở 90° tinh gọn */}
                        <path
                          d={g.arcPath}
                          fill="rgba(8, 145, 178, 0.08)"
                          stroke={strokeArc}
                          strokeOpacity={0.78}
                          strokeWidth={mPerPx * 1.15}
                          strokeDasharray={`${mPerPx * 2.6} ${mPerPx * 2.2}`}
                        />
                        {/* Cánh cửa */}
                        <line
                          x1={g.hingeX}
                          y1={g.hingeY}
                          x2={g.leafX}
                          y2={g.leafY}
                          stroke={strokeMain}
                          strokeWidth={mPerPx * 1.85}
                          strokeLinecap="round"
                        />
                        <circle
                          cx={g.hingeX}
                          cy={g.hingeY}
                          r={mPerPx * 1.85}
                          fill={strokeMain}
                        />
                        {isEraseHover && (
                          <circle
                            cx={dm.mx}
                            cy={dm.my}
                            r={mPerPx * 9}
                            fill="rgba(220, 38, 38, 0.22)"
                            stroke="#DC2626"
                            strokeWidth={mPerPx * 1.6}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* 2e. Cửa sổ kính (thanh kính đôi màu Xanh dương) */}
                <g>
                  {level.windows.map((win) => {
                    const wm = resolveWindowMetric(win, level);
                    const half = wm.widthM / 2;
                    const x1 = wm.orientation === "h" ? wm.mx - half : wm.mx;
                    const y1 = wm.orientation === "h" ? wm.my : wm.my - half;
                    const x2 = wm.orientation === "h" ? wm.mx + half : wm.mx;
                    const y2 = wm.orientation === "h" ? wm.my : wm.my + half;
                    const isEraseHover =
                      activeTool === "erase-wall" &&
                      hoveredOpening?.kind === "window" &&
                      hoveredOpening.id === win.id;
                    const frameColor = isEraseHover ? "#DC2626" : "#0284C7";
                    const glassColor = isEraseHover ? "#FEE2E2" : "#E0F2FE";

                    return (
                      <g key={win.id} data-cad-window-id={win.id} pointerEvents="none">
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={frameColor}
                          strokeWidth={Math.max(0.22, mPerPx * 5.2)}
                          strokeLinecap="butt"
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={glassColor}
                          strokeWidth={Math.max(0.11, mPerPx * 2.6)}
                          strokeLinecap="butt"
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={frameColor}
                          strokeWidth={mPerPx * 0.9}
                          strokeLinecap="butt"
                        />
                        {isEraseHover && (
                          <circle
                            cx={wm.mx}
                            cy={wm.my}
                            r={mPerPx * 10}
                            fill="rgba(220, 38, 38, 0.22)"
                            stroke="#DC2626"
                            strokeWidth={mPerPx * 1.8}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* 2e-bis. Nhãn phòng chống chồng đè (greedy collision-aware: full -> compact -> micro -> pin + tooltip khi hover/chọn) */}
                <g>
                  {placedRoomLabels.map((lbl) => {
                    const sourceRoom =
                      level.rooms.find((r) => r.id === lbl.room.id) ?? lbl.room;
                    if (lbl.tier === "pin") {
                      return (
                        <g
                          key={`cad-label-${lbl.room.id}`}
                          data-cad-label-tier="pin"
                          className={activeTool === "select" ? "cursor-pointer" : undefined}
                          pointerEvents={activeTool === "select" ? "auto" : "none"}
                          onPointerEnter={() => {
                            if (activeTool === "select") setHoveredRoomId(lbl.room.id);
                          }}
                          onPointerLeave={() => {
                            setHoveredRoomId((prev) => (prev === lbl.room.id ? null : prev));
                          }}
                          onPointerDown={(e) => {
                            if (activeTool !== "select") return;
                            e.stopPropagation();
                            onSelectRoom(sourceRoom);
                          }}
                        >
                          <circle
                            cx={lbl.x}
                            cy={lbl.y}
                            r={mPerPx * 8.5}
                            fill="transparent"
                          />
                          <circle
                            cx={lbl.x}
                            cy={lbl.y}
                            r={mPerPx * (lbl.isSelected || lbl.isHovered ? 5.2 : 4.2)}
                            fill={lbl.isSelected ? "#D97706" : "#10151F"}
                            fillOpacity={0.94}
                            stroke="#FFFFFF"
                            strokeWidth={mPerPx * 1.4}
                          />
                          <circle
                            cx={lbl.x}
                            cy={lbl.y}
                            r={mPerPx * 1.6}
                            fill={lbl.isSelected ? "#FFF8E7" : "#FDE68A"}
                          />
                        </g>
                      );
                    }

                    const isFull = lbl.tier === "full";
                    const isMicro = lbl.tier === "micro";
                    return (
                      <g
                        key={`cad-label-${lbl.room.id}`}
                        data-cad-label-tier={lbl.tier}
                        pointerEvents="none"
                      >
                        <rect
                          x={lbl.x - lbl.w / 2}
                          y={lbl.y - lbl.h / 2}
                          width={lbl.w}
                          height={lbl.h}
                          rx={mPerPx * (isMicro ? 3.5 : 4.5)}
                          fill={lbl.isSelected ? "#1E1910" : "#10151F"}
                          fillOpacity={lbl.isSelected || lbl.isHovered ? 0.96 : 0.88}
                          stroke={
                            lbl.isSelected
                              ? "#F59E0B"
                              : lbl.isHovered
                                ? "#FDE68A"
                                : "rgba(255,255,255,0.28)"
                          }
                          strokeWidth={mPerPx * (lbl.isSelected ? 1.4 : 0.75)}
                        />
                        <text
                          x={lbl.x}
                          y={isFull ? lbl.y - mPerPx * 3.6 : lbl.y + mPerPx * 0.6}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#FFFFFF"
                          fontSize={
                            isFull ? badgeFontSize : isMicro ? microFontSize : compactFontSize
                          }
                          fontWeight={700}
                          fontFamily="system-ui, -apple-system, sans-serif"
                        >
                          {lbl.titleText}
                        </text>
                        {isFull && (
                          <text
                            x={lbl.x}
                            y={lbl.y + mPerPx * 6.8}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#FDE68A"
                            fontSize={subFontSize}
                            fontWeight={600}
                            fontFamily="system-ui, -apple-system, sans-serif"
                          >
                            {lbl.areaText}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Tooltip đầy đủ nổi trên cùng khi hover / chọn phòng nhỏ (pin / micro / compact) */}
                  {activeFloatingTooltip && (() => {
                    const tipTitle = truncatePillText(activeFloatingTooltip.fullLabelText, 22);
                    const tipSub = activeFloatingTooltip.areaText;
                    const tipW =
                      clamp(Math.max(tipTitle.length * 6.3, tipSub.length * 5.6) + 18, 62, 165) *
                      mPerPx;
                    const tipH = 26 * mPerPx;
                    const preferAboveY =
                      activeFloatingTooltip.y - activeFloatingTooltip.h / 2 - tipH / 2 - mPerPx * 6;
                    const tipY =
                      preferAboveY - tipH / 2 >= mPerPx * 4
                        ? preferAboveY
                        : clamp(
                            activeFloatingTooltip.y +
                              activeFloatingTooltip.h / 2 +
                              tipH / 2 +
                              mPerPx * 6,
                            tipH / 2 + mPerPx * 4,
                            viewH - tipH / 2 - mPerPx * 4,
                          );
                    const tipX = clamp(
                      activeFloatingTooltip.x,
                      tipW / 2 + mPerPx * 4,
                      Math.max(tipW / 2 + mPerPx * 4, viewW - tipW / 2 - mPerPx * 4),
                    );
                    return (
                      <g pointerEvents="none" data-cad-floating-tooltip="true">
                        <rect
                          x={tipX - tipW / 2}
                          y={tipY - tipH / 2}
                          width={tipW}
                          height={tipH}
                          rx={mPerPx * 5}
                          fill="#0F172A"
                          fillOpacity={0.97}
                          stroke="#F59E0B"
                          strokeWidth={mPerPx * 1.4}
                        />
                        <text
                          x={tipX}
                          y={tipY - mPerPx * 3.6}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#FFFFFF"
                          fontSize={badgeFontSize}
                          fontWeight={700}
                          fontFamily="system-ui, -apple-system, sans-serif"
                        >
                          {tipTitle}
                        </text>
                        <text
                          x={tipX}
                          y={tipY + mPerPx * 6.8}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#FDE68A"
                          fontSize={subFontSize}
                          fontWeight={600}
                          fontFamily="system-ui, -apple-system, sans-serif"
                        >
                          {tipSub}
                        </text>
                      </g>
                    );
                  })()}
                </g>

                {/* 2f. Đường gióng hít từ tính khi kéo cạnh phòng hoặc vẽ phòng */}
                {(resizeDraft?.guideX ?? roomDraft?.guideX) !== null && (
                  <line
                    x1={(resizeDraft?.guideX ?? roomDraft?.guideX) ?? 0}
                    y1={0}
                    x2={(resizeDraft?.guideX ?? roomDraft?.guideX) ?? 0}
                    y2={viewH}
                    stroke="#06B6D4"
                    strokeWidth={mPerPx * 1.3}
                    strokeDasharray={`${mPerPx * 4} ${mPerPx * 3}`}
                    pointerEvents="none"
                  />
                )}
                {(resizeDraft?.guideY ?? roomDraft?.guideY) !== null && (
                  <line
                    x1={0}
                    y1={(resizeDraft?.guideY ?? roomDraft?.guideY) ?? 0}
                    x2={viewW}
                    y2={(resizeDraft?.guideY ?? roomDraft?.guideY) ?? 0}
                    stroke="#06B6D4"
                    strokeWidth={mPerPx * 1.3}
                    strokeDasharray={`${mPerPx * 4} ${mPerPx * 3}`}
                    pointerEvents="none"
                  />
                )}

                {/* 2g. Tay nắm kéo 4 cạnh (N/S/E/W) & 4 góc của phòng đang chọn */}
                {activeTool === "select" && selectedRoom && activeResizeTarget && (
                  <g data-cad-resize-handles={selectedRoom.id}>
                    {(() => {
                      const { mx, my, mw, md } = activeResizeTarget;
                      const cx = mx + mw / 2;
                      const cy = my + md / 2;
                      const edgeHandles: Array<{
                        id: ResizeHandleId;
                        x: number;
                        y: number;
                        horiz: boolean;
                        cursor: string;
                      }> = [
                        { id: "n", x: cx, y: my, horiz: true, cursor: "cursor-ns-resize" },
                        { id: "s", x: cx, y: my + md, horiz: true, cursor: "cursor-ns-resize" },
                        { id: "w", x: mx, y: cy, horiz: false, cursor: "cursor-ew-resize" },
                        { id: "e", x: mx + mw, y: cy, horiz: false, cursor: "cursor-ew-resize" },
                      ];
                      const cornerHandles: Array<{
                        id: ResizeHandleId;
                        x: number;
                        y: number;
                        cursor: string;
                      }> = [
                        { id: "nw", x: mx, y: my, cursor: "cursor-nwse-resize" },
                        { id: "ne", x: mx + mw, y: my, cursor: "cursor-nesw-resize" },
                        { id: "sw", x: mx, y: my + md, cursor: "cursor-nesw-resize" },
                        { id: "se", x: mx + mw, y: my + md, cursor: "cursor-nwse-resize" },
                      ];

                      return (
                        <>
                          {edgeHandles.map((h) => {
                            const bw = h.horiz
                              ? Math.min(edgeBarLen, mw * 0.55)
                              : edgeBarThick;
                            const bh = h.horiz
                              ? edgeBarThick
                              : Math.min(edgeBarLen, md * 0.55);
                            return (
                              <g
                                key={h.id}
                                data-cad-handle={h.id}
                                className={h.cursor}
                                onPointerDown={(e) => handleStartResize(e, selectedRoom, h.id)}
                              >
                                <rect
                                  x={h.x - Math.max(bw, handleHit) / 2}
                                  y={h.y - Math.max(bh, handleHit) / 2}
                                  width={Math.max(bw, handleHit)}
                                  height={Math.max(bh, handleHit)}
                                  fill="transparent"
                                />
                                <rect
                                  x={h.x - bw / 2}
                                  y={h.y - bh / 2}
                                  width={bw}
                                  height={bh}
                                  rx={mPerPx * 3}
                                  fill="#FFF8E7"
                                  stroke="#855818"
                                  strokeWidth={mPerPx * 2}
                                />
                              </g>
                            );
                          })}

                          {cornerHandles.map((c) => (
                            <g
                              key={c.id}
                              data-cad-handle={c.id}
                              className={c.cursor}
                              onPointerDown={(e) => handleStartResize(e, selectedRoom, c.id)}
                            >
                              <rect
                                x={c.x - handleHit / 2}
                                y={c.y - handleHit / 2}
                                width={handleHit}
                                height={handleHit}
                                fill="transparent"
                              />
                              <rect
                                x={c.x - cornerSize / 2}
                                y={c.y - cornerSize / 2}
                                width={cornerSize}
                                height={cornerSize}
                                rx={mPerPx * 2}
                                fill="#FFF8E7"
                                stroke="#855818"
                                strokeWidth={mPerPx * 2}
                              />
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* 2h. Xem trước điểm hít đầu tường (Vẽ tường) */}
                {activeTool === "draw-wall" && hoverSnapPoint && !wallDraft && (
                  <g pointerEvents="none">
                    <circle
                      cx={hoverSnapPoint.x}
                      cy={hoverSnapPoint.y}
                      r={mPerPx * (hoverSnapPoint.snapped ? 8 : 4.5)}
                      fill={hoverSnapPoint.snapped ? "rgba(217, 119, 6, 0.28)" : "rgba(15, 23, 42, 0.2)"}
                      stroke={hoverSnapPoint.snapped ? "#D97706" : "#475569"}
                      strokeWidth={mPerPx * 1.8}
                    />
                  </g>
                )}

                {/* 2i. Nét xem trước đoạn tường đang vẽ (Vẽ tường) */}
                {wallDraft && (() => {
                  const len = Math.hypot(
                    wallDraft.x2M - wallDraft.x1M,
                    wallDraft.y2M - wallDraft.y1M,
                  );
                  const midX = (wallDraft.x1M + wallDraft.x2M) * 0.5;
                  const midY = (wallDraft.y1M + wallDraft.y2M) * 0.5;
                  const axisText =
                    wallDraft.orthoAxis === "h"
                      ? "90° Ngang"
                      : wallDraft.orthoAxis === "v"
                        ? "90° Dọc"
                        : "Tự do";
                  const labelText = `${round1(len)}m · ${axisText}`;
                  const tagW = (labelText.length * 6.2 + 16) * mPerPx;
                  const tagH = mPerPx * 19;
                  return (
                    <g pointerEvents="none">
                      <line
                        x1={wallDraft.x1M}
                        y1={wallDraft.y1M}
                        x2={wallDraft.x2M}
                        y2={wallDraft.y2M}
                        stroke="#B45309"
                        strokeWidth={Math.max(0.18, mPerPx * 5)}
                        strokeLinecap="round"
                        strokeDasharray={`${mPerPx * 6} ${mPerPx * 3}`}
                      />
                      <circle
                        cx={wallDraft.x1M}
                        cy={wallDraft.y1M}
                        r={mPerPx * (wallDraft.snappedStart ? 7 : 4.5)}
                        fill="#F59E0B"
                        stroke="#1E1910"
                        strokeWidth={mPerPx * 1.5}
                      />
                      <circle
                        cx={wallDraft.x2M}
                        cy={wallDraft.y2M}
                        r={mPerPx * (wallDraft.snappedEnd ? 7 : 4.5)}
                        fill={wallDraft.snappedEnd ? "#10B981" : "#F59E0B"}
                        stroke="#1E1910"
                        strokeWidth={mPerPx * 1.5}
                      />
                      {len >= 0.15 && (
                        <>
                          <rect
                            x={clamp(midX - tagW / 2, mPerPx * 4, viewW - tagW - mPerPx * 4)}
                            y={clamp(midY - tagH - mPerPx * 8, mPerPx * 4, viewH - tagH - mPerPx * 4)}
                            width={tagW}
                            height={tagH}
                            rx={mPerPx * 4}
                            fill="#10151F"
                            fillOpacity={0.94}
                          />
                          <text
                            x={
                              clamp(midX - tagW / 2, mPerPx * 4, viewW - tagW - mPerPx * 4) +
                              tagW / 2
                            }
                            y={
                              clamp(midY - tagH - mPerPx * 8, mPerPx * 4, viewH - tagH - mPerPx * 4) +
                              tagH / 2 +
                              mPerPx * 0.5
                            }
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#FFF8E7"
                            fontSize={badgeFontSize}
                            fontWeight={700}
                            fontFamily="system-ui, -apple-system, sans-serif"
                          >
                            {labelText}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })()}

                {/* 2j. Xem trước cửa đi / cửa sổ bám tường */}
                {openingPreview && activeTool === "add-door" && (() => {
                  const swingSign: 1 | -1 =
                    openingPreview.orientation === "h"
                      ? openingPreview.my <= viewH * 0.5
                        ? 1
                        : -1
                      : openingPreview.mx <= viewW * 0.5
                        ? 1
                        : -1;
                  const g = renderDoorSwingGeometry(
                    openingPreview.mx,
                    openingPreview.my,
                    openingPreview.effectiveWidthM,
                    openingPreview.orientation,
                    "start",
                    swingSign,
                    maxDoorSwingRadiusM,
                  );
                  return (
                    <g pointerEvents="none" opacity={0.92}>
                      <line
                        x1={g.gapX1}
                        y1={g.gapY1}
                        x2={g.gapX2}
                        y2={g.gapY2}
                        stroke="#FFFFFF"
                        strokeWidth={Math.max(0.24, mPerPx * 5)}
                      />
                      <path
                        d={g.arcPath}
                        fill="rgba(6, 182, 212, 0.25)"
                        stroke="#06B6D4"
                        strokeWidth={mPerPx * 2}
                        strokeDasharray={`${mPerPx * 3} ${mPerPx * 2}`}
                      />
                      <line
                        x1={g.hingeX}
                        y1={g.hingeY}
                        x2={g.leafX}
                        y2={g.leafY}
                        stroke="#0891B2"
                        strokeWidth={mPerPx * 3}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })()}

                {openingPreview && activeTool === "add-window" && (() => {
                  const half = openingPreview.effectiveWidthM / 2;
                  const x1 =
                    openingPreview.orientation === "h"
                      ? openingPreview.mx - half
                      : openingPreview.mx;
                  const y1 =
                    openingPreview.orientation === "h"
                      ? openingPreview.my
                      : openingPreview.my - half;
                  const x2 =
                    openingPreview.orientation === "h"
                      ? openingPreview.mx + half
                      : openingPreview.mx;
                  const y2 =
                    openingPreview.orientation === "h"
                      ? openingPreview.my
                      : openingPreview.my + half;
                  return (
                    <g pointerEvents="none" opacity={0.92}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#0284C7"
                        strokeWidth={Math.max(0.26, mPerPx * 6)}
                      />
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#E0F2FE"
                        strokeWidth={Math.max(0.13, mPerPx * 3)}
                      />
                    </g>
                  );
                })()}

                {/* 2k. Khung xem trước phòng đang vẽ (Vẽ phòng) */}
                {roomDraft && (() => {
                  const rx = Math.min(roomDraft.startX, roomDraft.endX);
                  const ry = Math.min(roomDraft.startY, roomDraft.endY);
                  const rw = Math.abs(roomDraft.endX - roomDraft.startX);
                  const rh = Math.abs(roomDraft.endY - roomDraft.startY);
                  const areaVal = round1(rw * rh);
                  const dimText = `${round1(rw)}m × ${round1(rh)}m · ${areaVal} m²`;
                  const tagW = (dimText.length * 6.2 + 16) * mPerPx;
                  const tagH = mPerPx * 19;
                  const cx = rx + rw / 2;
                  const cy = ry + rh / 2;
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        fill="rgba(16, 185, 129, 0.24)"
                        stroke="#047857"
                        strokeWidth={mPerPx * 2.2}
                        strokeDasharray={`${mPerPx * 5} ${mPerPx * 3}`}
                      />
                      {rw >= 0.3 && rh >= 0.3 && (
                        <>
                          <rect
                            x={clamp(cx - tagW / 2, mPerPx * 4, viewW - tagW - mPerPx * 4)}
                            y={clamp(cy - tagH / 2, mPerPx * 4, viewH - tagH - mPerPx * 4)}
                            width={tagW}
                            height={tagH}
                            rx={mPerPx * 4}
                            fill="#10151F"
                            fillOpacity={0.94}
                          />
                          <text
                            x={
                              clamp(cx - tagW / 2, mPerPx * 4, viewW - tagW - mPerPx * 4) +
                              tagW / 2
                            }
                            y={
                              clamp(cy - tagH / 2, mPerPx * 4, viewH - tagH - mPerPx * 4) +
                              tagH / 2 +
                              mPerPx * 0.5
                            }
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#FFF8E7"
                            fontSize={badgeFontSize}
                            fontWeight={700}
                            fontFamily="system-ui, -apple-system, sans-serif"
                          >
                            {dimText}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })()}
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Chú giải trực quan gọn gàng dưới khung CAD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-surface-2/65 px-3 py-1.5 text-[10px] font-semibold text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-4 rounded-[2px] border border-[#292524] bg-[#D97706]/45"
              aria-hidden
            />
            Tường bao
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-4 rounded-[2px] border border-[#57534E] bg-[#EA580C]/35"
              aria-hidden
            />
            Vách ngăn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-[#06B6D4]" aria-hidden />
            Cửa đi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-4 rounded-xs border border-[#0284C7] bg-[#E0F2FE]" aria-hidden />
            Cửa sổ kính
          </span>
        </div>
        <span>Giữ Shift khi vẽ tường để bỏ bắt góc 90° · Esc để huỷ nét đang vẽ</span>
      </div>
    </div>
  );
}
