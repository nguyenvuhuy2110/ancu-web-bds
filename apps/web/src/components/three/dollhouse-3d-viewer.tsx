"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ArrowUpRight,
  Box,
  Compass,
  Eye,
  FileImage,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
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
  type BlueprintFloorMaterial,
  type BlueprintPoint2D,
  type BlueprintRoom,
  type BlueprintWallSpan,
  type BlueprintWindow,
  type FloorRoom,
} from "@/lib/floor-plan";
import { isSafeLocalMediaUrl } from "@/lib/listing-compliance";
import type { LinkedRoomPhoto, PropertyType } from "@/lib/types";
import { cn } from "@/lib/utils";

export type DollhouseCameraPreset = "isometric" | "topdown" | "inside";
export type DollhouseFloorMode = "all" | "exploded" | number;

export interface FurnitureHotspotSpec {
  id: string;
  roomId: string;
  floorIdx: number;
  label: string;
  category: string;
  material: string;
  brand: string;
  dimensions: string;
  localOffset: [number, number, number];
}

export interface Dollhouse3DViewerProps {
  rooms: FloorRoom[];
  area: number;
  bedrooms?: number;
  bathrooms?: number;
  propertyType?: PropertyType;
  floors?: number;
  floorLevel?: number;
  blueprint?: ArchitecturalBlueprint;
  customBlueprint?: ArchitecturalBlueprint;
  direction?: string;
  title?: string;
  unit: "m2" | "ft2";
  selectedId: string;
  onSelectRoom: (roomId: string) => void;
  onSwitchTo2D?: () => void;
  roomImages?: string[];
  linkedRooms?: LinkedRoomPhoto[];
  has3dTour?: boolean;
  onOpenTourRoom?: (roomIndex: number) => void;
  initialCameraPreset?: DollhouseCameraPreset;
  floorContextBadge?: string;
  initialFloorMode?: DollhouseFloorMode;
}

interface DollhouseSceneApi {
  setCameraPreset: (preset: DollhouseCameraPreset, roomId: string) => void;
  setAutoRotate: (enabled: boolean) => void;
  enterRoom: (roomId: string) => void;
  highlightRoomOnly: (roomId: string) => void;
  focusHotspot: (worldPos: [number, number, number], floorIdx: number) => void;
  setBlueprintUnderlayVisible: (visible: boolean) => void;
  setFloorDisplayMode: (mode: DollhouseFloorMode) => void;
}

const WALL_FULL_H = 2.76;
const DOOR_HEAD_H = 2.15;
const CUSTOM_DOOR_HEAD_H = 2.12;
const CUSTOM_WIN_SILL_H = 0.9;
const CUSTOM_WIN_HEAD_H = 2.18;
const FLOOR_TOP_Y = 0.08;
const INTER_FLOOR_SLAB_THICKNESS = 0.22;
const EXPLODED_FLOOR_GAP_M = 1.85;

interface AlignedLevelTransform {
  offsetX: number;
  offsetZ: number;
  toWorldX: (mx: number) => number;
  toWorldZ: (my: number) => number;
}

function getLevelStructuralCoreBounds(lvl: BlueprintFloorLevel): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const indoorRooms = lvl.rooms.filter((r) => !r.isExterior);
  const targetRooms = indoorRooms.length >= 2 ? indoorRooms : lvl.rooms;

  if (targetRooms.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const r of targetRooms) {
      if (r.polygon && r.polygon.length >= 3) {
        for (const pt of r.polygon) {
          if (pt.x < minX) minX = pt.x;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.y > maxY) maxY = pt.y;
        }
      } else {
        if (r.mx < minX) minX = r.mx;
        if (r.mx + r.mw > maxX) maxX = r.mx + r.mw;
        if (r.my < minY) minY = r.my;
        if (r.my + r.md > maxY) maxY = r.my + r.md;
      }
    }
    if (Number.isFinite(minX) && maxX - minX >= 1.5 && maxY - minY >= 1.5) {
      return { minX, maxX, minY, maxY };
    }
  }

  const extWalls = lvl.customWalls.filter((w) => w.isExterior);
  const walls = extWalls.length >= 3 ? extWalls : lvl.customWalls;
  if (walls.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const w of walls) {
      minX = Math.min(minX, w.x1M, w.x2M);
      maxX = Math.max(maxX, w.x1M, w.x2M);
      minY = Math.min(minY, w.y1M, w.y2M);
      maxY = Math.max(maxY, w.y1M, w.y2M);
    }
    if (Number.isFinite(minX) && maxX - minX >= 1.5 && maxY - minY >= 1.5) {
      return { minX, maxX, minY, maxY };
    }
  }

  return { minX: 0, maxX: lvl.widthM, minY: 0, maxY: lvl.depthM };
}

function getLevelStairAnchor(lvl: BlueprintFloorLevel): { x: number; y: number } | null {
  const stairFx = lvl.fixtures.find((f) => f.kind === "staircase");
  if (stairFx) {
    return { x: stairFx.mx + stairFx.mw / 2, y: stairFx.my + stairFx.md / 2 };
  }
  const stairRoom = lvl.rooms.find((r) => {
    if (r.zone !== "circulation") return false;
    const isPureStairLobby =
      /sảnh\s*thang/i.test(r.name) && !/cầu\s*thang/i.test(r.name) && !/stair/i.test(r.id);
    if (isPureStairLobby) return false;
    return /cầu thang|stair|thang bộ|hopper/i.test(`${r.name} ${r.id}`);
  });
  if (stairRoom) {
    const box = computeLargestInscribedRect(stairRoom.polygon, {
      mx: stairRoom.mx,
      my: stairRoom.my,
      mw: stairRoom.mw,
      md: stairRoom.md,
    });
    return { x: box.mx + box.mw / 2, y: box.my + box.md / 2 };
  }
  return null;
}

/**
 * Computes ONE unified structural alignment across all floors in `levels[]` so Floor 1, 2, 3...
 * stack cleanly along shared structural walls and vertical stair shafts without drifting offsets!
 */
function computeAlignedLevelTransforms(levels: BlueprintFloorLevel[]): {
  transforms: AlignedLevelTransform[];
  maxEnvW: number;
  maxEnvD: number;
} {
  if (levels.length <= 1) {
    const lvl = levels[0];
    const ox = (lvl?.widthM ?? 8) / 2;
    const oz = (lvl?.depthM ?? 6) / 2;
    return {
      transforms: [
        {
          offsetX: ox,
          offsetZ: oz,
          toWorldX: (mx: number) => mx - ox,
          toWorldZ: (my: number) => my - oz,
        },
      ],
      maxEnvW: lvl?.widthM ?? 8,
      maxEnvD: lvl?.depthM ?? 6,
    };
  }

  const cores = levels.map((lvl) => getLevelStructuralCoreBounds(lvl));
  const stairs = levels.map((lvl) => getLevelStairAnchor(lvl));
  const baseCore = cores[0];
  const baseCx = (baseCore.minX + baseCore.maxX) / 2;
  const baseCy = (baseCore.minY + baseCore.maxY) / 2;
  const baseStair = stairs[0];

  const transforms: AlignedLevelTransform[] = levels.map((lvl, idx) => {
    const core = cores[idx];
    let ox = (core.minX + core.maxX) / 2;
    let oz = (core.minY + core.maxY) / 2;

    // Gentle staircase shaft alignment when both Floor 1 and Floor N have a detected stair shaft
    if (idx > 0 && baseStair && stairs[idx]) {
      const baseStairWx = baseStair.x - baseCx;
      const baseStairWz = baseStair.y - baseCy;
      const curStairWx = stairs[idx]!.x - ox;
      const curStairWz = stairs[idx]!.y - oz;
      const dx = curStairWx - baseStairWx;
      const dz = curStairWz - baseStairWz;
      // Only snap when the stair shaft drift is modest (< 0.85m), keeping shared outer walls flush
      if (Math.abs(dx) <= 0.85) {
        ox += dx * 0.7;
      }
      if (Math.abs(dz) <= 0.85) {
        oz += dz * 0.7;
      }
    }

    // Clamp offset safely within reasonable floor bounds
    ox = Math.max(0, Math.min(lvl.widthM, ox));
    oz = Math.max(0, Math.min(lvl.depthM, oz));

    return {
      offsetX: ox,
      offsetZ: oz,
      toWorldX: (mx: number) => mx - ox,
      toWorldZ: (my: number) => my - oz,
    };
  });

  let worldMinX = Infinity;
  let worldMaxX = -Infinity;
  let worldMinZ = Infinity;
  let worldMaxZ = -Infinity;
  for (let i = 0; i < levels.length; i++) {
    const lvl = levels[i];
    const tf = transforms[i];
    worldMinX = Math.min(worldMinX, tf.toWorldX(0));
    worldMaxX = Math.max(worldMaxX, tf.toWorldX(lvl.widthM));
    worldMinZ = Math.min(worldMinZ, tf.toWorldZ(0));
    worldMaxZ = Math.max(worldMaxZ, tf.toWorldZ(lvl.depthM));
  }

  return {
    transforms,
    maxEnvW: Math.max(4, worldMaxX - worldMinX),
    maxEnvD: Math.max(4, worldMaxZ - worldMinZ),
  };
}

function pointInRoom2D(px: number, py: number, room: BlueprintRoom): boolean {
  if (room.polygon && room.polygon.length >= 3) {
    return pointInPolygon({ x: px, y: py }, room.polygon, true);
  }
  return px >= room.mx && px <= room.mx + room.mw && py >= room.my && py <= room.my + room.md;
}

function clampStairFixtureToRoom(
  fx: BlueprintFixture,
  rooms: BlueprintRoom[],
): BlueprintFixture {
  if (fx.kind !== "staircase") return fx;
  const cx = fx.mx + fx.mw / 2;
  const cy = fx.my + fx.md / 2;
  const parentRoom =
    rooms.find((r) => r.id === fx.roomId) ??
    rooms.find((r) => pointInRoom2D(cx, cy, r)) ??
    rooms.find((r) => r.zone === "circulation" && /cầu thang|stair|thang/i.test(`${r.name} ${r.id}`));
  if (!parentRoom) return fx;

  const box = computeLargestInscribedRect(parentRoom.polygon, {
    mx: parentRoom.mx,
    my: parentRoom.my,
    mw: parentRoom.mw,
    md: parentRoom.md,
  });
  const wallPad = Math.min(0.16, Math.min(box.mw, box.md) * 0.1);
  const innerMinX = box.mx + wallPad;
  const innerMaxX = box.mx + box.mw - wallPad;
  const innerMinY = box.my + wallPad;
  const innerMaxY = box.my + box.md - wallPad;
  const innerW = Math.max(0.36, innerMaxX - innerMinX);
  const innerD = Math.max(0.36, innerMaxY - innerMinY);

  const clampedW = Math.min(innerW, Math.max(0.36, fx.mw));
  const clampedD = Math.min(innerD, Math.max(0.36, fx.md));
  const clampedMx = Math.max(innerMinX, Math.min(innerMaxX - clampedW, fx.mx));
  const clampedMy = Math.max(innerMinY, Math.min(innerMaxY - clampedD, fx.my));

  return {
    ...fx,
    mx: clampedMx,
    my: clampedMy,
    mw: clampedW,
    md: clampedD,
  };
}

interface WallSubSegmentPlan {
  startT: number;
  endT: number;
  exteriorOnly: boolean;
  isYardFence: boolean;
  hasWetRoom: boolean;
}

function splitCustomWallByExteriorAdjacency(
  x1M: number,
  y1M: number,
  ux: number,
  uy: number,
  nx: number,
  ny: number,
  len: number,
  rooms: BlueprintRoom[],
): WallSubSegmentPlan[] {
  const probeDist = 0.28;
  const classifyInterval = (
    a: number,
    b: number,
  ): { exteriorOnly: boolean; isYardFence: boolean; hasWetRoom: boolean } => {
    let hasIndoor = false;
    let hasExterior = false;
    let hasWetRoom = false;
    let hasYardName = false;
    for (const frac of [0.22, 0.5, 0.78]) {
      const t = a + (b - a) * frac;
      const px = x1M + ux * t;
      const py = y1M + uy * t;
      for (const sign of [-1, 1]) {
        const sx = px + nx * probeDist * sign;
        const sy = py + ny * probeDist * sign;
        for (const r of rooms) {
          if (!pointInRoom2D(sx, sy, r)) continue;
          if (r.isExterior) {
            hasExterior = true;
            if (/sân ướt|sân sau|sân vườn|yard/i.test(r.name)) {
              hasYardName = true;
            }
          } else {
            hasIndoor = true;
            if (r.isWetZone) hasWetRoom = true;
          }
        }
      }
    }
    return {
      exteriorOnly: hasExterior && !hasIndoor,
      isYardFence: hasExterior && !hasIndoor && hasYardName,
      hasWetRoom,
    };
  };

  const hasAnyExteriorRoom = rooms.some((r) => r.isExterior);
  if (!hasAnyExteriorRoom) {
    const info = classifyInterval(0, len);
    return [{ startT: 0, endT: len, ...info }];
  }

  // Collect split parameters along wall wherever an exterior or adjacent room boundary meets the wall
  const rawSplits: number[] = [0, len];
  for (const r of rooms) {
    const pts: BlueprintPoint2D[] =
      r.polygon && r.polygon.length >= 3
        ? r.polygon
        : [
            { x: r.mx, y: r.my },
            { x: r.mx + r.mw, y: r.my },
            { x: r.mx + r.mw, y: r.my + r.md },
            { x: r.mx, y: r.my + r.md },
          ];
    for (const pt of pts) {
      const relX = pt.x - x1M;
      const relY = pt.y - y1M;
      const perp = Math.abs(relX * nx + relY * ny);
      if (perp > 0.42) continue;
      const t = relX * ux + relY * uy;
      if (t > 0.14 && t < len - 0.14) {
        rawSplits.push(t);
      }
    }
  }

  rawSplits.sort((a, b) => a - b);
  const splits: number[] = [];
  for (const t of rawSplits) {
    if (splits.length === 0 || t - splits[splits.length - 1] > 0.12) {
      splits.push(t);
    } else if (t === len) {
      splits[splits.length - 1] = len;
    }
  }
  if (splits[splits.length - 1] !== len) {
    splits.push(len);
  }

  const merged: WallSubSegmentPlan[] = [];
  for (let i = 0; i < splits.length - 1; i++) {
    const a = splits[i];
    const b = splits[i + 1];
    if (b - a < 0.06) continue;
    const info = classifyInterval(a, b);
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.exteriorOnly === info.exteriorOnly &&
      prev.isYardFence === info.isYardFence &&
      prev.hasWetRoom === info.hasWetRoom
    ) {
      prev.endT = b;
    } else {
      merged.push({ startT: a, endT: b, ...info });
    }
  }

  return merged.length > 0 ? merged : [{ startT: 0, endT: len, ...classifyInterval(0, len) }];
}

function buildPolygonalRoomShape(
  polygon: BlueprintPoint2D[] | undefined,
  toWorldX: (mx: number) => number,
  toWorldZ: (my: number) => number,
): { shape: THREE.Shape; worldPoints: Array<[number, number]> } | null {
  if (!polygon || polygon.length < 3) return null;

  // Map metric (x, y) -> Shape 2D (u = wx, v = -wz) so rotation.x = -PI/2 lands at (wx, +Y, wz)!
  const raw: THREE.Vector2[] = [];
  for (const pt of polygon) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    const v = new THREE.Vector2(toWorldX(pt.x), -toWorldZ(pt.y));
    if (raw.length === 0 || raw[raw.length - 1].distanceTo(v) > 0.015) {
      raw.push(v);
    }
  }
  if (raw.length >= 2 && raw[0].distanceTo(raw[raw.length - 1]) <= 0.015) {
    raw.pop();
  }
  if (raw.length < 3) return null;

  // Remove nearly collinear intermediate points
  const clean: THREE.Vector2[] = [];
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const curr = raw[i];
    const next = raw[(i + 1) % raw.length];
    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const cross = Math.abs(ax * by - ay * bx);
    const mag = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (mag > 1e-6 && cross / mag > 1e-3) {
      clean.push(curr);
    }
  }
  const pts = clean.length >= 3 ? clean : raw;
  if (pts.length < 3) return null;

  const signedArea = THREE.ShapeUtils.area(pts);
  if (Math.abs(signedArea) < 0.08) return null;
  if (THREE.ShapeUtils.isClockWise(pts)) {
    pts.reverse();
  }

  const shape = new THREE.Shape(pts);
  const worldPoints: Array<[number, number]> = pts.map((p) => [p.x, -p.y]);
  return { shape, worldPoints };
}

function normalizePlanarShapeUVs(geo: THREE.BufferGeometry, tileMeters = 3.8): void {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tileMeters, pos.getY(i) / tileMeters);
  }
  uv.needsUpdate = true;
}

function computeRoomWorldInteriorBox(
  room: BlueprintRoom,
  toWorldX: (mx: number) => number,
  toWorldZ: (my: number) => number,
): { cx: number; cz: number; safeW: number; safeD: number } {
  const fallback = { mx: room.mx, my: room.my, mw: room.mw, md: room.md };
  if (!room.polygon || room.polygon.length < 3) {
    return {
      cx: toWorldX(room.mx + room.mw / 2),
      cz: toWorldZ(room.my + room.md / 2),
      safeW: room.mw,
      safeD: room.md,
    };
  }

  const box = computeLargestInscribedRect(room.polygon, fallback);
  let mxC = box.mx + box.mw / 2;
  let myC = box.my + box.md / 2;
  let safeW = box.mw;
  let safeD = box.md;

  if (!pointInPolygon({ x: mxC, y: myC }, room.polygon, false)) {
    const poly = room.polygon;
    let found = false;
    let bestScore = -1;
    for (let iy = 1; iy < 10; iy++) {
      const py = room.my + (room.md * iy) / 10;
      for (let ix = 1; ix < 10; ix++) {
        const px = room.mx + (room.mw * ix) / 10;
        if (!pointInPolygon({ x: px, y: py }, poly, false)) continue;
        let minEdge = Infinity;
        for (let e = 0; e < poly.length; e++) {
          const a = poly[e];
          const b = poly[(e + 1) % poly.length];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const l2 = dx * dx + dy * dy;
          const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
          const d = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
          if (d < minEdge) minEdge = d;
        }
        if (minEdge > bestScore) {
          bestScore = minEdge;
          mxC = px;
          myC = py;
          found = true;
        }
      }
    }
    if (found && bestScore > 0) {
      safeW = Math.max(0.8, Math.min(room.mw, bestScore * 2));
      safeD = Math.max(0.8, Math.min(room.md, bestScore * 2));
    }
  }

  return {
    cx: toWorldX(mxC),
    cz: toWorldZ(myC),
    safeW,
    safeD,
  };
}

function resolveDollhouseLevels(bp: ArchitecturalBlueprint): BlueprintFloorLevel[] {
  if (bp.levels && bp.levels.length > 0) {
    return bp.levels;
  }
  const defaultWallH =
    typeof bp.wallHeightM === "number" && Number.isFinite(bp.wallHeightM)
      ? Math.max(2.35, Math.min(4.8, bp.wallHeightM))
      : bp.isCustomUploaded
        ? 3.0
        : WALL_FULL_H;
  return [
    {
      level: bp.floorLevel || 1,
      label: bp.floorLabel || "Tầng 1",
      widthM: bp.widthM,
      depthM: bp.depthM,
      areaM2: bp.rooms.reduce((s, r) => s + r.areaM2, 0) || 60,
      wallHeightM: defaultWallH,
      rooms: bp.rooms,
      doors: bp.doors,
      windows: bp.windows,
      fixtures: bp.fixtures,
      customWalls: bp.customWalls ?? [],
      ...(bp.sourceImageUrl ? { sourceImageUrl: bp.sourceImageUrl } : {}),
      ...(bp.cropBox ? { cropBox: bp.cropBox } : {}),
    },
  ];
}

export function cleanRoomDisplayName(room: FloorRoom): string {
  const stripped = room.name.replace(/^\s*\d+\s*[·.:/-]\s*/, "").trim();
  if (room.id === "living") {
    if (stripped.includes("Open-Space") || stripped.includes("Ngủ")) return stripped;
    return "Phòng khách";
  }
  return stripped;
}

function getFixtureBrandAndCategory(kind: BlueprintFixture["kind"]): {
  category: string;
  brand: string;
  heightHintM: number;
} {
  switch (kind) {
    case "shoe_cabinet":
      return { category: "Hệ tủ sảnh đón âm tường", brand: "An Cường Veneer / Phụ kiện Hafele", heightHintM: 1.25 };
    case "sofa_sectional":
      return { category: "Nội thất rời cao cấp", brand: "Chuẩn thiết kế Minotti / Poliform", heightHintM: 0.56 };
    case "coffee_table":
      return { category: "Bàn trà đá tự nhiên", brand: "Đá Travertine / Calacatta Ý", heightHintM: 0.36 };
    case "tv_console":
      return { category: "Hệ vách Media & Smart TV", brand: "LG OLED Gallery 65\" & Lam gỗ óc chó", heightHintM: 1.05 };
    case "dining_set":
      return { category: "Bàn ăn đá cẩm thạch & Đèn thả", brand: "Bespoke Calacatta & Ghế bọc Bouclé", heightHintM: 0.78 };
    case "kitchen_counter":
      return { category: "Hệ tủ bếp trên – dưới kịch trần", brand: "Vicostone / Phụ kiện Blum giảm chấn", heightHintM: 1.18 };
    case "kitchen_island":
      return { category: "Đảo bếp đá thác nước Waterfall", brand: "Caesarstone / Vicostone Luxury", heightHintM: 0.92 };
    case "sink":
      return { category: "Chậu rửa âm bàn & Vòi nóng lạnh", brand: "Blanco / Hafele Inox 304 chống ồn", heightHintM: 0.96 };
    case "induction_stove":
      return { category: "Bếp từ âm & Hút mùi", brand: "Bosch Series 8 · Kính Schott Ceran Đức", heightHintM: 0.95 };
    case "fridge_double":
      return { category: "Thiết bị lạnh Inverter", brand: "Bosch / Samsung Bespoke Side-by-Side", heightHintM: 1.28 };
    case "washer_dryer":
      return { category: "Tháp giặt sấy lồng ngang", brand: "LG WashTower / Electrolux Heatpump", heightHintM: 1.08 };
    case "bed_king":
    case "bed_queen":
      return { category: "Giường ngủ bọc nệm Suite 5 sao", brand: "Đệm lò xo túi độc lập & Khung gỗ sồi", heightHintM: 0.62 };
    case "wardrobe":
      return { category: "Hệ tủ áo cánh kính tích hợp LED", brand: "Rimadesio / Khung nhôm Anode kính trà", heightHintM: 1.32 };
    case "nightstand":
      return { category: "Tab đầu giường & Đèn ngủ 2700K", brand: "Gỗ óc chó Bắc Mỹ & Đá tự nhiên", heightHintM: 0.52 };
    case "desk_chair":
      return { category: "Bàn làm việc / Bàn trang điểm", brand: "Gỗ óc chó tự nhiên & Ghế xoay bọc nỉ", heightHintM: 0.78 };
    case "toilet":
      return { category: "Thiết bị vệ sinh kháng khuẩn", brand: "Toto Neorest / Kohler két nước âm", heightHintM: 0.52 };
    case "vanity_sink":
      return { category: "Tủ Lavabo treo & Gương LED sấy sương", brand: "Kohler / Duravit & Mặt đá Calacatta", heightHintM: 0.92 };
    case "shower_glass":
      return { category: "Buồng tắm kính & Sen mưa nhiệt độ", brand: "Hansgrohe / Axor Đức · Kính 10mm Nano", heightHintM: 1.35 };
    case "bathtub":
      return { category: "Bồn tắm nằm độc lập Solid Surface", brand: "Kohler / Duravit đúc nguyên khối", heightHintM: 0.52 };
    case "staircase":
      return { category: "Cầu thang xương cá & Giếng trời", brand: "Mặt bậc gỗ sồi 38mm & Kính cường lực", heightHintM: 1.25 };
    case "car_sedan":
      return { category: "Gara đỗ ô tô trong nhà", brand: "Sàn đá Granite nhám chống trượt tải trọng cao", heightHintM: 0.85 };
    case "pool_deck":
      return { category: "Hồ bơi riêng & Thềm gỗ Teak", brand: "Đá sọc dưa / Mosaic khoáng mặn & Gỗ Teak", heightHintM: 0.35 };
    case "reception_desk":
      return { category: "Quầy lễ tân doanh nghiệp", brand: "Đá cẩm thạch Calacatta & Lam gỗ tiêu âm", heightHintM: 1.05 };
    case "workstation_pod":
      return { category: "Cụm bàn làm việc Ergonomic", brand: "Module tiêu chuẩn văn phòng Hạng A", heightHintM: 0.82 };
    case "conference_table":
      return { category: "Bàn họp lớn tích hợp AV 4K", brand: "Gỗ óc chó & Hệ điện âm bàn thông minh", heightHintM: 0.82 };
  }
}

function buildBlueprintHotspots(
  levels: BlueprintFloorLevel[],
  transforms: AlignedLevelTransform[],
  propertyType?: PropertyType,
): (FurnitureHotspotSpec & { worldPos: [number, number, number] })[] {
  const specs: (FurnitureHotspotSpec & { worldPos: [number, number, number] })[] = [];

  for (let floorIdx = 0; floorIdx < levels.length; floorIdx++) {
    const lvl = levels[floorIdx];
    const tf = transforms[floorIdx];
    const toWorldX = tf ? tf.toWorldX : (mx: number) => mx - lvl.widthM / 2;
    const toWorldZ = tf ? tf.toWorldZ : (my: number) => my - lvl.depthM / 2;

    for (const room of lvl.rooms) {
      const anchor = computeRoomWorldInteriorBox(room, toWorldX, toWorldZ);
      const rcx = anchor.cx;
      const rcz = anchor.cz;
      const roomFixtures = lvl.fixtures.filter((f) => f.roomId === room.id);

      const prioritized = roomFixtures.slice(0, 4);
      for (const fx of prioritized) {
        const meta = getFixtureBrandAndCategory(fx.kind);
        const wx = toWorldX(fx.mx + fx.mw / 2);
        const wz = toWorldZ(fx.my + fx.md / 2);

        const displayLabel =
          fx.kind === "sofa_sectional" && room.id === "living" && propertyType !== "van-phong"
            ? "Sofa nỉ Bouclé Ý"
            : fx.label;

        const dimA = Math.max(fx.mw, fx.md).toFixed(2).replace(".", ",");
        const dimB = Math.min(fx.mw, fx.md).toFixed(2).replace(".", ",");

        specs.push({
          id: fx.id,
          roomId: room.id,
          floorIdx,
          label: displayLabel,
          category: meta.category,
          material: fx.spec,
          brand: meta.brand,
          dimensions: `${dimA}m × ${dimB}m`,
          localOffset: [wx - rcx, meta.heightHintM, wz - rcz],
          worldPos: [wx, FLOOR_TOP_Y + meta.heightHintM, wz],
        });
      }

      if (prioritized.length < 2) {
        const floorLabel =
          room.floorMaterial === "oak_herringbone"
            ? "Sàn gỗ sồi xương cá 15mm"
            : room.floorMaterial === "travertine_stone"
              ? "Đá Travertine Ý nguyên tấm"
              : room.floorMaterial === "porcelain_wet"
                ? "Gạch Porcelain chống trượt R11"
                : room.floorMaterial === "teak_deck"
                  ? "Sàn gỗ Teak tự nhiên ngoài trời"
                  : room.floorMaterial === "carpet_tile"
                    ? "Thảm viên tiêu âm sàn nâng"
                    : "Đá Granite khò nhám chịu lực";
        specs.push({
          id: `${room.id}-floor-spec`,
          roomId: room.id,
          floorIdx,
          label: floorLabel,
          category: "Vật liệu sàn hoàn thiện",
          material: room.note,
          brand: "Tiêu chuẩn bàn giao cao cấp E0",
          dimensions: `${room.lengthM}m × ${room.widthM}m`,
          localOffset: [0, 0.16, 0],
          worldPos: [rcx, FLOOR_TOP_Y + 0.16, rcz],
        });
      }
    }
  }

  return specs;
}

export function resolveRoomMedia(
  room: FloorRoom,
  roomIndex: number,
  roomImages?: string[],
  linkedRooms?: LinkedRoomPhoto[],
): {
  image: string | null;
  caption: string;
  photoIndex: number;
  tourSceneIndex: number;
  connectedLabels: string[];
} {
  const mapRoomIdToPhotoIdx = (id: string): number => {
    if (id === "balcony" || id === "garage" || id === "pool") return 0;
    if (id === "living" || id === "foyer" || id === "corridor" || id === "stair") return 1;
    if (id === "kitchen" || id === "laundry" || id === "boardroom") return 1;
    if (id === "master" || id.startsWith("bed") || id.startsWith("wc") || id === "bath" || id === "director") return 2;
    return Math.min(roomIndex, 2);
  };

  const mapRoomIdToTourIdx = (id: string): number => {
    if (id === "balcony" || id === "garage") return 0;
    if (id === "living" || id === "foyer" || id === "corridor") return 1;
    if (id === "kitchen" || id === "laundry" || id === "boardroom") return 2;
    if (id === "master" || id.startsWith("bed") || id.startsWith("wc") || id === "bath" || id === "director") return 3;
    return 1;
  };

  if (linkedRooms && linkedRooms.length > 0) {
    const byFloorIdx = linkedRooms.find((lr) => lr.floorPlanRoomIndex === roomIndex);
    const targetIdx = Math.min(linkedRooms.length - 1, mapRoomIdToPhotoIdx(room.id));
    const matched = byFloorIdx ?? linkedRooms[targetIdx] ?? linkedRooms[0];
    const matchedIdx = Math.max(0, linkedRooms.indexOf(matched));
    const connectedLabels = matched.connectedTo
      .map((cid) => linkedRooms.find((item) => item.id === cid)?.label)
      .filter((v): v is string => Boolean(v));

    return {
      image: matched.image,
      caption: matched.caption || room.note,
      photoIndex: matchedIdx,
      tourSceneIndex: mapRoomIdToTourIdx(room.id),
      connectedLabels,
    };
  }

  if (roomImages && roomImages.length > 0) {
    const pIdx = Math.min(roomImages.length - 1, mapRoomIdToPhotoIdx(room.id));
    return {
      image: roomImages[pIdx] ?? roomImages[0],
      caption: room.note,
      photoIndex: pIdx,
      tourSceneIndex: mapRoomIdToTourIdx(room.id),
      connectedLabels: [],
    };
  }

  return {
    image: null,
    caption: room.note,
    photoIndex: 0,
    tourSceneIndex: mapRoomIdToTourIdx(room.id),
    connectedLabels: [],
  };
}

function directionToSunPosition(direction?: string): { pos: [number, number, number]; label: string } {
  const map: Record<string, number> = {
    Bắc: 0,
    "Đông Bắc": Math.PI * 0.25,
    Đông: Math.PI * 0.5,
    "Đông Nam": Math.PI * 0.75,
    Nam: Math.PI,
    "Tây Nam": Math.PI * 1.25,
    Tây: Math.PI * 1.5,
    "Tây Bắc": Math.PI * 1.75,
  };
  const angle = direction && direction in map ? map[direction] : Math.PI * 0.75;
  const radius = 18;
  const x = Math.sin(angle) * radius;
  const z = -Math.cos(angle) * radius;
  return { pos: [x, 16.5, z], label: direction || "Đông Nam" };
}

function hasWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl =
      c.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("experimental-webgl");
    if (!gl) return false;
    const ext = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Soft Rounded-Rectangle Ambient Occlusion (AO) Contact Shadow Texture
 * Eliminates the "floating CG" look beneath every piece of furniture & appliance!
 */
function createFurnitureAOTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, "rgba(10, 8, 6, 0.56)");
    g.addColorStop(0.55, "rgba(10, 8, 6, 0.30)");
    g.addColorStop(0.82, "rgba(10, 8, 6, 0.10)");
    g.addColorStop(1, "rgba(10, 8, 6, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Linear Wall-Floor & Wall-Ceiling Corner Ambient Occlusion Strip Texture
 * Grounds wall baseboards and ceiling joints with soft architectural contact shadows!
 */
function createLinearJointAOTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(12, 9, 6, 0)");
    g.addColorStop(0.35, "rgba(12, 9, 6, 0.22)");
    g.addColorStop(0.5, "rgba(12, 9, 6, 0.48)");
    g.addColorStop(0.65, "rgba(12, 9, 6, 0.22)");
    g.addColorStop(1, "rgba(12, 9, 6, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1024×1024 High-Resolution Procedural ArchViz Material Textures
 */
function createArchVizTexture(
  kind:
    | "chevron-oak"
    | "calacatta-marble"
    | "travertine-tile"
    | "porcelain-wet"
    | "granite-paver"
    | "carpet-tile"
    | "ribbed-walnut"
    | "decking-teak"
    | "boucle-weave"
    | "abstract-art"
    | "skyline-backdrop",
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const size = kind === "boucle-weave" || kind === "abstract-art" || kind === "carpet-tile" ? 512 : 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (kind === "chevron-oak") {
      ctx.fillStyle = "#865E38";
      ctx.fillRect(0, 0, size, size);
      const cols = 8;
      const rows = 16;
      const cw = size / cols;
      const rh = size / rows;
      const tones = ["#966D45", "#805833", "#9F774F", "#754F2C", "#8C633C", "#855D37"];

      for (let c = 0; c < cols; c++) {
        const dir = c % 2 === 0 ? 1 : -1;
        const x0 = c * cw;
        for (let r = -2; r < rows + 2; r++) {
          const y0 = r * rh;
          const skew = dir * rh * 0.65;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + cw, y0 + skew);
          ctx.lineTo(x0 + cw, y0 + rh + skew);
          ctx.lineTo(x0, y0 + rh);
          ctx.closePath();
          ctx.fillStyle = tones[Math.abs(c * 5 + r * 3) % tones.length];
          ctx.fill();
          ctx.clip();

          ctx.strokeStyle = "rgba(38, 22, 9, 0.25)";
          ctx.lineWidth = 1.3;
          for (let g = 0; g < 8; g++) {
            const gy = y0 + (g / 8) * rh;
            ctx.beginPath();
            ctx.moveTo(x0, gy);
            ctx.bezierCurveTo(
              x0 + cw * 0.35,
              gy + skew * 0.35 + ((g % 2) - 0.5) * 3,
              x0 + cw * 0.7,
              gy + skew * 0.7 - ((g % 2) - 0.5) * 3,
              x0 + cw,
              gy + skew,
            );
            ctx.stroke();
          }
          ctx.restore();

          ctx.strokeStyle = "rgba(30, 17, 7, 0.58)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + cw, y0 + skew);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(26, 15, 6, 0.62)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0, size);
        ctx.stroke();
      }
    } else if (kind === "calacatta-marble") {
      const bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0, "#ECE6DB");
      bg.addColorStop(0.5, "#E0D9CC");
      bg.addColorStop(1, "#E9E2D6");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 16; i++) {
        const rx = (i * 197) % size;
        const ry = (i * 311) % size;
        const rad = 110 + (i % 4) * 55;
        const g = ctx.createRadialGradient(rx, ry, 8, rx, ry, rad);
        g.addColorStop(0, "rgba(156, 144, 126, 0.18)");
        g.addColorStop(1, "rgba(156, 144, 126, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }

      for (let v = 0; v < 11; v++) {
        const isGold = v % 3 === 0;
        ctx.strokeStyle = isGold ? "rgba(156, 116, 52, 0.42)" : "rgba(88, 82, 75, 0.4)";
        ctx.lineWidth = isGold ? 2.6 : 4.2 - (v % 3);
        ctx.beginPath();
        let vx = (v * 137) % size;
        let vy = 0;
        ctx.moveTo(vx, vy);
        for (let step = 1; step <= 12; step++) {
          vy = (step / 12) * size;
          vx += Math.sin(v * 1.9 + step * 0.85) * 46 + 20;
          ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
    } else if (kind === "travertine-tile") {
      ctx.fillStyle = "#E7DFD2";
      ctx.fillRect(0, 0, size, size);
      const tiles = 4;
      const step = size / tiles;
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const tx = c * step;
          const ty = r * step;
          ctx.fillStyle = (r + c) % 2 === 0 ? "#ECE5D9" : "#E2D9CA";
          ctx.fillRect(tx + 2, ty + 2, step - 4, step - 4);
          for (let s = 0; s < 20; s++) {
            const sy = ty + 8 + ((s * 19 + r * 13 + c * 7) % (step - 16));
            ctx.fillStyle = s % 3 === 0 ? "rgba(150, 134, 112, 0.16)" : "rgba(255, 252, 246, 0.22)";
            ctx.fillRect(tx + 6, sy, step - 12, 2.2);
          }
        }
      }
      ctx.strokeStyle = "rgba(116, 104, 88, 0.34)";
      ctx.lineWidth = 2.6;
      for (let i = 0; i <= tiles; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(size, i * step);
        ctx.stroke();
      }
    } else if (kind === "porcelain-wet") {
      ctx.fillStyle = "#D8D6D0";
      ctx.fillRect(0, 0, size, size);
      const tiles = 6;
      const step = size / tiles;
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const tx = c * step;
          const ty = r * step;
          ctx.fillStyle = (r + c) % 2 === 0 ? "#DFE0DC" : "#D5D6D1";
          ctx.fillRect(tx + 2, ty + 2, step - 4, step - 4);
          ctx.strokeStyle = "rgba(120, 124, 128, 0.18)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tx + 12, ty + step * 0.3);
          ctx.quadraticCurveTo(tx + step * 0.5, ty + step * 0.45, tx + step - 12, ty + step * 0.72);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "rgba(96, 100, 104, 0.42)";
      ctx.lineWidth = 2.4;
      for (let i = 0; i <= tiles; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(size, i * step);
        ctx.stroke();
      }
    } else if (kind === "granite-paver") {
      ctx.fillStyle = "#5C6068";
      ctx.fillRect(0, 0, size, size);
      const cols = 6;
      const rows = 6;
      const cw = size / cols;
      const rh = size / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#666B73" : "#5A5F67";
          ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);
        }
      }
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.12)";
        ctx.fillRect((i * 173) % size, (i * 293) % size, 3, 3);
      }
    } else if (kind === "carpet-tile") {
      ctx.fillStyle = "#525A66";
      ctx.fillRect(0, 0, size, size);
      const tiles = 4;
      const step = size / tiles;
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const even = (r + c) % 2 === 0;
          ctx.fillStyle = even ? "#5B6472" : "#4E5663";
          ctx.fillRect(c * step + 1, r * step + 1, step - 2, step - 2);
          ctx.strokeStyle = "rgba(255,255,255,0.05)";
          ctx.lineWidth = 1;
          for (let k = 4; k < step; k += 8) {
            ctx.beginPath();
            if (even) {
              ctx.moveTo(c * step + k, r * step);
              ctx.lineTo(c * step + k, (r + 1) * step);
            } else {
              ctx.moveTo(c * step, r * step + k);
              ctx.lineTo((c + 1) * step, r * step + k);
            }
            ctx.stroke();
          }
        }
      }
    } else if (kind === "ribbed-walnut") {
      ctx.fillStyle = "#2A1B11";
      ctx.fillRect(0, 0, size, size);
      const slats = 48;
      const sw = size / slats;
      for (let i = 0; i < slats; i++) {
        const sx = i * sw;
        const grad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
        grad.addColorStop(0, "#4B3220");
        grad.addColorStop(0.45, i % 2 === 0 ? "#6E4B31" : "#63422A");
        grad.addColorStop(0.8, "#3B2618");
        grad.addColorStop(1, "#1D120B");
        ctx.fillStyle = grad;
        ctx.fillRect(sx, 0, sw - 2, size);
      }
    } else if (kind === "decking-teak") {
      ctx.fillStyle = "#2B1D12";
      ctx.fillRect(0, 0, size, size);
      const planks = 18;
      const pw = size / planks;
      for (let i = 0; i < planks; i++) {
        const px = i * pw;
        ctx.fillStyle = i % 2 === 0 ? "#8E623D" : "#7F5634";
        ctx.fillRect(px + 2, 0, pw - 5, size);
        ctx.fillStyle = "rgba(255, 215, 175, 0.08)";
        ctx.fillRect(px + 4, 0, 4, size);
      }
    } else if (kind === "boucle-weave") {
      ctx.fillStyle = "#D6CBB9";
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 6) {
        for (let x = 0; x < size; x += 6) {
          const v = ((x * 17 + y * 31) % 28) - 14;
          const base = 208 + v;
          ctx.fillStyle = `rgb(${base}, ${base - 8}, ${base - 20})`;
          ctx.fillRect(x, y, 4, 4);
        }
      }
    } else if (kind === "abstract-art") {
      ctx.fillStyle = "#E8E0D2";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#C4AF92";
      ctx.beginPath();
      ctx.arc(size * 0.56, size * 0.46, size * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1E232C";
      ctx.fillRect(size * 0.18, size * 0.52, size * 0.36, size * 0.3);
      ctx.strokeStyle = "#9C7230";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(size * 0.16, size * 0.26);
      ctx.quadraticCurveTo(size * 0.5, size * 0.16, size * 0.82, size * 0.68);
      ctx.stroke();
    } else if (kind === "skyline-backdrop") {
      const sky = ctx.createLinearGradient(0, 0, 0, size);
      sky.addColorStop(0, "#122033");
      sky.addColorStop(0.34, "#243D58");
      sky.addColorStop(0.56, "#516E88");
      sky.addColorStop(0.68, "#9A8974");
      sky.addColorStop(0.74, "#C6A780");
      sky.addColorStop(0.76, "#2C4256");
      sky.addColorStop(0.85, "#17293C");
      sky.addColorStop(1, "#0C1724");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, size, size);

      const glow = ctx.createRadialGradient(size * 0.52, size * 0.73, 20, size * 0.52, size * 0.73, size * 0.48);
      glow.addColorStop(0, "rgba(242, 206, 152, 0.34)");
      glow.addColorStop(1, "rgba(242, 206, 152, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      const horizonY = size * 0.75;
      ctx.fillStyle = "rgba(18, 30, 44, 0.78)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.bezierCurveTo(size * 0.22, horizonY - 28, size * 0.45, horizonY - 12, size * 0.68, horizonY - 24);
      ctx.bezierCurveTo(size * 0.84, horizonY - 32, size * 0.94, horizonY - 14, size, horizonY - 18);
      ctx.lineTo(size, horizonY + 6);
      ctx.lineTo(0, horizonY + 6);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 28; i++) {
        const wy = horizonY + 14 + i * 7.5;
        const ww = 90 + ((i * 53) % 180);
        const wx = (i * 139) % (size - ww);
        ctx.fillStyle = i % 2 === 0 ? "rgba(228, 192, 140, 0.11)" : "rgba(136, 174, 202, 0.09)";
        ctx.fillRect(wx, wy, ww, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;

  if (kind === "chevron-oak") tex.repeat.set(2.2, 2.2);
  else if (kind === "calacatta-marble") tex.repeat.set(1.5, 1.5);
  else if (kind === "travertine-tile") tex.repeat.set(2.0, 2.0);
  else if (kind === "porcelain-wet") tex.repeat.set(2.2, 2.2);
  else if (kind === "granite-paver") tex.repeat.set(2.4, 2.4);
  else if (kind === "carpet-tile") tex.repeat.set(3.0, 3.0);
  else if (kind === "ribbed-walnut") tex.repeat.set(2.5, 1);
  else if (kind === "decking-teak") tex.repeat.set(2.2, 2.2);
  else if (kind === "boucle-weave") tex.repeat.set(4, 4);
  else tex.repeat.set(1, 1);

  return tex;
}

interface InteriorMaterials {
  boucle: THREE.MeshStandardMaterial;
  fabricAccent: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  oakLight: THREE.MeshStandardMaterial;
  ribbedWalnut: THREE.MeshStandardMaterial;
  matteCabinet: THREE.MeshStandardMaterial;
  calacatta: THREE.MeshPhysicalMaterial;
  porcelainWhite: THREE.MeshPhysicalMaterial;
  stainless: THREE.MeshPhysicalMaterial;
  brushedDarkMetal: THREE.MeshPhysicalMaterial;
  linen: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  glowBrass: THREE.MeshStandardMaterial;
  glowCool: THREE.MeshStandardMaterial;
  plant: THREE.MeshStandardMaterial;
  plantDark: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  smokedGlass: THREE.MeshPhysicalMaterial;
  mirror: THREE.MeshPhysicalMaterial;
  sheerCurtain: THREE.MeshPhysicalMaterial;
  darkScreen: THREE.MeshPhysicalMaterial;
  carBody: THREE.MeshPhysicalMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  poolWater: THREE.MeshPhysicalMaterial;
  furnitureAO: THREE.MeshBasicMaterial;
}

/**
 * Builds an exact 1:1 CAD-positioned & rotated high-craft 3D mesh for EVERY `BlueprintFixture`
 * across all 26 real-market fixture kinds (zero wall clipping, zero blocked doors!).
 *
 * Local coordinate convention before `group.rotation.y = -degToRad(fx.rotationDeg)`:
 * - X in [-localW/2 .. +localW/2]: width across front
 * - Z in [-localD/2 .. +localD/2]: depth from back wall (-Z) toward front (+Z)
 * - Y >= 0: height above finished floor (FLOOR_TOP_Y)
 */
function buildCadFixture3D(
  fx: BlueprintFixture,
  allFixtures: BlueprintFixture[],
  toWorldX: (mx: number) => number,
  toWorldZ: (my: number) => number,
  mats: InteriorMaterials,
  clickableMeshes: THREE.Object3D[],
  wallFullH = WALL_FULL_H,
): THREE.Group {
  const group = new THREE.Group();
  const wx = toWorldX(fx.mx + fx.mw / 2);
  const wz = toWorldZ(fx.my + fx.md / 2);
  group.position.set(wx, FLOOR_TOP_Y, wz);
  group.rotation.y = -THREE.MathUtils.degToRad(fx.rotationDeg);

  const swapped = fx.rotationDeg === 90 || fx.rotationDeg === 270;
  const localW = Math.max(0.22, swapped ? fx.md : fx.mw);
  const localD = Math.max(0.22, swapped ? fx.mw : fx.md);

  const tag = <T extends THREE.Object3D>(obj: T): T => {
    obj.userData = { ...obj.userData, roomId: fx.roomId, fixtureId: fx.id };
    clickableMeshes.push(obj);
    return obj;
  };

  const addBox = (
    bw: number,
    bh: number,
    bd: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    tag(m);
    group.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    h: number,
    seg: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    tag(m);
    group.add(m);
    return m;
  };

  const addCushion = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    const core = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.95, bh, bd * 0.92), mat);
    core.castShadow = true;
    core.receiveShadow = true;
    tag(core);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(bh * 0.46, bh * 0.46, bw * 0.95, 12), mat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0, bd * 0.44);
    roll.castShadow = true;
    tag(roll);
    holder.add(core, roll);
    group.add(holder);
  };

  // Check if a sink or cooktop sits on top of an existing counter/island so we don't duplicate AO on floor
  const overlapsCounter =
    (fx.kind === "sink" || fx.kind === "induction_stove") &&
    allFixtures.some(
      (other) =>
        other.id !== fx.id &&
        other.roomId === fx.roomId &&
        (other.kind === "kitchen_counter" || other.kind === "kitchen_island") &&
        Math.min(fx.mx + fx.mw, other.mx + other.mw) - Math.max(fx.mx, other.mx) > 0.12 &&
        Math.min(fx.my + fx.md, other.my + other.md) - Math.max(fx.my, other.my) > 0.12,
    );

  // Soft Ambient Occlusion (AO) Floor Contact Shadow Decal beneath every floor-standing fixture!
  // Keep staircase AO compact inside stairwell footprint so shadows never bleed under walls
  if (!overlapsCounter) {
    const aoScale = fx.kind === "staircase" ? 0.92 : 1.24;
    const aoDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(localW * aoScale, localD * aoScale),
      mats.furnitureAO,
    );
    aoDecal.rotation.x = -Math.PI / 2;
    aoDecal.position.set(0, 0.004, 0);
    group.add(aoDecal);
  }

  switch (fx.kind) {
    case "shoe_cabinet": {
      // Full-height built-in Foyer shoe/coat cabinet + warm backlit display alcove + toe-kick LED
      const cabH = 2.34;
      addBox(localW * 0.96, 0.88, localD * 0.94, mats.matteCabinet, 0, 0.5, 0);
      addBox(localW * 0.96, 0.84, localD * 0.94, mats.matteCabinet, 0, 1.92, 0);
      // Side walnut end panels
      addBox(0.035, cabH, localD * 0.96, mats.walnut, -localW * 0.48, cabH / 2, 0);
      addBox(0.035, cabH, localD * 0.96, mats.walnut, localW * 0.48, cabH / 2, 0);
      // Warm backlit marble alcove niche (y = 0.94..1.50)
      addBox(localW * 0.9, 0.56, localD * 0.4, mats.ribbedWalnut, 0, 1.22, -localD * 0.24);
      addBox(localW * 0.92, 0.035, localD * 0.92, mats.calacatta, 0, 0.95, 0);
      addBox(localW * 0.86, 0.022, 0.04, mats.glowBrass, 0, 1.47, 0.04, false);
      // Toe-kick welcome LED glow
      addBox(localW * 0.88, 0.025, 0.04, mats.glowBrass, 0, 0.04, localD * 0.36, false);
      // Brushed-brass vertical handles
      addBox(0.016, 0.52, 0.02, mats.brass, -0.04, 0.54, localD * 0.48);
      addBox(0.016, 0.52, 0.02, mats.brass, 0.04, 0.54, localD * 0.48);
      break;
    }

    case "sofa_sectional": {
      // Woven wool area rug extending softly under the coffee zone
      const rug = new THREE.Mesh(new THREE.BoxGeometry(localW * 1.12, 0.016, localD * 1.38), mats.rug);
      rug.position.set(0, 0.009, localD * 0.16);
      rug.receiveShadow = true;
      group.add(rug);

      const hasChaise = localD > 1.08 && localW > 1.75;
      const mainD = hasChaise ? Math.min(0.88, localD * 0.58) : localD * 0.94;
      const backZ = -localD / 2 + mainD / 2;

      // Walnut base plinth
      addBox(localW * 0.98, 0.08, mainD, mats.walnut, 0, 0.05, backZ);
      // Backrest & sculpted wide armrests
      addBox(localW * 0.98, 0.46, 0.16, mats.boucle, 0, 0.42, -localD / 2 + 0.08);
      addBox(0.15, 0.36, mainD, mats.boucle, localW * 0.49 - 0.075, 0.32, backZ);
      addBox(
        0.15,
        0.36,
        hasChaise ? localD * 0.94 : mainD,
        mats.boucle,
        -localW * 0.49 + 0.075,
        0.32,
        hasChaise ? 0 : backZ,
      );

      // Tufted Bouclé seat modules
      const seats = Math.max(2, Math.min(4, Math.round(localW / 0.78)));
      const innerW = localW * 0.98 - 0.3;
      const sw = innerW / seats;
      for (let i = 0; i < seats; i++) {
        const sx = -innerW / 2 + sw * (i + 0.5);
        const isChaiseSeat = hasChaise && i === 0;
        const cD = isChaiseSeat ? localD * 0.92 - 0.14 : mainD - 0.14;
        const cZ = isChaiseSeat ? 0.04 : backZ + 0.05;
        if (isChaiseSeat) {
          addBox(sw + 0.06, 0.08, localD * 0.92, mats.walnut, sx, 0.05, 0);
        }
        addCushion(sw - 0.025, 0.23, cD, mats.boucle, sx, 0.2, cZ);
      }

      // Layered accent throw pillows
      for (let p = 0; p < Math.min(3, seats); p++) {
        const px = -innerW * 0.36 + p * (innerW * 0.36);
        const pil = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), p % 2 === 0 ? mats.fabricAccent : mats.linen);
        pil.scale.set(1.18, 0.92, 0.46);
        pil.position.set(px, 0.43, -localD / 2 + 0.24);
        pil.castShadow = true;
        tag(pil);
        group.add(pil);
      }
      break;
    }

    case "coffee_table": {
      // Honed Calacatta marble rounded coffee table + ribbed walnut pedestal + brass tray
      const rx = localW * 0.46;
      const rz = localD * 0.46;
      const ped = addCyl(Math.min(rx, rz) * 0.58, Math.min(rx, rz) * 0.64, 0.3, 20, mats.ribbedWalnut, 0, 0.15, 0);
      ped.scale.set(rx / Math.max(0.15, Math.min(rx, rz)), 1, rz / Math.max(0.15, Math.min(rx, rz)));

      const top = addCyl(0.48, 0.48, 0.042, 28, mats.calacatta, 0, 0.32, 0);
      top.scale.set(localW * 0.96, 1, localD * 0.96);

      // Decorative brass tray & ceramic vessel
      addBox(Math.min(0.32, localW * 0.4), 0.022, Math.min(0.22, localD * 0.36), mats.brass, 0.04, 0.355, 0);
      addCyl(0.045, 0.06, 0.14, 12, mats.porcelainWhite, -0.06, 0.41, 0.02);
      break;
    }

    case "tv_console": {
      // Fluted walnut acoustic wall panel + low floating walnut/marble console + 65" bezel-less OLED dark-glass TV
      const panelW = localW * 0.98;
      addBox(panelW, 1.88, 0.038, mats.ribbedWalnut, 0, 1.06, -localD / 2 + 0.02);
      // Floating media console + marble top + warm under-console LED
      addBox(localW * 0.96, 0.28, localD * 0.88, mats.walnut, 0, 0.24, 0.02);
      addBox(localW * 0.97, 0.032, localD * 0.9, mats.calacatta, 0, 0.395, 0.02);
      addBox(localW * 0.84, 0.018, 0.04, mats.glowBrass, 0, 0.09, 0.04, false);

      // Wall-mounted 65" bezel-less OLED TV + soundbar
      const tvW = Math.min(localW * 0.88, 1.54);
      const tvH = Math.min(0.88, tvW * 0.56);
      addBox(tvW + 0.022, tvH + 0.022, 0.024, mats.brushedDarkMetal, 0, 1.12, -localD / 2 + 0.055);
      addBox(tvW, tvH, 0.028, mats.darkScreen, 0, 1.12, -localD / 2 + 0.062);
      addBox(Math.min(0.86, tvW * 0.65), 0.055, 0.085, mats.brushedDarkMetal, 0, 0.44, 0.04);
      break;
    }

    case "dining_set": {
      // 4-to-8 seat Calacatta marble dining table + curved walnut/Bouclé chairs + sculptural pendant chandelier
      const longAlongX = localW >= localD;
      const tblW = longAlongX ? localW * 0.82 : localW * 0.62;
      const tblD = longAlongX ? localD * 0.62 : localD * 0.82;

      addBox(tblW, 0.048, tblD, mats.calacatta, 0, 0.74, 0);
      if (Math.max(tblW, tblD) > 1.5) {
        const off = Math.max(tblW, tblD) * 0.26;
        addCyl(0.16, 0.21, 0.71, 18, mats.ribbedWalnut, longAlongX ? -off : 0, 0.355, longAlongX ? 0 : -off);
        addCyl(0.16, 0.21, 0.71, 18, mats.ribbedWalnut, longAlongX ? off : 0, 0.355, longAlongX ? 0 : off);
      } else {
        addCyl(0.2, 0.26, 0.71, 20, mats.ribbedWalnut, 0, 0.355, 0);
      }

      const spanLen = Math.max(tblW, tblD);
      const perSide = spanLen >= 2.15 ? 4 : spanLen >= 1.55 ? 3 : 2;

      const addDiningChair = (cx: number, cz: number, faceAngleY: number) => {
        const ch = new THREE.Group();
        ch.position.set(cx, 0, cz);
        ch.rotation.y = faceAngleY;
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.07, 16), mats.boucle);
        seat.position.y = 0.45;
        seat.castShadow = true;
        tag(seat);
        const back = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.2, 0.32, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9),
          mats.walnut,
        );
        back.position.y = 0.63;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.43, 8), mats.walnut);
        leg.position.y = 0.215;
        ch.add(seat, back, leg);
        group.add(ch);
      };

      for (let i = 0; i < perSide; i++) {
        const t = (i / (perSide - 1) - 0.5) * (spanLen * 0.72);
        if (longAlongX) {
          addDiningChair(t, -localD * 0.36, 0);
          addDiningChair(t, localD * 0.36, Math.PI);
        } else {
          addDiningChair(-localW * 0.36, t, Math.PI / 2);
          addDiningChair(localW * 0.36, t, -Math.PI / 2);
        }
      }

      // Sculptural suspended warm-brass pendant chandelier above dining table
      const pendLen = spanLen * 0.68;
      addBox(
        longAlongX ? pendLen : 0.06,
        0.045,
        longAlongX ? 0.06 : pendLen,
        mats.glowBrass,
        0,
        1.94,
        0,
        false,
      );
      for (const s of [-0.28, 0.28]) {
        addCyl(
          0.006,
          0.006,
          0.68,
          6,
          mats.brass,
          longAlongX ? pendLen * s : 0,
          2.28,
          longAlongX ? 0 : pendLen * s,
        );
      }
      break;
    }

    case "kitchen_counter": {
      // Base cabinetry + quartz countertop + marble slab backsplash + upper wall cabinets + warm under-cabinet LED
      addBox(localW * 0.98, 0.85, localD * 0.94, mats.matteCabinet, 0, 0.435, 0.01);
      addBox(localW * 0.98, 0.07, localD * 0.82, mats.walnut, 0, 0.035, -0.03);
      addBox(localW * 0.99, 0.042, localD * 0.97, mats.calacatta, 0, 0.88, 0.01);
      // Marble backsplash slab
      addBox(localW * 0.98, 0.62, 0.028, mats.calacatta, 0, 1.2, -localD / 2 + 0.02);
      // Ribbed walnut upper cabinets + glowing warm LED strip underneath
      const upperD = Math.min(0.38, localD * 0.62);
      addBox(localW * 0.98, 0.82, upperD, mats.ribbedWalnut, 0, 1.93, -localD / 2 + upperD / 2 + 0.01);
      addBox(localW * 0.92, 0.022, 0.035, mats.glowBrass, 0, 1.505, -localD / 2 + upperD * 0.78, false);

      // Brushed-brass drawer pulls along front
      const bays = Math.max(2, Math.round(localW / 0.6));
      for (let b = 0; b < bays; b++) {
        const bx = -localW * 0.44 + ((b + 0.5) / bays) * (localW * 0.88);
        addBox(0.16, 0.014, 0.02, mats.brass, bx, 0.76, localD * 0.48);
      }
      break;
    }

    case "kitchen_island": {
      // Waterfall Calacatta Marble Kitchen Island + Barstools + Linear Pendant
      const coreD = localD * 0.76;
      addBox(localW - 0.09, 0.86, coreD - 0.06, mats.walnut, 0, 0.43, -localD * 0.08);
      addBox(localW, 0.048, coreD + 0.14, mats.calacatta, 0, 0.885, -localD * 0.03);
      addBox(0.048, 0.88, coreD + 0.14, mats.calacatta, -localW / 2 + 0.024, 0.44, -localD * 0.03);
      addBox(0.048, 0.88, coreD + 0.14, mats.calacatta, localW / 2 - 0.024, 0.44, -localD * 0.03);

      // Sculpted counter barstools along front overhang
      const stoolCount = Math.max(2, Math.min(3, Math.floor(localW / 0.62)));
      for (let i = 0; i < stoolCount; i++) {
        const sx = (i - (stoolCount - 1) / 2) * (localW / (stoolCount + 0.3));
        addCyl(0.155, 0.14, 0.075, 16, mats.boucle, sx, 0.62, localD * 0.34);
        addCyl(0.024, 0.05, 0.58, 10, mats.brass, sx, 0.29, localD * 0.34);
      }

      // Linear brass island pendant
      addBox(localW * 0.74, 0.04, 0.055, mats.glowBrass, 0, 1.98, -localD * 0.03, false);
      break;
    }

    case "sink": {
      // Undermount stainless steel basin + sculpted gooseneck faucet (+ standalone utility cabinet if in laundry)
      if (!overlapsCounter) {
        addBox(localW * 0.96, 0.85, localD * 0.94, mats.matteCabinet, 0, 0.425, 0);
        addBox(localW * 0.98, 0.04, localD * 0.96, mats.calacatta, 0, 0.87, 0);
      }
      const rimY = overlapsCounter ? 0.906 : 0.895;
      const sw = Math.min(localW * 0.86, 0.68);
      const sd = Math.min(localD * 0.76, 0.44);
      addBox(sw + 0.04, 0.014, sd + 0.04, mats.stainless, 0, rimY, 0.02);
      addBox(sw, 0.018, sd, mats.brushedDarkMetal, 0, rimY + 0.004, 0.02);
      addCyl(0.032, 0.032, 0.02, 12, mats.stainless, 0, rimY + 0.008, 0.02);

      // Tall gooseneck mixer faucet
      addCyl(0.016, 0.022, 0.24, 10, mats.stainless, 0, rimY + 0.12, -sd * 0.54);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.013, 10, 18, Math.PI), mats.stainless);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(0, rimY + 0.23, -sd * 0.54 + 0.085);
      tag(arch);
      group.add(arch);
      break;
    }

    case "induction_stove": {
      // Schott Ceran black ceramic glass induction cooktop + range hood above
      if (!overlapsCounter) {
        addBox(localW * 0.96, 0.85, localD * 0.94, mats.matteCabinet, 0, 0.425, 0);
        addBox(localW * 0.98, 0.04, localD * 0.96, mats.calacatta, 0, 0.87, 0);
      }
      const plateY = overlapsCounter ? 0.908 : 0.896;
      const pw = Math.min(localW * 0.9, 0.76);
      const pd = Math.min(localD * 0.82, 0.48);
      addBox(pw, 0.018, pd, mats.darkScreen, 0, plateY, 0.01);

      // 4 subtle ceramic cooking zone rings
      for (const [zx, zz, rad] of [
        [-pw * 0.24, -pd * 0.2, 0.085],
        [pw * 0.24, -pd * 0.18, 0.095],
        [-pw * 0.24, pd * 0.2, 0.075],
        [pw * 0.24, pd * 0.2, 0.08],
      ]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.005, 8, 20), mats.stainless);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(zx, plateY + 0.011, zz + 0.01);
        group.add(ring);
      }

      // Brushed-titanium & dark-glass range hood + task LED
      addBox(pw * 1.02, 0.065, pd * 0.92, mats.brushedDarkMetal, 0, 1.54, -0.02);
      addBox(pw * 0.44, 0.42, pd * 0.55, mats.stainless, 0, 1.78, -0.08);
      addBox(pw * 0.82, 0.016, 0.04, mats.glowBrass, 0, 1.505, 0.06, false);
      break;
    }

    case "fridge_double": {
      // Tall double-door Side-by-Side / French-door refrigerator + ice/water alcove
      const fh = 2.06;
      addBox(localW * 0.96, fh, localD * 0.88, mats.brushedDarkMetal, 0, fh / 2, -0.02);
      // Left & right split stainless doors
      const doorW = localW * 0.465;
      addBox(doorW, fh - 0.08, 0.045, mats.stainless, -doorW / 2 - 0.01, fh / 2, localD * 0.44);
      addBox(doorW, fh - 0.08, 0.045, mats.stainless, doorW / 2 + 0.01, fh / 2, localD * 0.44);
      // Recessed vertical handles
      addBox(0.018, 0.78, 0.026, mats.brass, -0.032, 1.18, localD * 0.47);
      addBox(0.018, 0.78, 0.026, mats.brass, 0.032, 1.18, localD * 0.47);
      // Ice & water dispenser niche
      addBox(doorW * 0.52, 0.28, 0.02, mats.darkScreen, -doorW * 0.5, 1.24, localD * 0.465);
      // Built-in top bridge cabinet
      addBox(localW * 0.96, 0.28, localD * 0.92, mats.ribbedWalnut, 0, fh + 0.15, 0);
      break;
    }

    case "washer_dryer": {
      // Stacked Front-Load Washer-Dryer Tower with 3D Glass Porthole Drum Doors & Rotary Control Dial!
      const unitW = Math.min(localW * 0.94, 0.68);
      const unitD = Math.min(localD * 0.92, 0.68);
      // Lower washer (0..0.88) + Upper heat-pump dryer (0.90..1.76)
      addBox(unitW, 0.87, unitD, mats.porcelainWhite, 0, 0.435, -0.02);
      addBox(unitW, 0.85, unitD, mats.porcelainWhite, 0, 1.325, -0.02);
      // Center sleek black LED control bar + rotary dial
      addBox(unitW * 0.96, 0.085, 0.025, mats.darkScreen, 0, 0.89, unitD / 2 - 0.01);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 16), mats.stainless);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 0.89, unitD / 2 + 0.008);
      group.add(dial);

      // Circular chrome bezel + smoked-glass drum doors on both washer & dryer
      for (const dy of [0.43, 1.34]) {
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 12, 24), mats.brushedDarkMetal);
        bezel.position.set(0, dy, unitD / 2 - 0.005);
        const drumGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.03, 22), mats.smokedGlass);
        drumGlass.rotation.x = Math.PI / 2;
        drumGlass.position.set(0, dy, unitD / 2 - 0.01);
        tag(bezel);
        group.add(bezel, drumGlass);
      }

      // Upper laundry detergent & towel utility rack above tower
      addBox(unitW * 0.96, 0.028, unitD * 0.72, mats.walnut, 0, 1.98, -0.06);
      addBox(unitW * 0.92, 0.018, 0.018, mats.stainless, 0, 1.88, unitD * 0.2);
      break;
    }

    case "bed_king":
    case "bed_queen": {
      const isKing = fx.kind === "bed_king";
      const bedW = localW * 0.94;
      const bedD = localD * 0.94;

      // Soft bedroom rug extending neatly under bed
      const rug = new THREE.Mesh(new THREE.BoxGeometry(bedW * 1.18, 0.016, bedD * 0.86), mats.rug);
      rug.position.set(0, 0.009, bedD * 0.08);
      rug.receiveShadow = true;
      group.add(rug);

      // Ribbed fluted-walnut feature headboard wall panel + brass trim
      addBox(bedW * 1.06, 2.18, 0.04, mats.ribbedWalnut, 0, 1.09, -bedD / 2 + 0.02);
      addBox(bedW * 1.04, 1.06, 0.11, mats.boucle, 0, 0.54, -bedD / 2 + 0.08);
      addBox(bedW * 1.05, 0.028, 0.12, mats.brass, 0, 1.08, -bedD / 2 + 0.08);

      // Walnut platform base + pocket-spring mattress + folded throw blanket
      addBox(bedW, 0.22, bedD - 0.08, mats.walnut, 0, 0.11, 0.04);
      addCushion(bedW * 0.96, 0.25, bedD - 0.16, mats.linen, 0, 0.33, 0.06);
      addBox(bedW * 0.97, 0.065, (bedD - 0.16) * 0.44, mats.fabricAccent, 0, 0.47, bedD * 0.26);

      // Layered plush sleeping & bolster pillows
      const pillowCount = isKing ? 2 : 2;
      for (let i = 0; i < pillowCount; i++) {
        const side = i === 0 ? -1 : 1;
        const px = side * bedW * 0.24;
        const backPil = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), mats.linen);
        backPil.scale.set(1.42, 0.56, 0.72);
        backPil.position.set(px, 0.52, -bedD * 0.31);
        backPil.castShadow = true;
        tag(backPil);
        const frontPil = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mats.fabricAccent);
        frontPil.scale.set(1.25, 0.52, 0.65);
        frontPil.position.set(px, 0.5, -bedD * 0.19);
        group.add(backPil, frontPil);
      }
      break;
    }

    case "wardrobe": {
      // Full-height sliding smoked-glass & walnut wardrobe with interior warm vertical LED strips
      const wh = 2.36;
      addBox(localW * 0.98, wh, localD * 0.92, mats.walnut, 0, wh / 2, -0.02);
      // Interior shelves & warm vertical LED strips visible through smoked glass
      addBox(localW * 0.9, 0.028, localD * 0.76, mats.oakLight, 0, 1.68, -0.02);
      addBox(localW * 0.9, 0.028, localD * 0.76, mats.oakLight, 0, 0.92, -0.02);
      addBox(0.02, wh - 0.24, 0.025, mats.glowBrass, -localW * 0.28, wh / 2, 0.08, false);
      addBox(0.02, wh - 0.24, 0.025, mats.glowBrass, localW * 0.28, wh / 2, 0.08, false);

      // Sliding smoked-glass doors in dark-bronze frames on double track
      const panels = Math.max(2, Math.min(4, Math.round(localW / 0.68)));
      const pw = (localW * 0.96) / panels;
      for (let p = 0; p < panels; p++) {
        const px = -localW * 0.48 + pw * (p + 0.5);
        const zTrack = localD * 0.44 + (p % 2 === 0 ? 0.015 : -0.012);
        addBox(pw - 0.01, wh - 0.08, 0.024, mats.smokedGlass, px, wh / 2, zTrack);
        addBox(0.022, wh - 0.06, 0.032, mats.brushedDarkMetal, px - pw / 2 + 0.012, wh / 2, zTrack);
        addBox(0.022, wh - 0.06, 0.032, mats.brushedDarkMetal, px + pw / 2 - 0.012, wh / 2, zTrack);
      }
      break;
    }

    case "nightstand": {
      // Floating walnut nightstand + Calacatta stone top + warm alabaster globe bedside lamp
      addBox(localW * 0.92, 0.34, localD * 0.9, mats.walnut, 0, 0.24, 0);
      addBox(localW * 0.95, 0.03, localD * 0.93, mats.calacatta, 0, 0.425, 0);
      addBox(localW * 0.42, 0.014, 0.02, mats.brass, 0, 0.3, localD * 0.46);
      addCyl(0.048, 0.065, 0.11, 12, mats.brass, 0, 0.495, 0);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), mats.glowBrass);
      globe.position.set(0, 0.61, 0);
      tag(globe);
      group.add(globe);
      break;
    }

    case "desk_chair": {
      // Walnut work/vanity desk + brass legs + laptop/mirror + ergonomic upholstered chair
      const deskD = localD * 0.68;
      const deskZ = -localD / 2 + deskD / 2;
      addBox(localW * 0.96, 0.055, deskD, mats.walnut, 0, 0.74, deskZ);
      for (const sx of [-localW * 0.44, localW * 0.44]) {
        addBox(0.035, 0.72, deskD * 0.86, mats.brushedDarkMetal, sx, 0.36, deskZ);
      }
      // Sleek laptop / display on desk
      addBox(0.34, 0.012, 0.23, mats.stainless, -localW * 0.1, 0.775, deskZ + 0.04);
      const screen = addBox(0.34, 0.22, 0.012, mats.darkScreen, -localW * 0.1, 0.88, deskZ - 0.07);
      screen.rotation.x = -0.18;

      // Ergonomic swivel chair tucked neatly in front (+Z)
      const chairZ = localD * 0.24;
      addCyl(0.21, 0.2, 0.07, 16, mats.boucle, 0, 0.46, chairZ);
      const back = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.34, 14, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
        mats.walnut,
      );
      back.position.set(0, 0.65, chairZ);
      addCyl(0.028, 0.028, 0.38, 10, mats.brushedDarkMetal, 0, 0.24, chairZ);
      addCyl(0.22, 0.22, 0.025, 5, mats.brushedDarkMetal, 0, 0.03, chairZ);
      group.add(back);
      break;
    }

    case "toilet": {
      // Wall-hung rimless porcelain toilet + concealed cistern ledge + brushed-brass flush plate
      const tw = Math.min(localW * 0.86, 0.42);
      const td = Math.min(localD * 0.88, 0.62);
      // Concealed cistern wall box + flush actuator plate
      addBox(tw * 1.15, 1.08, 0.14, mats.matteCabinet, 0, 0.54, -localD / 2 + 0.07);
      addBox(tw * 1.18, 0.028, 0.155, mats.calacatta, 0, 1.09, -localD / 2 + 0.075);
      addBox(0.22, 0.14, 0.018, mats.brass, 0, 0.96, -localD / 2 + 0.145);

      // Cantilevered sculpted ceramic bowl & soft-close seat lid
      const bowl = addCyl(tw * 0.48, tw * 0.36, 0.32, 20, mats.porcelainWhite, 0, 0.28, 0.06);
      bowl.scale.set(1, 1, td / Math.max(0.22, tw));
      const lid = addCyl(tw * 0.49, tw * 0.49, 0.035, 20, mats.porcelainWhite, 0, 0.455, 0.06);
      lid.scale.set(1, 1, td / Math.max(0.22, tw));
      break;
    }

    case "vanity_sink": {
      // Floating ribbed-walnut vanity cabinet + Calacatta counter + vessel basin + brass tap + backlit LED mirror
      addBox(localW * 0.96, 0.46, localD * 0.92, mats.ribbedWalnut, 0, 0.54, 0);
      addBox(localW * 0.98, 0.042, localD * 0.95, mats.calacatta, 0, 0.79, 0);
      addBox(localW * 0.88, 0.02, 0.04, mats.glowBrass, 0, 0.3, 0.06, false);

      // Sculpted porcelain vessel basin + brass mixer faucet
      const basin = addCyl(0.21, 0.16, 0.12, 22, mats.porcelainWhite, 0, 0.87, 0.03);
      basin.scale.set(Math.min(1.35, (localW * 0.55) / 0.42), 1, 0.85);
      addCyl(0.016, 0.02, 0.2, 10, mats.brass, 0, 0.91, -localD * 0.28);
      addBox(0.022, 0.018, 0.11, mats.brass, 0, 0.99, -localD * 0.22);

      // Backlit LED mirror mounted on rear wall
      const mirW = Math.min(localW * 0.88, 1.15);
      const mirH = 0.82;
      addBox(mirW + 0.05, mirH + 0.05, 0.016, mats.glowBrass, 0, 1.48, -localD / 2 + 0.018, false);
      addBox(mirW, mirH, 0.024, mats.mirror, 0, 1.48, -localD / 2 + 0.028);
      break;
    }

    case "shower_glass": {
      // Recessed stone shower tray + linear drain + frameless 10mm glass enclosure + overhead rain-shower head
      addBox(localW * 0.98, 0.038, localD * 0.98, mats.calacatta, 0, 0.02, 0);
      addBox(localW * 0.72, 0.042, 0.055, mats.stainless, 0, 0.022, -localD * 0.34);

      const glassH = 2.14;
      // Front frameless glass panel + top chrome/brass stabilizer bar + vertical pull handle
      addBox(localW * 0.96, glassH, 0.022, mats.glass, 0, glassH / 2 + 0.03, localD / 2 - 0.015, false);
      addBox(localW * 0.98, 0.028, 0.035, mats.stainless, 0, glassH + 0.03, localD / 2 - 0.015);
      // Side glass return panel
      addBox(0.022, glassH, localD * 0.96, mats.glass, localW / 2 - 0.015, glassH / 2 + 0.03, 0, false);
      addBox(0.02, 0.48, 0.045, mats.stainless, localW * 0.22, 1.05, localD / 2 - 0.015);

      // Thermostatic shower riser column + 300mm overhead rain disc on back wall (-Z)
      addCyl(0.014, 0.014, 1.15, 10, mats.stainless, 0, 1.54, -localD / 2 + 0.06);
      addBox(0.24, 0.04, 0.07, mats.stainless, 0, 1.05, -localD / 2 + 0.07);
      addBox(0.024, 0.024, 0.36, mats.stainless, 0, 2.11, -localD / 2 + 0.22);
      addCyl(0.15, 0.15, 0.02, 20, mats.stainless, 0, 2.09, -localD / 2 + 0.38);
      break;
    }

    case "bathtub": {
      // Sculpted oval freestanding Solid-Surface soaking tub + floor-standing brass filler
      const longX = localW >= localD;
      const tubMajor = Math.max(localW, localD) * 0.92;
      const tubMinor = Math.min(localW, localD) * 0.88;
      const outer = addCyl(0.46, 0.38, 0.56, 28, mats.porcelainWhite, 0, 0.28, 0);
      outer.scale.set(longX ? tubMajor : tubMinor, 1, longX ? tubMinor : tubMajor);
      const well = addCyl(0.41, 0.35, 0.04, 24, mats.glass, 0, 0.545, 0);
      well.scale.set(longX ? tubMajor * 0.88 : tubMinor * 0.84, 1, longX ? tubMinor * 0.84 : tubMajor * 0.88);

      // Floor-mounted brass spout
      const fxOff = longX ? tubMajor * 0.46 : 0;
      const fzOff = longX ? 0 : -tubMajor * 0.46;
      addCyl(0.018, 0.026, 0.74, 10, mats.brass, fxOff, 0.37, fzOff);
      break;
    }

    case "staircase": {
      // REAL Architectural Timber/Concrete Flight + Brushed-Bronze & Laminated-Glass Handrail
      // Strictly clamped inside the staircase room bounds (width, run, risers, stringers & handrail) so flights NEVER clip adjacent walls!
      const longX = localW >= localD;
      const majorSpan = longX ? localW : localD;
      const minorSpan = longX ? localD : localW;

      const safeMajor = Math.max(0.42, majorSpan - 0.08);
      const safeMinor = Math.max(0.38, minorSpan - 0.08);
      const runLen = Math.min(safeMajor, Math.max(0.42, majorSpan * 0.9));
      const hasOpenAtriumBay = safeMinor >= 2.25;
      const flightW = Math.min(safeMinor, Math.min(1.26, safeMinor * (hasOpenAtriumBay ? 0.54 : 0.86)));
      const rawOffset = hasOpenAtriumBay ? -safeMinor * 0.18 : 0;
      const maxOffset = Math.max(0, (safeMinor - flightW) * 0.5);
      const flightOffset = Math.max(-maxOffset, Math.min(maxOffset, rawOffset));

      const steps = Math.max(6, Math.min(14, Math.round(runLen / 0.24)));
      const maxWallRise = Math.max(1.4, wallFullH - FLOOR_TOP_Y - 0.04);
      const totalRise = Math.min(maxWallRise, Math.max(1.4, Math.min(maxWallRise, runLen * 1.75)));
      const stepRise = totalRise / steps;
      const treadRun = runLen / steps;
      const slopeAngle = Math.atan2(totalRise, runLen);
      const slopeLen = Math.hypot(runLen, totalRise);

      // Stepped concrete riser carriage + warm solid oak treads strictly inside [-runLen/2 .. +runLen/2]
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps - 0.5;
        const stepTopY = (s + 1) * stepRise;
        const riserH = Math.max(0.06, stepRise * 0.8);
        const treadThick = Math.min(0.042, stepRise * 0.28);
        if (longX) {
          addBox(treadRun * 0.92, riserH, flightW * 0.92, mats.matteCabinet, t * runLen, stepTopY - riserH / 2 - 0.015, flightOffset);
          addBox(treadRun * 0.98, treadThick, flightW, mats.oakLight, t * runLen, stepTopY - treadThick / 2, flightOffset);
        } else {
          addBox(flightW * 0.92, riserH, treadRun * 0.92, mats.matteCabinet, flightOffset, stepTopY - riserH / 2 - 0.015, t * runLen);
          addBox(flightW, treadThick, treadRun * 0.98, mats.oakLight, flightOffset, stepTopY - treadThick / 2, t * runLen);
        }
      }

      // Dual architectural slanted steel stringer beams clamped strictly within runLen horizontally
      const stringerDepth = 0.1;
      const maxHorizSlope = Math.max(
        0.35,
        (runLen - stringerDepth * Math.sin(slopeAngle)) / Math.max(0.28, Math.cos(slopeAngle)),
      );
      const safeSlopeLen = Math.min(slopeLen * 0.94, maxHorizSlope);

      for (const side of [-1, 1]) {
        const sideShift = flightOffset + side * Math.max(0.02, flightW / 2 - 0.032);
        if (longX) {
          const stringer = addBox(safeSlopeLen, stringerDepth, 0.04, mats.brushedDarkMetal, 0, totalRise * 0.48, sideShift);
          stringer.rotation.z = slopeAngle;
        } else {
          const stringer = addBox(0.04, stringerDepth, safeSlopeLen, mats.brushedDarkMetal, sideShift, totalRise * 0.48, 0);
          stringer.rotation.x = -slopeAngle;
        }
      }

      // Laminated glass balustrade + brushed-bronze handrail strictly inside flight bounds & below upper slab
      const railH = Math.min(0.74, Math.max(0.42, totalRise * 0.3));
      const railFracEnd = Math.min(0.76, Math.max(0.42, (totalRise - railH) / Math.max(0.6, totalRise)));
      const railSpanLen = safeSlopeLen * railFracEnd;
      const railMidFrac = railFracEnd * 0.5;
      const railCenterRun = (railMidFrac - 0.5) * runLen;
      const railMidY = railMidFrac * totalRise + railH * 0.5;
      const railTopY = railMidFrac * totalRise + railH + 0.02;
      const exposedShift = flightOffset + flightW / 2 - 0.012;
      const oppShift = flightOffset - flightW / 2 + 0.012;

      if (longX) {
        const glassRail = addBox(railSpanLen, railH, 0.02, mats.glass, railCenterRun, railMidY, exposedShift, false);
        glassRail.rotation.z = slopeAngle;
        const bronzeHandrail = addBox(railSpanLen, 0.036, 0.044, mats.brass, railCenterRun, railTopY, exposedShift);
        bronzeHandrail.rotation.z = slopeAngle;
        const oppHandrail = addBox(railSpanLen, 0.03, 0.036, mats.brass, railCenterRun, railTopY, oppShift);
        oppHandrail.rotation.z = slopeAngle;
        for (const frac of [0.06, railFracEnd * 0.52, railFracEnd * 0.96]) {
          const px = (frac - 0.5) * runLen;
          const baseY = frac * totalRise;
          addBox(0.026, railH, 0.026, mats.brass, px, baseY + railH / 2, exposedShift);
        }
      } else {
        const glassRail = addBox(0.02, railH, railSpanLen, mats.glass, exposedShift, railMidY, railCenterRun, false);
        glassRail.rotation.x = -slopeAngle;
        const bronzeHandrail = addBox(0.044, 0.036, railSpanLen, mats.brass, exposedShift, railTopY, railCenterRun);
        bronzeHandrail.rotation.x = -slopeAngle;
        const oppHandrail = addBox(0.036, 0.03, railSpanLen, mats.brass, oppShift, railTopY, railCenterRun);
        oppHandrail.rotation.x = -slopeAngle;
        for (const frac of [0.06, railFracEnd * 0.52, railFracEnd * 0.96]) {
          const pz = (frac - 0.5) * runLen;
          const baseY = frac * totalRise;
          addBox(0.026, railH, 0.026, mats.brass, exposedShift, baseY + railH / 2, pz);
        }
      }

      // Lush indoor atrium planter beneath skylight void ONLY if stairwell has generous clear side bay
      if (hasOpenAtriumBay) {
        const bayStart = flightOffset + flightW / 2 + 0.08;
        const bayEnd = safeMinor / 2 - 0.08;
        const baySpan = bayEnd - bayStart;
        if (baySpan >= 0.58) {
          const pOff = (bayStart + bayEnd) / 2;
          const pOffX = longX ? 0 : pOff;
          const pOffZ = longX ? pOff : 0;
          const canopyR = Math.min(0.28, baySpan * 0.42);
          addCyl(Math.min(0.2, canopyR * 0.72), Math.min(0.15, canopyR * 0.56), 0.34, 16, mats.calacatta, pOffX, 0.17, pOffZ);
          addCyl(0.026, 0.038, 1.02, 8, mats.walnut, pOffX, 0.66, pOffZ);
          const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(canopyR, 1), mats.plant);
          canopy.scale.set(1.06, 0.65, 1.06);
          canopy.position.set(pOffX, 1.2, pOffZ);
          canopy.castShadow = true;
          group.add(canopy);
        }
      }
      break;
    }

    case "car_sedan": {
      // Sleek Matte-Pewter Executive EV Sedan in Townhouse Garage (sculpted architectural scale model, ZERO toy colors!)
      const longZ = localD >= localW;
      const carLen = Math.min(4.65, Math.max(localW, localD) * 0.92);
      const carWid = Math.min(1.88, Math.min(localW, localD) * 0.88);

      const carHolder = new THREE.Group();
      if (!longZ) carHolder.rotation.y = Math.PI / 2;
      group.add(carHolder);

      const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(carWid, 0.56, carLen), mats.carBody);
      lowerBody.position.y = 0.44;
      lowerBody.castShadow = true;
      lowerBody.receiveShadow = true;
      tag(lowerBody);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(carWid * 0.84, 0.48, carLen * 0.52), mats.smokedGlass);
      cabin.position.set(0, 0.94, -carLen * 0.04);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(carWid * 0.82, 0.05, carLen * 0.44), mats.carBody);
      roof.position.set(0, 1.18, -carLen * 0.04);
      const drlFront = new THREE.Mesh(new THREE.BoxGeometry(carWid * 0.82, 0.035, 0.03), mats.glowCool);
      drlFront.position.set(0, 0.54, carLen / 2 + 0.005);
      carHolder.add(lowerBody, cabin, roof, drlFront);

      for (const wxOff of [-carWid * 0.48, carWid * 0.48]) {
        for (const wzOff of [-carLen * 0.31, carLen * 0.31]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 18), mats.tireRubber);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wxOff, 0.31, wzOff);
          wheel.castShadow = true;
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.23, 14), mats.stainless);
          rim.rotation.z = Math.PI / 2;
          rim.position.set(wxOff, 0.31, wzOff);
          carHolder.add(wheel, rim);
        }
      }
      break;
    }

    case "pool_deck": {
      // Private Villa / Penthouse Saltwater Plunge Pool + Travertine Coping + Resort Sun Loungers
      addBox(localW * 0.98, 0.14, localD * 0.98, mats.calacatta, 0, 0.07, 0);
      addBox(localW * 0.86, 0.16, localD * 0.82, mats.poolWater, 0, 0.09, 0, false);
      break;
    }

    case "reception_desk": {
      // Corporate Calacatta Marble & Ribbed-Walnut Reception Counter with Warm Toe-Kick LED
      addBox(localW * 0.96, 1.08, localD * 0.72, mats.ribbedWalnut, 0, 0.54, 0.06);
      addBox(localW * 0.98, 0.32, localD * 0.36, mats.calacatta, 0, 0.96, localD * 0.24);
      addBox(localW * 0.92, 0.04, localD * 0.82, mats.walnut, 0, 0.74, -0.04);
      addBox(localW * 0.88, 0.025, 0.04, mats.glowBrass, 0, 0.05, localD * 0.4, false);
      // Monitor behind counter
      addBox(0.52, 0.32, 0.025, mats.darkScreen, 0, 0.94, -0.02);
      break;
    }

    case "workstation_pod": {
      // Multi-Monitor Corporate Workstation Pod + Acoustic Center Screen + Ergonomic Task Chairs
      const longX = localW >= localD;
      const deskW = longX ? localW * 0.94 : localW * 0.56;
      const deskD = longX ? localD * 0.56 : localD * 0.94;
      addBox(deskW, 0.045, deskD, mats.oakLight, 0, 0.74, 0);
      addBox(
        longX ? deskW * 0.96 : 0.035,
        0.36,
        longX ? 0.035 : deskD * 0.96,
        mats.fabricAccent,
        0,
        0.94,
        0,
      );
      for (const sx of [-deskW * 0.44, deskW * 0.44]) {
        for (const sz of [-deskD * 0.42, deskD * 0.42]) {
          addBox(0.04, 0.72, 0.04, mats.brushedDarkMetal, sx, 0.36, sz);
        }
      }

      const seatsPerSide = Math.max(2, Math.min(3, Math.round(Math.max(localW, localD) / 1.15)));
      const span = Math.max(deskW, deskD);
      for (let i = 0; i < seatsPerSide; i++) {
        const off = (i - (seatsPerSide - 1) / 2) * (span / seatsPerSide);
        for (const side of [-1, 1]) {
          if (longX) {
            addBox(0.52, 0.3, 0.02, mats.darkScreen, off, 0.94, side * 0.14);
            addCyl(0.21, 0.2, 0.065, 14, mats.brushedDarkMetal, off, 0.46, side * (localD * 0.38));
            addBox(0.38, 0.42, 0.05, mats.brushedDarkMetal, off, 0.68, side * (localD * 0.46));
          } else {
            addBox(0.02, 0.3, 0.52, mats.darkScreen, side * 0.14, 0.94, off);
            addCyl(0.21, 0.2, 0.065, 14, mats.brushedDarkMetal, side * (localW * 0.38), 0.46, off);
            addBox(0.05, 0.42, 0.38, mats.brushedDarkMetal, side * (localW * 0.46), 0.68, off);
          }
        }
      }
      break;
    }

    case "conference_table": {
      // 12-Seat Boat-Shaped Boardroom Table + Executive Chairs + Linear Acoustic Pendant
      const longX = localW >= localD;
      const tblW = longX ? localW * 0.86 : localW * 0.54;
      const tblD = longX ? localD * 0.54 : localD * 0.86;
      addBox(tblW, 0.055, tblD, mats.walnut, 0, 0.75, 0);
      addBox(tblW * 0.58, 0.062, tblD * 0.22, mats.calacatta, 0, 0.755, 0);
      addBox(tblW * 0.52, 0.71, tblD * 0.36, mats.ribbedWalnut, 0, 0.36, 0);

      const span = Math.max(tblW, tblD);
      const sideSeats = Math.max(3, Math.min(5, Math.round(span / 0.72)));
      for (let i = 0; i < sideSeats; i++) {
        const off = (i - (sideSeats - 1) / 2) * (span * 0.82 / Math.max(1, sideSeats - 1));
        for (const side of [-1, 1]) {
          if (longX) {
            addCyl(0.21, 0.2, 0.07, 14, mats.boucle, off, 0.46, side * (localD * 0.38));
            addBox(0.38, 0.44, 0.06, mats.walnut, off, 0.68, side * (localD * 0.46));
          } else {
            addCyl(0.21, 0.2, 0.07, 14, mats.boucle, side * (localW * 0.38), 0.46, off);
            addBox(0.06, 0.44, 0.38, mats.walnut, side * (localW * 0.46), 0.68, off);
          }
        }
      }

      // Suspended architectural linear boardroom light
      addBox(
        longX ? tblW * 0.78 : 0.08,
        0.05,
        longX ? 0.08 : tblD * 0.78,
        mats.glowBrass,
        0,
        2.06,
        0,
        false,
      );
      break;
    }
  }

  return group;
}

function disposeSceneTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const matOrArr = mesh.material;
    if (!matOrArr) return;
    const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
    for (const mat of mats) {
      materials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const k of ["map", "emissiveMap", "roughnessMap", "metalnessMap", "bumpMap", "normalMap", "alphaMap"]) {
        const val = record[k];
        if (val instanceof THREE.Texture) textures.add(val);
      }
    }
  });

  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

export function Dollhouse3DViewer({
  rooms,
  area,
  bedrooms,
  bathrooms,
  propertyType,
  floors,
  floorLevel,
  blueprint,
  customBlueprint,
  direction,
  title,
  unit,
  selectedId,
  onSelectRoom,
  onSwitchTo2D,
  roomImages,
  linkedRooms,
  has3dTour,
  onOpenTourRoom,
  initialCameraPreset = "isometric",
  floorContextBadge,
  initialFloorMode,
}: Dollhouse3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<DollhouseSceneApi | null>(null);
  const roomPinRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const furnPinRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onSelectRoomRef = useRef(onSelectRoom);
  const selectedIdRef = useRef(selectedId);
  const hovered3DRoomIdRef = useRef<string | null>(null);
  const initialSelectedIdRef = useRef(selectedId);
  const initialPresetRef = useRef(initialCameraPreset);
  const cameraPresetRef = useRef<DollhouseCameraPreset>(initialCameraPreset);

  const [cameraPreset, setCameraPreset] = useState<DollhouseCameraPreset>(initialCameraPreset);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);

  const activeBlueprint = useMemo(() => {
    if (customBlueprint) return customBlueprint;
    if (blueprint) return blueprint;
    const inferredBeds = Math.max(
      1,
      rooms.filter((r) => r.id === "master" || r.id.startsWith("bed")).length || 1,
    );
    const inferredBaths = Math.max(
      1,
      rooms.filter((r) => r.id.startsWith("wc") || r.id === "bath").length || 1,
    );
    return generateArchitecturalBlueprint({
      area,
      bedrooms: bedrooms ?? inferredBeds,
      bathrooms: bathrooms ?? inferredBaths,
      propertyType,
      floors,
      floorLevel,
    });
  }, [customBlueprint, blueprint, area, bedrooms, bathrooms, propertyType, floors, floorLevel, rooms]);

  const resolvedLevels = useMemo(
    () => resolveDollhouseLevels(activeBlueprint),
    [activeBlueprint],
  );
  const isMultiFloor = resolvedLevels.length > 1;
  const [floorDisplayMode, setFloorDisplayMode] = useState<DollhouseFloorMode>(() => {
    if (initialFloorMode !== undefined) return initialFloorMode;
    return resolvedLevels.length > 1 ? "all" : 0;
  });
  const effectiveFloorMode: DollhouseFloorMode =
    !isMultiFloor
      ? 0
      : typeof floorDisplayMode === "number" && floorDisplayMode >= resolvedLevels.length
        ? "all"
        : floorDisplayMode;
  const floorModeRef = useRef<DollhouseFloorMode>(effectiveFloorMode);
  useEffect(() => {
    floorModeRef.current = effectiveFloorMode;
  }, [effectiveFloorMode]);

  const hasAnyUnderlay = useMemo(
    () =>
      resolvedLevels.some((l) => {
        const url = l.sourceImageUrl ?? activeBlueprint.sourceImageUrl;
        return Boolean(url && isSafeLocalMediaUrl(url));
      }),
    [resolvedLevels, activeBlueprint.sourceImageUrl],
  );
  const [showBlueprintUnderlay, setShowBlueprintUnderlay] = useState<boolean>(
    Boolean(activeBlueprint.isCustomUploaded && hasAnyUnderlay),
  );
  const showBlueprintUnderlayRef = useRef<boolean>(showBlueprintUnderlay);
  useEffect(() => {
    showBlueprintUnderlayRef.current = showBlueprintUnderlay;
  }, [showBlueprintUnderlay]);

  // All rooms across levels (with floorIdx metadata), plus visible rooms for current floor filter
  const allIndexedRooms = useMemo(
    () =>
      resolvedLevels.flatMap((lvl, floorIdx) =>
        lvl.rooms.map((room) => ({ room, floorIdx, floorLabel: lvl.label })),
      ),
    [resolvedLevels],
  );

  const visibleIndexedRooms = useMemo(() => {
    if (typeof effectiveFloorMode === "number") {
      return allIndexedRooms.filter((item) => item.floorIdx === effectiveFloorMode);
    }
    return allIndexedRooms;
  }, [allIndexedRooms, effectiveFloorMode]);

  const activeRooms = useMemo(
    () => visibleIndexedRooms.map((item) => item.room),
    [visibleIndexedRooms],
  );

  const alignedLevels = useMemo(
    () => computeAlignedLevelTransforms(resolvedLevels),
    [resolvedLevels],
  );
  const sunInfo = useMemo(() => directionToSunPosition(direction), [direction]);
  const allFurnitureHotspots = useMemo(
    () => buildBlueprintHotspots(resolvedLevels, alignedLevels.transforms, propertyType),
    [resolvedLevels, alignedLevels.transforms, propertyType],
  );
  const roomHotspots = useMemo(
    () => allFurnitureHotspots.filter((h) => h.roomId === selectedId),
    [allFurnitureHotspots, selectedId],
  );
  const roomHotspotsRef = useRef(roomHotspots);
  const visibleIndexedRoomsRef = useRef(visibleIndexedRooms);

  useEffect(() => {
    roomHotspotsRef.current = roomHotspots;
  }, [roomHotspots]);

  useEffect(() => {
    visibleIndexedRoomsRef.current = visibleIndexedRooms;
  }, [visibleIndexedRooms]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
  }, [cameraPreset]);

  useEffect(() => {
    onSelectRoomRef.current = onSelectRoom;
  }, [onSelectRoom]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const activeHotspot = useMemo(
    () => roomHotspots.find((h) => h.id === activeHotspotId) ?? null,
    [roomHotspots, activeHotspotId],
  );

  const formatArea = (m2: number) =>
    unit === "m2" ? `${m2.toLocaleString("vi-VN")} m²` : `${Math.round(m2 * 10.764).toLocaleString("en-US")} ft²`;

  const selectedRoomIndex = Math.max(
    0,
    allIndexedRooms.findIndex((item) => item.room.id === selectedId),
  );
  const selectedRoom = allIndexedRooms[selectedRoomIndex]?.room ?? activeRooms[0];
  const selectedMedia = useMemo(
    () =>
      selectedRoom
        ? resolveRoomMedia(selectedRoom, selectedRoomIndex, roomImages, linkedRooms)
        : null,
    [selectedRoom, selectedRoomIndex, roomImages, linkedRooms],
  );

  const triggerRoomMediaOpen = (mode: "tour360" | "photos", tourSceneIndex: number, photoIndex: number) => {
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!hasWebGLSupport()) {
      const raf = requestAnimationFrame(() => setWebglUnavailable(true));
      return () => cancelAnimationFrame(raf);
    }

    const prefersReducedMotion =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full outline-none";
    canvas.setAttribute("aria-label", `Mô hình 3D nội thất ${title || `${area} m²`}`);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      const raf = requestAnimationFrame(() => setWebglUnavailable(true));
      return () => cancelAnimationFrame(raf);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    container.replaceChildren(canvas);

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 360);
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1017);

    // ArchViz PBR Studio Reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const alignedLevelsLocal = computeAlignedLevelTransforms(resolvedLevels);
    const maxEnvW = Math.max(alignedLevelsLocal.maxEnvW, activeBlueprint.widthM);
    const maxEnvD = Math.max(alignedLevelsLocal.maxEnvD, activeBlueprint.depthM);
    const levelWallHeights = resolvedLevels.map((lvl) =>
      typeof lvl.wallHeightM === "number" && Number.isFinite(lvl.wallHeightM)
        ? Math.max(2.35, Math.min(4.8, lvl.wallHeightM))
        : typeof activeBlueprint.wallHeightM === "number" && Number.isFinite(activeBlueprint.wallHeightM)
          ? Math.max(2.35, Math.min(4.8, activeBlueprint.wallHeightM))
          : activeBlueprint.isCustomUploaded
            ? 3.0
            : WALL_FULL_H,
    );
    const stackedYs: number[] = [];
    let accY = 0;
    for (let i = 0; i < resolvedLevels.length; i++) {
      stackedYs.push(accY);
      accY += levelWallHeights[i] + INTER_FLOOR_SLAB_THICKNESS;
    }
    const totalStackedH = Math.max(2.8, accY - INTER_FLOOR_SLAB_THICKNESS);
    const totalExplodedH = totalStackedH + Math.max(0, resolvedLevels.length - 1) * EXPLODED_FLOOR_GAP_M;

    const diagSpan = Math.max(9.2, Math.hypot(maxEnvW, maxEnvD) * 0.72);
    const getOverviewFrame = (mode: DollhouseFloorMode): { pos: THREE.Vector3; targetY: number; maxDist: number } => {
      if (typeof mode === "number" || resolvedLevels.length === 1) {
        return {
          pos: new THREE.Vector3(diagSpan * 0.84, diagSpan * 0.88, diagSpan * 0.94),
          targetY: 0.92,
          maxDist: diagSpan * 2.6,
        };
      }
      const hSpan = mode === "exploded" ? totalExplodedH : totalStackedH;
      const distBoost = Math.max(diagSpan, hSpan * 1.15);
      return {
        pos: new THREE.Vector3(distBoost * 0.96, hSpan * 0.56 + distBoost * 0.54, distBoost * 1.08),
        targetY: hSpan * 0.44,
        maxDist: distBoost * 3.1,
      };
    };

    const initFrame = getOverviewFrame(floorModeRef.current);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.06, 220);
    camera.position.copy(initFrame.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = initFrame.maxDist;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, initFrame.targetY, 0);
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.52;

    // Grounded Natural ArchViz Daylight + Soft Fill Rig
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x262f3d, 0.56);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffe5c2, 1.32);
    sunLight.position.set(sunInfo.pos[0], Math.max(16.5, totalStackedH + 11), sunInfo.pos[2]);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    const shadowHalf = Math.max(maxEnvW, maxEnvD, totalStackedH) * 0.78 + 3;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 75;
    sunLight.shadow.camera.left = -shadowHalf;
    sunLight.shadow.camera.right = shadowHalf;
    sunLight.shadow.camera.top = shadowHalf;
    sunLight.shadow.camera.bottom = -shadowHalf;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x9ec0e4, 0.34);
    fillLight.position.set(-sunInfo.pos[0] * 0.72, Math.max(9.5, totalStackedH + 4), -sunInfo.pos[2] * 0.72);
    scene.add(fillLight);

    // Honed Basalt Architectural Presentation Stage (true L-shaped & multi-story footing sits per-room!)
    const stagePlane = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(30, diagSpan * 2.8), 56),
      new THREE.MeshStandardMaterial({ color: 0x0f131b, roughness: 0.9, metalness: 0.1 }),
    );
    stagePlane.rotation.x = -Math.PI / 2;
    stagePlane.position.y = -0.34;
    stagePlane.receiveShadow = true;
    scene.add(stagePlane);

    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1a202a, roughness: 0.68, metalness: 0.22 });
    const concreteSlabMat = new THREE.MeshStandardMaterial({ color: 0xc8c2b7, roughness: 0.74, metalness: 0.06 });
    const slabFasciaMat = new THREE.MeshStandardMaterial({ color: 0x2b323e, roughness: 0.52, metalness: 0.25 });

    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfa962,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.55,
      envMapIntensity: 1.4,
    });

    // Procedural ArchViz Material & Ambient-Occlusion Textures
    const chevronOakTex = createArchVizTexture("chevron-oak", maxAniso);
    const calacattaTex = createArchVizTexture("calacatta-marble", maxAniso);
    const travertineTex = createArchVizTexture("travertine-tile", maxAniso);
    const porcelainWetTex = createArchVizTexture("porcelain-wet", maxAniso);
    const granitePaverTex = createArchVizTexture("granite-paver", maxAniso);
    const carpetTileTex = createArchVizTexture("carpet-tile", maxAniso);
    const ribbedWalnutTex = createArchVizTexture("ribbed-walnut", maxAniso);
    const deckingTex = createArchVizTexture("decking-teak", maxAniso);
    const boucleTex = createArchVizTexture("boucle-weave", maxAniso);
    const artTex = createArchVizTexture("abstract-art", maxAniso);
    const skylineTex = createArchVizTexture("skyline-backdrop", maxAniso);
    const furnitureAOTex = createFurnitureAOTexture();
    const linearJointAOTex = createLinearJointAOTexture();

    // Panoramic Horizon Backdrop outside North (-Z) Low-E Glazing
    const backdropPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(28, maxEnvW * 2.2), Math.max(11, totalStackedH + 7)),
      new THREE.MeshBasicMaterial({ map: skylineTex }),
    );
    backdropPlane.position.set(0, Math.max(2.4, totalStackedH * 0.5), -maxEnvD / 2 - 4.8);
    scene.add(backdropPlane);

    const floorMatByKind: Record<BlueprintFloorMaterial, THREE.Material> = {
      oak_herringbone: new THREE.MeshPhysicalMaterial({
        map: chevronOakTex,
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.38,
        clearcoatRoughness: 0.28,
      }),
      travertine_stone: new THREE.MeshPhysicalMaterial({
        map: travertineTex,
        roughness: 0.3,
        metalness: 0.04,
        clearcoat: 0.5,
        clearcoatRoughness: 0.2,
      }),
      porcelain_wet: new THREE.MeshPhysicalMaterial({
        map: porcelainWetTex,
        roughness: 0.26,
        metalness: 0.05,
        clearcoat: 0.62,
        clearcoatRoughness: 0.16,
      }),
      teak_deck: new THREE.MeshStandardMaterial({
        map: deckingTex,
        roughness: 0.72,
        metalness: 0.04,
      }),
      granite_paver: new THREE.MeshStandardMaterial({
        map: granitePaverTex,
        roughness: 0.82,
        metalness: 0.08,
      }),
      carpet_tile: new THREE.MeshStandardMaterial({
        map: carpetTileTex,
        roughness: 0.94,
        metalness: 0.02,
      }),
    };

    const calacattaMat = new THREE.MeshPhysicalMaterial({
      map: calacattaTex,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });

    const outerWallMat = new THREE.MeshStandardMaterial({ color: 0xddd6c9, roughness: 0.78, metalness: 0.02 });
    const innerWallMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d7, roughness: 0.82, metalness: 0.02 });
    const wetWallTileMat = new THREE.MeshPhysicalMaterial({
      map: porcelainWetTex,
      color: 0xe6e4de,
      roughness: 0.3,
      clearcoat: 0.45,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xe5dfd4, roughness: 0.86, metalness: 0.02 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x222832, roughness: 0.42, metalness: 0.28 });
    const walnutDoorMat = new THREE.MeshStandardMaterial({ color: 0x52351f, roughness: 0.48, metalness: 0.06 });
    const armoredDoorMat = new THREE.MeshPhysicalMaterial({
      color: 0x262320,
      roughness: 0.36,
      metalness: 0.58,
      clearcoat: 0.45,
    });
    const mullionMat = new THREE.MeshPhysicalMaterial({
      color: 0x231f1c,
      roughness: 0.32,
      metalness: 0.78,
      clearcoat: 0.4,
    });

    const windowGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x92c4d8,
      transparent: true,
      opacity: 0.28,
      roughness: 0.06,
      metalness: 0.14,
      clearcoat: 1.0,
      envMapIntensity: 1.15,
    });
    const frostedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdce6ea,
      transparent: true,
      opacity: 0.62,
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.6,
    });
    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b332c,
      transparent: true,
      opacity: 0.54,
      roughness: 0.08,
      metalness: 0.24,
      clearcoat: 1.0,
      envMapIntensity: 1.2,
    });
    const mirrorMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8e0e8,
      roughness: 0.03,
      metalness: 0.92,
      clearcoat: 1.0,
      envMapIntensity: 1.5,
    });
    const sheerCurtainMat = new THREE.MeshPhysicalMaterial({
      color: 0xebe4d8,
      transparent: true,
      opacity: 0.56,
      roughness: 0.9,
      metalness: 0.0,
    });
    const glowBrassMat = new THREE.MeshStandardMaterial({
      color: 0xebd08e,
      emissive: new THREE.Color(0xffbe5c),
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.48,
    });
    const glowCoolMat = new THREE.MeshStandardMaterial({
      color: 0xeaf4ff,
      emissive: new THREE.Color(0xbce0ff),
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });

    const jointAOMat = new THREE.MeshBasicMaterial({
      map: linearJointAOTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    const furnitureMats: InteriorMaterials = {
      boucle: new THREE.MeshStandardMaterial({ map: boucleTex, color: 0xd8cebe, roughness: 0.94 }),
      fabricAccent: new THREE.MeshStandardMaterial({ map: boucleTex, color: 0x8c6034, roughness: 0.86 }),
      walnut: walnutDoorMat,
      oakLight: new THREE.MeshStandardMaterial({ color: 0x9c744c, roughness: 0.52, metalness: 0.05 }),
      ribbedWalnut: new THREE.MeshStandardMaterial({ map: ribbedWalnutTex, roughness: 0.58, metalness: 0.08 }),
      matteCabinet: new THREE.MeshStandardMaterial({ color: 0xd5cec2, roughness: 0.62, metalness: 0.06 }),
      calacatta: calacattaMat,
      porcelainWhite: new THREE.MeshPhysicalMaterial({
        color: 0xf4f2ed,
        roughness: 0.16,
        metalness: 0.03,
        clearcoat: 0.85,
      }),
      stainless: new THREE.MeshPhysicalMaterial({
        color: 0xc8cdd4,
        roughness: 0.22,
        metalness: 0.88,
        clearcoat: 0.45,
        envMapIntensity: 1.3,
      }),
      brushedDarkMetal: mullionMat,
      linen: new THREE.MeshStandardMaterial({ color: 0xeae4d9, roughness: 0.9 }),
      rug: new THREE.MeshStandardMaterial({ map: boucleTex, color: 0xa89b88, roughness: 0.96 }),
      brass: brassMat,
      glowBrass: glowBrassMat,
      glowCool: glowCoolMat,
      plant: new THREE.MeshStandardMaterial({ color: 0x2b4d38, roughness: 0.84 }),
      plantDark: new THREE.MeshStandardMaterial({ color: 0x1d3627, roughness: 0.88 }),
      glass: windowGlassMat,
      smokedGlass: smokedGlassMat,
      mirror: mirrorMat,
      sheerCurtain: sheerCurtainMat,
      darkScreen: new THREE.MeshPhysicalMaterial({ color: 0x0d1117, roughness: 0.12, metalness: 0.62, clearcoat: 0.95 }),
      carBody: new THREE.MeshPhysicalMaterial({
        color: 0x565d68,
        roughness: 0.26,
        metalness: 0.72,
        clearcoat: 0.85,
        envMapIntensity: 1.25,
      }),
      tireRubber: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.88 }),
      poolWater: new THREE.MeshPhysicalMaterial({
        color: 0x186c7e,
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
      }),
      furnitureAO: new THREE.MeshBasicMaterial({
        map: furnitureAOTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    };

    const artCanvasMat = new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.76 });

    interface BuiltFloorRuntime {
      floorIdx: number;
      level: BlueprintFloorLevel;
      group: THREE.Group;
      cutawayCapGroup: THREE.Group;
      insideEnclosureGroup: THREE.Group;
      stackedWallExtGroup: THREE.Group;
      parapetGroup: THREE.Group;
      underlayMesh: THREE.Mesh | null;
      stackedY: number;
      explodedY: number;
      targetY: number;
      wallFullH: number;
    }

    const floorRuntimes: BuiltFloorRuntime[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const roomRectMap = new Map<
      string,
      {
        cx: number;
        cz: number;
        w: number;
        d: number;
        room: BlueprintRoom;
        floorIdx: number;
        highlightObj: THREE.Object3D;
      }
    >();
    const hlFillMat = new THREE.MeshBasicMaterial({
      color: 0xd9ae62,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const hlEdgeMat = new THREE.LineBasicMaterial({ color: 0xf5d996 });
    let disposed = false;
    const loadedUnderlayTextures: THREE.Texture[] = [];
    const textureLoader = new THREE.TextureLoader();

    // =========================================================================
    // BUILD EVERY FLOOR IN `resolvedLevels` INSIDE ITS OWN ALIGNED 3D GROUP!
    // =========================================================================
    for (let floorIdx = 0; floorIdx < resolvedLevels.length; floorIdx++) {
      const lvl = resolvedLevels[floorIdx];
      const envW = lvl.widthM;
      const envD = lvl.depthM;
      const wallFullH = levelWallHeights[floorIdx];
      const wallCutawayH = Math.max(2.18, Math.round((wallFullH - 0.3) * 100) / 100);
      const levelTf = alignedLevelsLocal.transforms[floorIdx];
      const toWorldX = levelTf ? levelTf.toWorldX : (mx: number) => mx - envW / 2;
      const toWorldZ = levelTf ? levelTf.toWorldZ : (my: number) => my - envD / 2;
      const stackedY = stackedYs[floorIdx];
      const explodedY = stackedY + floorIdx * EXPLODED_FLOOR_GAP_M;

      const floorGroup = new THREE.Group();
      const initY =
        typeof floorModeRef.current === "number"
          ? 0
          : floorModeRef.current === "exploded"
            ? explodedY
            : stackedY;
      floorGroup.position.y = initY;
      scene.add(floorGroup);

      const cutawayCapGroup = new THREE.Group();
      floorGroup.add(cutawayCapGroup);

      const insideEnclosureGroup = new THREE.Group();
      insideEnclosureGroup.visible = false;
      floorGroup.add(insideEnclosureGroup);

      // Full-height wall upper extensions shown when ANOTHER floor sits directly above in stacked "all" mode
      const stackedWallExtGroup = new THREE.Group();
      stackedWallExtGroup.visible = false;
      floorGroup.add(stackedWallExtGroup);

      // Sleek architectural roof parapet trim for top floor in multi-story stacked view
      const parapetGroup = new THREE.Group();
      parapetGroup.visible = false;
      floorGroup.add(parapetGroup);

      // 1. BUILD TRUE POLYGONAL (OR RECTANGULAR) ROOM FLOOR SLABS, STRUCTURAL SUB-SLABS, CEILINGS & HIGHLIGHTS
      for (const room of lvl.rooms) {
        const anchor = computeRoomWorldInteriorBox(room, toWorldX, toWorldZ);
        const cx = anchor.cx;
        const cz = anchor.cz;
        const safeW = anchor.safeW;
        const safeD = anchor.safeD;
        const boxCx = toWorldX(room.mx + room.mw / 2);
        const boxCz = toWorldZ(room.my + room.md / 2);
        const w = room.mw;
        const d = room.md;
        const polyBuilt = buildPolygonalRoomShape(room.polygon, toWorldX, toWorldZ);
        // Guarantee exterior zones (`isExterior === true`: Sân ướt, Tiền sảnh, Ban công, Terrace) always receive architectural outdoor paving!
        const resolvedFloorMatKey: BlueprintFloorMaterial = room.isExterior
          ? room.floorMaterial === "teak_deck" || room.floorMaterial === "granite_paver"
            ? room.floorMaterial
            : /sân|tiền sảnh|porch|yard|hiên|gara/i.test(room.name)
              ? "granite_paver"
              : "teak_deck"
          : room.floorMaterial;
        const fMat = floorMatByKind[resolvedFloorMatKey] ?? floorMatByKind.oak_herringbone;

        const roomHighlightObj = new THREE.Group();
        roomHighlightObj.visible = false;
        floorGroup.add(roomHighlightObj);

        if (polyBuilt) {
          const { shape, worldPoints } = polyBuilt;

          // True Polygonal Structural Sub-Slab / Ground Plinth (0 overlap & 0 z-fighting on L-shaped/notched rooms!)
          if (floorIdx === 0) {
            if (room.isExterior) {
              const deckGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
              const deckBase = new THREE.Mesh(deckGeo, plinthMat);
              deckBase.rotation.x = -Math.PI / 2;
              deckBase.position.y = -0.16;
              deckBase.receiveShadow = true;
              floorGroup.add(deckBase);
            } else {
              const plinthGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
              const roomPlinth = new THREE.Mesh(plinthGeo, plinthMat);
              roomPlinth.rotation.x = -Math.PI / 2;
              roomPlinth.position.y = -0.3;
              roomPlinth.receiveShadow = true;
              roomPlinth.castShadow = true;
              floorGroup.add(roomPlinth);

              const brassGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
              const roomBrass = new THREE.Mesh(brassGeo, brassMat);
              roomBrass.rotation.x = -Math.PI / 2;
              roomBrass.position.y = -0.34;
              floorGroup.add(roomBrass);
            }
          } else {
            // Non-overlapping upper structural concrete sub-slab (-0.16..0) + dark fascia band (-0.22..-0.16)
            const slabGeo = new THREE.ExtrudeGeometry(shape, {
              depth: INTER_FLOOR_SLAB_THICKNESS - 0.06,
              bevelEnabled: false,
            });
            const upperSlab = new THREE.Mesh(slabGeo, concreteSlabMat);
            upperSlab.rotation.x = -Math.PI / 2;
            upperSlab.position.y = -(INTER_FLOOR_SLAB_THICKNESS - 0.06);
            upperSlab.castShadow = true;
            upperSlab.receiveShadow = true;
            floorGroup.add(upperSlab);

            const fasciaGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
            const fascia = new THREE.Mesh(fasciaGeo, slabFasciaMat);
            fascia.rotation.x = -Math.PI / 2;
            fascia.position.y = -INTER_FLOOR_SLAB_THICKNESS;
            floorGroup.add(fascia);
          }

          // Extruded floor slab body (0..FLOOR_TOP_Y - 0.002) + exact THREE.ShapeGeometry finished top surface!
          const floorBodyGeo = new THREE.ExtrudeGeometry(shape, {
            depth: FLOOR_TOP_Y - 0.002,
            bevelEnabled: false,
          });
          const floorBody = new THREE.Mesh(floorBodyGeo, concreteSlabMat);
          floorBody.rotation.x = -Math.PI / 2;
          floorBody.position.y = 0;
          floorBody.receiveShadow = true;
          floorGroup.add(floorBody);

          const floorTopGeo = new THREE.ShapeGeometry(shape);
          normalizePlanarShapeUVs(floorTopGeo, 3.8);
          const floorMesh = new THREE.Mesh(floorTopGeo, fMat);
          floorMesh.rotation.x = -Math.PI / 2;
          floorMesh.position.y = FLOOR_TOP_Y;
          floorMesh.receiveShadow = true;
          floorMesh.userData = { roomId: room.id, floorIdx };
          floorGroup.add(floorMesh);
          clickableMeshes.push(floorMesh);

          // Polygonal selection highlight (follows true L-shape / notch!)
          const hlPolyFill = new THREE.Mesh(new THREE.ShapeGeometry(shape), hlFillMat);
          hlPolyFill.rotation.x = -Math.PI / 2;
          hlPolyFill.position.y = FLOOR_TOP_Y + 0.014;
          const borderPts = worldPoints.map(([wx, wz]) => new THREE.Vector3(wx, FLOOR_TOP_Y + 0.055, wz));
          const hlPolyBorder = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(borderPts),
            hlEdgeMat,
          );
          roomHighlightObj.add(hlPolyFill, hlPolyBorder);

          // True Polygonal Inside Ceiling Slab
          if (!room.isExterior) {
            const ceilGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
            const ceilSlab = new THREE.Mesh(ceilGeo, ceilingMat);
            ceilSlab.rotation.x = -Math.PI / 2;
            ceilSlab.position.y = wallFullH;
            ceilSlab.receiveShadow = true;
            insideEnclosureGroup.add(ceilSlab);
          }
        } else {
          // Standard Rectangular Structural Plinth / Concrete Sub-Slab
          if (floorIdx === 0) {
            if (room.isExterior) {
              const deckBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), plinthMat);
              deckBase.position.set(boxCx, -0.08, boxCz);
              deckBase.receiveShadow = true;
              floorGroup.add(deckBase);
            } else {
              const roomPlinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.34, d + 0.28), plinthMat);
              roomPlinth.position.set(boxCx, -0.17, boxCz);
              roomPlinth.receiveShadow = true;
              roomPlinth.castShadow = true;
              floorGroup.add(roomPlinth);

              const roomBrass = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.05, d + 0.34), brassMat);
              roomBrass.position.set(boxCx, -0.31, boxCz);
              floorGroup.add(roomBrass);
            }
          } else {
            const upperSlab = new THREE.Mesh(
              new THREE.BoxGeometry(w + 0.18, INTER_FLOOR_SLAB_THICKNESS, d + 0.18),
              concreteSlabMat,
            );
            upperSlab.position.set(boxCx, -INTER_FLOOR_SLAB_THICKNESS / 2, boxCz);
            upperSlab.castShadow = true;
            upperSlab.receiveShadow = true;
            floorGroup.add(upperSlab);

            const fascia = new THREE.Mesh(
              new THREE.BoxGeometry(w + 0.21, 0.06, d + 0.21),
              slabFasciaMat,
            );
            fascia.position.set(boxCx, -INTER_FLOOR_SLAB_THICKNESS + 0.03, boxCz);
            floorGroup.add(fascia);
          }

          const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(w, FLOOR_TOP_Y, d), fMat);
          floorMesh.position.set(boxCx, FLOOR_TOP_Y / 2, boxCz);
          floorMesh.receiveShadow = true;
          floorMesh.userData = { roomId: room.id, floorIdx };
          floorGroup.add(floorMesh);
          clickableMeshes.push(floorMesh);

          const hlRectFill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.04, d + 0.04), hlFillMat);
          hlRectFill.position.set(boxCx, FLOOR_TOP_Y + 0.02, boxCz);
          const hlRectEdge = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.06, 0.18, d + 0.06)),
            hlEdgeMat,
          );
          hlRectEdge.position.set(boxCx, FLOOR_TOP_Y + 0.09, boxCz);
          roomHighlightObj.add(hlRectFill, hlRectEdge);

          if (!room.isExterior) {
            const ceilSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.1, d + 0.24), ceilingMat);
            ceilSlab.position.set(boxCx, wallFullH + 0.05, boxCz);
            ceilSlab.receiveShadow = true;
            insideEnclosureGroup.add(ceilSlab);
          }
        }

        roomRectMap.set(room.id, {
          cx,
          cz,
          w: safeW,
          d: safeD,
          room,
          floorIdx,
          highlightObj: roomHighlightObj,
        });

        // Localized natural warm room light (keep point light count lean for multi-floor WebGL performance!)
        if (lvl.rooms.length <= 8 || room.zone === "living" || room.zone === "bedroom" || room.zone === "kitchen") {
          const roomLight = new THREE.PointLight(
            room.isExterior ? 0xffe8c4 : 0xffd79e,
            room.zone === "living" ? 0.52 : 0.36,
            Math.max(safeW, safeD) * 1.45,
            1.8,
          );
          roomLight.position.set(cx, Math.min(2.45, wallFullH - 0.35), cz);
          floorGroup.add(roomLight);
        }

        if (!room.isExterior && safeW > 1.5 && safeD > 1.5) {
          const cove = new THREE.Mesh(new THREE.BoxGeometry(safeW * 0.82, 0.025, safeD * 0.82), glowBrassMat);
          cove.position.set(cx, wallFullH - 0.005, cz);
          const coffer = new THREE.Mesh(new THREE.BoxGeometry(safeW * 0.76, 0.04, safeD * 0.76), ceilingMat);
          coffer.position.set(cx, wallFullH - 0.018, cz);
          insideEnclosureGroup.add(cove, coffer);

          for (const dx of [-safeW * 0.28, safeW * 0.28]) {
            for (const dz of [-safeD * 0.28, safeD * 0.28]) {
              const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12), brassMat);
              bezel.position.set(cx + dx, wallFullH - 0.008, cz + dz);
              const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 12), glowBrassMat);
              disc.position.set(cx + dx, wallFullH - 0.01, cz + dz);
              insideEnclosureGroup.add(bezel, disc);
            }
          }

          if (room.zone === "living" || room.zone === "bedroom" || room.zone === "workspace") {
            const acLen = Math.min(1.65, Math.max(safeW, safeD) * 0.48);
            const acAlongX = safeW >= safeD;
            const acSlot = new THREE.Mesh(
              new THREE.BoxGeometry(acAlongX ? acLen : 0.085, 0.02, acAlongX ? 0.085 : acLen),
              mullionMat,
            );
            acSlot.position.set(cx, wallFullH - 0.006, cz - (acAlongX ? safeD * 0.36 : 0));
            insideEnclosureGroup.add(acSlot);
          }
        }
      }

      // Per-Floor Cropped Blueprint Image Underlay (aligned to this level's exact unified transform!)
      const lvlSourceUrl = lvl.sourceImageUrl ?? activeBlueprint.sourceImageUrl;
      const safeLvlUnderlayUrl =
        lvlSourceUrl && isSafeLocalMediaUrl(lvlSourceUrl) ? lvlSourceUrl : undefined;
      let underlayMesh: THREE.Mesh | null = null;
      if (safeLvlUnderlayUrl) {
        const underlayMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        underlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(envW, envD), underlayMat);
        underlayMesh.rotation.x = -Math.PI / 2;
        underlayMesh.position.set(toWorldX(envW / 2), FLOOR_TOP_Y + 0.008, toWorldZ(envD / 2));
        underlayMesh.visible = showBlueprintUnderlayRef.current;
        floorGroup.add(underlayMesh);

        const cb = lvl.cropBox ?? (floorIdx === 0 ? activeBlueprint.cropBox : undefined);
        textureLoader.load(
          safeLvlUnderlayUrl,
          (loadedTex) => {
            if (disposed) {
              loadedTex.dispose();
              return;
            }
            loadedTex.colorSpace = THREE.SRGBColorSpace;
            loadedTex.anisotropy = maxAniso;
            if (cb && cb.w > 0.04 && cb.h > 0.04) {
              loadedTex.wrapS = THREE.ClampToEdgeWrapping;
              loadedTex.wrapT = THREE.ClampToEdgeWrapping;
              loadedTex.repeat.set(cb.w, cb.h);
              loadedTex.offset.set(cb.x, Math.max(0, 1 - cb.y - cb.h));
            }
            loadedUnderlayTextures.push(loadedTex);
            underlayMat.map = loadedTex;
            underlayMat.needsUpdate = true;
          },
          undefined,
          () => {
            if (underlayMesh) underlayMesh.visible = false;
          },
        );
      }

      // Helper: find rooms bordering a wall span on this level
      const getAdjacentRooms = (span: BlueprintWallSpan): BlueprintRoom[] => {
        const adj: BlueprintRoom[] = [];
        for (const r of lvl.rooms) {
          if (span.orientation === "h") {
            const overlap = Math.min(r.mx + r.mw, span.mx2) - Math.max(r.mx, span.mx1);
            if (
              overlap > 0.06 &&
              (Math.abs(r.my - span.my1) < 0.12 || Math.abs(r.my + r.md - span.my1) < 0.12)
            ) {
              adj.push(r);
            }
          } else {
            const overlap = Math.min(r.my + r.md, span.my2) - Math.max(r.my, span.my1);
            if (
              overlap > 0.06 &&
              (Math.abs(r.mx - span.mx1) < 0.12 || Math.abs(r.mx + r.mw - span.mx1) < 0.12)
            ) {
              adj.push(r);
            }
          }
        }
        return adj;
      };

      const buildWallBox = (
        orient: "h" | "v",
        sCoord: number,
        eCoord: number,
        fixedCoord: number,
        yBottom: number,
        yTop: number,
        thickness: number,
        mat: THREE.Material,
        parent: THREE.Object3D,
        withBaseboard: boolean,
        withCutawayCap: boolean,
      ) => {
        const len = eCoord - sCoord;
        if (len < 0.03 || yTop - yBottom < 0.03) return;
        const h = yTop - yBottom;
        const mid = (sCoord + eCoord) / 2;
        const wx = orient === "h" ? toWorldX(mid) : toWorldX(fixedCoord);
        const wz = orient === "h" ? toWorldZ(fixedCoord) : toWorldZ(mid);
        const bw = orient === "h" ? len : thickness;
        const bd = orient === "h" ? thickness : len;

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, h, bd), mat);
        mesh.position.set(wx, yBottom + h / 2, wz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);

        if (withBaseboard && yBottom <= FLOOR_TOP_Y + 0.02) {
          const bb = new THREE.Mesh(
            new THREE.BoxGeometry(bw + (orient === "h" ? 0 : 0.024), 0.085, bd + (orient === "v" ? 0 : 0.024)),
            walnutDoorMat,
          );
          bb.position.set(wx, FLOOR_TOP_Y + 0.042, wz);
          parent.add(bb);

          const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(len, thickness + 0.34), jointAOMat);
          aoPlane.rotation.x = -Math.PI / 2;
          if (orient === "v") aoPlane.rotation.z = Math.PI / 2;
          aoPlane.position.set(wx, FLOOR_TOP_Y + 0.003, wz);
          parent.add(aoPlane);

          const ceilAO = new THREE.Mesh(new THREE.PlaneGeometry(len, thickness + 0.3), jointAOMat);
          ceilAO.rotation.x = Math.PI / 2;
          if (orient === "v") ceilAO.rotation.z = Math.PI / 2;
          ceilAO.position.set(wx, wallFullH - 0.004, wz);
          insideEnclosureGroup.add(ceilAO);
        }

        if (withCutawayCap) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.016, 0.036, bd + 0.016), wallCapMat);
          cap.position.set(wx, yTop + 0.018, wz);
          cutawayCapGroup.add(cap);
        }
      };

      const buildPleatedCurtains = (
        orient: "h" | "v",
        centerM: number,
        spanLenM: number,
        fixedM: number,
        inwardSign: 1 | -1,
        parent: THREE.Object3D,
      ) => {
        const curH = Math.min(2.38, wallCutawayH - 0.08);
        const offsetIn = inwardSign * 0.16;
        for (const side of [-1, 1]) {
          const basePos = centerM + side * (spanLenM / 2 - 0.18);
          for (let p = 0; p < 4; p++) {
            const shift = basePos - side * p * 0.075;
            const wx = orient === "h" ? toWorldX(shift) : toWorldX(fixedM + offsetIn);
            const wz = orient === "h" ? toWorldZ(fixedM + offsetIn) : toWorldZ(shift);
            const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, curH, 10), sheerCurtainMat);
            pleat.position.set(wx, FLOOR_TOP_Y + curH / 2, wz);
            parent.add(pleat);
          }
        }
      };

      // 2. BUILD ALL SEGMENTED ARCHITECTURAL WALLS WITH REAL PUNCHED DOOR & WINDOW OPENINGS!
      const lvlTransform = computeSvgTransform(envW, envD);
      const renderedDoorIds = new Set<string>();

      if (lvl.customWalls && lvl.customWalls.length > 0) {
        // =========================================================================
        // CUSTOM UPLOADED WALLS: Split EVERY `BlueprintWallSegment` along its length
        // at every intersecting door (0..2.12m walk-through gap + lintel + 35° leaf)
        // and window (0..0.90m sill + 0.90..2.18m anodized dark-bronze Low-E glazing + lintel)!
        // Works natively for Horizontal, Vertical, AND Diagonal walls!
        // =========================================================================
        const buildLocalWallBox = (
          parent: THREE.Object3D,
          x0: number,
          x1: number,
          yBottom: number,
          yTop: number,
          thickness: number,
          mat: THREE.Material,
          withBaseboard: boolean,
          capTarget: THREE.Object3D | null,
          ceilAOTarget: THREE.Object3D | null,
        ) => {
          const segLen = x1 - x0;
          const segH = yTop - yBottom;
          if (segLen < 0.03 || segH < 0.03) return;
          const midX = (x0 + x1) / 2;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(segLen, segH, thickness), mat);
          mesh.position.set(midX, yBottom + segH / 2, 0);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          parent.add(mesh);

          if (withBaseboard && yBottom <= FLOOR_TOP_Y + 0.02) {
            const bb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.085, thickness + 0.024), walnutDoorMat);
            bb.position.set(midX, FLOOR_TOP_Y + 0.042, 0);
            parent.add(bb);

            const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(segLen, thickness + 0.32), jointAOMat);
            aoPlane.rotation.x = -Math.PI / 2;
            aoPlane.position.set(midX, FLOOR_TOP_Y + 0.003, 0);
            parent.add(aoPlane);

            if (ceilAOTarget) {
              const ceilAO = new THREE.Mesh(new THREE.PlaneGeometry(segLen, thickness + 0.28), jointAOMat);
              ceilAO.rotation.x = Math.PI / 2;
              ceilAO.position.set(midX, wallFullH - 0.004, 0);
              ceilAOTarget.add(ceilAO);
            }
          }

          if (capTarget) {
            const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.016, 0.036, thickness + 0.016), wallCapMat);
            cap.position.set(midX, yTop + 0.018, 0);
            capTarget.add(cap);
          }
        };

        for (const cw of lvl.customWalls) {
          const dx = cw.x2M - cw.x1M;
          const dy = cw.y2M - cw.y1M;
          const len = Math.hypot(dx, dy);
          if (len < 0.05) continue;

          const ux = dx / len;
          const uy = dy / len;
          const nx = -uy;
          const ny = ux;
          const wallAxis: "h" | "v" | "d" = Math.abs(ux) >= 0.72 ? "h" : Math.abs(uy) >= 0.72 ? "v" : "d";
          const wallT = Math.max(0.09, Math.min(0.34, cw.thicknessM || (cw.isExterior ? 0.2 : 0.11)));

          // Split long perimeter walls at exterior zone boundaries so porch/terrace/yard edges render as low architectural parapets (~0.95–1.02m) instead of tall blocking walls!
          const subSegments = splitCustomWallByExteriorAdjacency(
            cw.x1M,
            cw.y1M,
            ux,
            uy,
            nx,
            ny,
            len,
            lvl.rooms,
          );

          const startWx = toWorldX(cw.x1M);
          const startWz = toWorldZ(cw.y1M);
          const wallAngle = -Math.atan2(dy, dx);

          const makeLocalHolder = (target: THREE.Object3D): THREE.Group => {
            const g = new THREE.Group();
            g.position.set(startWx, 0, startWz);
            g.rotation.y = wallAngle;
            target.add(g);
            return g;
          };

          const wFloor = makeLocalHolder(floorGroup);

          const hasIndoorSegments = subSegments.some((s) => !s.exteriorOnly);
          const wCap = hasIndoorSegments ? makeLocalHolder(cutawayCapGroup) : null;
          const wInside = hasIndoorSegments ? makeLocalHolder(insideEnclosureGroup) : null;
          const wStack = hasIndoorSegments ? makeLocalHolder(stackedWallExtGroup) : null;
          const wParapet =
            hasIndoorSegments && cw.isExterior && floorIdx === resolvedLevels.length - 1 && resolvedLevels.length > 1
              ? makeLocalHolder(parapetGroup)
              : null;

          // Helper: render low architectural parapet / railing curb (~0.95–1.02m) for exterior-only zones
          const renderExteriorLowParapet = (segStart: number, segEnd: number, isYardFence: boolean) => {
            const segLen = segEnd - segStart;
            if (segLen < 0.06) return;
            const segMid = (segStart + segEnd) / 2;
            const curbT = Math.min(0.16, wallT);
            if (floorIdx === 0 && isYardFence) {
              // Ground-level yard low stone/plaster parapet (0..0.92m) + dark coping + slim bronze top rail (~0.98m)
              buildLocalWallBox(wFloor, segStart, segEnd, 0, 0.9, curbT, outerWallMat, false, null, null);
              const coping = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.02, 0.045, curbT + 0.04), slabFasciaMat);
              coping.position.set(segMid, 0.922, 0);
              coping.castShadow = true;
              const topRail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.02, 0.028, 0.048), brassMat);
              topRail.position.set(segMid, 0.975, 0);
              wFloor.add(coping, topRail);
            } else {
              // Open Porch / Balcony / Terrace curb (0..0.28m) + Low-E glass balustrade + bronze posts & handrail (~0.98m)
              buildLocalWallBox(wFloor, segStart, segEnd, 0, 0.28, curbT, outerWallMat, false, null, null);
              const coping = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.015, 0.035, curbT + 0.03), calacattaMat);
              coping.position.set(segMid, 0.298, 0);
              const glassRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.64, 0.028), windowGlassMat);
              glassRail.position.set(segMid, 0.635, 0);
              const handrail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.02, 0.04, 0.065), brassMat);
              handrail.position.set(segMid, 0.98, 0);
              wFloor.add(coping, glassRail, handrail);

              const postCount = Math.max(1, Math.round(segLen / 1.35));
              for (let p = 0; p <= postCount; p++) {
                const px = segStart + (p / postCount) * segLen;
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.67, 0.04), mullionMat);
                post.position.set(px, 0.645, 0);
                wFloor.add(post);
              }
            }
          };

          for (const subSeg of subSegments) {
            if (subSeg.exteriorOnly) {
              renderExteriorLowParapet(subSeg.startT, subSeg.endT, subSeg.isYardFence);
              continue;
            }

            const wallMat = cw.isExterior ? outerWallMat : subSeg.hasWetRoom ? wetWallTileMat : innerWallMat;

            // Collect all intersecting Doors & Windows on this indoor wall sub-segment
            type WallOpening =
              | { kind: "door"; startT: number; endT: number; door: BlueprintDoor }
              | { kind: "window"; startT: number; endT: number; win: BlueprintWindow };

            const rawOpenings: WallOpening[] = [];
            const doorTol = Math.max(0.24, wallT * 1.25);
            const winTol = Math.max(0.26, wallT * 1.35);

            for (const door of lvl.doors) {
              if (wallAxis !== "d" && door.orientation !== wallAxis) continue;
              const relX = door.mx - cw.x1M;
              const relY = door.my - cw.y1M;
              const t = relX * ux + relY * uy;
              const perp = Math.abs(relX * nx + relY * ny);
              if (perp > doorTol) continue;
              const s = Math.max(subSeg.startT + 0.02, t - door.widthM / 2);
              const e = Math.min(subSeg.endT - 0.02, t + door.widthM / 2);
              if (e - s >= Math.min(0.42, door.widthM * 0.52)) {
                rawOpenings.push({ kind: "door", startT: s, endT: e, door });
              }
            }

            for (const win of lvl.windows) {
              const wOrient = win.wallOrientation ?? win.orientation;
              if (wallAxis !== "d" && wOrient !== wallAxis) continue;
              const winSpan =
                typeof win.widthM === "number" && Number.isFinite(win.widthM) && win.widthM > 0
                  ? win.widthM
                  : win.lengthM;
              const relX = win.mx - cw.x1M;
              const relY = win.my - cw.y1M;
              const t = relX * ux + relY * uy;
              const perp = Math.abs(relX * nx + relY * ny);
              if (perp > winTol) continue;
              const s = Math.max(subSeg.startT + 0.02, t - winSpan / 2);
              const e = Math.min(subSeg.endT - 0.02, t + winSpan / 2);
              if (e - s >= Math.min(0.28, winSpan * 0.45)) {
                rawOpenings.push({ kind: "window", startT: s, endT: e, win });
              }
            }

            // Prioritize doors over windows when openings overlap, then sort left-to-right along wall
            const doorsOnly = rawOpenings
              .filter((o): o is Extract<WallOpening, { kind: "door" }> => o.kind === "door")
              .sort((a, b) => a.startT - b.startT);
            const mergedOpenings: WallOpening[] = [];
            for (const dOpen of doorsOnly) {
              const prev = mergedOpenings[mergedOpenings.length - 1];
              if (prev && dOpen.startT < prev.endT + 0.04) continue;
              mergedOpenings.push(dOpen);
            }
            const winsOnly = rawOpenings
              .filter((o): o is Extract<WallOpening, { kind: "window" }> => o.kind === "window")
              .sort((a, b) => a.startT - b.startT);
            for (const wOpen of winsOnly) {
              const overlapsExisting = mergedOpenings.some(
                (m) => wOpen.startT < m.endT + 0.04 && wOpen.endT > m.startT - 0.04,
              );
              if (!overlapsExisting) mergedOpenings.push(wOpen);
            }
            mergedOpenings.sort((a, b) => a.startT - b.startT);

            // Split sub-segment into solid runs + punched door/window apertures
            let cursor = subSeg.startT;
            const solidRuns: Array<[number, number]> = [];
            for (const op of mergedOpenings) {
              if (op.startT - cursor > 0.03) {
                solidRuns.push([cursor, op.startT]);
              }
              cursor = Math.max(cursor, op.endT);
            }
            if (subSeg.endT - cursor > 0.03) {
              solidRuns.push([cursor, subSeg.endT]);
            }

            // Extrude solid wall segments (extend slightly ONLY at original wall corners for crisp 90° mitered joints!)
            for (const [a, b] of solidRuns) {
              const extA = a <= 0.015 ? a - wallT * 0.42 : a;
              const extB = b >= len - 0.015 ? b + wallT * 0.42 : b;
              buildLocalWallBox(wFloor, extA, extB, 0, wallCutawayH, wallT, wallMat, true, wCap, wInside);
              if (wInside) {
                buildLocalWallBox(wInside, extA, extB, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
              }
              if (wStack) {
                buildLocalWallBox(wStack, extA, extB, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
              }
              if (wParapet) {
                buildLocalWallBox(wParapet, extA, extB, wallCutawayH, wallCutawayH + 0.12, wallT + 0.04, slabFasciaMat, false, null, null);
              }
            }

            // Extrude punched Door Openings (TRUE 0..2.12m walk-through gap + header lintel + slim walnut jamb + 35° door leaf!)
            for (const op of mergedOpenings) {
              if (op.kind === "door") {
                const door = op.door;
                const openW = op.endT - op.startT;
                const midX = (op.startT + op.endT) / 2;
                const headY = door.kind === "open" ? Math.min(wallCutawayH - 0.06, 2.22) : Math.min(wallCutawayH - 0.06, CUSTOM_DOOR_HEAD_H);

                // Solid wall header lintel above doorway (2.12m..wallHeightM)
                buildLocalWallBox(wFloor, op.startT, op.endT, headY, wallCutawayH, wallT, wallMat, false, wCap, null);
                if (wInside) {
                  buildLocalWallBox(wInside, op.startT, op.endT, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
                }
                if (wStack) {
                  buildLocalWallBox(wStack, op.startT, op.endT, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
                }
                if (wParapet) {
                  buildLocalWallBox(wParapet, op.startT, op.endT, wallCutawayH, wallCutawayH + 0.12, wallT + 0.04, slabFasciaMat, false, null, null);
                }

                // Slim walnut timber / armored / anodized jambs + head casing + stone threshold
                const jambMat =
                  door.kind === "sliding" ? mullionMat : door.kind === "entry" ? armoredDoorMat : walnutDoorMat;
                const jambD = wallT + 0.036;
                for (const jx of [op.startT + 0.02, op.endT - 0.02]) {
                  const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.042, headY, jambD), jambMat);
                  jamb.position.set(jx, headY / 2, 0);
                  jamb.castShadow = true;
                  wFloor.add(jamb);
                }
                const headCasing = new THREE.Mesh(new THREE.BoxGeometry(openW + 0.07, 0.052, jambD + 0.01), jambMat);
                headCasing.position.set(midX, headY + 0.02, 0);
                wFloor.add(headCasing);

                const threshold = new THREE.Mesh(new THREE.BoxGeometry(openW, 0.014, wallT), calacattaMat);
                threshold.position.set(midX, FLOOR_TOP_Y + 0.005, 0);
                wFloor.add(threshold);

                if (door.kind === "swing" || door.kind === "entry") {
                  const openAngle = THREE.MathUtils.degToRad(35);
                  const leafLen = Math.max(0.5, openW - 0.065);
                  const leafH = headY - 0.04;
                  const leafT = door.kind === "entry" ? 0.052 : 0.04;

                  const alignedPosDir = door.orientation === "h" ? ux >= 0 : uy >= 0;
                  const hingeAtStart = alignedPosDir ? door.hingeSide === "start" : door.hingeSide === "end";
                  const hingeLocalX = hingeAtStart ? op.startT + 0.03 : op.endT - 0.03;
                  const dirClosed = hingeAtStart ? 1 : -1;

                  // Map global swing vector onto wall-local +Z axis (-uy, ux)
                  const swWx = door.orientation === "h" ? 0 : door.swingSign;
                  const swWy = door.orientation === "h" ? door.swingSign : 0;
                  const localSwingSign = swWx * -uy + swWy * ux >= 0 ? 1 : -1;

                  const lux = dirClosed * Math.cos(openAngle);
                  const luz = localSwingSign * Math.sin(openAngle);

                  const pivot = new THREE.Group();
                  pivot.position.set(hingeLocalX, FLOOR_TOP_Y + 0.01, 0);
                  pivot.rotation.y = Math.atan2(-luz, lux);

                  const leafMat = door.kind === "entry" ? armoredDoorMat : walnutDoorMat;
                  const slab = new THREE.Mesh(new THREE.BoxGeometry(leafLen, leafH, leafT), leafMat);
                  slab.position.set(leafLen / 2, leafH / 2, 0);
                  slab.castShadow = true;
                  slab.receiveShadow = true;
                  pivot.add(slab);

                  // Recessed architectural panels + brushed brass handle
                  const panelMat = door.kind === "entry" ? furnitureMats.ribbedWalnut : walnutDoorMat;
                  const upperPanel = new THREE.Mesh(
                    new THREE.BoxGeometry(leafLen * 0.72, leafH * 0.46, leafT + 0.01),
                    panelMat,
                  );
                  upperPanel.position.set(leafLen * 0.5, leafH * 0.66, 0);
                  const lowerPanel = new THREE.Mesh(
                    new THREE.BoxGeometry(leafLen * 0.72, leafH * 0.28, leafT + 0.01),
                    panelMat,
                  );
                  lowerPanel.position.set(leafLen * 0.5, leafH * 0.22, 0);
                  pivot.add(upperPanel, lowerPanel);

                  const handleX = leafLen - 0.095;
                  for (const fz of [-1, 1]) {
                    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.02), brassMat);
                    lever.position.set(handleX - 0.04, 1.0, fz * (leafT / 2 + 0.032));
                    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 12), brassMat);
                    rose.rotation.x = Math.PI / 2;
                    rose.position.set(handleX, 1.0, fz * (leafT / 2 + 0.008));
                    pivot.add(rose, lever);
                  }
                  wFloor.add(pivot);
                } else if (door.kind === "sliding") {
                  const panelW = openW * 0.52;
                  const panelH = headY - 0.04;
                  for (const [idx, shift] of [
                    [0, -openW * 0.24],
                    [1, -openW * 0.04],
                  ] as [number, number][]) {
                    const zOff = (idx === 0 ? -1 : 1) * 0.022;
                    const glassLeaf = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, 0.024), windowGlassMat);
                    glassLeaf.position.set(midX + shift, FLOOR_TOP_Y + panelH / 2, zOff);
                    wFloor.add(glassLeaf);
                    for (const edge of [-panelW / 2 + 0.018, panelW / 2 - 0.018]) {
                      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.036, panelH, 0.036), mullionMat);
                      stile.position.set(midX + shift + edge, FLOOR_TOP_Y + panelH / 2, zOff);
                      wFloor.add(stile);
                    }
                  }
                }

                renderedDoorIds.add(door.id);
              } else {
                // REAL Punched Window Opening (0..0.90m sill + 0.90..2.18m anodized dark-bronze frame & Low-E glass + lintel!)
                const win = op.win;
                const wLen = op.endT - op.startT;
                const midX = (op.startT + op.endT) / 2;
                const sillY =
                  win.sillHeightM > 1.2
                    ? Math.min(1.55, win.sillHeightM)
                    : win.sillHeightM >= 0.75
                      ? win.sillHeightM
                      : CUSTOM_WIN_SILL_H;
                const headY = Math.min(
                  wallCutawayH - 0.06,
                  win.headHeightM >= 2.0 && win.headHeightM <= 2.35 ? win.headHeightM : CUSTOM_WIN_HEAD_H,
                );
                const glassH = Math.max(0.35, headY - sillY);

                // Lower solid wall sill (0..0.90m) + honed stone sill ledge
                buildLocalWallBox(wFloor, op.startT, op.endT, 0, sillY, wallT, wallMat, true, null, null);
                const sillLedge = new THREE.Mesh(
                  new THREE.BoxGeometry(wLen + 0.04, 0.032, wallT + 0.05),
                  calacattaMat,
                );
                sillLedge.position.set(midX, sillY + 0.016, 0);
                wFloor.add(sillLedge);

                // Upper solid wall lintel (2.18m..wallHeightM)
                buildLocalWallBox(wFloor, op.startT, op.endT, headY, wallCutawayH, wallT, wallMat, false, wCap, null);
                if (wInside) {
                  buildLocalWallBox(wInside, op.startT, op.endT, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
                }
                if (wStack) {
                  buildLocalWallBox(wStack, op.startT, op.endT, wallCutawayH, wallFullH, wallT, wallMat, false, null, null);
                }
                if (wParapet) {
                  buildLocalWallBox(wParapet, op.startT, op.endT, wallCutawayH, wallCutawayH + 0.12, wallT + 0.04, slabFasciaMat, false, null, null);
                }

                // Tinted translucent Low-E glass pane between 0.90m..2.18m
                const pane = new THREE.Mesh(
                  new THREE.BoxGeometry(wLen - 0.04, glassH - 0.04, 0.03),
                  sillY > 1.2 ? frostedGlassMat : windowGlassMat,
                );
                pane.position.set(midX, sillY + glassH / 2, 0);
                wFloor.add(pane);

                // Crisp anodized dark-bronze perimeter frame + intermediate vertical mullions
                const frameD = Math.min(wallT + 0.01, 0.085);
                const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(wLen, 0.042, frameD), mullionMat);
                bottomBar.position.set(midX, sillY + 0.021, 0);
                const topBar = new THREE.Mesh(new THREE.BoxGeometry(wLen, 0.045, frameD), mullionMat);
                topBar.position.set(midX, headY - 0.022, 0);
                wFloor.add(bottomBar, topBar);

                const mullionCount = Math.max(1, Math.round(wLen / 0.95));
                for (let m = 0; m <= mullionCount; m++) {
                  const mxLocal = op.startT + (m / mullionCount) * wLen;
                  const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, glassH, frameD), mullionMat);
                  mul.position.set(mxLocal, sillY + glassH / 2, 0);
                  wFloor.add(mul);
                }
              }
            }
          }
        }
      } else {
        // =========================================================================
        // STANDARD GENERATED ARCHETYPES (uses pre-punched `wallSpans`)
        // =========================================================================
        const fallbackSpans =
          floorIdx === 0 && activeBlueprint.wallSpans.length > 0
            ? activeBlueprint.wallSpans
            : buildWallSpansFromCustomWalls(
                lvl.customWalls,
                lvlTransform.originX,
                lvlTransform.originY,
                lvlTransform.pxPerMeter,
              );

        for (const span of fallbackSpans) {
          const sStart = span.orientation === "h" ? span.mx1 : span.my1;
          const sEnd = span.orientation === "h" ? span.mx2 : span.my2;
          const sFixed = span.orientation === "h" ? span.my1 : span.mx1;
          const spanLen = sEnd - sStart;
          if (spanLen < 0.04) continue;

          const adjRooms = getAdjacentRooms(span);
          const allExteriorAdj = adjRooms.length > 0 && adjRooms.every((r) => r.isExterior);

          if (span.isExterior && allExteriorAdj) {
            const mid = (sStart + sEnd) / 2;
            const wx = span.orientation === "h" ? toWorldX(mid) : toWorldX(sFixed);
            const wz = span.orientation === "h" ? toWorldZ(sFixed) : toWorldZ(mid);
            const isH = span.orientation === "h";

            if (adjRooms.some((r) => r.id === "laundry")) {
              buildWallBox(span.orientation, sStart, sEnd, sFixed, 0, 0.86, 0.14, outerWallMat, floorGroup, false, false);
              for (let ly = 0.96; ly <= wallCutawayH - 0.05; ly += 0.18) {
                const blade = new THREE.Mesh(
                  new THREE.BoxGeometry(isH ? spanLen : 0.06, 0.032, isH ? 0.06 : spanLen),
                  mullionMat,
                );
                blade.position.set(wx, ly, wz);
                blade.castShadow = true;
                floorGroup.add(blade);
              }
              for (const endM of [sStart + 0.03, sEnd - 0.03]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, wallCutawayH - 0.86, 0.07), mullionMat);
                post.position.set(
                  isH ? toWorldX(endM) : wx,
                  0.86 + (wallCutawayH - 0.86) / 2,
                  isH ? wz : toWorldZ(endM),
                );
                floorGroup.add(post);
              }
            } else if (adjRooms.some((r) => r.id === "garage")) {
              buildWallBox(span.orientation, sStart, sEnd, sFixed, 0, 0.82, 0.16, outerWallMat, floorGroup, false, false);
              const slats = Math.max(3, Math.floor(spanLen / 0.24));
              for (let i = 0; i <= slats; i++) {
                const posM = sStart + (i / slats) * spanLen;
                const slat = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.78, 0.045), mullionMat);
                slat.position.set(isH ? toWorldX(posM) : wx, 1.21, isH ? wz : toWorldZ(posM));
                floorGroup.add(slat);
              }
            } else {
              buildWallBox(span.orientation, sStart, sEnd, sFixed, 0, 0.26, 0.14, outerWallMat, floorGroup, false, false);
              const glassRail = new THREE.Mesh(
                new THREE.BoxGeometry(isH ? spanLen : 0.032, 0.68, isH ? 0.032 : spanLen),
                windowGlassMat,
              );
              glassRail.position.set(wx, 0.62, wz);
              const handrail = new THREE.Mesh(
                new THREE.BoxGeometry(isH ? spanLen + 0.02 : 0.068, 0.042, isH ? 0.068 : spanLen + 0.02),
                brassMat,
              );
              handrail.position.set(wx, 0.98, wz);
              floorGroup.add(glassRail, handrail);
            }
            continue;
          }

          const wallT = span.isExterior ? 0.19 : 0.125;
          const isSouthFrontWall = span.isExterior && span.orientation === "h" && Math.abs(sFixed - envD) < 0.08;
          const hasWetRoom = adjRooms.some((r) => r.isWetZone && !r.isExterior);
          const wallMat = span.isExterior ? outerWallMat : hasWetRoom ? wetWallTileMat : innerWallMat;

          const spanWindows = span.isExterior
            ? lvl.windows.filter((w) => {
                const wOrient = w.wallOrientation ?? w.orientation;
                if (wOrient !== span.orientation) return false;
                const wFixed = wOrient === "h" ? w.my : w.mx;
                const wCenter = wOrient === "h" ? w.mx : w.my;
                return Math.abs(wFixed - sFixed) < 0.09 && wCenter > sStart + 0.05 && wCenter < sEnd - 0.05;
              })
            : [];

          let solidIntervals: [number, number][] = [[sStart, sEnd]];
          for (const win of spanWindows) {
            const wOrient = win.wallOrientation ?? win.orientation;
            const winSpanM =
              typeof win.widthM === "number" && Number.isFinite(win.widthM) && win.widthM > 0
                ? win.widthM
                : win.lengthM;
            const wc = wOrient === "h" ? win.mx : win.my;
            const w1 = Math.max(sStart, wc - winSpanM / 2);
            const w2 = Math.min(sEnd, wc + winSpanM / 2);
            const next: [number, number][] = [];
            for (const [a, b] of solidIntervals) {
              if (w2 <= a + 0.03 || w1 >= b - 0.03) {
                next.push([a, b]);
              } else {
                if (w1 - a > 0.04) next.push([a, w1]);
                if (b - w2 > 0.04) next.push([w2, b]);
              }
            }
            solidIntervals = next;
          }

          for (const [a, b] of solidIntervals) {
            if (isSouthFrontWall) {
              buildWallBox(span.orientation, a, b, sFixed, 0, 0.38, wallT * 0.85, outerWallMat, cutawayCapGroup, false, true);
              buildWallBox(span.orientation, a, b, sFixed, 0, wallFullH, wallT, innerWallMat, insideEnclosureGroup, true, false);
              buildWallBox(span.orientation, a, b, sFixed, 0, wallFullH, wallT, outerWallMat, stackedWallExtGroup, false, false);
            } else {
              buildWallBox(span.orientation, a, b, sFixed, 0, wallCutawayH, wallT, wallMat, floorGroup, true, true);
              buildWallBox(span.orientation, a, b, sFixed, wallCutawayH, wallFullH, wallT, wallMat, insideEnclosureGroup, false, false);
              buildWallBox(span.orientation, a, b, sFixed, wallCutawayH, wallFullH, wallT, wallMat, stackedWallExtGroup, false, false);
            }

            if (span.isExterior && floorIdx === resolvedLevels.length - 1 && resolvedLevels.length > 1) {
              buildWallBox(span.orientation, a, b, sFixed, wallCutawayH, wallCutawayH + 0.12, wallT + 0.04, slabFasciaMat, parapetGroup, false, false);
            }
          }

          for (const win of spanWindows) {
            const wOrient = win.wallOrientation ?? win.orientation;
            const winSpanM =
              typeof win.widthM === "number" && Number.isFinite(win.widthM) && win.widthM > 0
                ? win.widthM
                : win.lengthM;
            const wc = wOrient === "h" ? win.mx : win.my;
            const w1 = Math.max(sStart, wc - winSpanM / 2);
            const w2 = Math.min(sEnd, wc + winSpanM / 2);
            const wLen = w2 - w1;
            if (wLen < 0.18) continue;

            const wMid = (w1 + w2) / 2;
            const wx = wOrient === "h" ? toWorldX(wMid) : toWorldX(sFixed);
            const wz = wOrient === "h" ? toWorldZ(sFixed) : toWorldZ(wMid);
            const isH = wOrient === "h";
            const targetParent = isSouthFrontWall ? insideEnclosureGroup : floorGroup;

            const sillY = Math.max(0.14, win.sillHeightM);
            const headY = Math.min(wallCutawayH - 0.08, win.headHeightM);
            const glassH = Math.max(0.35, headY - sillY);

            buildWallBox(wOrient, w1, w2, sFixed, 0, sillY, wallT, outerWallMat, targetParent, true, false);
            const sillLedge = new THREE.Mesh(
              new THREE.BoxGeometry(isH ? wLen + 0.04 : wallT + 0.05, 0.032, isH ? wallT + 0.05 : wLen + 0.04),
              calacattaMat,
            );
            sillLedge.position.set(wx, sillY + 0.016, wz);
            targetParent.add(sillLedge);

            if (!isSouthFrontWall) {
              buildWallBox(wOrient, w1, w2, sFixed, headY, wallCutawayH, wallT, outerWallMat, floorGroup, false, true);
              buildWallBox(wOrient, w1, w2, sFixed, wallCutawayH, wallFullH, wallT, outerWallMat, insideEnclosureGroup, false, false);
              buildWallBox(wOrient, w1, w2, sFixed, wallCutawayH, wallFullH, wallT, outerWallMat, stackedWallExtGroup, false, false);
            } else {
              buildWallBox(wOrient, w1, w2, sFixed, headY, wallFullH, wallT, innerWallMat, insideEnclosureGroup, false, false);
              buildWallBox(wOrient, w1, w2, sFixed, 0, sillY, wallT, outerWallMat, stackedWallExtGroup, false, false);
              buildWallBox(wOrient, w1, w2, sFixed, headY, wallFullH, wallT, outerWallMat, stackedWallExtGroup, false, false);
              const stackPane = new THREE.Mesh(
                new THREE.BoxGeometry(isH ? wLen : 0.035, glassH, isH ? 0.035 : wLen),
                windowGlassMat,
              );
              stackPane.position.set(wx, sillY + glassH / 2, wz);
              stackedWallExtGroup.add(stackPane);
            }

            const pane = new THREE.Mesh(
              new THREE.BoxGeometry(isH ? wLen : 0.035, glassH, isH ? 0.035 : wLen),
              win.sillHeightM > 1.2 ? frostedGlassMat : windowGlassMat,
            );
            pane.position.set(wx, sillY + glassH / 2, wz);
            targetParent.add(pane);

            const mullionCount = Math.max(1, Math.round(wLen / 0.95));
            for (let m = 0; m <= mullionCount; m++) {
              const mPos = w1 + (m / mullionCount) * wLen;
              const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, glassH, 0.065), mullionMat);
              if (!isH) mul.rotation.y = Math.PI / 2;
              mul.position.set(isH ? toWorldX(mPos) : wx, sillY + glassH / 2, isH ? wz : toWorldZ(mPos));
              targetParent.add(mul);
            }
            const headBar = new THREE.Mesh(
              new THREE.BoxGeometry(isH ? wLen : 0.065, 0.045, isH ? 0.065 : wLen),
              mullionMat,
            );
            headBar.position.set(wx, headY - 0.02, wz);
            targetParent.add(headBar);

            const winRoom = lvl.rooms.find((r) => r.id === win.roomId);
            if (winRoom && !winRoom.isWetZone && !winRoom.isExterior && win.sillHeightM <= 0.95 && wLen >= 1.1) {
              const inwardSign: 1 | -1 = win.wallSide === "north" || win.wallSide === "west" ? 1 : -1;
              buildPleatedCurtains(wOrient, wMid, wLen, sFixed, inwardSign, targetParent);
            }
          }
        }
      }

      // 3. BUILD ANY REMAINING DOORWAYS (not already punched & built inline inside customWalls)
      for (const door of lvl.doors) {
        if (renderedDoorIds.has(door.id)) continue;
        const isH = door.orientation === "h";
        const dCenter = isH ? door.mx : door.my;
        const dFixed = isH ? door.my : door.mx;
        const dStart = dCenter - door.widthM / 2;
        const dEnd = dCenter + door.widthM / 2;
        const isSouthEntry = isH && Math.abs(dFixed - envD) < 0.08;
        const isOuterDoor =
          door.kind === "entry" ||
          door.kind === "sliding" ||
          (isH
            ? Math.abs(dFixed) < 0.08 || Math.abs(dFixed - envD) < 0.08
            : Math.abs(dFixed) < 0.08 || Math.abs(dFixed - envW) < 0.08);
        const doorWallT = isOuterDoor ? 0.19 : 0.125;

        const wx = toWorldX(door.mx);
        const wz = toWorldZ(door.my);
        const headerLowY = door.kind === "open" ? 2.24 : DOOR_HEAD_H;

        if (isSouthEntry) {
          buildWallBox(door.orientation, dStart, dEnd, dFixed, headerLowY, wallFullH, doorWallT, innerWallMat, insideEnclosureGroup, false, false);
          buildWallBox(door.orientation, dStart, dEnd, dFixed, headerLowY, wallFullH, doorWallT, outerWallMat, stackedWallExtGroup, false, false);
        } else {
          buildWallBox(door.orientation, dStart, dEnd, dFixed, headerLowY, wallCutawayH, doorWallT, innerWallMat, floorGroup, false, true);
          buildWallBox(
            door.orientation,
            dStart,
            dEnd,
            dFixed,
            wallCutawayH,
            wallFullH,
            doorWallT,
            innerWallMat,
            insideEnclosureGroup,
            false,
            false,
          );
          buildWallBox(
            door.orientation,
            dStart,
            dEnd,
            dFixed,
            wallCutawayH,
            wallFullH,
            doorWallT,
            innerWallMat,
            stackedWallExtGroup,
            false,
            false,
          );
        }

        const jambMat = door.kind === "sliding" ? mullionMat : door.kind === "entry" ? armoredDoorMat : walnutDoorMat;
        const jambT = doorWallT + 0.036;
        for (const jPos of [dStart + 0.022, dEnd - 0.022]) {
          const jamb = new THREE.Mesh(
            new THREE.BoxGeometry(isH ? 0.046 : jambT, headerLowY, isH ? jambT : 0.046),
            jambMat,
          );
          jamb.position.set(isH ? toWorldX(jPos) : wx, headerLowY / 2, isH ? wz : toWorldZ(jPos));
          jamb.castShadow = true;
          floorGroup.add(jamb);
        }
        const headCasing = new THREE.Mesh(
          new THREE.BoxGeometry(
            isH ? door.widthM + 0.08 : jambT + 0.01,
            0.058,
            isH ? jambT + 0.01 : door.widthM + 0.08,
          ),
          jambMat,
        );
        headCasing.position.set(wx, headerLowY + 0.02, wz);
        floorGroup.add(headCasing);

        const threshold = new THREE.Mesh(
          new THREE.BoxGeometry(isH ? door.widthM : doorWallT, 0.014, isH ? doorWallT : door.widthM),
          calacattaMat,
        );
        threshold.position.set(wx, FLOOR_TOP_Y + 0.005, wz);
        floorGroup.add(threshold);

        if (door.kind === "swing" || door.kind === "entry") {
          const openAngle = THREE.MathUtils.degToRad(door.kind === "entry" ? 34 : 38);
          const leafLen = Math.max(0.55, door.widthM - 0.07);
          const leafH = DOOR_HEAD_H - 0.03;
          const leafT = door.kind === "entry" ? 0.056 : 0.042;

          const hingeOffset = door.hingeSide === "start" ? -door.widthM / 2 + 0.035 : door.widthM / 2 - 0.035;
          const hingeX = isH ? wx + hingeOffset : wx;
          const hingeZ = isH ? wz : wz + hingeOffset;

          const dirClosed = door.hingeSide === "start" ? 1 : -1;
          const ux = isH ? dirClosed * Math.cos(openAngle) : door.swingSign * Math.sin(openAngle);
          const uz = isH ? door.swingSign * Math.sin(openAngle) : dirClosed * Math.cos(openAngle);

          const pivot = new THREE.Group();
          pivot.position.set(hingeX, FLOOR_TOP_Y + 0.01, hingeZ);
          pivot.rotation.y = Math.atan2(-uz, ux);

          const isWetOrOfficeDoor = door.connects.some(
            (cid) => cid.startsWith("wc") || cid === "laundry" || cid === "boardroom",
          );
          const leafMat = door.kind === "entry" ? armoredDoorMat : walnutDoorMat;

          const slab = new THREE.Mesh(new THREE.BoxGeometry(leafLen, leafH, leafT), leafMat);
          slab.position.set(leafLen / 2, leafH / 2, 0);
          slab.castShadow = true;
          slab.receiveShadow = true;
          pivot.add(slab);

          if (isWetOrOfficeDoor && door.kind !== "entry") {
            const glassInsert = new THREE.Mesh(
              new THREE.BoxGeometry(leafLen * 0.56, leafH * 0.52, leafT + 0.008),
              frostedGlassMat,
            );
            glassInsert.position.set(leafLen * 0.5, leafH * 0.6, 0);
            pivot.add(glassInsert);
          } else {
            const upperPanel = new THREE.Mesh(
              new THREE.BoxGeometry(leafLen * 0.72, leafH * 0.46, leafT + 0.01),
              door.kind === "entry" ? furnitureMats.ribbedWalnut : walnutDoorMat,
            );
            upperPanel.position.set(leafLen * 0.5, leafH * 0.67, 0);
            const lowerPanel = new THREE.Mesh(
              new THREE.BoxGeometry(leafLen * 0.72, leafH * 0.28, leafT + 0.01),
              door.kind === "entry" ? furnitureMats.ribbedWalnut : walnutDoorMat,
            );
            lowerPanel.position.set(leafLen * 0.5, leafH * 0.22, 0);
            pivot.add(upperPanel, lowerPanel);
          }

          const handleX = leafLen - 0.095;
          if (door.kind === "entry") {
            for (const fz of [-1, 1]) {
              const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.36, 0.022), furnitureMats.darkScreen);
              lockBody.position.set(handleX, 1.04, fz * (leafT / 2 + 0.012));
              const lockTrim = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.37, 0.014), brassMat);
              lockTrim.position.set(handleX, 1.04, fz * (leafT / 2 + 0.006));
              const ringGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.026, 12), glowBrassMat);
              ringGlow.rotation.x = Math.PI / 2;
              ringGlow.position.set(handleX, 1.15, fz * (leafT / 2 + 0.014));
              const lever = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.022, 0.022), brassMat);
              lever.position.set(handleX - 0.04, 0.98, fz * (leafT / 2 + 0.032));
              pivot.add(lockTrim, lockBody, ringGlow, lever);
            }
          } else {
            for (const fz of [-1, 1]) {
              const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14), brassMat);
              rose.rotation.x = Math.PI / 2;
              rose.position.set(handleX, 1.0, fz * (leafT / 2 + 0.006));
              const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.038, 8), brassMat);
              neck.rotation.x = Math.PI / 2;
              neck.position.set(handleX, 1.0, fz * (leafT / 2 + 0.022));
              const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.018), brassMat);
              lever.position.set(handleX - 0.048, 1.0, fz * (leafT / 2 + 0.042));
              pivot.add(rose, neck, lever);
            }
          }

          floorGroup.add(pivot);
        } else if (door.kind === "sliding") {
          const panelW = door.widthM * 0.52;
          const panelH = DOOR_HEAD_H - 0.04;

          for (const [idx, slideFactor] of [
            [0, -door.widthM * 0.24],
            [1, -door.widthM * 0.04],
          ] as [number, number][]) {
            const zOff = (idx === 0 ? -1 : 1) * 0.022;
            const pCenter = dCenter + slideFactor;
            const px = isH ? toWorldX(pCenter) : wx + zOff;
            const pz = isH ? wz + zOff : toWorldZ(pCenter);

            const glassLeaf = new THREE.Mesh(
              new THREE.BoxGeometry(isH ? panelW : 0.024, panelH, isH ? 0.024 : panelW),
              windowGlassMat,
            );
            glassLeaf.position.set(px, FLOOR_TOP_Y + panelH / 2, pz);
            floorGroup.add(glassLeaf);

            for (const edge of [-panelW / 2 + 0.018, panelW / 2 - 0.018]) {
              const stile = new THREE.Mesh(new THREE.BoxGeometry(0.036, panelH, 0.036), mullionMat);
              stile.position.set(
                isH ? toWorldX(pCenter + edge) : px,
                FLOOR_TOP_Y + panelH / 2,
                isH ? pz : toWorldZ(pCenter + edge),
              );
              floorGroup.add(stile);
            }

            if (idx === 1) {
              const pull = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.045), brassMat);
              pull.position.set(
                isH ? toWorldX(pCenter + panelW * 0.42) : px,
                1.05,
                isH ? pz : toWorldZ(pCenter + panelW * 0.42),
              );
              floorGroup.add(pull);
            }
          }

          const indoorRoomId = door.connects.find((id) => {
            const r = lvl.rooms.find((rm) => rm.id === id);
            return r && !r.isExterior;
          });
          const indoorRoom = lvl.rooms.find((rm) => rm.id === indoorRoomId);
          if (indoorRoom) {
            const roomCenterCoord = isH ? indoorRoom.my + indoorRoom.md / 2 : indoorRoom.mx + indoorRoom.mw / 2;
            const inwardSign: 1 | -1 = roomCenterCoord >= dFixed ? 1 : -1;
            buildPleatedCurtains(door.orientation, dCenter, door.widthM, dFixed, inwardSign, floorGroup);
          }
        }
      }

      // 4. POPULATE ALL 1:1 CAD APPLIANCES, PLUMBING, STRICTLY CLAMPED 3D STAIRCASES & FURNITURE FOR THIS LEVEL
      const stairFixtureRoomIds = new Set<string>();
      const clampedStairsForLevel: BlueprintFixture[] = [];
      for (const rawFx of lvl.fixtures) {
        const fx = rawFx.kind === "staircase" ? clampStairFixtureToRoom(rawFx, lvl.rooms) : rawFx;
        if (fx.kind === "staircase") {
          stairFixtureRoomIds.add(fx.roomId);
          clampedStairsForLevel.push(fx);
        }
        const fxGroup = buildCadFixture3D(
          fx,
          lvl.fixtures,
          toWorldX,
          toWorldZ,
          furnitureMats,
          clickableMeshes,
          wallFullH,
        );
        floorGroup.add(fxGroup);
      }

      // Guarantee every `circulation` stair shaft renders a real rising 3D staircase strictly clamped within its room bounds!
      for (const room of lvl.rooms) {
        if (stairFixtureRoomIds.has(room.id)) continue;
        if (room.zone !== "circulation") continue;
        const isPureStairLobby =
          /sảnh\s*thang/i.test(room.name) && !/cầu\s*thang/i.test(room.name) && !/stair/i.test(room.id);
        if (isPureStairLobby) continue;
        if (!/cầu thang|stair|thang bộ|hopper/i.test(`${room.name} ${room.id}`)) continue;
        const box = computeLargestInscribedRect(room.polygon, {
          mx: room.mx,
          my: room.my,
          mw: room.mw,
          md: room.md,
        });
        const pad = Math.min(0.16, Math.min(box.mw, box.md) * 0.1);
        const smw = Math.max(0.42, box.mw - pad * 2);
        const smd = Math.max(0.42, box.md - pad * 2);
        const synthStair: BlueprintFixture = {
          id: `fx-3d-stair-${floorIdx}-${room.id}`,
          roomId: room.id,
          kind: "staircase",
          label: "Cầu thang bộ liên tầng",
          spec: "Bậc gỗ sồi & lan can kính tay vịn đồng xước",
          mx: box.mx + (box.mw - smw) / 2,
          my: box.my + (box.md - smd) / 2,
          mw: smw,
          md: smd,
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          rotationDeg: smw >= smd ? 0 : 90,
        };
        clampedStairsForLevel.push(synthStair);
        const fxGroup = buildCadFixture3D(
          synthStair,
          lvl.fixtures,
          toWorldX,
          toWorldZ,
          furnitureMats,
          clickableMeshes,
          wallFullH,
        );
        floorGroup.add(fxGroup);
      }

      // Architectural Stairwell Connector Guardrail strictly inside clamped stair footprint on lower floors of multi-story buildings
      if (resolvedLevels.length > 1 && floorIdx < resolvedLevels.length - 1) {
        const stairFx = clampedStairsForLevel[0];
        if (stairFx) {
          const sx = toWorldX(stairFx.mx + stairFx.mw / 2);
          const sz = toWorldZ(stairFx.my + stairFx.md / 2);
          const landingBridge = new THREE.Mesh(
            new THREE.BoxGeometry(
              Math.min(stairFx.mw * 0.85, Math.max(0.45, stairFx.mw * 0.82)),
              0.08,
              Math.min(stairFx.md * 0.36, Math.max(0.42, stairFx.md * 0.28)),
            ),
            concreteSlabMat,
          );
          landingBridge.position.set(sx, wallFullH - 0.04, sz);
          stackedWallExtGroup.add(landingBridge);
        }
      }

      floorRuntimes.push({
        floorIdx,
        level: lvl,
        group: floorGroup,
        cutawayCapGroup,
        insideEnclosureGroup,
        stackedWallExtGroup,
        parapetGroup,
        underlayMesh,
        stackedY,
        explodedY,
        targetY: initY,
        wallFullH,
      });
    }

    // Subtle Framed Gallery Art on Level 1 Living Room (keep artCanvasMat referenced for clean disposal)
    const livingEntry = roomRectMap.get("living");
    if (livingEntry && livingEntry.w >= 2.8 && propertyType !== "van-phong") {
      const targetFloor = floorRuntimes[livingEntry.floorIdx]?.group ?? scene;
      const artGroup = new THREE.Group();
      artGroup.position.set(livingEntry.cx, 1.48, livingEntry.cz);
      const hiddenArtRef = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), artCanvasMat);
      hiddenArtRef.visible = false;
      artGroup.add(hiddenArtRef);
      targetFloor.add(artGroup);
    } else {
      artCanvasMat.dispose();
      artTex.dispose();
    }

    const desiredCamPos = initFrame.pos.clone();
    const desiredTarget = new THREE.Vector3(0, initFrame.targetY, 0);
    let desiredFov = 42;
    let cameraAnimating = false;
    let lastHighlightRoomId = initialSelectedIdRef.current;

    const onControlStart = () => {
      cameraAnimating = false;
    };
    controls.addEventListener("start", onControlStart);

    function applyFloorVisibilityAndTargets(mode: DollhouseFloorMode, insideRoomFloorIdx: number | null) {
      const isInside = insideRoomFloorIdx !== null;
      const lastIdx = floorRuntimes.length - 1;

      for (const fr of floorRuntimes) {
        if (isInside) {
          fr.group.visible = fr.floorIdx === insideRoomFloorIdx;
          fr.targetY = 0;
          fr.group.position.y = 0;
          fr.stackedWallExtGroup.visible = false;
          fr.parapetGroup.visible = false;
          continue;
        }

        if (typeof mode === "number") {
          fr.group.visible = fr.floorIdx === mode;
          fr.targetY = 0;
          fr.insideEnclosureGroup.visible = false;
          fr.cutawayCapGroup.visible = true;
          fr.stackedWallExtGroup.visible = false;
          fr.parapetGroup.visible = false;
        } else if (mode === "exploded") {
          fr.group.visible = true;
          fr.targetY = fr.explodedY;
          fr.insideEnclosureGroup.visible = false;
          fr.cutawayCapGroup.visible = true;
          fr.stackedWallExtGroup.visible = false;
          fr.parapetGroup.visible = false;
        } else {
          // Stacked "all" multi-story view: lower floors rise to full height under the slab above; top floor stays cutaway!
          fr.group.visible = true;
          fr.targetY = fr.stackedY;
          fr.insideEnclosureGroup.visible = false;
          const isLowerInStack = fr.floorIdx < lastIdx;
          fr.cutawayCapGroup.visible = !isLowerInStack;
          fr.stackedWallExtGroup.visible = isLowerInStack;
          fr.parapetGroup.visible = !isLowerInStack && resolvedLevels.length > 1;
        }
      }
    }

    function setOutlineHighlight(roomId: string, showOutline: boolean) {
      if (roomId) lastHighlightRoomId = roomId;
      for (const [id, entry] of roomRectMap.entries()) {
        const fr = floorRuntimes[entry.floorIdx];
        entry.highlightObj.visible = Boolean(showOutline && id === roomId && fr?.group.visible);
      }
    }

    function flyInsideRoom(roomId: string) {
      const entry = roomRectMap.get(roomId) ?? roomRectMap.values().next().value;
      if (!entry) return;

      const { cx, cz, w, d, room, floorIdx } = entry;
      const fr = floorRuntimes[floorIdx];
      if (!fr) return;

      applyFloorVisibilityAndTargets(floorModeRef.current, floorIdx);
      fr.insideEnclosureGroup.visible = !room.isExterior;
      fr.cutawayCapGroup.visible = room.isExterior;
      setOutlineHighlight(roomId, false);
      renderer.toneMappingExposure = 0.88;
      sunLight.intensity = room.isExterior ? 1.15 : 0.68;

      controls.minDistance = 0.06;
      controls.maxDistance = Math.max(2.4, Math.min(4.8, Math.max(w, d) * 0.95));
      controls.minPolarAngle = Math.PI * 0.24;
      controls.maxPolarAngle = Math.PI * 0.73;
      desiredFov = 60;

      const lvl = fr.level;
      const tf = alignedLevelsLocal.transforms[floorIdx];
      const toLX = tf ? tf.toWorldX : (mx: number) => mx - lvl.widthM / 2;
      const toLZ = tf ? tf.toWorldZ : (my: number) => my - lvl.depthM / 2;
      const roomDoors = lvl.doors.filter((dr) => dr.connects.includes(roomId));
      const preferredDoor =
        roomDoors.find((dr) => dr.kind !== "sliding" && !dr.connects.includes("exterior")) ??
        roomDoors[0];

      const padX = Math.min(0.38, w * 0.25);
      const padZ = Math.min(0.38, d * 0.25);
      const clampX = (v: number) => Math.max(cx - w / 2 + padX, Math.min(cx + w / 2 - padX, v));
      const clampZ = (v: number) => Math.max(cz - d / 2 + padZ, Math.min(cz + d / 2 - padZ, v));

      if (preferredDoor) {
        const dx = toLX(preferredDoor.mx);
        const dz = toLZ(preferredDoor.my);
        const camX = clampX(THREE.MathUtils.lerp(dx, cx, 0.28));
        const camZ = clampZ(THREE.MathUtils.lerp(dz, cz, 0.28));
        const lookX = clampX(cx + (cx - dx) * 0.42);
        const lookZ = clampZ(cz + (cz - dz) * 0.42);

        desiredCamPos.set(camX, 1.45, camZ);
        desiredTarget.set(lookX, 1.05, lookZ);
      } else {
        desiredCamPos.set(clampX(cx + w * 0.28), 1.45, clampZ(cz + d * 0.28));
        desiredTarget.set(cx - w * 0.12, 1.05, cz - d * 0.12);
      }

      if (Math.hypot(desiredCamPos.x - desiredTarget.x, desiredCamPos.z - desiredTarget.z) < 0.35) {
        desiredTarget.set(cx, 1.05, cz - 0.55);
      }

      cameraAnimating = true;
    }

    function applyCameraPreset(preset: DollhouseCameraPreset, roomId: string) {
      if (preset === "inside") {
        flyInsideRoom(roomId);
        return;
      }

      const mode = floorModeRef.current;
      applyFloorVisibilityAndTargets(mode, null);
      const frame = getOverviewFrame(mode);

      renderer.toneMappingExposure = 0.95;
      sunLight.intensity = 1.32;
      controls.minDistance = 4.2;
      controls.maxDistance = frame.maxDist;
      controls.minPolarAngle = 0.08;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      desiredFov = 42;
      setOutlineHighlight(roomId, true);

      if (preset === "isometric") {
        desiredCamPos.copy(frame.pos);
        desiredTarget.set(0, frame.targetY, 0);
        cameraAnimating = true;
      } else if (preset === "topdown") {
        const topDist =
          typeof mode === "number" || resolvedLevels.length === 1
            ? diagSpan * 1.42
            : Math.max(diagSpan * 1.45, (mode === "exploded" ? totalExplodedH : totalStackedH) * 1.65);
        desiredCamPos.set(0.01, frame.targetY + topDist, diagSpan * 0.12);
        desiredTarget.set(0, frame.targetY, 0);
        cameraAnimating = true;
      }
    }

    applyFloorVisibilityAndTargets(floorModeRef.current, null);
    if (initialPresetRef.current === "inside") {
      flyInsideRoom(initialSelectedIdRef.current);
    } else {
      setOutlineHighlight(initialSelectedIdRef.current, true);
    }

    apiRef.current = {
      setCameraPreset: applyCameraPreset,
      setAutoRotate: (enabled: boolean) => {
        controls.autoRotate = enabled && !prefersReducedMotion;
      },
      enterRoom: (roomId: string) => {
        flyInsideRoom(roomId);
      },
      highlightRoomOnly: (roomId: string) => {
        setOutlineHighlight(roomId, cameraPresetRef.current !== "inside");
      },
      focusHotspot: (worldPos: [number, number, number], floorIdx: number) => {
        const baseY = floorRuntimes[floorIdx]?.group.position.y ?? 0;
        desiredTarget.set(worldPos[0], baseY + Math.max(0.55, worldPos[1]), worldPos[2]);
        cameraAnimating = true;
      },
      setBlueprintUnderlayVisible: (visible: boolean) => {
        for (const fr of floorRuntimes) {
          if (fr.underlayMesh) fr.underlayMesh.visible = visible;
        }
      },
      setFloorDisplayMode: (mode: DollhouseFloorMode) => {
        floorModeRef.current = mode;
        if (cameraPresetRef.current === "inside") {
          setCameraPreset("isometric");
          cameraPresetRef.current = "isometric";
        }
        applyFloorVisibilityAndTargets(mode, null);
        if (typeof mode === "number") {
          const firstRoom = resolvedLevels[mode]?.rooms[0];
          if (firstRoom) setOutlineHighlight(firstRoom.id, true);
        } else if (lastHighlightRoomId) {
          setOutlineHighlight(lastHighlightRoomId, true);
        }
        const frame = getOverviewFrame(mode);
        controls.maxDistance = frame.maxDist;
        desiredCamPos.copy(frame.pos);
        desiredTarget.set(0, frame.targetY, 0);
        desiredFov = 42;
        cameraAnimating = true;
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPt: { x: number; y: number } | null = null;

    const getHitRoomId = (clientX: number, clientY: number): string | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const visibleClickables = clickableMeshes.filter((obj) => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      });
      const hits = raycaster.intersectObjects(visibleClickables, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.roomId as string) || null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      const rid = getHitRoomId(e.clientX, e.clientY);
      hovered3DRoomIdRef.current = rid;
      canvas.style.cursor = rid ? "pointer" : "grab";
    };
    const onPointerLeaveCanvas = () => {
      hovered3DRoomIdRef.current = null;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!downPt) return;
      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      downPt = null;
      if (dist > 6) return;
      const rid = getHitRoomId(e.clientX, e.clientY);
      if (rid) {
        onSelectRoomRef.current(rid);
        setActiveHotspotId(null);
        setCameraPreset("inside");
        flyInsideRoom(rid);
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeaveCanvas);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 320);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    const projVec = new THREE.Vector3();
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const floorBlend = 1 - Math.exp(-7.2 * dt);

      // Smoothly animate multi-floor vertical elevation (Stacked <-> Exploded <-> Single-Floor)
      for (const fr of floorRuntimes) {
        if (Math.abs(fr.group.position.y - fr.targetY) > 0.004) {
          fr.group.position.y = THREE.MathUtils.lerp(fr.group.position.y, fr.targetY, floorBlend);
        } else {
          fr.group.position.y = fr.targetY;
        }
      }

      if (cameraAnimating) {
        const blend = 1 - Math.exp(-5.6 * dt);
        camera.position.lerp(desiredCamPos, blend);
        controls.target.lerp(desiredTarget, blend);
        if (Math.abs(camera.fov - desiredFov) > 0.1) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, blend);
          camera.updateProjectionMatrix();
        }
        if (
          camera.position.distanceTo(desiredCamPos) < 0.05 &&
          controls.target.distanceTo(desiredTarget) < 0.05 &&
          Math.abs(camera.fov - desiredFov) < 0.25
        ) {
          camera.fov = desiredFov;
          camera.updateProjectionMatrix();
          cameraAnimating = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (cw > 0 && ch > 0) {
        const isInside = cameraPresetRef.current === "inside";
        const curVisibleRooms = visibleIndexedRoomsRef.current;

        // 1. Project Room Pin Badges with screen-space & priority de-cluttering (especially when a floor has > 6 rooms!)
        interface ProjectedPinCandidate {
          pin: HTMLButtonElement;
          room: BlueprintRoom;
          sx: number;
          sy: number;
          w: number;
          h: number;
          isSelected: boolean;
          isHovered: boolean;
        }
        const candidates: ProjectedPinCandidate[] = [];
        const curSelectedId = selectedIdRef.current;
        const curHoveredId = hovered3DRoomIdRef.current;

        for (let i = 0; i < curVisibleRooms.length; i++) {
          const pin = roomPinRefs.current[i];
          if (!pin) continue;
          if (isInside) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          const item = curVisibleRooms[i];
          const rect = roomRectMap.get(item.room.id);
          const fr = floorRuntimes[item.floorIdx];
          if (!rect || !fr || !fr.group.visible) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          // In stacked "all" mode, keep top-floor pins crisp & avoid cluttering covered lower floors unless exploded/isolated
          const hiddenUnderUpperFloor =
            floorModeRef.current === "all" &&
            resolvedLevels.length > 1 &&
            item.floorIdx < resolvedLevels.length - 1;
          if (hiddenUnderUpperFloor) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          projVec.set(rect.cx, fr.group.position.y + 1.35, rect.cz);
          projVec.project(camera);
          const behind = projVec.z > 1;
          const sx = (projVec.x * 0.5 + 0.5) * cw;
          const sy = (-projVec.y * 0.5 + 0.5) * ch;
          const inFrame = !behind && sx > 36 && sx < cw - 36 && sy > 54 && sy < ch - 54;
          if (!inFrame) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          candidates.push({
            pin,
            room: item.room,
            sx,
            sy,
            w: Math.max(64, pin.offsetWidth || 88),
            h: Math.max(22, pin.offsetHeight || 26),
            isSelected: item.room.id === curSelectedId,
            isHovered: item.room.id === curHoveredId,
          });
        }

        const hasManyRooms = candidates.length > 6;
        // Priority: selected -> hovered -> major rooms (>= 4 m²) -> descending area -> deterministic id
        candidates.sort((a, b) => {
          if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
          if (a.isHovered !== b.isHovered) return a.isHovered ? -1 : 1;
          const aMajor = a.room.areaM2 >= 4 ? 1 : 0;
          const bMajor = b.room.areaM2 >= 4 ? 1 : 0;
          if (aMajor !== bMajor) return bMajor - aMajor;
          if (Math.abs(b.room.areaM2 - a.room.areaM2) > 0.05) return b.room.areaM2 - a.room.areaM2;
          return a.room.id.localeCompare(b.room.id);
        });

        const placedPinBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        const pinGapPx = 6;
        for (const cand of candidates) {
          // When a floor has > 6 rooms, hide tiny (< 4 m²) tags until hovered or selected to keep the 3D scene clean
          if (hasManyRooms && cand.room.areaM2 < 4 && !cand.isSelected && !cand.isHovered) {
            cand.pin.style.opacity = "0";
            cand.pin.style.pointerEvents = "none";
            continue;
          }

          const box = {
            x1: cand.sx - cand.w / 2,
            y1: cand.sy - cand.h / 2,
            x2: cand.sx + cand.w / 2,
            y2: cand.sy + cand.h / 2,
          };
          const overlapsPlaced = placedPinBoxes.some(
            (b) =>
              box.x1 < b.x2 + pinGapPx &&
              box.x2 + pinGapPx > b.x1 &&
              box.y1 < b.y2 + pinGapPx &&
              box.y2 + pinGapPx > b.y1,
          );
          if (overlapsPlaced && !cand.isSelected && !cand.isHovered) {
            cand.pin.style.opacity = "0";
            cand.pin.style.pointerEvents = "none";
            continue;
          }

          placedPinBoxes.push(box);
          cand.pin.style.opacity = "1";
          cand.pin.style.pointerEvents = "auto";
          cand.pin.style.zIndex = cand.isSelected ? "30" : cand.isHovered ? "25" : "10";
          cand.pin.style.transform = `translate3d(${Math.round(cand.sx)}px, ${Math.round(cand.sy)}px, 0) translate(-50%, -50%)`;
        }

        // 2. Project 3D Furniture & Material Hotspots (Inside Eye-Level mode)
        const hotspots = roomHotspotsRef.current;
        for (let i = 0; i < furnPinRefs.current.length; i++) {
          const btn = furnPinRefs.current[i];
          if (!btn) continue;
          const hs = hotspots[i];
          if (!isInside || !hs) {
            btn.style.opacity = "0";
            btn.style.pointerEvents = "none";
            continue;
          }
          const baseY = floorRuntimes[hs.floorIdx]?.group.position.y ?? 0;
          projVec.set(hs.worldPos[0], baseY + hs.worldPos[1], hs.worldPos[2]);
          projVec.project(camera);
          const behind = projVec.z > 1;
          let sx = (projVec.x * 0.5 + 0.5) * cw;
          let sy = (-projVec.y * 0.5 + 0.5) * ch;
          if (behind) {
            sx = cw * 0.22 + i * 155;
            sy = ch - 96;
          }
          sx = Math.max(132, Math.min(cw - 132, sx));
          sy = Math.max(52, Math.min(ch - 96, sy));
          btn.style.opacity = "1";
          btn.style.pointerEvents = "auto";
          btn.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
        }
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeaveCanvas);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      apiRef.current = null;
      controls.dispose();
      envRT.dispose();
      for (const tex of loadedUnderlayTextures) tex.dispose();
      disposeSceneTree(scene);
      renderer.dispose();
      canvas.remove();
    };
  }, [activeBlueprint, resolvedLevels, area, propertyType, sunInfo, title]);

  useEffect(() => {
    apiRef.current?.setBlueprintUnderlayVisible(showBlueprintUnderlay);
  }, [showBlueprintUnderlay]);

  useEffect(() => {
    if (cameraPreset === "inside") {
      apiRef.current?.enterRoom(selectedId);
    } else {
      apiRef.current?.highlightRoomOnly(selectedId);
    }
  }, [selectedId, cameraPreset]);

  useEffect(() => {
    apiRef.current?.setAutoRotate(autoRotate && cameraPreset !== "inside");
  }, [autoRotate, cameraPreset]);

  const handleFloorMode = (mode: DollhouseFloorMode) => {
    setFloorDisplayMode(mode);
    setActiveHotspotId(null);
    if (cameraPreset === "inside") {
      setCameraPreset("isometric");
    }
    apiRef.current?.setFloorDisplayMode(mode);
    if (typeof mode === "number") {
      const firstRoomOfFloor = resolvedLevels[mode]?.rooms[0];
      if (firstRoomOfFloor) {
        onSelectRoom(firstRoomOfFloor.id);
      }
    }
  };

  const handlePreset = (preset: DollhouseCameraPreset) => {
    setCameraPreset(preset);
    if (preset !== "inside") {
      setActiveHotspotId(null);
    }
    apiRef.current?.setCameraPreset(preset, selectedId);
  };

  const handleEnterRoom = (roomId: string) => {
    onSelectRoom(roomId);
    setActiveHotspotId(null);
    setCameraPreset("inside");
    apiRef.current?.enterRoom(roomId);
  };

  const selectedRoomDisplayName = selectedRoom ? cleanRoomDisplayName(selectedRoom) : "Phòng khách";

  return (
    <div className="space-y-3">
      {/* Multi-Story 3D Floor Controls Bar (shown automatically for 2, 3, 4+ story blueprints!) */}
      {isMultiFloor && (
        <div
          role="group"
          aria-label="Điều khiển mô hình nhà nhiều tầng 3D"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4B06A]/45 bg-[#FAF5E9] px-3.5 py-2 dark:bg-surface-2/80"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4114] dark:text-[#F5D996]">
            <Layers className="size-3.5 text-[#8A6320]" aria-hidden />
            <span>Mô hình {resolvedLevels.length} tầng xếp chồng 3D</span>
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              aria-pressed={effectiveFloorMode === "all"}
              onClick={() => handleFloorMode("all")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                effectiveFloorMode === "all"
                  ? "border-foreground bg-foreground text-background shadow-xs"
                  : "border-border bg-surface text-foreground hover:border-brand/60",
              )}
            >
              Tất cả {resolvedLevels.length} tầng
            </button>
            <button
              type="button"
              aria-pressed={effectiveFloorMode === "exploded"}
              onClick={() => handleFloorMode("exploded")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                effectiveFloorMode === "exploded"
                  ? "border-[#8A6320] bg-[#D4B06A] text-[#141619] shadow-xs"
                  : "border-[#D4B06A]/60 bg-white text-[#5C4114] hover:bg-[#F6EFE0] dark:bg-surface dark:text-foreground",
              )}
            >
              Tách tầng 3D
            </button>
            {resolvedLevels.map((lvl, idx) => (
              <button
                key={`dh-floor-${lvl.level}`}
                type="button"
                aria-pressed={effectiveFloorMode === idx}
                onClick={() => handleFloorMode(idx)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition",
                  effectiveFloorMode === idx
                    ? "border-brand bg-brand text-white shadow-xs"
                    : "border-border bg-surface text-foreground hover:border-brand/50",
                )}
              >
                Tầng {lvl.level}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Clean Top Control & Context Bar ABOVE Canvas (zero HUD collision at any width!) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface-2/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {floorContextBadge && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFE0] px-3 py-1 text-xs font-bold text-[#1E1910]">
              <Sparkles className="size-3.5 text-[#8A6728]" aria-hidden />
              <span>{floorContextBadge}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-foreground">
            <Sun className="size-3.5 text-brand" aria-hidden />
            <span>
              {cameraPreset === "inside"
                ? `Trong phòng: ${selectedRoomDisplayName} · Mắt nhìn thật`
                : `Nắng hướng ${sunInfo.label} · ${activeBlueprint.widthM}m × ${activeBlueprint.depthM}m${isMultiFloor ? ` · ${resolvedLevels.length} tầng` : ""}`}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={cameraPreset === "isometric"}
            onClick={() => handlePreset("isometric")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition",
              cameraPreset === "isometric"
                ? "border-foreground bg-foreground text-background shadow-sm"
                : "border-border bg-surface text-foreground hover:border-brand/50",
            )}
          >
            <Box className="size-3.5" aria-hidden />
            <span>Toàn cảnh cắt lớp</span>
          </button>

          <button
            type="button"
            aria-pressed={cameraPreset === "topdown"}
            onClick={() => handlePreset("topdown")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition",
              cameraPreset === "topdown"
                ? "border-foreground bg-foreground text-background shadow-sm"
                : "border-border bg-surface text-foreground hover:border-brand/50",
            )}
          >
            <Layers className="size-3.5" aria-hidden />
            <span>Từ trên xuống</span>
          </button>

          <button
            type="button"
            aria-pressed={cameraPreset === "inside"}
            onClick={() => handlePreset("inside")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition",
              cameraPreset === "inside"
                ? "border-[#D4B06A] bg-[#D4B06A] text-[#141619] shadow-sm"
                : "border-[#D4B06A]/70 bg-[#F6EFE0] text-[#1E1910] hover:bg-[#EFE2C6]",
            )}
          >
            <Eye className="size-3.5" aria-hidden />
            <span>
              {cameraPreset === "inside"
                ? "Đang ở trong phòng (Xoay 360° nội thất)"
                : "Đi vào trong phòng (Xoay 360° nội thất)"}
            </span>
          </button>

          {cameraPreset !== "inside" && (
            <button
              type="button"
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((v) => !v)}
              aria-label={autoRotate ? "Dừng xoay mô hình 3D" : "Xoay tự động mô hình 3D"}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
            >
              {autoRotate ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
              <span className="hidden sm:inline">{autoRotate ? "Dừng xoay" : "Xoay tự động"}</span>
            </button>
          )}

          {hasAnyUnderlay && (
            <button
              type="button"
              aria-pressed={showBlueprintUnderlay}
              onClick={() => setShowBlueprintUnderlay((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition",
                showBlueprintUnderlay
                  ? "border-brand bg-brand-soft text-brand-strong shadow-xs"
                  : "border-border bg-surface text-foreground hover:border-brand/50",
              )}
            >
              <FileImage className="size-3.5" aria-hidden />
              <span>Lớp bản vẽ gốc dưới sàn</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePreset("isometric")}
            aria-label="Đặt lại góc nhìn toàn cảnh"
            className="grid size-8 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:border-brand/50"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {/* 3D ArchViz Canvas Viewport */}
      <div className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-border bg-[#0C1017] sm:h-[490px]">
        {webglUnavailable ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <Box className="size-10 text-[#E6C783]" aria-hidden />
            <p className="text-base font-bold">Thiết bị chưa hỗ trợ tăng tốc WebGL 3D</p>
            <p className="max-w-md text-xs text-white/85">
              Bạn vẫn có thể tương tác đầy đủ diện tích và kích thước từng phòng trên bản vẽ Mặt bằng 2D.
            </p>
            {onSwitchTo2D && (
              <button
                type="button"
                onClick={onSwitchTo2D}
                className="mt-1 rounded-full bg-[#D4B06A] px-4 py-2 text-xs font-bold text-[#141619] hover:bg-[#E4C584]"
              >
                Quay lại Mặt bằng 2D
              </button>
            )}
          </div>
        ) : (
          <>
            <div ref={containerRef} className="h-full w-full" />

            {/* Projected Clickable 3D Room Pins */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {visibleIndexedRooms.map(({ room: r, floorIdx }, idx) => {
                const active = r.id === selectedId;
                const cleanName = cleanRoomDisplayName(r);
                return (
                  <button
                    key={r.id}
                    ref={(el) => {
                      roomPinRefs.current[idx] = el;
                    }}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleEnterRoom(r.id)}
                    onMouseEnter={() => {
                      hovered3DRoomIdRef.current = r.id;
                    }}
                    onMouseLeave={() => {
                      if (hovered3DRoomIdRef.current === r.id) {
                        hovered3DRoomIdRef.current = null;
                      }
                    }}
                    style={{ left: 0, top: 0, opacity: 0 }}
                    className={cn(
                      "absolute z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shadow-lg backdrop-blur-md transition-colors",
                      active
                        ? "border-[#F5D996] bg-[#D4B06A] text-[#141619]"
                        : "border-white/25 bg-[#0E1218]/90 text-white hover:border-[#E6C783]",
                    )}
                  >
                    <MapPin className="size-3 shrink-0" aria-hidden />
                    {isMultiFloor && effectiveFloorMode === "exploded" && (
                      <span className="rounded bg-white/15 px-1 text-[9px] font-bold">T{floorIdx + 1}</span>
                    )}
                    <span>{cleanName}</span>
                  </button>
                );
              })}

              {/* Projected Interactive 3D Furniture & Material Hotspots (Active in Inside-Room Mode!) */}
              {roomHotspots.map((hs, idx) => {
                const isSelected = activeHotspotId === hs.id;
                return (
                  <button
                    key={hs.id}
                    ref={(el) => {
                      furnPinRefs.current[idx] = el;
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      const next = isSelected ? null : hs.id;
                      setActiveHotspotId(next);
                      if (next) {
                        apiRef.current?.focusHotspot(hs.worldPos, hs.floorIdx);
                      }
                    }}
                    style={{ left: 0, top: 0, opacity: 0 }}
                    className={cn(
                      "group absolute z-20 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap shadow-xl backdrop-blur-md transition-all",
                      isSelected
                        ? "border-white bg-[#D4B06A] text-[#141619] ring-2 ring-[#F5D996]/60"
                        : "border-[#E6C783]/75 bg-[#0B0F17]/90 text-white hover:bg-[#1A2230]",
                    )}
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        isSelected ? "bg-[#141619]" : "animate-pulse bg-[#F5D996]",
                      )}
                      aria-hidden
                    />
                    <span>{hs.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Overlay Row */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-end justify-between gap-2">
              {cameraPreset === "inside" && activeHotspot ? (
                <div
                  role="region"
                  aria-label="Thông số vật liệu và nội thất"
                  className="pointer-events-auto w-full max-w-sm rounded-2xl border border-[#D4B06A]/75 bg-[#0B0F17]/95 p-3.5 text-white shadow-2xl backdrop-blur-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#D4B06A]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5D996]">
                        {activeHotspot.category}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-white">{activeHotspot.label}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveHotspotId(null)}
                      aria-label="Đóng thông số nội thất"
                      className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>
                  <dl className="mt-2 space-y-1.5 border-t border-white/12 pt-2 text-xs">
                    <div>
                      <dt className="font-semibold text-[#E6C783]">Vật liệu hoàn thiện</dt>
                      <dd className="text-white/90">{activeHotspot.material}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <dt className="font-semibold text-[#E6C783]">Tiêu chuẩn thương hiệu</dt>
                        <dd className="text-white/90">{activeHotspot.brand}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-[#E6C783]">Quy cách</dt>
                        <dd className="tabular-nums text-white/90">{activeHotspot.dimensions}</dd>
                      </div>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-2xl border border-white/15 bg-[#0E1218]/92 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md sm:rounded-full">
                  <Compass className="size-3.5 shrink-0 text-[#E6C783]" aria-hidden />
                  <span>
                    {cameraPreset === "inside"
                      ? "Kéo xoay 360° nhìn xuyên qua cửa mở các phòng · Bấm nhãn vàng để xem vật liệu"
                      : isMultiFloor
                        ? "Bấm \"Tách tầng 3D\" để xem đồng thời nội thất mọi tầng, hoặc bấm bất kỳ phòng nào để đi vào 360°"
                        : "Bấm trực tiếp vào bất kỳ phòng hoặc thiết bị nào trên 3D để bước vào trong phòng"}
                  </span>
                </div>
              )}

              {selectedMedia && (has3dTour || selectedMedia.image) && (
                <button
                  type="button"
                  onClick={() =>
                    triggerRoomMediaOpen(
                      has3dTour ? "tour360" : "photos",
                      selectedMedia.tourSceneIndex,
                      selectedMedia.photoIndex,
                    )
                  }
                  className="pointer-events-auto ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#F5D996]/80 bg-[#D4B06A] px-3.5 py-1.5 text-xs font-bold text-[#141619] shadow-lg transition hover:bg-[#E8C985]"
                >
                  <span>Xem ảnh thực tế / Panorama 360° phòng này</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Interactive Room Selector Pills — Clicking ANY Room Flies Camera Inside That Room! */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chọn phòng để đi vào khám phá nội thất 3D">
        {visibleIndexedRooms.map(({ room: r, floorIdx }) => {
          const active = r.id === selectedId;
          const cleanName = cleanRoomDisplayName(r);
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleEnterRoom(r.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                active
                  ? "border-foreground bg-foreground text-background shadow-sm"
                  : "border-border bg-surface-2/70 text-foreground hover:border-brand/50 hover:bg-surface",
              )}
            >
              {isMultiFloor && typeof effectiveFloorMode !== "number" && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-bold",
                    active ? "bg-background/20 text-background" : "bg-brand-soft text-brand-strong",
                  )}
                >
                  T{floorIdx + 1}
                </span>
              )}
              <span>{cleanName}</span>
              <span className={cn("tabular-nums", active ? "opacity-85" : "text-muted")}>
                {formatArea(r.areaM2)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Linked Room Photo Preview Card synced to the active 3D Room */}
      {selectedRoom && selectedMedia?.image && (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => triggerRoomMediaOpen("photos", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)}
            className="group relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-border sm:h-24 sm:w-40"
          >
            <Image
              src={selectedMedia.image}
              alt={`${selectedRoomDisplayName} – ${title || "Ảnh thực tế"}`}
              fill
              sizes="180px"
              className="object-cover transition duration-300 group-hover:scale-105"
            />
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#0E1218]/88 px-2 py-0.5 text-[10px] font-semibold text-white">
              {selectedRoomDisplayName}
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#F6EFE0] px-2.5 py-0.5 text-[11px] font-bold text-[#1E1910]">
                Đồng bộ ảnh thực tế · {selectedRoomDisplayName}
              </span>
              <span className="text-xs font-semibold text-muted">{formatArea(selectedRoom.areaM2)}</span>
            </div>
            <p className="text-xs leading-relaxed text-muted">{selectedMedia.caption}</p>
            {selectedMedia.connectedLabels.length > 0 && (
              <p className="text-[11px] font-medium text-foreground/85">
                Liên thông trực tiếp: {selectedMedia.connectedLabels.join(" · ")}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {has3dTour && (
              <button
                type="button"
                onClick={() => triggerRoomMediaOpen("tour360", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)}
                className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
              >
                <span>Mở không gian 360° phòng này</span>
                <ArrowUpRight className="size-3.5" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerRoomMediaOpen("photos", selectedMedia.tourSceneIndex, selectedMedia.photoIndex)}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
            >
              <span>Xem ảnh lớn</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
