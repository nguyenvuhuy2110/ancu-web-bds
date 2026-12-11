"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Box,
  Compass,
  Eye,
  FileImage,
  Layers,
  LayoutGrid,
  Loader2,
  Ruler,
  Sparkles,
} from "lucide-react";
import {
  cleanRoomDisplayName,
  resolveRoomMedia,
  type Dollhouse3DViewerProps,
  type DollhouseCameraPreset,
} from "@/components/three/dollhouse-3d-viewer";
import {
  buildWallSpansFromCustomWalls,
  computeLargestInscribedRect,
  computeSvgTransform,
  generateArchitecturalBlueprint,
  pointInPolygon,
  type ArchitecturalBlueprint,
  type BlueprintDoor,
  type BlueprintFixture,
  type BlueprintFloorLevel,
  type BlueprintPoint2D,
  type BlueprintRoom,
  type BlueprintWallSegment,
  type BlueprintWindow,
} from "@/lib/floor-plan";
import type { LinkedRoomPhoto, PropertyType } from "@/lib/types";
import { cn } from "@/lib/utils";

type ExtendedDollhouseProps = Dollhouse3DViewerProps & {
  bedrooms?: number;
  bathrooms?: number;
  propertyType?: PropertyType;
  floors?: number;
  floorLevel?: number;
  blueprint?: ArchitecturalBlueprint;
  customBlueprint?: ArchitecturalBlueprint;
};

const Dollhouse3DViewer = dynamic<ExtendedDollhouseProps>(
  () =>
    import("@/components/three/dollhouse-3d-viewer").then(
      (m) => m.Dollhouse3DViewer as React.ComponentType<ExtendedDollhouseProps>,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-[#0C1017] text-white sm:h-[490px]">
        <Loader2 className="size-7 animate-spin text-[#E6C783]" aria-hidden />
        <p className="text-xs font-semibold text-white/90">Đang khởi tạo không gian nội thất 3D ArchViz…</p>
      </div>
    ),
  },
);

function directionToCompassDeg(direction?: string): number {
  if (!direction) return 0;
  const map: Record<string, number> = {
    Bắc: 0,
    "Đông Bắc": 45,
    Đông: 90,
    "Đông Nam": 135,
    Nam: 180,
    "Tây Nam": 225,
    Tây: 270,
    "Tây Bắc": 315,
  };
  return map[direction] ?? 0;
}

function getRoomFillPattern(room: BlueprintRoom): string {
  if (room.floorMaterial === "porcelain_wet") return "url(#cad-tile-wet)";
  if (room.floorMaterial === "teak_deck") return "url(#cad-wood-deck)";
  if (room.floorMaterial === "granite_paver") return "url(#cad-paver-stone)";
  if (room.floorMaterial === "travertine_stone") return "url(#cad-travertine)";
  if (room.floorMaterial === "carpet_tile") return "url(#cad-carpet)";
  return "url(#cad-oak-plank)";
}

function getRoomSvgPolygonPoints(
  room: BlueprintRoom,
  originX: number,
  originY: number,
  pxPerMeter: number,
): string | null {
  if (!room.polygon || room.polygon.length < 3) return null;
  return room.polygon
    .map((pt) => `${(originX + pt.x * pxPerMeter).toFixed(2)},${(originY + pt.y * pxPerMeter).toFixed(2)}`)
    .join(" ");
}

function distPointToSeg2D(px: number, py: number, a: BlueprintPoint2D, b: BlueprintPoint2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function computeRoomLabelAnchor(
  room: BlueprintRoom,
  originX: number,
  originY: number,
  pxPerMeter: number,
): {
  cx: number;
  cy: number;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  metricCx: number;
  metricCy: number;
  metricBoxMx: number;
  metricBoxMy: number;
  metricBoxMw: number;
  metricBoxMd: number;
} {
  const fallback = { mx: room.mx, my: room.my, mw: room.mw, md: room.md };
  const svgRectX = Number.isFinite(room.mx) ? originX + room.mx * pxPerMeter : room.x;
  const svgRectY = Number.isFinite(room.my) ? originY + room.my * pxPerMeter : room.y;
  const svgRectW = Number.isFinite(room.mw) && room.mw > 0 ? room.mw * pxPerMeter : room.w;
  const svgRectH = Number.isFinite(room.md) && room.md > 0 ? room.md * pxPerMeter : room.h;
  if (!room.polygon || room.polygon.length < 3) {
    return {
      cx: svgRectX + svgRectW / 2,
      cy: svgRectY + svgRectH / 2,
      boxX: svgRectX,
      boxY: svgRectY,
      boxW: svgRectW,
      boxH: svgRectH,
      metricCx: room.mx + room.mw / 2,
      metricCy: room.my + room.md / 2,
      metricBoxMx: room.mx,
      metricBoxMy: room.my,
      metricBoxMw: room.mw,
      metricBoxMd: room.md,
    };
  }

  const inscribed = computeLargestInscribedRect(room.polygon, fallback);
  let bestX = inscribed.mx + inscribed.mw / 2;
  let bestY = inscribed.my + inscribed.md / 2;
  let boxMw = inscribed.mw;
  let boxMd = inscribed.md;
  let boxMx = inscribed.mx;
  let boxMy = inscribed.my;

  // Verify the anchor is strictly inside the polygon (covers slanted/narrow concave polygons)
  if (!pointInPolygon({ x: bestX, y: bestY }, room.polygon, false)) {
    const poly = room.polygon;
    let bestDist = -1;
    const steps = 12;
    for (let iy = 1; iy < steps; iy++) {
      const py = room.my + (room.md * iy) / steps;
      for (let ix = 1; ix < steps; ix++) {
        const px = room.mx + (room.mw * ix) / steps;
        if (!pointInPolygon({ x: px, y: py }, poly, false)) continue;
        let minD = Infinity;
        for (let i = 0; i < poly.length; i++) {
          const d = distPointToSeg2D(px, py, poly[i], poly[(i + 1) % poly.length]);
          if (d < minD) minD = d;
        }
        if (minD > bestDist) {
          bestDist = minD;
          bestX = px;
          bestY = py;
        }
      }
    }
    if (bestDist > 0) {
      boxMw = Math.max(0.5, Math.min(room.mw, bestDist * 2.2));
      boxMd = Math.max(0.5, Math.min(room.md, bestDist * 2.2));
      boxMx = bestX - boxMw / 2;
      boxMy = bestY - boxMd / 2;
    }
  }

  const boxW = Math.max(20, boxMw * pxPerMeter);
  const boxH = Math.max(18, boxMd * pxPerMeter);
  return {
    cx: originX + bestX * pxPerMeter,
    cy: originY + bestY * pxPerMeter,
    boxX: originX + boxMx * pxPerMeter,
    boxY: originY + boxMy * pxPerMeter,
    boxW,
    boxH,
    metricCx: bestX,
    metricCy: bestY,
    metricBoxMx: boxMx,
    metricBoxMy: boxMy,
    metricBoxMw: boxMw,
    metricBoxMd: boxMd,
  };
}

type FloorPlanLabelTier = "full" | "compact" | "micro" | "pin";

interface PlacedFloorPlanLabel {
  roomId: string;
  tier: FloorPlanLabelTier;
  cx: number;
  cy: number;
  pillW: number;
  pillH: number;
  rotated: boolean;
  showDimsLine: boolean;
  displayLabel: string;
  areaLabel: string;
  fullLabel: string;
}

interface LabelBBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function labelBoxesOverlap(a: LabelBBox, b: LabelBBox, gap: number): boolean {
  return a.x1 < b.x2 + gap && a.x2 + gap > b.x1 && a.y1 < b.y2 + gap && a.y2 + gap > b.y1;
}

function truncateFpText(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(2, maxChars - 1)).trim()}…`;
}

function deriveFpMicroCode(room: BlueprintRoom): string {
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

function isSvgPointInsideRoom(
  svgX: number,
  svgY: number,
  room: BlueprintRoom,
  originX: number,
  originY: number,
  pxPerMeter: number,
): boolean {
  const mx = (svgX - originX) / pxPerMeter;
  const my = (svgY - originY) / pxPerMeter;
  if (room.polygon && room.polygon.length >= 3) {
    return pointInPolygon({ x: mx, y: my }, room.polygon, true);
  }
  return mx >= room.mx && mx <= room.mx + room.mw && my >= room.my && my <= room.my + room.md;
}

function computeGreedyFloorPlanLabels(
  geometries: Array<{
    room: BlueprintRoom;
    anchor: ReturnType<typeof computeRoomLabelAnchor>;
  }>,
  opts: {
    selectedId: string | undefined;
    hoveredId: string | null;
    showDims: boolean;
    formatArea: (m2: number) => string;
    canvasW: number;
    canvasH: number;
    originX: number;
    originY: number;
    pxPerMeter: number;
    allowRotated?: boolean;
  },
): Map<string, PlacedFloorPlanLabel> {
  const placedMap = new Map<string, PlacedFloorPlanLabel>();
  const placedBoxes: LabelBBox[] = [];
  const gap = 3;
  const edgePad = 8;

  // Priority: selectedRoomId -> hoveredRoomId -> descending areaM2 -> deterministic id
  const ordered = [...geometries].sort((a, b) => {
    const aSel = a.room.id === opts.selectedId ? 1 : 0;
    const bSel = b.room.id === opts.selectedId ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;
    const aHov = a.room.id === opts.hoveredId ? 1 : 0;
    const bHov = b.room.id === opts.hoveredId ? 1 : 0;
    if (aHov !== bHov) return bHov - aHov;
    if (Math.abs(b.room.areaM2 - a.room.areaM2) > 0.05) return b.room.areaM2 - a.room.areaM2;
    return a.room.id.localeCompare(b.room.id);
  });

  for (const { room, anchor } of ordered) {
    const isPrioritized = room.id === opts.selectedId || room.id === opts.hoveredId;
    const boxW = anchor.boxW;
    const boxH = anchor.boxH;
    const verticalStrip = Boolean(opts.allowRotated && boxH > boxW * 2.1 && boxW < 64);
    const fullLabel = cleanRoomDisplayName(room);
    const shortLabel = (room.shortLabel || fullLabel).trim();
    const areaLabel = opts.formatArea(room.areaM2);
    const microCode = deriveFpMicroCode(room);

    const fullAvailSpan = Math.max(38, (verticalStrip ? boxH : boxW) - 8);
    const fullNameChoice =
      fullLabel.length * 6.5 + 18 <= fullAvailSpan
        ? fullLabel
        : truncateFpText(shortLabel, 14);
    const canShowDims =
      !verticalStrip && opts.showDims && boxW >= 92 && boxH >= 68 && fullNameChoice.length * 6.4 + 16 <= boxW;
    const fullPillW = Math.min(
      Math.max(54, fullAvailSpan),
      Math.max(52, Math.ceil(Math.max(fullNameChoice.length * 6.4, areaLabel.length * 5.6) + 16)),
    );
    const fullPillH = canShowDims ? 38 : 28;

    const compactName = truncateFpText(shortLabel, 11);
    const compactPillW = Math.max(36, Math.min(96, Math.ceil(compactName.length * 5.8 + 14)));
    const compactPillH = 18;

    const microPillW = Math.max(24, Math.min(42, Math.ceil(microCode.length * 6.0 + 10)));
    const microPillH = 15;

    const tiers: Array<{
      tier: "full" | "compact" | "micro";
      pillW: number;
      pillH: number;
      rotated: boolean;
      showDimsLine: boolean;
      displayLabel: string;
      minWFactor: number;
      minHFactor: number;
    }> = [
      {
        tier: "full",
        pillW: fullPillW,
        pillH: fullPillH,
        rotated: verticalStrip,
        showDimsLine: canShowDims,
        displayLabel: fullNameChoice,
        minWFactor: isPrioritized ? 0.62 : 0.78,
        minHFactor: isPrioritized ? 0.68 : 0.82,
      },
      {
        tier: "compact",
        pillW: compactPillW,
        pillH: compactPillH,
        rotated: false,
        showDimsLine: false,
        displayLabel: compactName,
        minWFactor: isPrioritized ? 0.52 : 0.66,
        minHFactor: isPrioritized ? 0.58 : 0.72,
      },
      {
        tier: "micro",
        pillW: microPillW,
        pillH: microPillH,
        rotated: false,
        showDimsLine: false,
        displayLabel: microCode,
        minWFactor: 0.46,
        minHFactor: 0.52,
      },
    ];

    let placed: PlacedFloorPlanLabel | null = null;

    for (const cand of tiers) {
      const aabbW = cand.rotated ? cand.pillH : cand.pillW;
      const aabbH = cand.rotated ? cand.pillW : cand.pillH;

      if (boxW < aabbW * cand.minWFactor || boxH < aabbH * cand.minHFactor) {
        continue;
      }

      const maxDx = Math.max(0, (boxW - aabbW) * 0.45);
      const maxDy = Math.max(0, (boxH - aabbH) * 0.45);
      const nudgeX = maxDx > 4 ? maxDx : Math.min(boxW * 0.22, 16);
      const nudgeY = maxDy > 4 ? maxDy : Math.min(boxH * 0.22, 14);

      const candidateAnchors: Array<[number, number]> = [
        [anchor.cx, anchor.cy],
        [anchor.cx, anchor.cy - nudgeY],
        [anchor.cx, anchor.cy + nudgeY],
        [anchor.cx - nudgeX, anchor.cy],
        [anchor.cx + nudgeX, anchor.cy],
        [anchor.cx - nudgeX, anchor.cy - nudgeY],
        [anchor.cx + nudgeX, anchor.cy - nudgeY],
        [anchor.cx - nudgeX, anchor.cy + nudgeY],
        [anchor.cx + nudgeX, anchor.cy + nudgeY],
      ];

      for (const [rawCx, rawCy] of candidateAnchors) {
        if (!isSvgPointInsideRoom(rawCx, rawCy, room, opts.originX, opts.originY, opts.pxPerMeter)) {
          continue;
        }
        const cx = Math.max(
          edgePad + aabbW / 2,
          Math.min(Math.max(edgePad + aabbW / 2, opts.canvasW - edgePad - aabbW / 2), rawCx),
        );
        const cy = Math.max(
          edgePad + aabbH / 2,
          Math.min(Math.max(edgePad + aabbH / 2, opts.canvasH - edgePad - aabbH / 2), rawCy),
        );
        const bbox: LabelBBox = {
          x1: cx - aabbW / 2,
          y1: cy - aabbH / 2,
          x2: cx + aabbW / 2,
          y2: cy + aabbH / 2,
        };
        if (placedBoxes.some((b) => labelBoxesOverlap(bbox, b, gap))) {
          continue;
        }
        placedBoxes.push(bbox);
        placed = {
          roomId: room.id,
          tier: cand.tier,
          cx,
          cy,
          pillW: cand.pillW,
          pillH: cand.pillH,
          rotated: cand.rotated,
          showDimsLine: cand.showDimsLine,
          displayLabel: cand.displayLabel,
          areaLabel,
          fullLabel,
        };
        break;
      }
      if (placed) break;
    }

    if (!placed) {
      // Interactive pin dot fallback strictly inside room bounds
      const pinD = 10;
      const pinOffsets: Array<[number, number]> = [
        [anchor.cx, anchor.cy],
        [anchor.cx, anchor.cy - Math.min(boxH * 0.25, 8)],
        [anchor.cx, anchor.cy + Math.min(boxH * 0.25, 8)],
        [anchor.cx - Math.min(boxW * 0.25, 8), anchor.cy],
        [anchor.cx + Math.min(boxW * 0.25, 8), anchor.cy],
      ];
      let px = anchor.cx;
      let py = anchor.cy;
      for (const [tx, ty] of pinOffsets) {
        if (!isSvgPointInsideRoom(tx, ty, room, opts.originX, opts.originY, opts.pxPerMeter)) {
          continue;
        }
        const pBox: LabelBBox = {
          x1: tx - pinD / 2,
          y1: ty - pinD / 2,
          x2: tx + pinD / 2,
          y2: ty + pinD / 2,
        };
        if (!placedBoxes.some((b) => labelBoxesOverlap(pBox, b, 1.5))) {
          px = tx;
          py = ty;
          placedBoxes.push(pBox);
          break;
        }
      }
      placed = {
        roomId: room.id,
        tier: "pin",
        cx: Math.max(edgePad, Math.min(opts.canvasW - edgePad, px)),
        cy: Math.max(edgePad, Math.min(opts.canvasH - edgePad, py)),
        pillW: pinD,
        pillH: pinD,
        rotated: false,
        showDimsLine: false,
        displayLabel: microCode,
        areaLabel,
        fullLabel,
      };
    }

    placedMap.set(room.id, placed);
  }

  return placedMap;
}

interface CadPunchedWallQuad {
  key: string;
  points: string;
  isExterior: boolean;
}

interface CadDoorwayGapQuad {
  key: string;
  points: string;
  jambs: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

function buildPunchedCustomWallsSvg(
  customWalls: BlueprintWallSegment[],
  doors: BlueprintDoor[],
  windows: BlueprintWindow[],
  originX: number,
  originY: number,
  pxPerMeter: number,
): { solids: CadPunchedWallQuad[]; doorGaps: CadDoorwayGapQuad[] } {
  const solids: CadPunchedWallQuad[] = [];
  const doorGaps: CadDoorwayGapQuad[] = [];

  for (let wIdx = 0; wIdx < customWalls.length; wIdx++) {
    const cw = customWalls[wIdx];
    const dx = cw.x2M - cw.x1M;
    const dy = cw.y2M - cw.y1M;
    const len = Math.hypot(dx, dy);
    if (len < 0.04) continue;

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const wallAxis: "h" | "v" | "d" = Math.abs(ux) >= 0.72 ? "h" : Math.abs(uy) >= 0.72 ? "v" : "d";

    const rawThickM = cw.isExterior
      ? Math.max(0.18, Math.min(0.32, cw.thicknessM || 0.2))
      : Math.max(0.09, Math.min(0.18, cw.thicknessM || 0.11));
    const halfThickPx = Math.max(cw.isExterior ? 2.4 : 1.45, (rawThickM * pxPerMeter) / 2);
    const halfThickM = halfThickPx / pxPerMeter;

    const cuts: Array<{ start: number; end: number; kind: "door" | "window" }> = [];
    const doorTol = Math.max(0.24, rawThickM * 1.25);
    const winTol = Math.max(0.26, rawThickM * 1.35);

    for (const door of doors) {
      if (wallAxis !== "d" && door.orientation !== wallAxis) continue;
      const dmx = Number.isFinite(door.mx) ? door.mx : (door.x - originX) / pxPerMeter;
      const dmy = Number.isFinite(door.my) ? door.my : (door.y - originY) / pxPerMeter;
      const dw = Number.isFinite(door.widthM) && door.widthM > 0 ? door.widthM : door.width / pxPerMeter;
      const relX = dmx - cw.x1M;
      const relY = dmy - cw.y1M;
      const t = relX * ux + relY * uy;
      const perp = Math.abs(relX * nx + relY * ny);
      if (perp > doorTol) continue;
      const s = Math.max(0, t - dw / 2);
      const e = Math.min(len, t + dw / 2);
      if (e - s >= Math.min(0.32, dw * 0.45)) {
        cuts.push({ start: s, end: e, kind: "door" });
      }
    }

    for (const win of windows) {
      const wOrient = win.wallOrientation ?? win.orientation;
      if (wallAxis !== "d" && wOrient !== wallAxis) continue;
      const wmx = Number.isFinite(win.mx) ? win.mx : (win.x - originX) / pxPerMeter;
      const wmy = Number.isFinite(win.my) ? win.my : (win.y - originY) / pxPerMeter;
      const ww =
        typeof win.widthM === "number" && Number.isFinite(win.widthM) && win.widthM > 0
          ? win.widthM
          : Number.isFinite(win.lengthM) && win.lengthM > 0
            ? win.lengthM
            : win.length / pxPerMeter;
      const relX = wmx - cw.x1M;
      const relY = wmy - cw.y1M;
      const t = relX * ux + relY * uy;
      const perp = Math.abs(relX * nx + relY * ny);
      if (perp > winTol) continue;
      const s = Math.max(0, t - ww / 2);
      const e = Math.min(len, t + ww / 2);
      if (e - s >= Math.min(0.24, ww * 0.4)) {
        cuts.push({ start: s, end: e, kind: "window" });
      }
    }

    // Subtract openings from [0, len]
    let intervals: Array<[number, number]> = [[0, len]];
    for (const cut of cuts) {
      const next: Array<[number, number]> = [];
      for (const [a, b] of intervals) {
        if (cut.end <= a + 0.02 || cut.start >= b - 0.02) {
          next.push([a, b]);
        } else {
          if (cut.start - a > 0.03) next.push([a, cut.start]);
          if (b - cut.end > 0.03) next.push([cut.end, b]);
        }
      }
      intervals = next;

      if (cut.kind === "door") {
        const ax = originX + (cw.x1M + ux * cut.start) * pxPerMeter;
        const ay = originY + (cw.y1M + uy * cut.start) * pxPerMeter;
        const bx = originX + (cw.x1M + ux * cut.end) * pxPerMeter;
        const by = originY + (cw.y1M + uy * cut.end) * pxPerMeter;
        const gOff = halfThickPx + 0.4;
        const p1 = `${(ax + nx * gOff).toFixed(2)},${(ay + ny * gOff).toFixed(2)}`;
        const p2 = `${(bx + nx * gOff).toFixed(2)},${(by + ny * gOff).toFixed(2)}`;
        const p3 = `${(bx - nx * gOff).toFixed(2)},${(by - ny * gOff).toFixed(2)}`;
        const p4 = `${(ax - nx * gOff).toFixed(2)},${(ay - ny * gOff).toFixed(2)}`;
        doorGaps.push({
          key: `dgap-${cw.id}-${wIdx}-${doorGaps.length}`,
          points: `${p1} ${p2} ${p3} ${p4}`,
          jambs: [
            { x1: ax + nx * gOff, y1: ay + ny * gOff, x2: ax - nx * gOff, y2: ay - ny * gOff },
            { x1: bx + nx * gOff, y1: by + ny * gOff, x2: bx - nx * gOff, y2: by - ny * gOff },
          ],
        });
      }
    }

    for (let sIdx = 0; sIdx < intervals.length; sIdx++) {
      const [a, b] = intervals[sIdx];
      if (b - a < 0.03) continue;
      // Extend cleanly ONLY at original wall corners, never into punched doorway/window gaps
      const extStart = a <= 0.015 ? halfThickM * 0.72 : 0;
      const extEnd = b >= len - 0.015 ? halfThickM * 0.72 : 0;
      const aM = a - extStart;
      const bM = b + extEnd;

      const ax = originX + (cw.x1M + ux * aM) * pxPerMeter;
      const ay = originY + (cw.y1M + uy * aM) * pxPerMeter;
      const bx = originX + (cw.x1M + ux * bM) * pxPerMeter;
      const by = originY + (cw.y1M + uy * bM) * pxPerMeter;

      const p1 = `${(ax + nx * halfThickPx).toFixed(2)},${(ay + ny * halfThickPx).toFixed(2)}`;
      const p2 = `${(bx + nx * halfThickPx).toFixed(2)},${(by + ny * halfThickPx).toFixed(2)}`;
      const p3 = `${(bx - nx * halfThickPx).toFixed(2)},${(by - ny * halfThickPx).toFixed(2)}`;
      const p4 = `${(ax - nx * halfThickPx).toFixed(2)},${(ay - ny * halfThickPx).toFixed(2)}`;

      solids.push({
        key: `cw-${cw.id}-${wIdx}-${sIdx}`,
        points: `${p1} ${p2} ${p3} ${p4}`,
        isExterior: cw.isExterior,
      });
    }
  }

  // Render interior partitions first, exterior load-bearing walls on top for crisp T-junctions
  solids.sort((a, b) => Number(a.isExterior) - Number(b.isExterior));
  return { solids, doorGaps };
}

function CadFixtureSymbol({ fixture }: { fixture: BlueprintFixture }) {
  const { x, y, w, h, kind, rotationDeg } = fixture;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const stroke = "#4B5666";
  const subStroke = "#7B8798";

  switch (kind) {
    case "bed_king":
    case "bed_queen": {
      // Headboard sits on the back edge opposite facing direction
      const horiz = rotationDeg === 90 || rotationDeg === 270;
      const headAtStart = rotationDeg === 0 || rotationDeg === 270;
      const pillowCount = kind === "bed_king" ? 2 : 2;
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={2.5} fill="#FFFDF9" stroke={stroke} strokeWidth={1.1} />
          {horiz ? (
            <>
              <rect
                x={headAtStart ? x : x + w - 3.5}
                y={y}
                width={3.5}
                height={h}
                fill="#D9CEBC"
                stroke={stroke}
                strokeWidth={0.9}
              />
              {Array.from({ length: pillowCount }).map((_, idx) => {
                const ph = (h - 7) / pillowCount;
                return (
                  <rect
                    key={idx}
                    x={headAtStart ? x + 5 : x + w - 13}
                    y={y + 2.5 + idx * (ph + 2)}
                    width={8}
                    height={Math.max(4, ph)}
                    rx={1.5}
                    fill="#F5EFE4"
                    stroke={subStroke}
                    strokeWidth={0.8}
                  />
                );
              })}
              <line
                x1={headAtStart ? x + w * 0.38 : x + w * 0.62}
                y1={y + 1}
                x2={headAtStart ? x + w * 0.38 : x + w * 0.62}
                y2={y + h - 1}
                stroke={subStroke}
                strokeWidth={0.85}
              />
            </>
          ) : (
            <>
              <rect
                x={x}
                y={headAtStart ? y : y + h - 3.5}
                width={w}
                height={3.5}
                fill="#D9CEBC"
                stroke={stroke}
                strokeWidth={0.9}
              />
              {Array.from({ length: pillowCount }).map((_, idx) => {
                const pw = (w - 7) / pillowCount;
                return (
                  <rect
                    key={idx}
                    x={x + 2.5 + idx * (pw + 2)}
                    y={headAtStart ? y + 5 : y + h - 13}
                    width={Math.max(4, pw)}
                    height={8}
                    rx={1.5}
                    fill="#F5EFE4"
                    stroke={subStroke}
                    strokeWidth={0.8}
                  />
                );
              })}
              <line
                x1={x + 1}
                y1={headAtStart ? y + h * 0.38 : y + h * 0.62}
                x2={x + w - 1}
                y2={headAtStart ? y + h * 0.38 : y + h * 0.62}
                stroke={subStroke}
                strokeWidth={0.85}
              />
            </>
          )}
        </g>
      );
    }

    case "nightstand":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#F5EFE4" stroke={stroke} strokeWidth={0.9} />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.28} fill="#FFFDF9" stroke={subStroke} strokeWidth={0.75} />
        </g>
      );

    case "wardrobe":
    case "shoe_cabinet": {
      const isWide = w >= h;
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} fill="#F2ECE0" stroke={stroke} strokeWidth={1} />
          {isWide ? (
            <>
              <line x1={x + 2} y1={cy} x2={x + w - 2} y2={cy} stroke={subStroke} strokeWidth={0.75} />
              <line x1={cx} y1={y} x2={cx} y2={y + h} stroke={subStroke} strokeWidth={0.75} />
            </>
          ) : (
            <>
              <line x1={cx} y1={y + 2} x2={cx} y2={y + h - 2} stroke={subStroke} strokeWidth={0.75} />
              <line x1={x} y1={cy} x2={x + w} y2={cy} stroke={subStroke} strokeWidth={0.75} />
            </>
          )}
        </g>
      );
    }

    case "sofa_sectional": {
      const backDepth = Math.min(5, Math.min(w, h) * 0.24);
      const backRect =
        rotationDeg === 0
          ? { bx: x, by: y, bw: w, bh: backDepth }
          : rotationDeg === 180
            ? { bx: x, by: y + h - backDepth, bw: w, bh: backDepth }
            : rotationDeg === 270
              ? { bx: x, by: y, bw: backDepth, bh: h }
              : { bx: x + w - backDepth, by: y, bw: backDepth, bh: h };
      const cushions = w >= h ? 3 : 3;
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={2.5} fill="#F6F1E7" stroke={stroke} strokeWidth={1.05} />
          <rect
            x={backRect.bx}
            y={backRect.by}
            width={backRect.bw}
            height={backRect.bh}
            rx={1.5}
            fill="#DED4C3"
            stroke={stroke}
            strokeWidth={0.85}
          />
          {w >= h
            ? [1, 2].map((i) => (
                <line
                  key={i}
                  x1={x + (w / cushions) * i}
                  y1={y + 2}
                  x2={x + (w / cushions) * i}
                  y2={y + h - 2}
                  stroke={subStroke}
                  strokeWidth={0.7}
                />
              ))
            : [1, 2].map((i) => (
                <line
                  key={i}
                  x1={x + 2}
                  y1={y + (h / cushions) * i}
                  x2={x + w - 2}
                  y2={y + (h / cushions) * i}
                  stroke={subStroke}
                  strokeWidth={0.7}
                />
              ))}
        </g>
      );
    }

    case "coffee_table":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={Math.min(w, h) * 0.25} fill="#FFFDF9" stroke={stroke} strokeWidth={0.95} />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.18} fill="none" stroke={subStroke} strokeWidth={0.75} />
        </g>
      );

    case "tv_console": {
      const horiz = w >= h;
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.2} fill="#EAE2D3" stroke={stroke} strokeWidth={0.95} />
          {horiz ? (
            <line x1={x + 3} y1={cy} x2={x + w - 3} y2={cy} stroke="#1E2530" strokeWidth={2.2} strokeLinecap="round" />
          ) : (
            <line x1={cx} y1={y + 3} x2={cx} y2={y + h - 3} stroke="#1E2530" strokeWidth={2.2} strokeLinecap="round" />
          )}
        </g>
      );
    }

    case "dining_set":
    case "conference_table": {
      const horiz = w >= h;
      const chairsPerSide = kind === "conference_table" ? 4 : 3;
      const pad = 3.2;
      const tx = horiz ? x + 2 : x + pad;
      const ty = horiz ? y + pad : y + 2;
      const tw = horiz ? Math.max(8, w - 4) : Math.max(8, w - pad * 2);
      const th = horiz ? Math.max(8, h - pad * 2) : Math.max(8, h - 4);
      return (
        <g data-cad-fixture={kind}>
          {Array.from({ length: chairsPerSide }).map((_, idx) => {
            if (horiz) {
              const cxPos = tx + (( idx + 0.5 ) * tw) / chairsPerSide;
              return (
                <g key={idx}>
                  <rect x={cxPos - 3} y={y} width={6} height={3} rx={1.2} fill="#EAE3D5" stroke={stroke} strokeWidth={0.75} />
                  <rect x={cxPos - 3} y={y + h - 3} width={6} height={3} rx={1.2} fill="#EAE3D5" stroke={stroke} strokeWidth={0.75} />
                </g>
              );
            }
            const cyPos = ty + ((idx + 0.5) * th) / chairsPerSide;
            return (
              <g key={idx}>
                <rect x={x} y={cyPos - 3} width={3} height={6} rx={1.2} fill="#EAE3D5" stroke={stroke} strokeWidth={0.75} />
                <rect x={x + w - 3} y={cyPos - 3} width={3} height={6} rx={1.2} fill="#EAE3D5" stroke={stroke} strokeWidth={0.75} />
              </g>
            );
          })}
          <rect x={tx} y={ty} width={tw} height={th} rx={2.5} fill="#FFFDF9" stroke={stroke} strokeWidth={1.05} />
        </g>
      );
    }

    case "kitchen_counter":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} fill="#EFECE4" stroke={stroke} strokeWidth={1} />
          {w >= h ? (
            <line
              x1={x + 1}
              y1={y + h * 0.55}
              x2={x + w - 1}
              y2={y + h * 0.55}
              stroke={subStroke}
              strokeWidth={0.75}
              strokeDasharray="2.5 2"
            />
          ) : (
            <line
              x1={x + w * 0.55}
              y1={y + 1}
              x2={x + w * 0.55}
              y2={y + h - 1}
              stroke={subStroke}
              strokeWidth={0.75}
              strokeDasharray="2.5 2"
            />
          )}
        </g>
      );

    case "kitchen_island":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={2} fill="#FFFDF8" stroke={stroke} strokeWidth={1.05} />
          {[0.25, 0.5, 0.75].map((t) => (
            <circle
              key={t}
              cx={w >= h ? x + w * t : x + w + 2.4}
              cy={w >= h ? y + h + 2.4 : y + h * t}
              r={2.4}
              fill="#EAE3D5"
              stroke={subStroke}
              strokeWidth={0.75}
            />
          ))}
        </g>
      );

    case "sink":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.8} fill="#E9F2F7" stroke={stroke} strokeWidth={0.95} />
          <rect
            x={x + 2}
            y={y + 2}
            width={Math.max(3, w - 4)}
            height={Math.max(3, h - 4)}
            rx={1.4}
            fill="#F7FBFE"
            stroke={subStroke}
            strokeWidth={0.75}
          />
          <circle cx={cx} cy={cy} r={1.3} fill={stroke} />
        </g>
      );

    case "induction_stove": {
      const rRing = Math.max(1.6, Math.min(w, h) * 0.17);
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#232A34" stroke={stroke} strokeWidth={0.9} />
          <circle cx={x + w * 0.32} cy={y + h * 0.32} r={rRing} fill="none" stroke="#D9E1EC" strokeWidth={0.8} />
          <circle cx={x + w * 0.68} cy={y + h * 0.32} r={rRing} fill="none" stroke="#D9E1EC" strokeWidth={0.8} />
          <circle cx={x + w * 0.32} cy={y + h * 0.68} r={rRing} fill="none" stroke="#D9E1EC" strokeWidth={0.8} />
          <circle cx={x + w * 0.68} cy={y + h * 0.68} r={rRing} fill="none" stroke="#D9E1EC" strokeWidth={0.8} />
        </g>
      );
    }

    case "fridge_double":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#E3E8EF" stroke={stroke} strokeWidth={1.05} />
          <line x1={x + 1.5} y1={cy} x2={x + w - 1.5} y2={cy} stroke={stroke} strokeWidth={0.8} />
          <line x1={cx} y1={y + 1.5} x2={cx} y2={y + h - 1.5} stroke={subStroke} strokeWidth={0.65} />
        </g>
      );

    case "washer_dryer":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.8} fill="#F4F7FA" stroke={stroke} strokeWidth={1} />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.32} fill="#E4EEF5" stroke={stroke} strokeWidth={0.85} />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.14} fill="none" stroke={subStroke} strokeWidth={0.7} />
        </g>
      );

    case "toilet": {
      const horiz = w >= h;
      const tankFirst = rotationDeg === 0 || rotationDeg === 270;
      return (
        <g data-cad-fixture={kind}>
          {horiz ? (
            <>
              <rect
                x={tankFirst ? x : x + w * 0.68}
                y={y + h * 0.1}
                width={w * 0.32}
                height={h * 0.8}
                rx={1}
                fill="#FFFFFF"
                stroke={stroke}
                strokeWidth={0.95}
              />
              <ellipse
                cx={tankFirst ? x + w * 0.64 : x + w * 0.36}
                cy={cy}
                rx={w * 0.34}
                ry={h * 0.4}
                fill="#FFFFFF"
                stroke={stroke}
                strokeWidth={0.95}
              />
            </>
          ) : (
            <>
              <rect
                x={x + w * 0.1}
                y={tankFirst ? y : y + h * 0.68}
                width={w * 0.8}
                height={h * 0.32}
                rx={1}
                fill="#FFFFFF"
                stroke={stroke}
                strokeWidth={0.95}
              />
              <ellipse
                cx={cx}
                cy={tankFirst ? y + h * 0.64 : y + h * 0.36}
                rx={w * 0.4}
                ry={h * 0.34}
                fill="#FFFFFF"
                stroke={stroke}
                strokeWidth={0.95}
              />
            </>
          )}
        </g>
      );
    }

    case "vanity_sink":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.4} fill="#F7F4EC" stroke={stroke} strokeWidth={0.95} />
          <ellipse
            cx={cx}
            cy={cy}
            rx={Math.max(2.5, w * 0.3)}
            ry={Math.max(2.5, h * 0.3)}
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth={0.85}
          />
          <circle cx={cx} cy={cy} r={1} fill={stroke} />
        </g>
      );

    case "shower_glass":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} fill="#EAF3F8" fillOpacity={0.75} stroke="#3B7696" strokeWidth={1.05} />
          <line x1={x} y1={y} x2={cx} y2={cy} stroke={subStroke} strokeWidth={0.65} strokeDasharray="2 1.5" />
          <line x1={x + w} y1={y} x2={cx} y2={cy} stroke={subStroke} strokeWidth={0.65} strokeDasharray="2 1.5" />
          <line x1={x} y1={y + h} x2={cx} y2={cy} stroke={subStroke} strokeWidth={0.65} strokeDasharray="2 1.5" />
          <line x1={x + w} y1={y + h} x2={cx} y2={cy} stroke={subStroke} strokeWidth={0.65} strokeDasharray="2 1.5" />
          <circle cx={cx} cy={cy} r={2} fill="#FFFFFF" stroke={stroke} strokeWidth={0.8} />
        </g>
      );

    case "bathtub":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={Math.min(w, h) * 0.35} fill="#FFFFFF" stroke={stroke} strokeWidth={1.05} />
          <rect
            x={x + 2.5}
            y={y + 2.5}
            width={Math.max(4, w - 5)}
            height={Math.max(4, h - 5)}
            rx={Math.min(w, h) * 0.28}
            fill="#EEF6FA"
            stroke={subStroke}
            strokeWidth={0.8}
          />
          <circle cx={cx} cy={cy} r={1.3} fill={stroke} />
        </g>
      );

    case "staircase": {
      const horiz = w >= h;
      const majorSpan = horiz ? w : h;
      const minorSpan = horiz ? h : w;
      const steps = Math.max(7, Math.min(12, Math.round(majorSpan / 6.5)));
      const showUpText = majorSpan >= 28 && minorSpan >= 14;
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} fill="#F5F0E5" stroke={stroke} strokeWidth={1.1} />
          {horiz ? (
            <>
              {Array.from({ length: steps - 1 }).map((_, idx) => {
                const sx = x + ((idx + 1) * w) / steps;
                return <line key={idx} x1={sx} y1={y} x2={sx} y2={y + h} stroke={subStroke} strokeWidth={0.85} />;
              })}
              <circle cx={x + 4.5} cy={cy} r={1.8} fill="#8A6320" />
              <line x1={x + 4.5} y1={cy} x2={x + w - 4} y2={cy} stroke="#8A6320" strokeWidth={1.2} />
              <polyline
                points={`${x + w - 8.5},${cy - 3.2} ${x + w - 3.5},${cy} ${x + w - 8.5},${cy + 3.2}`}
                fill="none"
                stroke="#8A6320"
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {showUpText && (
                <>
                  <rect x={cx - 10} y={cy - 4.5} width={20} height={9} rx={2} fill="#FFFDF9" fillOpacity={0.92} />
                  <text
                    x={cx}
                    y={cy + 2.2}
                    textAnchor="middle"
                    fill="#6E4F19"
                    className="text-[6.2px] font-bold tracking-tight"
                  >
                    LÊN
                  </text>
                </>
              )}
            </>
          ) : (
            <>
              {Array.from({ length: steps - 1 }).map((_, idx) => {
                const sy = y + ((idx + 1) * h) / steps;
                return <line key={idx} x1={x} y1={sy} x2={x + w} y2={sy} stroke={subStroke} strokeWidth={0.85} />;
              })}
              <circle cx={cx} cy={y + h - 4.5} r={1.8} fill="#8A6320" />
              <line x1={cx} y1={y + h - 4.5} x2={cx} y2={y + 4} stroke="#8A6320" strokeWidth={1.2} />
              <polyline
                points={`${cx - 3.2},${y + 8.5} ${cx},${y + 3.5} ${cx + 3.2},${y + 8.5}`}
                fill="none"
                stroke="#8A6320"
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {showUpText && (
                <>
                  <rect x={cx - 10} y={cy - 4.5} width={20} height={9} rx={2} fill="#FFFDF9" fillOpacity={0.92} />
                  <text
                    x={cx}
                    y={cy + 2.2}
                    textAnchor="middle"
                    fill="#6E4F19"
                    className="text-[6.2px] font-bold tracking-tight"
                  >
                    LÊN
                  </text>
                </>
              )}
            </>
          )}
        </g>
      );
    }

    case "car_sedan":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={5} fill="#E9EEF4" stroke={stroke} strokeWidth={1.1} />
          <rect
            x={x + w * 0.22}
            y={y + h * 0.14}
            width={w * 0.52}
            height={h * 0.72}
            rx={3}
            fill="#D4E2EE"
            stroke={subStroke}
            strokeWidth={0.85}
          />
        </g>
      );

    case "pool_deck":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={4} fill="#CFEAF7" stroke="#2D7BA3" strokeWidth={1.2} />
          <rect
            x={x + 3}
            y={y + 3}
            width={Math.max(6, w - 6)}
            height={Math.max(6, h - 6)}
            rx={3}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.75}
            strokeWidth={0.9}
          />
        </g>
      );

    case "reception_desk":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={3} fill="#EFE6D5" stroke={stroke} strokeWidth={1.1} />
          <line x1={x + 3} y1={y + h * 0.35} x2={x + w - 3} y2={y + h * 0.35} stroke="#8A6320" strokeWidth={1} />
        </g>
      );

    case "workstation_pod":
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.8} fill="#FFFDF9" stroke={stroke} strokeWidth={0.95} />
          <line x1={x} y1={cy} x2={x + w} y2={cy} stroke="#8A6320" strokeWidth={1} />
          <line x1={x + w / 3} y1={y} x2={x + w / 3} y2={y + h} stroke={subStroke} strokeWidth={0.7} />
          <line x1={x + (2 * w) / 3} y1={y} x2={x + (2 * w) / 3} y2={y + h} stroke={subStroke} strokeWidth={0.7} />
        </g>
      );

    case "desk_chair":
    default:
      return (
        <g data-cad-fixture={kind}>
          <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#F9F4EA" stroke={stroke} strokeWidth={0.95} />
          <circle
            cx={cx}
            cy={rotationDeg === 0 ? y + h + 2.2 : rotationDeg === 180 ? y - 2.2 : cy}
            r={2.5}
            fill="#E7DFD0"
            stroke={subStroke}
            strokeWidth={0.75}
          />
        </g>
      );
  }
}

function CadWindowSymbol({
  win,
  originX,
  originY,
  pxPerMeter,
}: {
  win: BlueprintWindow;
  originX: number;
  originY: number;
  pxPerMeter: number;
}) {
  const orient = win.wallOrientation ?? win.orientation;
  const wx = Number.isFinite(win.mx) ? originX + win.mx * pxPerMeter : win.x;
  const wy = Number.isFinite(win.my) ? originY + win.my * pxPerMeter : win.y;
  const spanM =
    typeof win.widthM === "number" && Number.isFinite(win.widthM) && win.widthM > 0
      ? win.widthM
      : Number.isFinite(win.lengthM) && win.lengthM > 0
        ? win.lengthM
        : win.length / pxPerMeter;
  const wLen = Math.max(8, spanM * pxPerMeter);

  if (orient === "h") {
    const x1 = wx - wLen / 2;
    const x2 = wx + wLen / 2;
    return (
      <g data-cad-window={win.wallSide}>
        <rect x={x1} y={wy - 3.4} width={wLen} height={6.8} fill="#E6F4FC" stroke="#1B2230" strokeWidth={0.95} />
        <line x1={x1} y1={wy - 1.2} x2={x2} y2={wy - 1.2} stroke="#0284C7" strokeWidth={1.05} />
        <line x1={x1} y1={wy + 1.2} x2={x2} y2={wy + 1.2} stroke="#0284C7" strokeWidth={1.05} />
        <line x1={wx} y1={wy - 3.4} x2={wx} y2={wy + 3.4} stroke="#1B2230" strokeWidth={0.9} />
      </g>
    );
  }

  const y1 = wy - wLen / 2;
  const y2 = wy + wLen / 2;
  return (
    <g data-cad-window={win.wallSide}>
      <rect x={wx - 3.4} y={y1} width={6.8} height={wLen} fill="#E6F4FC" stroke="#1B2230" strokeWidth={0.95} />
      <line x1={wx - 1.2} y1={y1} x2={wx - 1.2} y2={y2} stroke="#0284C7" strokeWidth={1.05} />
      <line x1={wx + 1.2} y1={y1} x2={wx + 1.2} y2={y2} stroke="#0284C7" strokeWidth={1.05} />
      <line x1={wx - 3.4} y1={wy} x2={wx + 3.4} y2={wy} stroke="#1B2230" strokeWidth={0.9} />
    </g>
  );
}

function CadDoorSymbol({
  door,
  originX,
  originY,
  pxPerMeter,
}: {
  door: BlueprintDoor;
  originX: number;
  originY: number;
  pxPerMeter: number;
}) {
  const dx = Number.isFinite(door.mx) ? originX + door.mx * pxPerMeter : door.x;
  const dy = Number.isFinite(door.my) ? originY + door.my * pxPerMeter : door.y;
  const r = Math.max(
    8,
    Number.isFinite(door.widthM) && door.widthM > 0 ? door.widthM * pxPerMeter : door.width,
  );

  if (door.kind === "open") {
    if (door.orientation === "h") {
      return (
        <line
          data-cad-door="open"
          x1={dx - r / 2}
          y1={dy}
          x2={dx + r / 2}
          y2={dy}
          stroke="#7A8596"
          strokeWidth={0.95}
          strokeDasharray="3 3"
        />
      );
    }
    return (
      <line
        data-cad-door="open"
        x1={dx}
        y1={dy - r / 2}
        x2={dx}
        y2={dy + r / 2}
        stroke="#7A8596"
        strokeWidth={0.95}
        strokeDasharray="3 3"
      />
    );
  }

  if (door.kind === "sliding") {
    if (door.orientation === "h") {
      const x1 = dx - r / 2;
      const x2 = dx + r / 2;
      return (
        <g data-cad-door="sliding">
          <rect x={x1} y={dy - 2.8} width={r} height={5.6} fill="#EDF6FB" stroke="#1B2230" strokeWidth={0.85} />
          <line x1={x1 + 1} y1={dy - 1} x2={dx + r * 0.08} y2={dy - 1} stroke="#0284C7" strokeWidth={1.6} />
          <line x1={dx - r * 0.08} y1={dy + 1} x2={x2 - 1} y2={dy + 1} stroke="#0284C7" strokeWidth={1.6} />
        </g>
      );
    }
    const y1 = dy - r / 2;
    const y2 = dy + r / 2;
    return (
      <g data-cad-door="sliding">
        <rect x={dx - 2.8} y={y1} width={5.6} height={r} fill="#EDF6FB" stroke="#1B2230" strokeWidth={0.85} />
        <line x1={dx - 1} y1={y1 + 1} x2={dx - 1} y2={dy + r * 0.08} stroke="#0284C7" strokeWidth={1.6} />
        <line x1={dx + 1} y1={dy - r * 0.08} x2={dx + 1} y2={y2 - 1} stroke="#0284C7" strokeWidth={1.6} />
      </g>
    );
  }

  // Cửa bản lề xoay 90° chuẩn CAD ("swing" & "entry"), kẹp bán kính cung mở <= min(doorWidthPx, 46px)
  const swingR = Math.min(r, 46);
  if (door.orientation === "h") {
    const xStart = dx - r / 2;
    const xEnd = dx + r / 2;
    const hx = door.hingeSide === "start" ? xStart : xEnd;
    const cx = door.hingeSide === "start" ? hx + swingR : hx - swingR;
    const cy = dy;
    const ox = hx;
    const oy = dy + door.swingSign * swingR;
    const sweepFlag = (door.hingeSide === "start") === (door.swingSign === 1) ? 1 : 0;

    return (
      <g data-cad-door={door.kind}>
        <path
          d={`M ${cx} ${cy} A ${swingR} ${swingR} 0 0 ${sweepFlag} ${ox} ${oy}`}
          fill="rgba(198, 154, 75, 0.07)"
          stroke="#5A6678"
          strokeOpacity={0.82}
          strokeWidth={0.95}
          strokeDasharray="2.4 2"
        />
        <line
          x1={hx}
          y1={dy}
          x2={ox}
          y2={oy}
          stroke={door.kind === "entry" ? "#7C5616" : "#1B2230"}
          strokeWidth={door.kind === "entry" ? 2.2 : 1.75}
          strokeLinecap="round"
        />
        {door.kind === "entry" && (
          <polygon
            points={`${dx},${dy + door.swingSign * 6} ${dx - 4.5},${dy - door.swingSign * 7} ${dx + 4.5},${dy - door.swingSign * 7}`}
            fill="#8A6320"
          />
        )}
      </g>
    );
  }

  const yStart = dy - r / 2;
  const yEnd = dy + r / 2;
  const hy = door.hingeSide === "start" ? yStart : yEnd;
  const cx = dx;
  const cy = door.hingeSide === "start" ? hy + swingR : hy - swingR;
  const ox = dx + door.swingSign * swingR;
  const oy = hy;
  const sweepFlag = (door.hingeSide === "start") === (door.swingSign === 1) ? 0 : 1;

  return (
    <g data-cad-door={door.kind}>
      <path
        d={`M ${cx} ${cy} A ${swingR} ${swingR} 0 0 ${sweepFlag} ${ox} ${oy}`}
        fill="rgba(198, 154, 75, 0.07)"
        stroke="#5A6678"
        strokeOpacity={0.82}
        strokeWidth={0.95}
        strokeDasharray="2.4 2"
      />
      <line
        x1={dx}
        y1={hy}
        x2={ox}
        y2={oy}
        stroke={door.kind === "entry" ? "#7C5616" : "#1B2230"}
        strokeWidth={door.kind === "entry" ? 2.2 : 1.75}
        strokeLinecap="round"
      />
      {door.kind === "entry" && (
        <polygon
          points={`${dx + door.swingSign * 6},${dy} ${dx - door.swingSign * 7},${dy - 4.5} ${dx - door.swingSign * 7},${dy + 4.5}`}
          fill="#8A6320"
        />
      )}
    </g>
  );
}

export function FloorPlanExplorer({
  area,
  bedrooms,
  bathrooms,
  propertyType,
  floors,
  direction,
  title,
  roomImages,
  linkedRooms,
  has3dTour,
  onOpenTourRoom,
  customBlueprint,
}: {
  area: number;
  bedrooms: number;
  bathrooms: number;
  propertyType?: PropertyType;
  floors?: number;
  floorLevel?: number;
  direction?: string;
  title?: string;
  roomImages?: string[];
  linkedRooms?: LinkedRoomPhoto[];
  has3dTour?: boolean;
  onOpenTourRoom?: (roomIndex: number) => void;
  customBlueprint?: ArchitecturalBlueprint;
}) {
  const [floorLevel, setFloorLevel] = useState<1 | 2>(1);
  const [customFloorIdx, setCustomFloorIdx] = useState<number>(0);

  const customLevels: BlueprintFloorLevel[] = useMemo(
    () => (customBlueprint?.levels && customBlueprint.levels.length > 0 ? customBlueprint.levels : []),
    [customBlueprint],
  );
  const isCustomMultiFloor = customLevels.length > 1;
  const safeCustomFloorIdx =
    customLevels.length > 0 ? Math.min(customFloorIdx, customLevels.length - 1) : 0;

  const blueprint = useMemo(() => {
    if (customBlueprint) {
      if (customLevels.length > 0) {
        const lvl = customLevels[safeCustomFloorIdx];
        const geom = computeSvgTransform(lvl.widthM, lvl.depthM);
        const lvlWallSpans =
          lvl.customWalls.length > 0
            ? buildWallSpansFromCustomWalls(lvl.customWalls, geom.originX, geom.originY, geom.pxPerMeter)
            : safeCustomFloorIdx === 0
              ? customBlueprint.wallSpans
              : [];
        return {
          ...customBlueprint,
          floorLevel: lvl.level,
          totalFloors: customLevels.length,
          floorLabel: lvl.label,
          widthM: lvl.widthM,
          depthM: lvl.depthM,
          svgWidth: geom.svgWidth,
          svgHeight: geom.svgHeight,
          originX: geom.originX,
          originY: geom.originY,
          pxPerMeter: geom.pxPerMeter,
          rooms: lvl.rooms,
          doors: lvl.doors,
          windows: lvl.windows,
          fixtures: lvl.fixtures,
          customWalls: lvl.customWalls,
          wallSpans: lvlWallSpans,
          sourceImageUrl: lvl.sourceImageUrl ?? customBlueprint.sourceImageUrl,
          cropBox: lvl.cropBox ?? (safeCustomFloorIdx === 0 ? customBlueprint.cropBox : undefined),
          wallHeightM: lvl.wallHeightM ?? customBlueprint.wallHeightM,
        };
      }
      return customBlueprint;
    }
    return generateArchitecturalBlueprint({
      area,
      bedrooms,
      bathrooms,
      propertyType,
      floors,
      floorLevel,
    });
  }, [
    customBlueprint,
    customLevels,
    safeCustomFloorIdx,
    area,
    bedrooms,
    bathrooms,
    propertyType,
    floors,
    floorLevel,
  ]);

  const hasCustomBlueprint = Boolean(blueprint.isCustomUploaded);
  const hasOriginalBlueprint = Boolean(blueprint.isCustomUploaded && blueprint.sourceImageUrl);
  const totalCustomRoomsCount = isCustomMultiFloor
    ? customLevels.reduce((sum, l) => sum + l.rooms.length, 0)
    : blueprint.rooms.length;
  const customWallCount = isCustomMultiFloor
    ? customLevels.reduce((sum, l) => sum + l.customWalls.length, 0)
    : (blueprint.customWalls?.length ?? blueprint.wallSpans.length);
  const totalBlueprintArea = Math.max(
    1,
    Math.round((blueprint.rooms.reduce((sum, r) => sum + r.areaM2, 0) || area) * 10) / 10,
  );
  const floorAreaDisplay = Math.round(blueprint.floorAreaM2 ?? totalBlueprintArea);
  const isMultiFloorGenerated =
    !hasCustomBlueprint &&
    (propertyType === "nha-pho" ||
      (propertyType === "biet-thu" && (blueprint.totalFloors >= 2 || (floors ?? 1) >= 2))) &&
    floorAreaDisplay < Math.round(area);

  const rooms = blueprint.rooms;
  const [selectedId, setSelectedId] = useState<string>(rooms[0]?.id ?? "living");
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [unit, setUnit] = useState<"m2" | "ft2">("m2");
  const [showDims, setShowDims] = useState(true);
  const [viewMode, setViewMode] = useState<"original" | "2d" | "3d">("2d");
  const [startPreset3D, setStartPreset3D] = useState<DollhouseCameraPreset>("isometric");
  const [underlayOpacity, setUnderlayOpacity] = useState<0 | 0.35 | 0.65>(0);

  const effectiveViewMode: "original" | "2d" | "3d" =
    viewMode === "original" && !hasOriginalBlueprint ? "2d" : viewMode;

  const activeCropBox = blueprint.cropBox;
  const hasSubCrop = Boolean(
    activeCropBox &&
      activeCropBox.w > 0.04 &&
      activeCropBox.h > 0.04 &&
      (activeCropBox.w < 0.98 || activeCropBox.h < 0.98 || activeCropBox.x > 0.01 || activeCropBox.y > 0.01),
  );

  const handleSelectCustomFloor = (idx: number) => {
    setCustomFloorIdx(idx);
    const firstRoom = customLevels[idx]?.rooms[0];
    if (firstRoom) {
      setSelectedId(firstRoom.id);
    }
  };

  const allMultiFloorRooms = useMemo(
    () => (isCustomMultiFloor ? customLevels.flatMap((l) => l.rooms) : rooms),
    [isCustomMultiFloor, customLevels, rooms],
  );
  const allMultiFloorFixtures = useMemo(
    () => (isCustomMultiFloor ? customLevels.flatMap((l) => l.fixtures) : blueprint.fixtures),
    [isCustomMultiFloor, customLevels, blueprint.fixtures],
  );

  const searchRooms = effectiveViewMode === "3d" && isCustomMultiFloor ? allMultiFloorRooms : rooms;
  const foundIndex = searchRooms.findIndex((r) => r.id === selectedId);
  const selectedIndex = foundIndex >= 0 ? foundIndex : 0;
  const selected = searchRooms[selectedIndex] ?? rooms[0];
  const selectedCleanName = selected ? cleanRoomDisplayName(selected) : "Phòng khách";

  const selectedFixtures = useMemo(
    () =>
      selected
        ? (effectiveViewMode === "3d" && isCustomMultiFloor ? allMultiFloorFixtures : blueprint.fixtures).filter(
            (f) => f.roomId === selected.id,
          )
        : [],
    [effectiveViewMode, isCustomMultiFloor, allMultiFloorFixtures, blueprint.fixtures, selected],
  );

  const selectedMedia = useMemo(
    () => (selected ? resolveRoomMedia(selected, selectedIndex, roomImages, linkedRooms) : null),
    [selected, selectedIndex, roomImages, linkedRooms],
  );

  const formatArea = (m2: number) =>
    unit === "m2" ? `${m2.toLocaleString("vi-VN")} m²` : `${Math.round(m2 * 10.764).toLocaleString("en-US")} ft²`;

  const handleOpenRoomMedia = (mode: "tour360" | "photos", tourSceneIndex: number, photoIndex: number) => {
    if (mode === "tour360" && onOpenTourRoom) {
      onOpenTourRoom(tourSceneIndex);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("ancu:open-media", {
          detail: { mode, sceneIndex: tourSceneIndex, photoIndex },
        }),
      );
    }
  };

  const open3DWithPreset = (preset: DollhouseCameraPreset) => {
    setStartPreset3D(preset);
    setViewMode("3d");
  };

  const envX1 = blueprint.originX;
  const envY1 = blueprint.originY;
  const envW = blueprint.widthM * blueprint.pxPerMeter;
  const envH = blueprint.depthM * blueprint.pxPerMeter;
  const envX2 = envX1 + envW;
  const envY2 = envY1 + envH;
  const compassDeg = directionToCompassDeg(direction);

  const hasCustomWalls = Boolean(blueprint.customWalls && blueprint.customWalls.length > 0);
  const punchedCustomWalls = useMemo(() => {
    if (!blueprint.customWalls || blueprint.customWalls.length === 0) {
      return null;
    }
    return buildPunchedCustomWallsSvg(
      blueprint.customWalls,
      blueprint.doors,
      blueprint.windows,
      blueprint.originX,
      blueprint.originY,
      blueprint.pxPerMeter,
    );
  }, [
    blueprint.customWalls,
    blueprint.doors,
    blueprint.windows,
    blueprint.originX,
    blueprint.originY,
    blueprint.pxPerMeter,
  ]);

  const roomVisualGeometry = useMemo(
    () =>
      rooms.map((r) => ({
        room: r,
        svgX: Number.isFinite(r.mx) ? blueprint.originX + r.mx * blueprint.pxPerMeter : r.x,
        svgY: Number.isFinite(r.my) ? blueprint.originY + r.my * blueprint.pxPerMeter : r.y,
        svgW: Number.isFinite(r.mw) && r.mw > 0 ? r.mw * blueprint.pxPerMeter : r.w,
        svgH: Number.isFinite(r.md) && r.md > 0 ? r.md * blueprint.pxPerMeter : r.h,
        polyPoints: getRoomSvgPolygonPoints(r, blueprint.originX, blueprint.originY, blueprint.pxPerMeter),
        anchor: computeRoomLabelAnchor(r, blueprint.originX, blueprint.originY, blueprint.pxPerMeter),
      })),
    [rooms, blueprint.originX, blueprint.originY, blueprint.pxPerMeter],
  );

  // Bố trí nhãn phòng chống chồng đè (greedy collision-aware) cho Mặt bằng 2D CAD SVG
  const placed2DLabels = useMemo(
    () =>
      computeGreedyFloorPlanLabels(roomVisualGeometry, {
        selectedId: selected?.id,
        hoveredId: hoveredRoomId,
        showDims,
        formatArea: (m2) =>
          unit === "m2"
            ? `${m2.toLocaleString("vi-VN")} m²`
            : `${Math.round(m2 * 10.764).toLocaleString("en-US")} ft²`,
        canvasW: blueprint.svgWidth,
        canvasH: blueprint.svgHeight,
        originX: blueprint.originX,
        originY: blueprint.originY,
        pxPerMeter: blueprint.pxPerMeter,
        allowRotated: true,
      }),
    [
      roomVisualGeometry,
      selected?.id,
      hoveredRoomId,
      showDims,
      unit,
      blueprint.svgWidth,
      blueprint.svgHeight,
      blueprint.originX,
      blueprint.originY,
      blueprint.pxPerMeter,
    ],
  );

  const active2DFloatingTooltip = useMemo(() => {
    const focusId = hoveredRoomId ?? selected?.id;
    if (!focusId) return null;
    const placed = placed2DLabels.get(focusId);
    if (!placed || placed.tier === "full") return null;
    return placed;
  }, [hoveredRoomId, selected?.id, placed2DLabels]);

  // Bố trí nhãn phòng chống chồng đè cho chế độ xem Bản vẽ gốc (quy đổi trên khung chuẩn 600px)
  const originalOverlayLayout = useMemo(() => {
    const refW = 600;
    const safeW = Math.max(2, blueprint.widthM);
    const safeD = Math.max(2, blueprint.depthM);
    const pxPerM = refW / safeW;
    const refH = safeD * pxPerM;
    const origGeoms = rooms.map((r) => ({
      room: r,
      anchor: computeRoomLabelAnchor(r, 0, 0, pxPerM),
    }));
    const map = computeGreedyFloorPlanLabels(origGeoms, {
      selectedId: selected?.id,
      hoveredId: hoveredRoomId,
      showDims: false,
      formatArea: (m2) =>
        unit === "m2"
          ? `${m2.toLocaleString("vi-VN")} m²`
          : `${Math.round(m2 * 10.764).toLocaleString("en-US")} ft²`,
      canvasW: refW,
      canvasH: refH,
      originX: 0,
      originY: 0,
      pxPerMeter: pxPerM,
      allowRotated: false,
    });
    return { map, refW, refH };
  }, [rooms, blueprint.widthM, blueprint.depthM, selected?.id, hoveredRoomId, unit]);

  // Ensure every custom stair shaft room renders crisp CAD stair treads + "LÊN" arrow even if fixture list omitted it
  const renderedFixtures = useMemo(() => {
    const base = blueprint.fixtures.map((f) => ({
      ...f,
      x: Number.isFinite(f.mx) ? blueprint.originX + f.mx * blueprint.pxPerMeter : f.x,
      y: Number.isFinite(f.my) ? blueprint.originY + f.my * blueprint.pxPerMeter : f.y,
      w: Number.isFinite(f.mw) && f.mw > 0 ? f.mw * blueprint.pxPerMeter : f.w,
      h: Number.isFinite(f.md) && f.md > 0 ? f.md * blueprint.pxPerMeter : f.h,
    }));
    if (!hasCustomBlueprint) return base;

    const existingStairRooms = new Set(base.filter((f) => f.kind === "staircase").map((f) => f.roomId));
    const extras: BlueprintFixture[] = [];
    for (const r of rooms) {
      if (existingStairRooms.has(r.id)) continue;
      if (r.zone !== "circulation") continue;
      const isPureStairLobby =
        /sảnh\s*thang/i.test(r.name) && !/cầu\s*thang/i.test(r.name) && !/stair/i.test(r.id);
      if (isPureStairLobby) continue;
      if (!/cầu thang|stair|thang bộ|hopper/i.test(`${r.name} ${r.id}`)) continue;
      const box = computeLargestInscribedRect(r.polygon, { mx: r.mx, my: r.my, mw: r.mw, md: r.md });
      const pad = Math.min(0.14, Math.min(box.mw, box.md) * 0.1);
      const sw = Math.max(0.6, box.mw - pad * 2);
      const sd = Math.max(0.6, box.md - pad * 2);
      const smx = box.mx + (box.mw - sw) / 2;
      const smy = box.my + (box.md - sd) / 2;
      extras.push({
        id: `fx-auto-stair-${r.id}`,
        roomId: r.id,
        kind: "staircase",
        label: "Cầu thang bộ liên tầng",
        spec: "Bậc gỗ sồi 38mm & lan can kính cường lực",
        mx: smx,
        my: smy,
        mw: sw,
        md: sd,
        x: blueprint.originX + smx * blueprint.pxPerMeter,
        y: blueprint.originY + smy * blueprint.pxPerMeter,
        w: sw * blueprint.pxPerMeter,
        h: sd * blueprint.pxPerMeter,
        rotationDeg: sw >= sd ? 0 : 90,
      });
    }
    return extras.length > 0 ? [...base, ...extras] : base;
  }, [
    blueprint.fixtures,
    blueprint.originX,
    blueprint.originY,
    blueprint.pxPerMeter,
    hasCustomBlueprint,
    rooms,
  ]);

  const underlayImageRect = useMemo(() => {
    if (hasSubCrop && activeCropBox) {
      return {
        x: envX1 - (activeCropBox.x / activeCropBox.w) * envW,
        y: envY1 - (activeCropBox.y / activeCropBox.h) * envH,
        w: envW / activeCropBox.w,
        h: envH / activeCropBox.h,
      };
    }
    return { x: envX1, y: envY1, w: envW, h: envH };
  }, [hasSubCrop, activeCropBox, envX1, envY1, envW, envH]);

  return (
    <section className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <LayoutGrid className="size-5 shrink-0 text-brand" aria-hidden />
              <span>Mặt bằng 2D tương tác &amp; Nội thất 3D</span>
            </h2>
            {hasOriginalBlueprint ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D4B06A]/70 bg-[#FAF3E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E4F19]">
                <Sparkles className="size-3 text-[#8A6320]" aria-hidden />
                <span>
                  Dựng từ bản vẽ tải lên
                  {isCustomMultiFloor ? ` · ${customLevels.length} tầng` : ""} · {totalCustomRoomsCount} phòng ·{" "}
                  {customWallCount} đoạn tường
                </span>
              </span>
            ) : (
              <span className="rounded-full border border-[#D4B06A]/60 bg-[#FAF3E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E4F19]">
                Chuẩn CAD · {blueprint.archetypeLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {effectiveViewMode === "original"
              ? "Đối chiếu trực tiếp bản vẽ gốc tải lên với các vùng phòng đã tách — chạm từng khung phòng để xem chi tiết"
              : effectiveViewMode === "2d"
                ? "Bản vẽ kỹ thuật đầy đủ cửa mở, thiết bị bếp/vệ sinh & nội thất tỷ lệ thực — chạm từng phòng để xem chi tiết"
                : "Bấm vào bất kỳ phòng hoặc món đồ nội thất nào để đi vào bên trong xoay 360° và tra cứu vật liệu bàn giao"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sleek Original <-> 2D <-> 3D Mode Switcher */}
          <div
            role="tablist"
            aria-label="Chế độ xem mặt bằng"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface-2 p-1 text-xs font-semibold"
          >
            {hasOriginalBlueprint && (
              <button
                id="floorplan-tab-original"
                type="button"
                role="tab"
                aria-selected={effectiveViewMode === "original"}
                aria-controls="floorplan-panel"
                onClick={() => setViewMode("original")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                  effectiveViewMode === "original"
                    ? "bg-foreground text-background shadow-sm"
                    : "text-foreground hover:bg-surface",
                )}
              >
                <FileImage className="size-3.5" aria-hidden />
                Bản vẽ gốc
              </button>
            )}
            <button
              id="floorplan-tab-2d"
              type="button"
              role="tab"
              aria-selected={effectiveViewMode === "2d"}
              aria-controls="floorplan-panel"
              onClick={() => setViewMode("2d")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                effectiveViewMode === "2d"
                  ? "bg-foreground text-background shadow-sm"
                  : "text-foreground hover:bg-surface",
              )}
            >
              <LayoutGrid className="size-3.5" aria-hidden />
              {hasOriginalBlueprint ? "Mặt bằng số hóa 2D" : "Mặt bằng 2D"}
            </button>
            <button
              id="floorplan-tab-3d"
              type="button"
              role="tab"
              aria-selected={effectiveViewMode === "3d"}
              aria-controls="floorplan-panel"
              onClick={() => open3DWithPreset("isometric")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                effectiveViewMode === "3d"
                  ? "bg-brand text-white shadow-sm"
                  : "bg-[#F6EFE0] text-[#1E1910] hover:bg-[#EFE2C6]",
              )}
            >
              <Box className="size-3.5" aria-hidden />
              Mô hình 3D (WebGL)
            </button>
          </div>

          {effectiveViewMode === "2d" && (
            <button
              type="button"
              aria-pressed={showDims}
              onClick={() => setShowDims((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                showDims ? "border-brand bg-brand-soft text-brand-strong" : "border-border text-muted",
              )}
            >
              <Ruler className="size-3.5" aria-hidden /> Kích thước
            </button>
          )}

          <div className="inline-flex rounded-full border border-border bg-background p-0.5 text-xs font-semibold">
            {(["m2", "ft2"] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => setUnit(u)}
                className={cn(
                  "rounded-full px-2.5 py-1 transition",
                  unit === u ? "bg-foreground text-background" : "text-muted hover:text-foreground",
                )}
              >
                {u === "m2" ? "m²" : "ft²"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bộ chuyển tầng cho bản vẽ nhiều tầng người dùng tải lên (Bản vẽ gốc & 2D) */}
      {isCustomMultiFloor && effectiveViewMode !== "3d" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4B06A]/45 bg-[#FAF5E9] px-3.5 py-2 dark:bg-surface-2/80">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C4114] dark:text-foreground">
            <Layers className="size-3.5 text-[#8A6320]" aria-hidden />
            <span>
              {blueprint.floorLabel} ({blueprint.widthM.toLocaleString("vi-VN")}m ×{" "}
              {blueprint.depthM.toLocaleString("vi-VN")}m · {rooms.length} phòng)
            </span>
          </span>
          <div
            role="group"
            aria-label="Chọn mặt bằng tầng của bản vẽ tải lên"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface p-0.5 text-xs font-semibold"
          >
            {customLevels.map((lvl, idx) => (
              <button
                key={`custom-floor-tab-${lvl.level}`}
                type="button"
                aria-pressed={safeCustomFloorIdx === idx}
                onClick={() => handleSelectCustomFloor(idx)}
                className={cn(
                  "rounded-full px-3 py-1 transition",
                  safeCustomFloorIdx === idx
                    ? "bg-brand text-white shadow-sm"
                    : "text-foreground hover:bg-surface-2",
                )}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bộ chuyển tầng dành riêng cho Nhà phố nhiều tầng (chỉ hiển thị cho bản vẽ mặc định) */}
      {propertyType === "nha-pho" && !hasCustomBlueprint && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface-2/70 px-3.5 py-2">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Layers className="size-3.5 text-brand" aria-hidden />
              <span>{blueprint.floorLabel}</span>
            </span>
            {isMultiFloorGenerated && (
              <p className="text-[11px] font-medium text-muted">
                Diện tích sàn tầng: ~{formatArea(floorAreaDisplay)} · Tổng diện tích sử dụng:{" "}
                {formatArea(area)}
              </p>
            )}
          </div>
          <div
            role="group"
            aria-label="Chọn mặt bằng tầng nhà phố"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              aria-pressed={floorLevel === 1}
              onClick={() => setFloorLevel(1)}
              className={cn(
                "rounded-full px-3 py-1 transition",
                floorLevel === 1 ? "bg-brand text-white shadow-sm" : "text-foreground hover:bg-surface-2",
              )}
            >
              Tầng trệt
            </button>
            <button
              type="button"
              aria-pressed={floorLevel === 2}
              onClick={() => setFloorLevel(2)}
              className={cn(
                "rounded-full px-3 py-1 transition",
                floorLevel === 2 ? "bg-brand text-white shadow-sm" : "text-foreground hover:bg-surface-2",
              )}
            >
              Tầng lầu điển hình
            </button>
          </div>
        </div>
      )}

      {/* Nhãn diện tích sàn tầng vs tổng diện tích sử dụng cho Biệt thự nhiều tầng */}
      {propertyType === "biet-thu" && isMultiFloorGenerated && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface-2/70 px-3.5 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Layers className="size-3.5 text-brand" aria-hidden />
            <span>
              {blueprint.floorLabel} ({blueprint.totalFloors} tầng)
            </span>
          </span>
          <span className="text-[11px] font-medium text-muted">
            Diện tích sàn tầng: ~{formatArea(floorAreaDisplay)} · Tổng diện tích sử dụng:{" "}
            {formatArea(area)}
          </span>
        </div>
      )}

      {/* Interactive Original / 2D CAD Blueprint / Lazy-Mounted Real-Time 3D ArchViz Interior Explorer */}
      <div
        id="floorplan-panel"
        role="tabpanel"
        aria-labelledby={
          effectiveViewMode === "original"
            ? "floorplan-tab-original"
            : effectiveViewMode === "2d"
              ? "floorplan-tab-2d"
              : "floorplan-tab-3d"
        }
      >
        {effectiveViewMode === "original" && blueprint.sourceImageUrl ? (
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-border bg-[#FAF7F0] p-3 text-[#18202B]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 text-xs text-[#475262]">
              <span className="font-semibold text-[#1C232E]">
                {blueprint.extractionSummary ||
                  `Ảnh bản vẽ gốc đối chiếu 1:1 (${blueprint.widthM}m × ${blueprint.depthM}m)`}
              </span>
              {typeof blueprint.extractionConfidence === "number" && (
                <span className="rounded-full border border-[#D4B06A]/60 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#6E4F19]">
                  Độ tin cậy nhận diện {blueprint.extractionConfidence}%
                </span>
              )}
            </div>

            <div className="mx-auto flex w-full items-center justify-center overflow-hidden rounded-xl border border-[#DFD6C4] bg-white p-2">
              <div
                className="relative w-full max-w-[640px] overflow-hidden rounded-lg bg-[#FAF7F0]"
                style={{ aspectRatio: `${blueprint.widthM} / ${blueprint.depthM}` }}
              >
                {hasSubCrop && activeCropBox ? (
                  /* Cắt chính xác vùng mặt bằng tầng theo `cropBox` chuẩn hóa [0..1] (hỗ trợ bản vẽ nhiều tầng xếp chung 1 ảnh!) */
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={blueprint.sourceImageUrl}
                    alt={`Bản vẽ mặt bằng gốc – ${blueprint.floorLabel} – ${title || `${area} m²`}`}
                    style={{
                      position: "absolute",
                      width: `${(1 / activeCropBox.w) * 100}%`,
                      height: `${(1 / activeCropBox.h) * 100}%`,
                      left: `${-(activeCropBox.x / activeCropBox.w) * 100}%`,
                      top: `${-(activeCropBox.y / activeCropBox.h) * 100}%`,
                      maxWidth: "none",
                    }}
                    className="select-none opacity-95"
                  />
                ) : (
                  <Image
                    src={blueprint.sourceImageUrl}
                    alt={`Bản vẽ mặt bằng gốc – ${title || `${area} m²`}`}
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 640px"
                    className="object-fill opacity-95"
                  />
                )}
                {/* Lớp SVG đa giác phòng & tường kết cấu đã trích xuất đè chuẩn 1:1 lên bản vẽ gốc */}
                <svg
                  viewBox={`0 0 ${blueprint.widthM} ${blueprint.depthM}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                >
                  {rooms.map((r) => {
                    const active = r.id === selected?.id;
                    const hovered = r.id === hoveredRoomId;
                    if (r.polygon && r.polygon.length >= 3) {
                      const pts = r.polygon.map((pt) => `${pt.x},${pt.y}`).join(" ");
                      return (
                        <polygon
                          key={`orig-poly-${r.id}`}
                          points={pts}
                          fill={
                            active
                              ? "rgba(198, 154, 75, 0.22)"
                              : hovered
                                ? "rgba(198, 154, 75, 0.16)"
                                : "rgba(250, 247, 240, 0.12)"
                          }
                          stroke={active ? "#8A6320" : "rgba(28, 35, 46, 0.38)"}
                          strokeWidth={active ? 0.09 : 0.045}
                        />
                      );
                    }
                    return (
                      <rect
                        key={`orig-poly-${r.id}`}
                        x={r.mx}
                        y={r.my}
                        width={r.mw}
                        height={r.md}
                        fill={
                          active
                            ? "rgba(198, 154, 75, 0.22)"
                            : hovered
                              ? "rgba(198, 154, 75, 0.16)"
                              : "rgba(250, 247, 240, 0.12)"
                        }
                        stroke={active ? "#8A6320" : "rgba(28, 35, 46, 0.35)"}
                        strokeWidth={active ? 0.09 : 0.045}
                      />
                    );
                  })}
                  {blueprint.customWalls &&
                    blueprint.customWalls.map((cw) => (
                      <line
                        key={`orig-wall-${cw.id}`}
                        x1={cw.x1M}
                        y1={cw.y1M}
                        x2={cw.x2M}
                        y2={cw.y2M}
                        stroke={cw.isExterior ? "#B45309" : "#D97706"}
                        strokeOpacity={cw.isExterior ? 0.62 : 0.48}
                        strokeWidth={cw.isExterior ? 0.11 : 0.075}
                        strokeLinecap="square"
                      />
                    ))}
                </svg>
                {/* Khung phòng đa giác tương tác đè chính xác tỷ lệ trên bản vẽ gốc (nhãn chống chồng đè) */}
                {roomVisualGeometry.map(({ room: r }) => {
                  const active = r.id === selected?.id;
                  const placed = originalOverlayLayout.map.get(r.id);
                  const hasPoly = Boolean(r.polygon && r.polygon.length >= 3);
                  const clipPolyCss =
                    hasPoly && r.polygon
                      ? `polygon(${r.polygon
                          .map(
                            (pt) =>
                              `${((pt.x / blueprint.widthM) * 100).toFixed(2)}% ${((pt.y / blueprint.depthM) * 100).toFixed(2)}%`,
                          )
                          .join(", ")})`
                      : undefined;

                  if (hasPoly && clipPolyCss) {
                    return (
                      <button
                        key={`orig-${r.id}`}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${cleanRoomDisplayName(r)} · ${formatArea(r.areaM2)}`}
                        onClick={() => setSelectedId(r.id)}
                        onMouseEnter={() => setHoveredRoomId(r.id)}
                        onMouseLeave={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                        onFocus={() => setHoveredRoomId(r.id)}
                        onBlur={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                        style={{ clipPath: clipPolyCss }}
                        className={cn(
                          "absolute inset-0 transition focus:outline-none focus:ring-2 focus:ring-[#8A6320]",
                          active ? "z-20 bg-[#C69A4B]/10" : "z-10 hover:bg-[#C69A4B]/14",
                        )}
                      />
                    );
                  }

                  const leftPct = (r.mx / blueprint.widthM) * 100;
                  const topPct = (r.my / blueprint.depthM) * 100;
                  const widthPct = (r.mw / blueprint.widthM) * 100;
                  const heightPct = (r.md / blueprint.depthM) * 100;
                  return (
                    <button
                      key={`orig-${r.id}`}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${cleanRoomDisplayName(r)} · ${formatArea(r.areaM2)}`}
                      onClick={() => setSelectedId(r.id)}
                      onMouseEnter={() => setHoveredRoomId(r.id)}
                      onMouseLeave={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                      onFocus={() => setHoveredRoomId(r.id)}
                      onBlur={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                      }}
                      className={cn(
                        "absolute border transition focus:outline-none focus:ring-2 focus:ring-[#8A6320]",
                        active
                          ? "z-20 border-2 border-[#8A6320] bg-[#C69A4B]/16 shadow-sm"
                          : "z-10 border-transparent hover:border-[#8A6320]/80 hover:bg-[#C69A4B]/12",
                      )}
                    >
                      {!placed && <span className="sr-only">{r.shortLabel}</span>}
                    </button>
                  );
                })}
                {/* Lớp nhãn chống chồng đè (full / compact / micro / pin + tooltip) đặt trên khung bản vẽ gốc */}
                {roomVisualGeometry.map(({ room: r }) => {
                  const placed = originalOverlayLayout.map.get(r.id);
                  if (!placed) return null;
                  const active = r.id === selected?.id;
                  const hovered = r.id === hoveredRoomId;
                  const leftPct = (placed.cx / originalOverlayLayout.refW) * 100;
                  const topPct = (placed.cy / originalOverlayLayout.refH) * 100;

                  if (placed.tier === "pin") {
                    return (
                      <button
                        key={`orig-lbl-${r.id}`}
                        type="button"
                        aria-label={`${placed.fullLabel} · ${placed.areaLabel}`}
                        onClick={() => setSelectedId(r.id)}
                        onMouseEnter={() => setHoveredRoomId(r.id)}
                        onMouseLeave={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                        style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                        className={cn(
                          "absolute z-30 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm transition",
                          active || hovered ? "scale-125 bg-[#8A6320]" : "bg-[#1C232E]",
                        )}
                      />
                    );
                  }

                  return (
                    <span
                      key={`orig-lbl-${r.id}`}
                      aria-hidden="true"
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className={cn(
                        "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 truncate rounded-md font-bold shadow-xs backdrop-blur-xs",
                        active ? "z-30 bg-[#1C232E] text-white" : "z-20 bg-white/92 text-[#161D27]",
                        placed.tier === "micro"
                          ? "px-1 py-0.5 text-[9px]"
                          : "max-w-[42%] px-1.5 py-0.5 text-[10px]",
                      )}
                    >
                      {placed.tier === "full"
                        ? `${placed.displayLabel} · ${placed.areaLabel}`
                        : placed.displayLabel}
                    </span>
                  );
                })}
                {(() => {
                  const focusId = hoveredRoomId ?? selected?.id;
                  const placed = focusId ? originalOverlayLayout.map.get(focusId) : undefined;
                  if (!placed || placed.tier === "full") return null;
                  const leftPct = Math.max(16, Math.min(84, (placed.cx / originalOverlayLayout.refW) * 100));
                  const topPct = (placed.cy / originalOverlayLayout.refH) * 100;
                  const placeBelow = topPct < 18;
                  return (
                    <span
                      aria-hidden="true"
                      style={{
                        left: `${leftPct}%`,
                        top: `${placeBelow ? topPct + 6 : topPct - 6}%`,
                      }}
                      className={cn(
                        "pointer-events-none absolute z-40 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#D4B06A] bg-[#161D27] px-2 py-0.5 text-[10px] font-bold text-white shadow-md",
                        placeBelow ? "translate-y-1" : "-translate-y-full",
                      )}
                    >
                      {placed.fullLabel} · {placed.areaLabel}
                    </span>
                  );
                })()}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9] pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {rooms.map((r) => {
                  const isSel = r.id === selected?.id;
                  return (
                    <button
                      key={`orig-pill-${r.id}`}
                      type="button"
                      aria-pressed={isSel}
                      onClick={() => setSelectedId(r.id)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                        isSel
                          ? "border-[#8A6320] bg-[#1C232E] text-white shadow-xs"
                          : "border-[#D8D0BE] bg-white/90 text-[#222A36] hover:border-[#8A6320]",
                      )}
                    >
                      {r.shortLabel} · {formatArea(r.areaM2)}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode("2d")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D0BE] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1C232E] shadow-xs transition hover:border-[#8A6320]"
                >
                  <LayoutGrid className="size-3.5" aria-hidden />
                  <span>Xem mặt bằng số hóa 2D</span>
                </button>
                <button
                  type="button"
                  onClick={() => open3DWithPreset("isometric")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#161C24] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                >
                  <Box className="size-3.5" aria-hidden />
                  <span>Xem mô hình 3D dựng tự động →</span>
                </button>
              </div>
            </div>
          </div>
        ) : effectiveViewMode === "2d" ? (
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-border bg-[#FAF7F0] p-3 text-[#18202B]">
            {hasOriginalBlueprint && blueprint.sourceImageUrl && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD6C4] bg-white/90 px-3 py-1.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C232E]">
                  <FileImage className="size-3.5 text-[#8A6320]" aria-hidden />
                  <span>Đối chiếu bản vẽ số hóa 2D tỷ lệ 1:1</span>
                </span>
                <div
                  role="group"
                  aria-label="Nền bản vẽ gốc"
                  className="inline-flex flex-wrap items-center gap-1.5"
                >
                  <span className="text-[11px] font-semibold text-[#475262]">Nền bản vẽ gốc:</span>
                  {(
                    [
                      { value: 0, label: "Tắt" },
                      { value: 0.35, label: "35%" },
                      { value: 0.65, label: "65%" },
                    ] as const
                  ).map((opt) => {
                    const isSelected = underlayOpacity === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setUnderlayOpacity(opt.value)}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition",
                          isSelected
                            ? "border-[#1C232E] bg-[#1C232E] text-white shadow-xs"
                            : "border-[#D8D0BE] bg-[#FAF7F0] text-[#1C232E] hover:border-[#8A6320]",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <svg
              viewBox={`0 0 ${blueprint.svgWidth} ${blueprint.svgHeight}`}
              className="w-full select-none"
              role="group"
              aria-label={
                isMultiFloorGenerated
                  ? `Mặt bằng 2D diện tích sàn tầng ~${floorAreaDisplay} m² (tổng ${area} m²)`
                  : `Mặt bằng 2D diện tích ${area} m²`
              }
            >
              <defs>
                <pattern id="fp-cad-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1F2937" strokeOpacity="0.055" strokeWidth="0.8" />
                </pattern>
                <pattern id="cad-oak-plank" width="24" height="7" patternUnits="userSpaceOnUse">
                  <rect width="24" height="7" fill="#FBF7EE" />
                  <line x1="0" y1="6.7" x2="24" y2="6.7" stroke="#E4D8C1" strokeWidth="0.5" />
                  <line x1="12" y1="0" x2="12" y2="3.5" stroke="#E8DEC9" strokeWidth="0.45" />
                </pattern>
                <pattern id="cad-travertine" width="16" height="16" patternUnits="userSpaceOnUse">
                  <rect width="16" height="16" fill="#F6F2E9" />
                  <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#DFD6C5" strokeWidth="0.5" />
                </pattern>
                <pattern id="cad-tile-wet" width="9" height="9" patternUnits="userSpaceOnUse">
                  <rect width="9" height="9" fill="#EAEFF4" />
                  <path d="M 9 0 L 0 0 0 9" fill="none" stroke="#B8C5D3" strokeWidth="0.55" />
                </pattern>
                <pattern id="cad-wood-deck" width="12" height="5" patternUnits="userSpaceOnUse">
                  <rect width="12" height="5" fill="#F2E8D8" />
                  <line x1="0" y1="4.6" x2="12" y2="4.6" stroke="#CBB799" strokeWidth="0.6" />
                </pattern>
                <pattern id="cad-paver-stone" width="12" height="12" patternUnits="userSpaceOnUse">
                  <rect width="12" height="12" fill="#ECEBE6" />
                  <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#C5C3BA" strokeWidth="0.6" />
                  <circle cx="4" cy="4" r="0.55" fill="#B5B3A9" />
                  <circle cx="9" cy="8.5" r="0.5" fill="#B5B3A9" />
                </pattern>
                <pattern id="cad-carpet" width="14" height="14" patternUnits="userSpaceOnUse">
                  <rect width="14" height="14" fill="#F1F4F8" />
                  <path d="M 14 0 L 0 0 0 14" fill="none" stroke="#DCE3EC" strokeWidth="0.5" />
                </pattern>
                <clipPath id="cad-underlay-clip">
                  <rect x={envX1} y={envY1} width={envW} height={envH} />
                </clipPath>
              </defs>

              {/* Nền giấy kỹ thuật Kiến trúc */}
              <rect x="0" y="0" width={blueprint.svgWidth} height={blueprint.svgHeight} fill="#FAF7F0" />
              <rect x="6" y="6" width={blueprint.svgWidth - 12} height={blueprint.svgHeight - 12} fill="url(#fp-cad-grid)" stroke="#D9D2C3" strokeWidth="0.9" />

              {/* Lớp 0: Nền bản vẽ gốc cắt chuẩn cropBox (khi người dùng bật đối chiếu 35% / 65%) */}
              {hasOriginalBlueprint && blueprint.sourceImageUrl && underlayOpacity > 0 && (
                <g clipPath="url(#cad-underlay-clip)" aria-hidden="true">
                  <rect x={envX1} y={envY1} width={envW} height={envH} fill="#FFFFFF" />
                  <image
                    href={blueprint.sourceImageUrl}
                    x={underlayImageRect.x}
                    y={underlayImageRect.y}
                    width={underlayImageRect.w}
                    height={underlayImageRect.h}
                    preserveAspectRatio="none"
                    opacity={underlayOpacity}
                  />
                </g>
              )}

              {/* Lớp 1: Nền vật liệu sàn từng phòng (nhẹ hơn khi bật ảnh bản vẽ gốc 35% / 65% để giữ rõ chữ in) */}
              {roomVisualGeometry.map(({ room: r, svgX, svgY, svgW, svgH, polyPoints }) => {
                const active = r.id === selected?.id;
                const floorFillOpacity =
                  underlayOpacity === 0.65 ? 0.16 : underlayOpacity === 0.35 ? 0.22 : 1;
                const activeTint =
                  underlayOpacity > 0 ? "rgba(198, 154, 75, 0.17)" : "rgba(198, 154, 75, 0.22)";
                return (
                  <g key={`floor-${r.id}`}>
                    {polyPoints ? (
                      <>
                        <polygon
                          points={polyPoints}
                          fill={getRoomFillPattern(r)}
                          fillOpacity={floorFillOpacity}
                          stroke="rgba(27, 34, 48, 0.14)"
                          strokeWidth={0.6}
                          strokeLinejoin="miter"
                        />
                        {active && (
                          <polygon
                            points={polyPoints}
                            fill={activeTint}
                            stroke="#8A6320"
                            strokeWidth={1.65}
                            strokeLinejoin="miter"
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <rect
                          x={svgX}
                          y={svgY}
                          width={svgW}
                          height={svgH}
                          fill={getRoomFillPattern(r)}
                          fillOpacity={floorFillOpacity}
                        />
                        {active && (
                          <rect
                            x={svgX + 1.5}
                            y={svgY + 1.5}
                            width={Math.max(0, svgW - 3)}
                            height={Math.max(0, svgH - 3)}
                            fill={activeTint}
                            stroke="#8A6320"
                            strokeWidth={1.6}
                          />
                        )}
                      </>
                    )}
                  </g>
                );
              })}

              {/* Lớp 2: Thiết bị vệ sinh, bếp, cầu thang & nội thất tỷ lệ chuẩn CAD */}
              <g
                aria-hidden="true"
                opacity={underlayOpacity === 0.65 ? 0.48 : underlayOpacity === 0.35 ? 0.68 : 1}
              >
                {renderedFixtures.map((f) => (
                  <CadFixtureSymbol key={f.id} fixture={f} />
                ))}
              </g>

              {/* Lớp 3: Tường bao kết cấu & vách ngăn (poché thật cho customWalls đã đục lỗ cửa đi/cửa sổ!) */}
              <g aria-hidden="true">
                {hasCustomWalls && punchedCustomWalls ? (
                  <>
                    {punchedCustomWalls.doorGaps.map((gap) => (
                      <g key={gap.key}>
                        <polygon points={gap.points} fill="#FAF7F0" fillOpacity={0.86} />
                        {gap.jambs.map((j, jIdx) => (
                          <line
                            key={jIdx}
                            x1={j.x1}
                            y1={j.y1}
                            x2={j.x2}
                            y2={j.y2}
                            stroke="#1B2230"
                            strokeWidth={0.9}
                          />
                        ))}
                      </g>
                    ))}
                    {punchedCustomWalls.solids.map((wallQuad) => (
                      <polygon
                        key={wallQuad.key}
                        points={wallQuad.points}
                        fill={wallQuad.isExterior ? "#1B2230" : "#3B4557"}
                        stroke={wallQuad.isExterior ? "#0F1520" : "#273040"}
                        strokeWidth={0.45}
                        strokeLinejoin="miter"
                      />
                    ))}
                  </>
                ) : (
                  blueprint.wallSpans.map((ws, idx) => (
                    <g key={`ws-${idx}`}>
                      <line
                        x1={ws.x1}
                        y1={ws.y1}
                        x2={ws.x2}
                        y2={ws.y2}
                        stroke="#1B222C"
                        strokeWidth={ws.isExterior ? 5.6 : 3.2}
                        strokeLinecap="square"
                      />
                      {ws.isExterior && (
                        <line
                          x1={ws.x1}
                          y1={ws.y1}
                          x2={ws.x2}
                          y2={ws.y2}
                          stroke="#DCE2EA"
                          strokeWidth={1.6}
                          strokeLinecap="butt"
                        />
                      )}
                    </g>
                  ))
                )}
              </g>

              {/* Lớp 4: Hệ khung kính cửa sổ mặt ngoài & Ký hiệu cửa đi mở cung tròn 90° */}
              <g aria-hidden="true">
                {blueprint.windows.map((win) => (
                  <CadWindowSymbol
                    key={win.id}
                    win={win}
                    originX={blueprint.originX}
                    originY={blueprint.originY}
                    pxPerMeter={blueprint.pxPerMeter}
                  />
                ))}
                {blueprint.doors.map((door) => (
                  <CadDoorSymbol
                    key={door.id}
                    door={door}
                    originX={blueprint.originX}
                    originY={blueprint.originY}
                    pxPerMeter={blueprint.pxPerMeter}
                  />
                ))}
              </g>

              {/* Lớp 5: Đường gióng kích thước phủ bì chuẩn bản vẽ Kiến trúc (CAD Witness Lines) */}
              {showDims && (
                <g aria-hidden="true" className="text-[9.5px] font-semibold" fill="#475262" stroke="#5A6678">
                  {/* Kích thước ngang phủ bì */}
                  <line x1={envX1} y1={envY1 - 6} x2={envX1} y2={envY1 - 22} strokeWidth={0.75} />
                  <line x1={envX2} y1={envY1 - 6} x2={envX2} y2={envY1 - 22} strokeWidth={0.75} />
                  <line x1={envX1 - 3} y1={envY1 - 16} x2={envX2 + 3} y2={envY1 - 16} strokeWidth={0.85} />
                  <line x1={envX1 - 3} y1={envY1 - 13} x2={envX1 + 3} y2={envY1 - 19} strokeWidth={1.1} />
                  <line x1={envX2 - 3} y1={envY1 - 13} x2={envX2 + 3} y2={envY1 - 19} strokeWidth={1.1} />
                  <rect
                    x={(envX1 + envX2) / 2 - 28}
                    y={envY1 - 24}
                    width={56}
                    height={14}
                    rx={3}
                    fill="#FAF7F0"
                    stroke="none"
                  />
                  <text x={(envX1 + envX2) / 2} y={envY1 - 14} textAnchor="middle" stroke="none">
                    {blueprint.widthM.toLocaleString("vi-VN")} m
                  </text>

                  {/* Kích thước dọc phủ bì */}
                  <line x1={envX1 - 6} y1={envY1} x2={envX1 - 22} y2={envY1} strokeWidth={0.75} />
                  <line x1={envX1 - 6} y1={envY2} x2={envX1 - 22} y2={envY2} strokeWidth={0.75} />
                  <line x1={envX1 - 16} y1={envY1 - 3} x2={envX1 - 16} y2={envY2 + 3} strokeWidth={0.85} />
                  <line x1={envX1 - 19} y1={envY1 + 3} x2={envX1 - 13} y2={envY1 - 3} strokeWidth={1.1} />
                  <line x1={envX1 - 19} y1={envY2 + 3} x2={envX1 - 13} y2={envY2 - 3} strokeWidth={1.1} />
                  <g transform={`translate(${envX1 - 21}, ${(envY1 + envY2) / 2}) rotate(-90)`}>
                    <rect x={-26} y={-9} width={52} height={13} rx={3} fill="#FAF7F0" stroke="none" />
                    <text x={0} y={0} textAnchor="middle" stroke="none">
                      {blueprint.depthM.toLocaleString("vi-VN")} m
                    </text>
                  </g>
                </g>
              )}

              {/* Hoa gió La bàn Định hướng */}
              <g aria-hidden="true" transform="translate(568, 32)">
                <circle cx={0} cy={0} r={16} fill="#FFFDF9" stroke="#C9B998" strokeWidth={1} />
                <g transform={`rotate(${compassDeg})`}>
                  <polygon points="0,-12 3.6,2 0,-1 -3.6,2" fill="#8A6320" />
                  <polygon points="0,11 3,2 0,4 -3,2" fill="#9AA5B4" />
                </g>
                <text x={0} y={25} textAnchor="middle" fill="#475262" className="text-[8px] font-bold">
                  {direction ? direction : "BẮC"}
                </text>
              </g>

              {/* Lớp 6a: Vùng nút tương tác từng phòng (giữ aria-label đầy đủ, tách chữ trang trí sang lớp 6b để đạt chuẩn WCAG 2.5.3) */}
              {roomVisualGeometry.map(({ room: r, svgX, svgY, svgW, svgH, polyPoints }) => {
                const fullAriaLabel = `${cleanRoomDisplayName(r)} · ${formatArea(r.areaM2)}`;

                return (
                  <g
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    aria-label={fullAriaLabel}
                    onClick={() => setSelectedId(r.id)}
                    onMouseEnter={() => setHoveredRoomId(r.id)}
                    onMouseLeave={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                    onFocus={() => setHoveredRoomId(r.id)}
                    onBlur={() => setHoveredRoomId((prev) => (prev === r.id ? null : prev))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(r.id);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {polyPoints ? (
                      <polygon
                        points={polyPoints}
                        fill="transparent"
                        className="hover:fill-[#C69A4B]/10"
                      />
                    ) : (
                      <rect
                        x={svgX}
                        y={svgY}
                        width={svgW}
                        height={svgH}
                        fill="transparent"
                        className="hover:fill-[#C69A4B]/10"
                      />
                    )}
                  </g>
                );
              })}

              {/* Lớp 6b: Nhãn phòng chống chồng đè (greedy collision-aware: full -> compact -> micro -> pin) đặt trên cùng */}
              <g aria-hidden="true" className="pointer-events-none">
                {roomVisualGeometry.map(({ room: r }) => {
                  const active = r.id === selected?.id;
                  const hovered = r.id === hoveredRoomId;
                  const placed = placed2DLabels.get(r.id);
                  if (!placed) return null;

                  if (placed.tier === "pin") {
                    return (
                      <g key={`lbl-${r.id}`} data-fp-label-tier="pin">
                        <circle
                          cx={placed.cx}
                          cy={placed.cy}
                          r={active || hovered ? 5.2 : 4.2}
                          fill={active ? "#8A6320" : "#1C232E"}
                          stroke="#FFFDF9"
                          strokeWidth={1.4}
                        />
                        <circle
                          cx={placed.cx}
                          cy={placed.cy}
                          r={1.6}
                          fill={active ? "#FFF8E8" : "#E6C783"}
                        />
                      </g>
                    );
                  }

                  return (
                    <g
                      key={`lbl-${r.id}`}
                      data-fp-label-tier={placed.tier}
                      transform={
                        placed.rotated ? `rotate(-90 ${placed.cx} ${placed.cy})` : undefined
                      }
                    >
                      <rect
                        x={placed.cx - placed.pillW / 2}
                        y={placed.cy - placed.pillH / 2}
                        width={placed.pillW}
                        height={placed.pillH}
                        rx={placed.tier === "micro" ? 4 : 6}
                        fill={active ? "#FFF8E8" : "rgba(255, 253, 249, 0.94)"}
                        stroke={
                          active
                            ? "#8A6320"
                            : hovered
                              ? "#B45309"
                              : "rgba(27, 34, 44, 0.22)"
                        }
                        strokeWidth={active ? 1.45 : hovered ? 1.1 : 0.85}
                      />
                      {placed.tier === "full" ? (
                        <>
                          <text
                            x={placed.cx}
                            y={placed.cy - (placed.showDimsLine ? 8 : 3.5)}
                            textAnchor="middle"
                            fill={active ? "#6E4D12" : "#161D27"}
                            className="text-[10px] font-bold"
                          >
                            {placed.displayLabel}
                          </text>
                          <text
                            x={placed.cx}
                            y={placed.cy + (placed.showDimsLine ? 4 : 8.5)}
                            textAnchor="middle"
                            fill="#4B5563"
                            className="text-[9px] font-semibold"
                          >
                            {placed.areaLabel}
                          </text>
                          {placed.showDimsLine && (
                            <text
                              x={placed.cx}
                              y={placed.cy + 14.5}
                              textAnchor="middle"
                              fill="#647080"
                              className="text-[8px]"
                            >
                              {r.lengthM}m × {r.widthM}m
                            </text>
                          )}
                        </>
                      ) : (
                        <text
                          x={placed.cx}
                          y={placed.cy + 3}
                          textAnchor="middle"
                          fill={active ? "#6E4D12" : "#161D27"}
                          className={cn(
                            placed.tier === "micro"
                              ? "text-[8px] font-bold"
                              : "text-[9px] font-bold",
                          )}
                        >
                          {placed.displayLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Tooltip nổi đầy đủ trên cùng khi di chuột / chọn phòng nhỏ (pin / micro / compact) */}
              {active2DFloatingTooltip && (() => {
                const tipTitle = truncateFpText(active2DFloatingTooltip.fullLabel, 22);
                const tipSub = active2DFloatingTooltip.areaLabel;
                const tipW = Math.max(
                  66,
                  Math.min(168, Math.ceil(Math.max(tipTitle.length * 6.4, tipSub.length * 5.6) + 18)),
                );
                const tipH = 28;
                const preferY =
                  active2DFloatingTooltip.cy - active2DFloatingTooltip.pillH / 2 - tipH / 2 - 6;
                const tipY =
                  preferY - tipH / 2 >= 10
                    ? preferY
                    : Math.min(
                        blueprint.svgHeight - tipH / 2 - 10,
                        active2DFloatingTooltip.cy + active2DFloatingTooltip.pillH / 2 + tipH / 2 + 6,
                      );
                const tipX = Math.max(
                  tipW / 2 + 10,
                  Math.min(blueprint.svgWidth - tipW / 2 - 10, active2DFloatingTooltip.cx),
                );
                return (
                  <g pointerEvents="none" data-fp-floating-tooltip="true">
                    <rect
                      x={tipX - tipW / 2}
                      y={tipY - tipH / 2}
                      width={tipW}
                      height={tipH}
                      rx={6}
                      fill="#161D27"
                      fillOpacity={0.96}
                      stroke="#D4B06A"
                      strokeWidth={1.3}
                    />
                    <text
                      x={tipX}
                      y={tipY - 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      className="text-[10px] font-bold"
                    >
                      {tipTitle}
                    </text>
                    <text
                      x={tipX}
                      y={tipY + 9}
                      textAnchor="middle"
                      fill="#FDE68A"
                      className="text-[8.5px] font-semibold"
                    >
                      {tipSub}
                    </text>
                  </g>
                );
              })()}
            </svg>

            {/* Dải chọn nhanh từng không gian công năng & Chú giải chuẩn bản vẽ */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9] pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {rooms.map((r) => {
                  const isSel = r.id === selected?.id;
                  return (
                    <button
                      key={`pill-${r.id}`}
                      type="button"
                      aria-pressed={isSel}
                      onClick={() => setSelectedId(r.id)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                        isSel
                          ? "border-[#8A6320] bg-[#1C232E] text-white shadow-xs"
                          : "border-[#D8D0BE] bg-white/90 text-[#222A36] hover:border-[#8A6320]",
                      )}
                    >
                      {r.shortLabel} · {formatArea(r.areaM2)}
                    </button>
                  );
                })}
              </div>

              {/* Quick 3D Cutaway & Walk-Inside Room CTAs */}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => open3DWithPreset("inside")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#161C24] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                >
                  <Eye className="size-3.5" aria-hidden />
                  <span>Đi vào trong {selectedCleanName} 3D →</span>
                </button>
                <button
                  type="button"
                  onClick={() => open3DWithPreset("isometric")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B06A]/70 bg-[#F6EFE0] px-3.5 py-1.5 text-xs font-bold text-[#1E1910] shadow-sm transition hover:bg-[#EFE2C6]"
                >
                  <Sparkles className="size-3.5 text-[#8A6728]" aria-hidden />
                  <span>Toàn cảnh cắt lớp 3D</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <Dollhouse3DViewer
              key={`dh-${startPreset3D}-${floorLevel}-${hasCustomBlueprint ? `custom-${customLevels.length || 1}-${blueprint.wallHeightM ?? 3}-${totalCustomRoomsCount}` : "auto"}`}
              rooms={rooms}
              area={totalBlueprintArea}
              bedrooms={bedrooms}
              bathrooms={bathrooms}
              propertyType={propertyType}
              floors={isCustomMultiFloor ? customLevels.length : floors}
              floorLevel={floorLevel}
              blueprint={customBlueprint ?? blueprint}
              customBlueprint={customBlueprint}
              floorContextBadge={
                hasCustomBlueprint
                  ? isCustomMultiFloor
                    ? `Nhà ${customLevels.length} tầng từ bản vẽ tải lên · Trần ${(blueprint.wallHeightM ?? 3.0).toFixed(1).replace(".", ",")}m`
                    : `Dựng từ bản vẽ tải lên · Trần ${(blueprint.wallHeightM ?? 3.0).toFixed(1).replace(".", ",")}m`
                  : isMultiFloorGenerated
                    ? `${blueprint.floorLabel} · Sàn tầng ~${floorAreaDisplay} m² / Tổng ${area} m²`
                    : propertyType === "nha-pho"
                      ? blueprint.floorLabel
                      : undefined
              }
              direction={direction}
              title={title}
              unit={unit}
              selectedId={selected?.id ?? rooms[0]?.id ?? "living"}
              onSelectRoom={setSelectedId}
              onSwitchTo2D={() => setViewMode("2d")}
              roomImages={roomImages}
              linkedRooms={linkedRooms}
              has3dTour={has3dTour}
              onOpenTourRoom={onOpenTourRoom}
              initialCameraPreset={startPreset3D}
            />
          </div>
        )}
      </div>

      {/* Selected Room Detail Strip + Equipped Fixtures + Linked Photo Preview Card */}
      {selected && (
        <div className="mt-4 space-y-3">
          {effectiveViewMode !== "3d" && selectedMedia?.image && (
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => handleOpenRoomMedia("photos", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)}
                className="group relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-border sm:h-20 sm:w-36"
              >
                <Image
                  src={selectedMedia.image}
                  alt={`${selectedCleanName} – ${title || "Ảnh thực tế"}`}
                  fill
                  sizes="160px"
                  className="object-cover transition duration-300 group-hover:scale-105"
                />
                <span className="absolute bottom-1 left-1 rounded-full bg-[#0E1218]/88 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {selectedCleanName}
                </span>
              </button>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-bold text-foreground">Ảnh thực tế đồng bộ · {selectedCleanName}</p>
                <p className="text-xs leading-relaxed text-muted">{selectedMedia.caption}</p>
                {selectedMedia.connectedLabels.length > 0 && (
                  <p className="text-[11px] font-medium text-foreground/85">
                    Kết nối không gian: {selectedMedia.connectedLabels.join(" · ")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {has3dTour && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenRoomMedia("tour360", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
                  >
                    <span>Mở không gian 360° phòng này</span>
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenRoomMedia("photos", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
                >
                  <span>Xem ảnh lớn</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-brand-soft/50 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-brand-strong">
                  {selected.name} · {formatArea(selected.areaM2)} (
                  {Math.min(100, Math.round((selected.areaM2 / totalBlueprintArea) * 100))}%{" "}
                  {isMultiFloorGenerated ? "diện tích sàn tầng" : "tổng diện tích"})
                </p>
                <p className="text-xs text-muted">
                  Kích thước thông thuỷ {selected.lengthM}m × {selected.widthM}m · {selected.note}
                </p>
              </div>
              {direction && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold shadow-card">
                  <Compass className="size-3.5 text-brand" aria-hidden /> Hướng {direction}
                </span>
              )}
            </div>

            {selectedFixtures.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                {selectedFixtures.map((fx) => (
                  <span
                    key={fx.id}
                    title={fx.spec}
                    className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                  >
                    {fx.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
