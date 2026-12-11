import sharp, { type Metadata } from "sharp";
import {
  buildWallSpansFromCustomWalls,
  computePolygonAreaM2,
  computeSvgTransform,
  deriveShortRoomLabel,
  getZoneDefaults,
  rebuildFixturesForCustomRooms,
  rebuildFixturesForLevel,
  resolveBlueprintArchetype,
  type ArchitecturalBlueprint,
  type BlueprintCropBox,
  type BlueprintDoor,
  type BlueprintFloorLevel,
  type BlueprintPoint2D,
  type BlueprintRoom,
  type BlueprintWallSegment,
  type BlueprintWallSensitivity,
  type BlueprintWindow,
  type BlueprintZone,
} from "./floor-plan";
import type { PropertyType } from "./types";

const MAX_ANALYSIS_LONG_SIDE = 720;
const MIN_NATIVE_LONG_SIDE = 420;
const UPSCALED_SMALL_LONG_SIDE = 480;
const MIN_IMAGE_DIM = 32;
const MAX_IMAGE_DIM = 10_000;
const MAX_DETECTED_FLOORS = 6;
const GEMINI_VISION_TIMEOUT_MS = 8_000;

const VALID_ZONES = new Set<BlueprintZone>([
  "entry",
  "living",
  "kitchen",
  "bedroom",
  "wet",
  "outdoor",
  "circulation",
  "workspace",
]);

export class BlueprintAnalysisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlueprintAnalysisError";
  }
}

export interface BlueprintAnalysisOptions {
  areaM2?: number;
  propertyType?: PropertyType;
  bedroomsHint?: number;
  bathroomsHint?: number;
  wallHeightM?: number;
  sourceImageUrl?: string;
  skipGeminiVision?: boolean;
  sensitivity?: BlueprintWallSensitivity;
  floorCountHint?: number;
}

export interface BlueprintInferredMeta {
  area: number;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  lotWidthM: number;
  lotDepthM: number;
  detectedRooms: number;
  wallSegments: number;
  confidence: number;
  method: "cv-sharp" | "cv-sharp+gemini";
  sensitivity: BlueprintWallSensitivity;
}

export interface BlueprintAnalysisResult {
  blueprint: ArchitecturalBlueprint;
  inferredMeta: BlueprintInferredMeta;
}

export interface MultiFloorImageInput {
  buffer: Buffer;
  sourceImageUrl?: string;
  label?: string;
}

interface DecodedImageGrid {
  w: number;
  h: number;
  lum: Uint8Array;
  sat: Uint8Array;
  invertDarkBlueprint: boolean;
}

interface DetectedStructuralColumn {
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  bw: number;
  bh: number;
}

interface StructuralExtraction {
  mask: Uint8Array;
  sheetMask: Uint8Array;
  boldMask: Uint8Array;
  outerEnvelopeMask: Uint8Array | null;
  thinPartitionMask: Uint8Array | null;
  columns: DetectedStructuralColumn[];
  resolvedSensitivity: BlueprintWallSensitivity;
  contrast: number;
  separability: number;
  boldRatio: number;
  tintedRatio: number;
  grayWallRatio: number;
}

interface FloorRegionBox {
  bx0: number;
  by0: number;
  bx1: number;
  by1: number;
  cropBox: BlueprintCropBox;
  hasStrongStructure: boolean;
}

interface RawWallBand {
  axis: "h" | "v";
  pos: number;
  thicknessPx: number;
  start: number;
  end: number;
  isTintedOuter?: boolean;
  isBoldSolid?: boolean;
  isAutoCadGray?: boolean;
  isThinInterior?: boolean;
  anchoredStart?: boolean;
  anchoredEnd?: boolean;
}

interface CandidateDoorGap {
  orientation: "h" | "v";
  posPx: number;
  startPx: number;
  endPx: number;
  isGaragePortal?: boolean;
}

interface DetectedStairBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  orientation: "h" | "v";
  treadCount: number;
  meanSpacingPx: number;
}

interface DetectedRegion {
  labelId: number;
  pixelCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centroidX: number;
  centroidY: number;
  isOutdoorNotch?: boolean;
  outdoorKind?: "terrace" | "porch" | "yard";
  isStaircase?: boolean;
  stairOrientation?: "h" | "v";
  hasGaragePortal?: boolean;
  interiorInkDensity?: number;
  polygonPx?: BlueprintPoint2D[];
  polyAreaPx?: number;
}

interface SharedEdge {
  orientation: "h" | "v";
  fixedM: number;
  startM: number;
  endM: number;
  lengthM: number;
}

interface PreparedFloorGeometry {
  region: FloorRegionBox;
  cropW: number;
  cropH: number;
  cropMask: Uint8Array;
  cropBoldMask: Uint8Array;
  cropLum: Uint8Array;
  cropOuterMask: Uint8Array | null;
  cropColumns: DetectedStructuralColumn[];
  isAutoCadGray: boolean;
  wallBands: RawWallBand[];
  candidateDoors: CandidateDoorGap[];
  stairBoxes: DetectedStairBox[];
  segResult: {
    labelGrid: Int16Array;
    expandedGrid: Int16Array;
    regions: DetectedRegion[];
    footprintMask: number[][];
    concaveTerrace: DetectedRegion | null;
  };
  usedDirectFallback: boolean;
  medianExteriorWallThickPx: number;
  indoorPolyFillRatio: number;
}

interface SingleFloorExtractionOutput {
  levelData: BlueprintFloorLevel;
  entranceRoomId: string;
  confidence: number;
  usedDirectFallback: boolean;
  metersPerPx: number;
  rawWallCount: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Thuật toán ngưỡng Otsu tự động phân tách nét tường tối màu với nền bản vẽ sáng.
 */
function computeOtsuThreshold(gray: Uint8Array): {
  threshold: number;
  separability: number;
  contrast: number;
} {
  const hist = new Uint32Array(256);
  let minVal = 255;
  let maxVal = 0;
  const total = gray.length;

  for (let i = 0; i < total; i++) {
    const v = gray[i] ?? 255;
    hist[v] += 1;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const contrast = maxVal - minVal;
  if (contrast < 16 || total === 0) {
    return { threshold: 128, separability: 0, contrast };
  }

  let sumAll = 0;
  for (let t = 0; t < 256; t++) {
    sumAll += t * hist[t];
  }
  const meanAll = sumAll / total;

  let totalVar = 0;
  for (let t = 0; t < 256; t++) {
    if (hist[t] > 0) {
      const d = t - meanAll;
      totalVar += (hist[t] / total) * d * d;
    }
  }

  let wB = 0;
  let sumB = 0;
  let bestVar = -1;
  let bestT = Math.round((minVal + maxVal) / 2);

  for (let t = minVal; t < maxVal; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const diff = mB - mF;
    const betweenVar = (wB / total) * (wF / total) * diff * diff;
    if (betweenVar > bestVar) {
      bestVar = betweenVar;
      bestT = t;
    }
  }

  const separability = totalVar > 1e-6 ? clamp(bestVar / totalVar, 0, 1) : 0;
  const clampedT = clamp(bestT, Math.max(48, minVal + 14), Math.min(220, maxVal - 14));
  return { threshold: clampedT, separability, contrast };
}

function removeIsolatedSpeckles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (!mask[idx]) continue;
      let neighbors = 0;
      if (mask[idx - 1]) neighbors += 1;
      if (mask[idx + 1]) neighbors += 1;
      if (mask[idx - w]) neighbors += 1;
      if (mask[idx + w]) neighbors += 1;
      if (mask[idx - w - 1]) neighbors += 1;
      if (mask[idx - w + 1]) neighbors += 1;
      if (mask[idx + w - 1]) neighbors += 1;
      if (mask[idx + w + 1]) neighbors += 1;
      if (neighbors <= 1) {
        out[idx] = 0;
      }
    }
  }
  return out;
}

function dilateMask(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let lastOne = -radius - 1;
    for (let x = 0; x < w; x++) {
      if (mask[row + x]) lastOne = x;
      if (x - lastOne <= radius) tmp[row + x] = 1;
    }
    lastOne = w + radius + 1;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[row + x]) lastOne = x;
      if (lastOne - x <= radius) tmp[row + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let lastOne = -radius - 1;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) lastOne = y;
      if (y - lastOne <= radius) out[y * w + x] = 1;
    }
    lastOne = h + radius + 1;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) lastOne = y;
      if (lastOne - y <= radius) out[y * w + x] = 1;
    }
  }
  return out;
}

function erodeMask(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let lastZero = -radius - 1;
    for (let x = 0; x < w; x++) {
      if (!mask[row + x]) lastZero = x;
      if (x - lastZero > radius) tmp[row + x] = 1;
    }
    lastZero = w + radius + 1;
    for (let x = w - 1; x >= 0; x--) {
      if (!mask[row + x]) lastZero = x;
      if (lastZero - x <= radius) tmp[row + x] = 0;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let lastZero = -radius - 1;
    for (let y = 0; y < h; y++) {
      if (!tmp[y * w + x]) lastZero = y;
      if (y - lastZero > radius) out[y * w + x] = 1;
    }
    lastZero = h + radius + 1;
    for (let y = h - 1; y >= 0; y--) {
      if (!tmp[y * w + x]) lastZero = y;
      if (lastZero - y <= radius) out[y * w + x] = 0;
    }
  }
  return out;
}

function morphClose(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  return erodeMask(dilateMask(mask, w, h, radius), w, h, radius);
}

/**
 * Mở hình thái học có hướng 1D theo phương NGANG.
 */
function directionalOpenH(
  mask: Uint8Array,
  w: number,
  h: number,
  minLen: number,
  minThick: number,
  maxLongitudinalGap = 1,
): Uint8Array {
  const vOk = minThick <= 1 ? mask : new Uint8Array(w * h);
  if (minThick > 1) {
    for (let x = 0; x < w; x++) {
      let y = 0;
      while (y < h) {
        if (!mask[y * w + x]) {
          y += 1;
          continue;
        }
        const start = y;
        while (y < h && mask[y * w + x]) y += 1;
        if (y - start >= minThick) {
          for (let yy = start; yy < y; yy++) vOk[yy * w + x] = 1;
        }
      }
    }
  }

  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let x = 0;
    while (x < w) {
      if (!vOk[row + x]) {
        x += 1;
        continue;
      }
      const start = x;
      let gap = 0;
      let lastOne = x;
      while (x < w) {
        if (vOk[row + x]) {
          gap = 0;
          lastOne = x;
          x += 1;
        } else if (gap < maxLongitudinalGap) {
          gap += 1;
          x += 1;
        } else {
          break;
        }
      }
      const len = lastOne - start + 1;
      const isPageBorder = (y <= 1 || y >= h - 2) && len >= w * 0.96;
      if (len >= minLen && !isPageBorder) {
        for (let xx = start; xx <= lastOne; xx++) {
          if (vOk[row + xx]) out[row + xx] = 1;
        }
      }
    }
  }
  return out;
}

/**
 * Mở hình thái học có hướng 1D theo phương DỌC.
 */
function directionalOpenV(
  mask: Uint8Array,
  w: number,
  h: number,
  minThick: number,
  minLen: number,
  maxLongitudinalGap = 1,
): Uint8Array {
  const hOk = minThick <= 1 ? mask : new Uint8Array(w * h);
  if (minThick > 1) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let x = 0;
      while (x < w) {
        if (!mask[row + x]) {
          x += 1;
          continue;
        }
        const start = x;
        while (x < w && mask[row + x]) x += 1;
        if (x - start >= minThick) {
          for (let xx = start; xx < x; xx++) hOk[row + xx] = 1;
        }
      }
    }
  }

  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!hOk[y * w + x]) {
        y += 1;
        continue;
      }
      const start = y;
      let gap = 0;
      let lastOne = y;
      while (y < h) {
        if (hOk[y * w + x]) {
          gap = 0;
          lastOne = y;
          y += 1;
        } else if (gap < maxLongitudinalGap) {
          gap += 1;
          y += 1;
        } else {
          break;
        }
      }
      const len = lastOne - start + 1;
      const isPageBorder = (x <= 1 || x >= w - 2) && len >= h * 0.96;
      if (len >= minLen && !isPageBorder) {
        for (let yy = start; yy <= lastOne; yy++) {
          if (hOk[yy * w + x]) out[yy * w + x] = 1;
        }
      }
    }
  }
  return out;
}

function countMaskPixels(mask: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < mask.length; i++) c += mask[i];
  return c;
}

function unionMasks(...masks: Uint8Array[]): Uint8Array {
  const len = masks[0]?.length ?? 0;
  const out = new Uint8Array(len);
  for (const m of masks) {
    for (let i = 0; i < len; i++) {
      if (m[i]) out[i] = 1;
    }
  }
  return out;
}

/**
 * Giải mã ảnh bản vẽ ở độ phân giải cao (longSide = 720px, giữ nguyên điểm ảnh gốc cho ảnh 420–720px
 * để không làm mờ các vách ngăn nội thất mảnh 2–3px!).
 */
async function decodeBlueprintGrid(buffer: Buffer): Promise<DecodedImageGrid> {
  let meta: Metadata;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw new BlueprintAnalysisError(
      "Không thể giải mã tệp ảnh bản vẽ. Vui lòng chọn ảnh PNG, JPG hoặc WebP hợp lệ.",
    );
  }

  const origW = meta.width ?? 0;
  const origH = meta.height ?? 0;
  if (origW < MIN_IMAGE_DIM || origH < MIN_IMAGE_DIM) {
    throw new BlueprintAnalysisError(
      "Ảnh bản vẽ quá nhỏ (tối thiểu 32×32 pixel) để tách nét tường.",
    );
  }
  if (origW > MAX_IMAGE_DIM || origH > MAX_IMAGE_DIM) {
    throw new BlueprintAnalysisError(
      "Kích thước ảnh bản vẽ vượt quá giới hạn cho phép (tối đa 10.000 px).",
    );
  }

  const longSide = Math.max(origW, origH);
  let pipeline = sharp(buffer).rotate().flatten({ background: "#ffffff" });
  if (longSide > MAX_ANALYSIS_LONG_SIDE) {
    pipeline = pipeline.resize({
      width: MAX_ANALYSIS_LONG_SIDE,
      height: MAX_ANALYSIS_LONG_SIDE,
      fit: "inside",
    });
  } else if (longSide < MIN_NATIVE_LONG_SIDE) {
    pipeline = pipeline.resize({
      width: UPSCALED_SMALL_LONG_SIDE,
      height: UPSCALED_SMALL_LONG_SIDE,
      fit: "inside",
    });
  }

  const { data: rawRgb, info } = await pipeline
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const channels = info.channels;
  const total = w * h;
  const lum = new Uint8Array(total);
  const sat = new Uint8Array(total);

  let borderSum = 0;
  let borderCount = 0;
  let totalSum = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const off = i * channels;
      const r = rawRgb[off] ?? 255;
      const g = channels >= 3 ? (rawRgb[off + 1] ?? r) : r;
      const b = channels >= 3 ? (rawRgb[off + 2] ?? r) : r;
      const yVal = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      lum[i] = yVal;
      sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
      totalSum += yVal;
      if (x < 4 || x >= w - 4 || y < 4 || y >= h - 4) {
        borderSum += yVal;
        borderCount += 1;
      }
    }
  }

  const invertDarkBlueprint =
    borderCount > 0 && borderSum / borderCount < 85 && totalSum / Math.max(1, total) < 105;

  if (invertDarkBlueprint) {
    for (let i = 0; i < total; i++) {
      lum[i] = 255 - lum[i];
      sat[i] = 0;
    }
  }

  return { w, h, lum, sat, invertDarkBlueprint };
}

/**
 * Nhận diện hệ cột bê tông cốt thép vuông/chữ nhật đặc đen (`lum < 92`, không màu) nằm trên lưới trục H/V
 * đặc trưng của bản vẽ AutoCAD kiến trúc Việt Nam (tách sạch cột khỏi nét viền tường 1–2px và không nhận nhầm tường đặc dài!).
 */
function detectStructuralColumns(
  lum: Uint8Array,
  sat: Uint8Array,
  w: number,
  h: number,
): DetectedStructuralColumn[] {
  const total = w * h;
  const dark = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (lum[i] < 92 && sat[i] <= 18) dark[i] = 1;
  }

  // Giữ phần lõi đen có bề rộng 4..22px đồng thời theo CẢ 2 phương H & V (cắt đứt nét viền 1–2px & loại tường đen dài > 22px)
  const hThick = new Uint8Array(total);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let x = 0;
    while (x < w) {
      if (!dark[row + x]) {
        x += 1;
        continue;
      }
      const s = x;
      while (x < w && dark[row + x]) x += 1;
      const len = x - s;
      if (len >= 4 && len <= 22) {
        for (let xx = s; xx < x; xx++) hThick[row + xx] = 1;
      }
    }
  }

  const core = new Uint8Array(total);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!dark[y * w + x]) {
        y += 1;
        continue;
      }
      const s = y;
      while (y < h && dark[y * w + x]) y += 1;
      const len = y - s;
      if (len >= 4 && len <= 22) {
        for (let yy = s; yy < y; yy++) {
          if (hThick[yy * w + x]) core[yy * w + x] = 1;
        }
      }
    }
  }

  const vis = new Uint8Array(total);
  const q = new Int32Array(total);
  const raw: DetectedStructuralColumn[] = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!core[idx] || vis[idx]) continue;
      let qh = 0;
      let qt = 0;
      vis[idx] = 1;
      q[qt++] = idx;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let cnt = 0;
      while (qh < qt) {
        const cur = q[qh++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        cnt += 1;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx > 0 && core[cur - 1] && !vis[cur - 1]) {
          vis[cur - 1] = 1;
          q[qt++] = cur - 1;
        }
        if (cx + 1 < w && core[cur + 1] && !vis[cur + 1]) {
          vis[cur + 1] = 1;
          q[qt++] = cur + 1;
        }
        if (cy > 0 && core[cur - w] && !vis[cur - w]) {
          vis[cur - w] = 1;
          q[qt++] = cur - w;
        }
        if (cy + 1 < h && core[cur + w] && !vis[cur + w]) {
          vis[cur + w] = 1;
          q[qt++] = cur + w;
        }
      }
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const fill = cnt / Math.max(1, bw * bh);
      const asp = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
      if (bw >= 4 && bw <= 20 && bh >= 4 && bh <= 20 && asp <= 2.4 && fill >= 0.55 && cnt >= 16) {
        raw.push({
          cx: Math.round((minX + maxX) / 2),
          cy: Math.round((minY + maxY) / 2),
          minX,
          maxX,
          minY,
          maxY,
          bw,
          bh,
        });
      }
    }
  }

  if (raw.length < 4) return [];

  // Chỉ giữ các cột nằm thẳng hàng trên lưới trục kết cấu H/V (loại bỏ biểu tượng nhỏ rời rạc / chữ đậm)
  return raw.filter((c) => {
    let sameXStrict = 0;
    let sameXLoose = 0;
    let sameYStrict = 0;
    let sameYLoose = 0;
    for (const o of raw) {
      if (o === c) continue;
      const dx = Math.abs(o.cx - c.cx);
      const dy = Math.abs(o.cy - c.cy);
      if (dx <= 10) sameXStrict += 1;
      if (dx <= 20) sameXLoose += 1;
      if (dy <= 10) sameYStrict += 1;
      if (dy <= 16) sameYLoose += 1;
    }
    return (
      (sameXStrict >= 1 && sameYStrict >= 1) ||
      (sameYStrict >= 2 && sameXLoose >= 1) ||
      (sameXStrict >= 2 && sameYLoose >= 1)
    );
  });
}

/**
 * Tách dải tường hatch xám 2 nét (AutoCAD Việt Nam) dày >= 4px với lõi xám trung tính (`lum <= 202`, `sat <= 18`)
 * bằng phép mở hình thái học có hướng H/V (`directionalOpenH/V`) — giữ 100% tường liền mạch kể cả khi
 * bếp/tủ áo/sofa/bồn cầu chạm sát mặt tường, đồng thời loại sạch hoàn toàn nét nội thất mảnh 1–2px & bậc cầu thang!
 */
function extractAutoCadGrayWallMask(
  lum: Uint8Array,
  sat: Uint8Array,
  boldMask: Uint8Array,
  w: number,
  h: number,
  columns: DetectedStructuralColumn[],
): { grayWithColsMask: Uint8Array; grayWallRatio: number } {
  const total = w * h;
  const colMask = new Uint8Array(total);
  for (const c of columns) {
    for (let y = c.minY; y <= c.maxY; y++) {
      const row = y * w;
      for (let x = c.minX; x <= c.maxX; x++) {
        colMask[row + x] = 1;
      }
    }
  }
  const colNear = columns.length > 0 ? dilateMask(colMask, w, h, 4) : colMask;

  // Điểm ảnh tường hatch xám trung tính (bao gồm cả viền tối lẫn lõi xám hatch; loại bỏ nền trắng & nét màu)
  const grayCand = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (lum[i] <= 202 && sat[i] <= 18) grayCand[i] = 1;
  }

  // Mở hình thái học có hướng H/V (dày >= 4px, dài >= 14px): giữ nguyên mọi bức tường xám kể cả khi đồ nội thất chạm cạnh,
  // và loại bỏ triệt để nét 1–2px của sofa, bàn ăn, tủ bếp, cửa đi, vòng trục & bậc cầu thang!
  const hMask = directionalOpenH(grayCand, w, h, 14, 4, 1);
  const vMask = directionalOpenV(grayCand, w, h, 4, 14, 1);
  // Bổ sung đoạn tường giật cấp ngắn (>= 9px × >= 4px) neo trực tiếp vào cột kết cấu (ví dụ đoạn nối cột 4* <-> 4)
  const hShortCol = directionalOpenH(grayCand, w, h, 9, 4, 0);
  const vShortCol = directionalOpenV(grayCand, w, h, 4, 9, 0);

  const rawGray = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (hMask[i] || vMask[i] || ((hShortCol[i] || vShortCol[i]) && colNear[i])) {
      rawGray[i] = 1;
    }
  }

  // Loại bỏ các mảng đen/xám quá đặc khối vuông khổng lồ (như logo/ảnh đậm > 20×20px) & cụm chữ đậm rời
  const cleanGray = new Uint8Array(total);
  const vis = new Uint8Array(total);
  const q = new Int32Array(total);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const startIdx = y * w + x;
      if (!rawGray[startIdx] || vis[startIdx]) continue;
      let qh = 0;
      let qt = 0;
      vis[startIdx] = 1;
      q[qt++] = startIdx;
      const pix: number[] = [];
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let touchesCol = false;

      while (qh < qt) {
        const cur = q[qh++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        pix.push(cur);
        if (colNear[cur]) touchesCol = true;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx > 0 && rawGray[cur - 1] && !vis[cur - 1]) {
          vis[cur - 1] = 1;
          q[qt++] = cur - 1;
        }
        if (cx + 1 < w && rawGray[cur + 1] && !vis[cur + 1]) {
          vis[cur + 1] = 1;
          q[qt++] = cur + 1;
        }
        if (cy > 0 && rawGray[cur - w] && !vis[cur - w]) {
          vis[cur - w] = 1;
          q[qt++] = cur - w;
        }
        if (cy + 1 < h && rawGray[cur + w] && !vis[cur + w]) {
          vis[cur + w] = 1;
          q[qt++] = cur + w;
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const longSide = Math.max(bw, bh);
      const isTextBlob =
        !touchesCol &&
        bh <= 14 &&
        bw <= 90 &&
        pix.length / Math.max(1, bw * bh) < 0.58;
      const keep =
        !isTextBlob &&
        ((touchesCol && pix.length >= 24 && longSide >= 8) ||
          (longSide >= 18 && pix.length >= 58));
      if (keep) {
        for (const p of pix) cleanGray[p] = 1;
      }
    }
  }

  // Nếu có lưới cột kết cấu rõ ràng (>= 4 cột), khóa vùng tìm tường trong khung cột mở rộng vừa phải
  // để loại bỏ hoàn toàn tiêu đề bản vẽ ("MẶT BẰNG TẦNG 1"), vòng trục & chú thích bên ngoài!
  if (columns.length >= 4) {
    const cMinX = Math.min(...columns.map((c) => c.minX)) - 14;
    const cMaxX = Math.max(...columns.map((c) => c.maxX)) + 14;
    const cMinY = Math.min(...columns.map((c) => c.minY)) - 14;
    const cMaxY = Math.max(...columns.map((c) => c.maxY)) + 14;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (x < cMinX || x > cMaxX || y < cMinY || y > cMaxY) {
          cleanGray[row + x] = 0;
        }
      }
    }
  }

  // Đo tỷ lệ tường HATCH XÁM thực (loại trừ pixel đã nằm trong `boldMask` đen đặc để không nhận nhầm bản vẽ bold-cad!)
  let nonBoldGrayPx = 0;
  for (let i = 0; i < total; i++) {
    if (cleanGray[i] && !boldMask[i] && lum[i] >= 82) {
      nonBoldGrayPx += 1;
    }
  }
  const grayWallRatio = nonBoldGrayPx / Math.max(1, total);
  const grayWithColsMask = unionMasks(cleanGray, colMask);
  return { grayWithColsMask, grayWallRatio };
}

/**
 * Tách tường kết cấu ba tầng (Three-Tier Architectural Wall Extractor):
 * - Tầng 1 (`bold-cad`): Tường đen đặc kết cấu & trụ tường WC ngắn dày (>= 3px × >= 10px).
 * - Tầng 2 (`light-lines`): Tường bao màu nét đôi (be/hồng/kem) kết hợp vách ngăn nội thất sắc nét.
 * - Tầng 3 (`autocad-gray`): Tường hatch xám 2 nét trung tính (4–14px) + hệ cột bê tông đen trên lưới trục H/V.
 */
function extractStructuralWallMasks(
  grid: DecodedImageGrid,
  sensitivity: BlueprintWallSensitivity = "auto",
): StructuralExtraction {
  const { w, h, lum, sat } = grid;
  const total = w * h;
  const { threshold: otsuT, separability, contrast } = computeOtsuThreshold(lum);

  let dark100 = 0;
  for (let i = 0; i < total; i++) {
    if (lum[i] < 100) dark100 += 1;
  }
  const dark100Pct = dark100 / Math.max(1, total);

  // --- NHÁNH A: BOLD CAD (tường đen đặc) ---
  // Giữ ngưỡng đen chuẩn để tuyệt đối không hút đường viền giường/nội thất vào tường kết cấu!
  const tBold = dark100Pct >= 0.01 ? Math.min(otsuT, 148) : Math.min(otsuT, 178);
  const tPier = dark100Pct >= 0.01 ? Math.min(otsuT, 138) : Math.min(otsuT, 166);
  const rawDark = new Uint8Array(total);
  const rawPierDark = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    rawDark[i] = lum[i] < tBold ? 1 : 0;
    rawPierDark[i] = lum[i] < tPier ? 1 : 0;
  }
  const cleanDark = removeIsolatedSpeckles(rawDark, w, h);
  const cleanPierDark = removeIsolatedSpeckles(rawPierDark, w, h);

  const minLenPrimary = clamp(Math.round(Math.min(w, h) * 0.044), 16, 26);
  const hBold = directionalOpenH(cleanDark, w, h, minLenPrimary, 3, 1);
  const vBold = directionalOpenV(cleanDark, w, h, 3, minLenPrimary, 1);
  const primaryBoldMask = unionMasks(hBold, vBold);
  // Giữ trụ tường / vách WC ngắn nhưng đặc đen (>= 3px × >= 10px, ví dụ đoạn tường trái WC2!)
  const hPier = directionalOpenH(cleanPierDark, w, h, 10, 3, 0);
  const vPier = directionalOpenV(cleanPierDark, w, h, 3, 10, 0);
  let boldMask = unionMasks(primaryBoldMask, hPier, vPier);
  let boldRatio = countMaskPixels(boldMask) / Math.max(1, total);

  if (boldRatio < 0.004 && dark100Pct >= 0.012) {
    const hThin = directionalOpenH(cleanDark, w, h, 22, 2, 1);
    const vThin = directionalOpenV(cleanDark, w, h, 2, 22, 1);
    const thinUnion = unionMasks(hThin, vThin);
    if (countMaskPixels(thinUnion) > countMaskPixels(boldMask)) {
      boldMask = unionMasks(boldMask, thinUnion);
      boldRatio = countMaskPixels(boldMask) / Math.max(1, total);
    }
  }

  // --- NHÁNH B: LIGHT-LINES / TINTED DOUBLE-LINE + THIN PARTITIONS ---
  const tintedSeed = new Uint8Array(total);
  const nonWhiteWallFill = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (lum[i] < 236 && sat[i] >= 11) tintedSeed[i] = 1;
    if ((lum[i] < 230 && sat[i] >= 8) || lum[i] < 204) nonWhiteWallFill[i] = 1;
  }
  const nearTinted = dilateMask(tintedSeed, w, h, 3);
  const tintedCandidate = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (nonWhiteWallFill[i] && nearTinted[i]) tintedCandidate[i] = 1;
  }
  const hTinted = directionalOpenH(tintedCandidate, w, h, 16, 4, 2);
  const vTinted = directionalOpenV(tintedCandidate, w, h, 4, 16, 2);
  const tintedWalls = unionMasks(hTinted, vTinted);
  const tintedRatio = countMaskPixels(tintedWalls) / Math.max(1, total);

  // Vách ngăn nội thất 2 lớp sạch:
  // Lớp B1: Vách xám vừa dày >= 2px (ví dụ CAD Revit / synthetic #9E9E9E)
  const midDarkMask = new Uint8Array(total);
  // Lớp B2: Vách mảnh sắc nét lõi tối (`lum < 172` hoặc `lum < 194` kề trực tiếp pixel `< 164`),
  // giữ nguyên vách Bathroom 89.16 <-> Bedroom 170.18, Chambre 1 <-> Clearance & Bathroom 24 <-> Cellar!
  const crispCoreMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (lum[i] < 186) midDarkMask[i] = 1;
    if (lum[i] < 172) crispCoreMask[i] = 1;
  }
  const crispSupportedMask = new Uint8Array(crispCoreMask);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (!crispCoreMask[idx] && lum[idx] < 194) {
        if (
          lum[idx - 1] < 164 ||
          lum[idx + 1] < 164 ||
          lum[idx - w] < 164 ||
          lum[idx + w] < 164
        ) {
          crispSupportedMask[idx] = 1;
        }
      }
    }
  }

  const minThinRun = clamp(Math.round(Math.min(w, h) * 0.038), 16, 24);
  const hMid = directionalOpenH(midDarkMask, w, h, 18, 2, 1);
  const vMid = directionalOpenV(midDarkMask, w, h, 2, 18, 1);
  const hCrisp = directionalOpenH(crispSupportedMask, w, h, minThinRun, 1, 1);
  const vCrisp = directionalOpenV(crispSupportedMask, w, h, 1, minThinRun, 1);
  // Mở rộng nhẹ 1px ngang cho vCrisp và 1px dọc cho hCrisp để đảm bảo tạo band sạch (>= 2px)
  const crispExpanded = new Uint8Array(total);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      if (hCrisp[idx]) {
        crispExpanded[idx] = 1;
        if (y + 1 < h) crispExpanded[idx + w] = 1;
      }
      if (vCrisp[idx]) {
        crispExpanded[idx] = 1;
        if (x + 1 < w) crispExpanded[idx + 1] = 1;
      }
    }
  }

  let interiorLightWalls = unionMasks(hMid, vMid, crispExpanded);
  let outerEnvelopeMask: Uint8Array | null = null;
  if (tintedRatio >= 0.008) {
    const cleanTinted = keepBuildingTintedWalls(tintedWalls, w, h);
    outerEnvelopeMask = cleanTinted;
    const envelopeInterior = computeApproxEnvelopeInterior(cleanTinted, lum, w, h);
    const gatedInterior = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      if (interiorLightWalls[i] && envelopeInterior[i]) {
        gatedInterior[i] = 1;
      }
    }
    interiorLightWalls = gatedInterior;
  }

  const lightMask = unionMasks(
    outerEnvelopeMask ?? tintedWalls,
    interiorLightWalls,
    boldMask,
  );

  // --- NHÁNH C: AUTOCAD GRAY-HATCHED DOUBLE-LINE WALLS + STRUCTURAL COLUMNS ---
  const detectedColumns = detectStructuralColumns(lum, sat, w, h);
  const { grayWithColsMask, grayWallRatio } = extractAutoCadGrayWallMask(
    lum,
    sat,
    boldMask,
    w,
    h,
    detectedColumns,
  );

  let resolvedSensitivity: BlueprintWallSensitivity;
  let finalMask: Uint8Array;
  let sheetMask: Uint8Array;

  if (sensitivity === "autocad-gray") {
    resolvedSensitivity = "autocad-gray";
    const hasUsableGray = grayWallRatio >= 0.004 || detectedColumns.length >= 4;
    finalMask = hasUsableGray ? grayWithColsMask : lightMask;
    sheetMask = hasUsableGray ? grayWithColsMask : (outerEnvelopeMask ?? lightMask);
  } else if (sensitivity === "bold-cad") {
    resolvedSensitivity = "bold-cad";
    finalMask = boldRatio >= 0.003 ? boldMask : lightMask;
    sheetMask = boldRatio >= 0.003 && countMaskPixels(primaryBoldMask) >= 80 ? primaryBoldMask : finalMask;
  } else if (sensitivity === "light-lines") {
    resolvedSensitivity = "light-lines";
    finalMask = lightMask;
    sheetMask = outerEnvelopeMask ?? lightMask;
  } else {
    const looksLikeAutoCadGray =
      tintedRatio < 0.008 &&
      boldRatio < 0.022 &&
      ((grayWallRatio >= 0.008 && detectedColumns.length >= 4) ||
        (grayWallRatio >= 0.016 && boldRatio < 0.012));

    if (looksLikeAutoCadGray) {
      resolvedSensitivity = "autocad-gray";
      finalMask = grayWithColsMask;
      sheetMask = grayWithColsMask;
    } else if (boldRatio >= 0.012 && tintedRatio < 0.012) {
      resolvedSensitivity = "bold-cad";
      finalMask = boldMask;
      sheetMask = countMaskPixels(primaryBoldMask) >= 80 ? primaryBoldMask : boldMask;
    } else if (boldRatio >= 0.025) {
      resolvedSensitivity = "bold-cad";
      finalMask = boldMask;
      sheetMask = countMaskPixels(primaryBoldMask) >= 80 ? primaryBoldMask : boldMask;
    } else {
      resolvedSensitivity = "light-lines";
      finalMask = lightMask;
      sheetMask = outerEnvelopeMask ?? lightMask;
    }
  }

  return {
    mask: finalMask,
    sheetMask,
    boldMask,
    outerEnvelopeMask: resolvedSensitivity === "light-lines" ? outerEnvelopeMask : null,
    thinPartitionMask: resolvedSensitivity === "light-lines" ? interiorLightWalls : null,
    columns: resolvedSensitivity === "autocad-gray" ? detectedColumns : [],
    resolvedSensitivity,
    contrast,
    separability,
    boldRatio,
    tintedRatio,
    grayWallRatio,
  };
}

function keepBuildingTintedWalls(tintedWalls: Uint8Array, w: number, h: number): Uint8Array {
  const bridgeR = clamp(Math.round(Math.min(w, h) * 0.088), 26, 46);
  const dilated = dilateMask(tintedWalls, w, h, bridgeR);
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);

  let bestPixels: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const startIdx = y * w + x;
      if (!dilated[startIdx] || visited[startIdx]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;
      const pix: number[] = [];
      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (tintedWalls[cur]) pix.push(cur);
        if (cx > 0 && dilated[cur - 1] && !visited[cur - 1]) {
          visited[cur - 1] = 1;
          queue[tail++] = cur - 1;
        }
        if (cx + 1 < w && dilated[cur + 1] && !visited[cur + 1]) {
          visited[cur + 1] = 1;
          queue[tail++] = cur + 1;
        }
        if (cy > 0 && dilated[cur - w] && !visited[cur - w]) {
          visited[cur - w] = 1;
          queue[tail++] = cur - w;
        }
        if (cy + 1 < h && dilated[cur + w] && !visited[cur + w]) {
          visited[cur + w] = 1;
          queue[tail++] = cur + w;
        }
      }
      if (pix.length > bestPixels.length) bestPixels = pix;
    }
  }

  const out = new Uint8Array(w * h);
  for (const p of bestPixels) out[p] = 1;
  return out;
}

function computeApproxEnvelopeInterior(
  outerMask: Uint8Array,
  lum: Uint8Array,
  w: number,
  h: number,
): Uint8Array {
  const bridged = new Uint8Array(outerMask);
  const maxWindowGap = clamp(Math.round(Math.min(w, h) * 0.25), 54, 115);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let lastEnd = -1;
    let x = 0;
    while (x < w) {
      if (!outerMask[row + x]) {
        x += 1;
        continue;
      }
      const s = x;
      while (x < w && outerMask[row + x]) x += 1;
      const e = x - 1;
      if (e - s + 1 >= 5) {
        if (lastEnd >= 0 && s - lastEnd <= maxWindowGap) {
          let hasFrameInk = s - lastEnd <= 62;
          if (!hasFrameInk) {
            let ink = 0;
            for (let xx = lastEnd; xx <= s; xx++) {
              for (let dy = -3; dy <= 3; dy++) {
                const yy = clamp(y + dy, 0, h - 1);
                if (lum[yy * w + xx] < 215) {
                  ink += 1;
                  break;
                }
              }
            }
            hasFrameInk = ink >= (s - lastEnd) * 0.35;
          }
          if (hasFrameInk) {
            for (let xx = lastEnd; xx <= s; xx++) bridged[row + xx] = 1;
          }
        }
        lastEnd = e;
      }
    }
  }

  for (let x = 0; x < w; x++) {
    let lastEnd = -1;
    let y = 0;
    while (y < h) {
      if (!outerMask[y * w + x]) {
        y += 1;
        continue;
      }
      const s = y;
      while (y < h && outerMask[y * w + x]) y += 1;
      const e = y - 1;
      if (e - s + 1 >= 5) {
        if (lastEnd >= 0 && s - lastEnd <= maxWindowGap) {
          let hasFrameInk = s - lastEnd <= 62;
          if (!hasFrameInk) {
            let ink = 0;
            for (let yy = lastEnd; yy <= s; yy++) {
              for (let dx = -3; dx <= 3; dx++) {
                const xx = clamp(x + dx, 0, w - 1);
                if (lum[yy * w + xx] < 215) {
                  ink += 1;
                  break;
                }
              }
            }
            hasFrameInk = ink >= (s - lastEnd) * 0.35;
          }
          if (hasFrameInk) {
            for (let yy = lastEnd; yy <= s; yy++) bridged[yy * w + x] = 1;
          }
        }
        lastEnd = e;
      }
    }
  }

  const closed = morphClose(bridged, w, h, 4);
  const pw = w + 2;
  const ph = h + 2;
  const padded = new Uint8Array(pw * ph);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (closed[y * w + x]) padded[(y + 1) * pw + (x + 1)] = 1;
    }
  }

  const visitedExt = new Uint8Array(pw * ph);
  const queue = new Int32Array(pw * ph);
  let head = 0;
  let tail = 0;
  visitedExt[0] = 1;
  queue[tail++] = 0;

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % pw;
    const cy = (cur - cx) / pw;
    if (cx > 0 && !padded[cur - 1] && !visitedExt[cur - 1]) {
      visitedExt[cur - 1] = 1;
      queue[tail++] = cur - 1;
    }
    if (cx + 1 < pw && !padded[cur + 1] && !visitedExt[cur + 1]) {
      visitedExt[cur + 1] = 1;
      queue[tail++] = cur + 1;
    }
    if (cy > 0 && !padded[cur - pw] && !visitedExt[cur - pw]) {
      visitedExt[cur - pw] = 1;
      queue[tail++] = cur - pw;
    }
    if (cy + 1 < ph && !padded[cur + pw] && !visitedExt[cur + pw]) {
      visitedExt[cur + pw] = 1;
      queue[tail++] = cur + pw;
    }
  }

  const interior = new Uint8Array(w * h);
  let insideCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!visitedExt[(y + 1) * pw + (x + 1)]) {
        interior[y * w + x] = 1;
        insideCount += 1;
      }
    }
  }

  const wallCount = countMaskPixels(outerMask);
  if (insideCount < wallCount * 2.2) {
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (outerMask[y * w + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        interior[y * w + x] = 1;
      }
    }
  }

  return dilateMask(interior, w, h, 3);
}

function stripDetachedSmallNoise(structMask: Uint8Array, w: number, h: number): Uint8Array {
  const dilated = dilateMask(structMask, w, h, 5);
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const totalStruct = Math.max(1, countMaskPixels(structMask));
  const out = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const startIdx = y * w + x;
      if (!dilated[startIdx] || visited[startIdx]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;
      const pix: number[] = [];
      let minX = w;
      let minY = h;
      let maxX = 0;
      let maxY = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (structMask[cur]) {
          pix.push(cur);
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
        }
        if (cx > 0 && dilated[cur - 1] && !visited[cur - 1]) {
          visited[cur - 1] = 1;
          queue[tail++] = cur - 1;
        }
        if (cx + 1 < w && dilated[cur + 1] && !visited[cur + 1]) {
          visited[cur + 1] = 1;
          queue[tail++] = cur + 1;
        }
        if (cy > 0 && dilated[cur - w] && !visited[cur - w]) {
          visited[cur - w] = 1;
          queue[tail++] = cur - w;
        }
        if (cy + 1 < h && dilated[cur + w] && !visited[cur + w]) {
          visited[cur + w] = 1;
          queue[tail++] = cur + w;
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      // Loại bỏ logo nhỏ góc trang VÀ dòng tiêu đề chữ đậm tách rời (như "MẶT BẰNG TẦNG TRỆT" cao <= 20px)
      const isTinyDetachedIsland =
        pix.length < 75 ||
        (bw < w * 0.13 && bh < h * 0.13 && pix.length < totalStruct * 0.035) ||
        (bh <= 22 && pix.length < totalStruct * 0.045 && bw < w * 0.45);
      if (!isTinyDetachedIsland) {
        for (const p of pix) out[p] = 1;
      }
    }
  }

  return countMaskPixels(out) >= 60 ? out : structMask;
}

interface Box2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  structCount: number;
}

function measureBoxInMask(
  mask: Uint8Array,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Box2D | null {
  let minX = x1;
  let maxX = x0;
  let minY = y1;
  let maxY = y0;
  let structCount = 0;
  for (let y = y0; y <= y1; y++) {
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      if (mask[row + x]) {
        structCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (structCount < 80) return null;
  return { minX, minY, maxX, maxY, structCount };
}

function splitByCleanWhitespaceAxis(
  sheetMask: Uint8Array,
  lum: Uint8Array,
  w: number,
  h: number,
  box: Box2D,
  axis: "y" | "x",
  maxParts: number,
): Box2D[] {
  const spanStart = axis === "y" ? box.minY : box.minX;
  const spanEnd = axis === "y" ? box.maxY : box.maxX;
  const crossStart = axis === "y" ? box.minX : box.minY;
  const crossEnd = axis === "y" ? box.maxX : box.maxY;
  const spanLen = spanEnd - spanStart + 1;
  const crossLen = crossEnd - crossStart + 1;
  if (spanLen < 60 || crossLen < 40) return [box];

  const structProj = new Int32Array(spanLen);
  const darkProj = new Int32Array(spanLen);

  for (let i = 0; i < spanLen; i++) {
    let sc = 0;
    let dc = 0;
    if (axis === "y") {
      const y = spanStart + i;
      const row = y * w;
      for (let x = crossStart; x <= crossEnd; x++) {
        if (sheetMask[row + x]) sc += 1;
        if (lum[row + x] < 155) dc += 1;
      }
    } else {
      const x = spanStart + i;
      for (let y = crossStart; y <= crossEnd; y++) {
        const idx = y * w + x;
        if (sheetMask[idx]) sc += 1;
        if (lum[idx] < 155) dc += 1;
      }
    }
    structProj[i] = sc;
    darkProj[i] = dc;
  }

  const minStructGap = clamp(Math.round((axis === "y" ? h : w) * 0.045), 16, 28);
  const minBlankRun = clamp(Math.round((axis === "y" ? h : w) * 0.024), 9, 16);
  const maxBlankDark = Math.max(5, Math.round(crossLen * 0.016));

  const splitCuts: number[] = [];
  let i = 0;
  while (i < spanLen) {
    if (structProj[i] > 0) {
      i += 1;
      continue;
    }
    const gStart = i;
    while (i < spanLen && structProj[i] === 0) i += 1;
    const gEnd = i - 1;
    const gapLen = gEnd - gStart + 1;

    if (gStart > 16 && gEnd < spanLen - 16 && gapLen >= minStructGap) {
      let longestBlank = 0;
      let curBlank = 0;
      for (let k = gStart; k <= gEnd; k++) {
        if (darkProj[k] <= maxBlankDark) {
          curBlank += 1;
          if (curBlank > longestBlank) longestBlank = curBlank;
        } else {
          curBlank = 0;
        }
      }
      if (longestBlank >= minBlankRun) {
        splitCuts.push(spanStart + Math.floor((gStart + gEnd) / 2));
      }
    }
  }

  if (splitCuts.length === 0) return [box];

  const cuts = [spanStart, ...splitCuts, spanEnd + 1];
  const subBoxes: Box2D[] = [];
  for (let c = 0; c < cuts.length - 1; c++) {
    const a = cuts[c];
    const b = cuts[c + 1] - 1;
    if (b - a < 24) continue;
    const measured =
      axis === "y"
        ? measureBoxInMask(sheetMask, w, box.minX, a, box.maxX, b)
        : measureBoxInMask(sheetMask, w, a, box.minY, b, box.maxY);
    if (!measured) continue;
    const mw = measured.maxX - measured.minX + 1;
    const mh = measured.maxY - measured.minY + 1;
    if (
      measured.structCount >= box.structCount * 0.14 &&
      mw >= w * 0.18 &&
      mh >= h * 0.12
    ) {
      subBoxes.push(measured);
    }
  }

  if (subBoxes.length >= 2 && subBoxes.length <= maxParts) {
    const maxStruct = Math.max(...subBoxes.map((b) => b.structCount));
    const maxW = Math.max(...subBoxes.map((b) => b.maxX - b.minX + 1));
    const filtered = subBoxes.filter((b) => {
      const bw = b.maxX - b.minX + 1;
      return b.structCount >= maxStruct * 0.22 && bw >= maxW * 0.45;
    });
    if (filtered.length >= 2) {
      return filtered;
    }
  }

  return [box];
}

function detectFloorRegions(
  structMask: Uint8Array,
  lum: Uint8Array,
  w: number,
  h: number,
  floorCountHint?: number,
): FloorRegionBox[] {
  const allowMulti = floorCountHint === undefined || floorCountHint !== 1;
  const maxFloors =
    floorCountHint !== undefined && floorCountHint >= 1
      ? clamp(Math.round(floorCountHint), 1, MAX_DETECTED_FLOORS)
      : MAX_DETECTED_FLOORS;

  const sheetMask = stripDetachedSmallNoise(structMask, w, h);
  const wholeBox = measureBoxInMask(sheetMask, w, 0, 0, w - 1, h - 1);

  if (!wholeBox) {
    const padX = Math.round(w * 0.08);
    const padY = Math.round(h * 0.08);
    return [
      {
        bx0: padX,
        by0: padY,
        bx1: w - 1 - padX,
        by1: h - 1 - padY,
        cropBox: {
          x: round4(padX / w),
          y: round4(padY / h),
          w: round4((w - padX * 2) / w),
          h: round4((h - padY * 2) / h),
        },
        hasStrongStructure: false,
      },
    ];
  }

  const toBox = (b: Box2D): FloorRegionBox => {
    const bx0 = clamp(b.minX - 2, 0, w - 1);
    const by0 = clamp(b.minY - 2, 0, h - 1);
    const bx1 = clamp(b.maxX + 2, bx0 + 16, w - 1);
    const by1 = clamp(b.maxY + 2, by0 + 16, h - 1);
    return {
      bx0,
      by0,
      bx1,
      by1,
      cropBox: {
        x: round4(bx0 / w),
        y: round4(by0 / h),
        w: round4((bx1 - bx0 + 1) / w),
        h: round4((by1 - by0 + 1) / h),
      },
      hasStrongStructure: true,
    };
  };

  if (!allowMulti) {
    return [toBox(wholeBox)];
  }

  const rowBoxes = splitByCleanWhitespaceAxis(sheetMask, lum, w, h, wholeBox, "y", maxFloors);
  const finalBoxes: Box2D[] = [];
  for (const rb of rowBoxes) {
    const colBoxes = splitByCleanWhitespaceAxis(sheetMask, lum, w, h, rb, "x", maxFloors);
    finalBoxes.push(...colBoxes);
  }

  return finalBoxes.slice(0, maxFloors).map(toBox);
}

/**
 * Tách các dải tường ngang & dọc sạch sẽ, gắn nhãn tường bao ngoài (`isTintedOuter` / `isBoldSolid`)
 * vs vách ngăn nội thất mảnh (`isThinInterior`), rồi lọc triệt để đồ nội thất & xe hơi trôi nổi!
 */
function extractWallBands(
  cropMask: Uint8Array,
  cropBoldMask: Uint8Array,
  cropLum: Uint8Array,
  cropW: number,
  cropH: number,
  cropOuterMask: Uint8Array | null,
  isAutoCadGray = false,
  cropColumns: DetectedStructuralColumn[] = [],
): RawWallBand[] {
  const minSegH = isAutoCadGray ? clamp(Math.round(cropW * 0.022), 8, 16) : clamp(Math.round(cropW * 0.032), 10, 22);
  const minSegV = isAutoCadGray ? clamp(Math.round(cropH * 0.022), 8, 16) : clamp(Math.round(cropH * 0.032), 10, 22);
  const maxThick = clamp(Math.round(Math.min(cropW, cropH) * 0.055), 8, 18);

  interface ActiveBand {
    axis: "h" | "v";
    posMin: number;
    posMax: number;
    posSum: number;
    posCount: number;
    start: number;
    end: number;
    pixelHits: number;
    tintedHits: number;
    boldHits: number;
  }

  const hBands: ActiveBand[] = [];
  for (let y = 0; y < cropH; y++) {
    const row = y * cropW;
    const rowRuns: [number, number, number, number, number][] = [];
    let x = 0;
    while (x < cropW) {
      if (!cropMask[row + x]) {
        x += 1;
        continue;
      }
      const s = x;
      let gap = 0;
      let lastOne = x;
      let hits = 0;
      let tHits = 0;
      let bHits = 0;
      while (x < cropW) {
        if (cropMask[row + x]) {
          gap = 0;
          lastOne = x;
          hits += 1;
          if (cropOuterMask?.[row + x]) tHits += 1;
          if (cropBoldMask[row + x]) bHits += 1;
          x += 1;
        } else if (
          gap < 2 &&
          x + 1 < cropW &&
          (cropMask[row + x + 1] || (x + 2 < cropW && cropMask[row + x + 2]))
        ) {
          gap += 1;
          x += 1;
        } else {
          break;
        }
      }
      if (lastOne - s + 1 >= minSegH) {
        rowRuns.push([s, lastOne, hits, tHits, bHits]);
      }
    }

    for (const [s, e, hits, tHits, bHits] of rowRuns) {
      let matched: ActiveBand | null = null;
      for (const b of hBands) {
        if (y - b.posMax > 2 || y - b.posMin >= maxThick) continue;
        const overlap = Math.min(b.end, e) - Math.max(b.start, s);
        const maxLen = Math.max(b.end - b.start, e - s);
        if (overlap >= Math.max(6, maxLen * 0.55)) {
          matched = b;
          break;
        }
      }
      if (matched) {
        matched.posMax = y;
        matched.posSum += y;
        matched.posCount += 1;
        matched.start = Math.min(matched.start, s);
        matched.end = Math.max(matched.end, e);
        matched.pixelHits += hits;
        matched.tintedHits += tHits;
        matched.boldHits += bHits;
      } else {
        hBands.push({
          axis: "h",
          posMin: y,
          posMax: y,
          posSum: y,
          posCount: 1,
          start: s,
          end: e,
          pixelHits: hits,
          tintedHits: tHits,
          boldHits: bHits,
        });
      }
    }
  }

  const vBands: ActiveBand[] = [];
  for (let x = 0; x < cropW; x++) {
    const colRuns: [number, number, number, number, number][] = [];
    let y = 0;
    while (y < cropH) {
      if (!cropMask[y * cropW + x]) {
        y += 1;
        continue;
      }
      const s = y;
      let gap = 0;
      let lastOne = y;
      let hits = 0;
      let tHits = 0;
      let bHits = 0;
      while (y < cropH) {
        if (cropMask[y * cropW + x]) {
          gap = 0;
          lastOne = y;
          hits += 1;
          if (cropOuterMask?.[y * cropW + x]) tHits += 1;
          if (cropBoldMask[y * cropW + x]) bHits += 1;
          y += 1;
        } else if (
          gap < 2 &&
          y + 1 < cropH &&
          (cropMask[(y + 1) * cropW + x] || (y + 2 < cropH && cropMask[(y + 2) * cropW + x]))
        ) {
          gap += 1;
          y += 1;
        } else {
          break;
        }
      }
      if (lastOne - s + 1 >= minSegV) {
        colRuns.push([s, lastOne, hits, tHits, bHits]);
      }
    }

    for (const [s, e, hits, tHits, bHits] of colRuns) {
      let matched: ActiveBand | null = null;
      for (const b of vBands) {
        if (x - b.posMax > 2 || x - b.posMin >= maxThick) continue;
        const overlap = Math.min(b.end, e) - Math.max(b.start, s);
        const maxLen = Math.max(b.end - b.start, e - s);
        if (overlap >= Math.max(6, maxLen * 0.55)) {
          matched = b;
          break;
        }
      }
      if (matched) {
        matched.posMax = x;
        matched.posSum += x;
        matched.posCount += 1;
        matched.start = Math.min(matched.start, s);
        matched.end = Math.max(matched.end, e);
        matched.pixelHits += hits;
        matched.tintedHits += tHits;
        matched.boldHits += bHits;
      } else {
        vBands.push({
          axis: "v",
          posMin: x,
          posMax: x,
          posSum: x,
          posCount: 1,
          start: s,
          end: e,
          pixelHits: hits,
          tintedHits: tHits,
          boldHits: bHits,
        });
      }
    }
  }

  const mergeCollinear = (raw: ActiveBand[], axis: "h" | "v"): RawWallBand[] => {
    const filtered = raw
      .filter((b) => {
        const thick = b.posMax - b.posMin + 1;
        const len = b.end - b.start + 1;
        if (len < (axis === "h" ? minSegH : minSegV)) return false;
        // Trong AutoCAD xám: giữ tường giật cấp mặt tiền ngắn (12–22px) nối 2 trục lệch nhau (như Trục 4* <-> Trục 4)
        const minLenThickRatio = isAutoCadGray && thick >= 4 && len >= 12 ? 0.9 : 1.25;
        if (len < thick * minLenThickRatio) return false;
        if (thick >= 2) return true;
        // Dải mảnh 1px chỉ giữ nếu dài & đậm lõi
        return len >= 22;
      })
      .map((b) => {
        const thick = Math.max(2, b.posMax - b.posMin + 1);
        const isTintedOuter = b.tintedHits >= b.pixelHits * 0.35 && b.tintedHits >= 20;
        const isBoldSolid = !isTintedOuter && b.boldHits >= b.pixelHits * 0.45 && thick >= 3;
        const isGrayWall = isAutoCadGray && !isTintedOuter && thick >= 3;
        return {
          axis,
          pos: Math.round(b.posSum / b.posCount),
          thicknessPx: thick,
          start: b.start,
          end: b.end,
          isTintedOuter,
          isBoldSolid,
          isAutoCadGray: isGrayWall,
          isThinInterior: !isTintedOuter && !isBoldSolid && !isGrayWall,
        };
      })
      .sort((a, b) => a.pos - b.pos || a.start - b.start);

    const axisTol = clamp(Math.round(Math.min(cropW, cropH) * 0.015), 4, 6);
    const groups: { pos: number; items: RawWallBand[] }[] = [];
    for (const item of filtered) {
      const existing = groups.find((g) => Math.abs(g.pos - item.pos) <= axisTol);
      if (existing) {
        existing.items.push(item);
        const totalW = existing.items.reduce((acc, it) => acc + (it.end - it.start + 1), 0);
        existing.pos = Math.round(
          existing.items.reduce((acc, it) => acc + it.pos * (it.end - it.start + 1), 0) /
            Math.max(1, totalW),
        );
      } else {
        groups.push({ pos: item.pos, items: [item] });
      }
    }

    const result: RawWallBand[] = [];
    for (const g of groups) {
      g.items.sort((a, b) => a.start - b.start);
      const merged: RawWallBand[] = [];
      for (const it of g.items) {
        const last = merged[merged.length - 1];
        if (!last || it.start > last.end + 4) {
          merged.push({ ...it, pos: g.pos });
        } else {
          last.end = Math.max(last.end, it.end);
          last.thicknessPx = Math.max(last.thicknessPx, it.thicknessPx);
          last.isTintedOuter = Boolean(last.isTintedOuter || it.isTintedOuter);
          last.isBoldSolid = Boolean(last.isBoldSolid || it.isBoldSolid);
          last.isAutoCadGray = Boolean(last.isAutoCadGray || it.isAutoCadGray);
          last.isThinInterior = !last.isTintedOuter && !last.isBoldSolid && !last.isAutoCadGray;
        }
      }
      result.push(...merged);
    }
    return result;
  };

  const bands: RawWallBand[] = [
    ...mergeCollinear(hBands, "h"),
    ...mergeCollinear(vBands, "v"),
  ];

  // Khớp vị trí trục tường biên ngoài TRƯỚC, rồi mới khớp đầu tường vào tường vuông góc (tránh hở góc 5–7px!)
  const hAll = bands.filter((b) => b.axis === "h");
  const vAll = bands.filter((b) => b.axis === "v");
  const snapEndTol = isAutoCadGray
    ? clamp(Math.round(Math.min(cropW, cropH) * 0.036), 8, 12)
    : clamp(Math.round(Math.min(cropW, cropH) * 0.024), 6, 9);

  for (const b of bands) {
    const crossLimit = b.axis === "h" ? cropH - 1 : cropW - 1;
    if (b.pos <= 5) b.pos = 0;
    if (b.pos >= crossLimit - 5) b.pos = crossLimit;
  }

  for (const b of bands) {
    if (isAutoCadGray && cropColumns.length > 0) {
      for (const col of cropColumns) {
        const colPerp = b.axis === "h" ? col.cy : col.cx;
        const colAlong = b.axis === "h" ? col.cx : col.cy;
        if (Math.abs(b.pos - colPerp) <= 9) {
          if (Math.abs(b.start - colAlong) <= 10) b.start = colAlong;
          if (Math.abs(b.end - colAlong) <= 10) b.end = colAlong;
        }
      }
    }
    const perp = b.axis === "h" ? vAll : hAll;
    for (const p of perp) {
      if (p.start - snapEndTol <= b.pos && p.end + snapEndTol >= b.pos) {
        if (Math.abs(b.start - p.pos) <= snapEndTol) b.start = p.pos;
        if (Math.abs(b.end - p.pos) <= snapEndTol) b.end = p.pos;
      }
    }
  }

  const rawBands = bands.filter((b) => b.end - b.start >= (isAutoCadGray ? 8 : 9));
  return pruneFloatingAndFurnitureBands(
    rawBands,
    cropLum,
    cropW,
    cropH,
    isAutoCadGray,
    cropColumns,
  );
}

/**
 * Lọc đồ thị tường kết cấu (Structural Wall-Graph Anchoring & Anti-Furniture Rule):
 * - Giữ 100% tường bao ngoài, tường đen đặc, tường hatch xám neo cột và vách ngăn nội thất mảnh neo trực tiếp vào mạng tường.
 * - LOẠI BỎ TRIỆT ĐỂ nét vẽ xe hơi trong Gara, đảo bếp, bàn ăn, sofa, kệ TV, viền thảm trôi nổi
 *   (không chạm tường ở cả 2 đầu), và các cành nội thất ngắn cụt ngủn không tạo thành vách ngăn phòng!
 */
function pruneFloatingAndFurnitureBands(
  bands: RawWallBand[],
  cropLum: Uint8Array,
  cropW: number,
  cropH: number,
  isAutoCadGray = false,
  cropColumns: DetectedStructuralColumn[] = [],
): RawWallBand[] {
  if (bands.length <= 4) return bands;

  const n = bands.length;
  const edgeMargin = isAutoCadGray
    ? 7
    : Math.max(9, Math.round(Math.min(cropW, cropH) * 0.045));
  const strictTouchTol = clamp(Math.round(Math.min(cropW, cropH) * 0.022), 6, 9);
  const boldConnectTol = isAutoCadGray
    ? clamp(Math.round(Math.min(cropW, cropH) * 0.26), 36, 76)
    : clamp(Math.round(Math.min(cropW, cropH) * 0.14), 16, 36);
  const doorReachTol = clamp(Math.round(Math.min(cropW, cropH) * 0.24), 26, 68);

  const countTouchedColumns = (b: RawWallBand): number => {
    if (cropColumns.length === 0) return 0;
    let hits = 0;
    for (const c of cropColumns) {
      const cPerp = b.axis === "h" ? c.cy : c.cx;
      const cAlong = b.axis === "h" ? c.cx : c.cy;
      if (Math.abs(b.pos - cPerp) <= 9 && cAlong >= b.start - 9 && cAlong <= b.end + 9) {
        hits += 1;
      }
    }
    return hits;
  };

  // Đo độ thẳng & đậm của nét lõi dọc theo dải tường (quét ±3px bù sai số căn trục của mergeCollinear)
  const measureLineUniformity = (b: RawWallBand): number => {
    const len = b.end - b.start + 1;
    if (len <= 2) return 0;
    let solid = 0;
    for (let t = b.start; t <= b.end; t++) {
      let minL = 255;
      for (let off = -3; off <= 3; off++) {
        const x = b.axis === "h" ? clamp(t, 0, cropW - 1) : clamp(b.pos + off, 0, cropW - 1);
        const y = b.axis === "h" ? clamp(b.pos + off, 0, cropH - 1) : clamp(t, 0, cropH - 1);
        const lv = cropLum[y * cropW + x];
        if (lv < minL) minL = lv;
      }
      if (minL < 192) solid += 1;
    }
    return solid / len;
  };

  const isSeedStructural = (b: RawWallBand): boolean => {
    if (b.isTintedOuter) return true;
    const len = b.end - b.start;
    const isSolid = Boolean(b.isBoldSolid || b.isAutoCadGray);
    if (isAutoCadGray && countTouchedColumns(b) >= 1 && len >= 10) return true;
    if (b.axis === "h") {
      if (b.pos <= edgeMargin || b.pos >= cropH - 1 - edgeMargin) return true;
      if (isSolid && (b.start <= edgeMargin || b.end >= cropW - 1 - edgeMargin) && len >= 16) return true;
      if (isSolid && len >= cropW * 0.35) return true;
    } else {
      if (b.pos <= edgeMargin || b.pos >= cropW - 1 - edgeMargin) return true;
      if (isSolid && (b.start <= edgeMargin || b.end >= cropH - 1 - edgeMargin) && len >= 16) return true;
      if (isSolid && len >= cropH * 0.35) return true;
    }
    return false;
  };

  const endpointTouchesBand = (
    b: RawWallBand,
    endVal: number,
    other: RawWallBand,
    tol: number,
  ): boolean => {
    if (b === other) return false;
    if (b.axis === other.axis) {
      if (Math.abs(b.pos - other.pos) > 5) return false;
      return Math.abs(endVal - other.start) <= tol || Math.abs(endVal - other.end) <= tol;
    }
    // b vuông góc với other: kiểm tra điểm đầu mút (endVal, b.pos) chạm đoạn other
    const alongOther = b.pos >= other.start - tol && b.pos <= other.end + tol;
    return alongOther && Math.abs(endVal - other.pos) <= tol;
  };

  const endpointTouchesPerimeter = (b: RawWallBand, endVal: number): boolean => {
    const mainMax = b.axis === "h" ? cropW - 1 : cropH - 1;
    return endVal <= edgeMargin || endVal >= mainMax - edgeMargin;
  };

  const bandsConnectBold = (a: RawWallBand, b: RawWallBand): boolean => {
    if (a.axis === b.axis) {
      if (Math.abs(a.pos - b.pos) > 7) return false;
      const gap = Math.max(a.start, b.start) - Math.min(a.end, b.end);
      return gap <= boldConnectTol;
    }
    const h = a.axis === "h" ? a : b;
    const v = a.axis === "v" ? a : b;
    const dx = v.pos < h.start ? h.start - v.pos : v.pos > h.end ? v.pos - h.end : 0;
    const dy = h.pos < v.start ? v.start - h.pos : h.pos > v.end ? h.pos - v.end : 0;
    return Math.hypot(dx, dy) <= boldConnectTol;
  };

  const anchored = new Uint8Array(n);
  const queue: number[] = [];
  for (let i = 0; i < n; i++) {
    if (isSeedStructural(bands[i])) {
      anchored[i] = 1;
      queue.push(i);
    }
  }

  // Pha 1: Lan truyền tường đen đậm / tường bao (chấp nhận khe cửa đi)
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (let j = 0; j < n; j++) {
      if (anchored[j]) continue;
      const bj = bands[j];
      if (!bj.isThinInterior) {
        if (bandsConnectBold(bands[cur], bj)) {
          anchored[j] = 1;
          queue.push(j);
        }
      }
    }
  }

  // Pha 2: Lan truyền vách ngăn mảnh nội thất — BẮT BUỘC ít nhất 1 đầu CHẠM TRỰC TIẾP tường đã neo
  // (tuyệt đối KHÔNG neo các đoạn nét cong/đảo bếp/xe hơi trôi nổi giữa phòng!)
  let changed = true;
  while (changed) {
    changed = false;
    for (let j = 0; j < n; j++) {
      if (anchored[j]) continue;
      const bj = bands[j];
      if (measureLineUniformity(bj) < 0.68) continue;

      let sHit = endpointTouchesPerimeter(bj, bj.start);
      let eHit = endpointTouchesPerimeter(bj, bj.end);
      for (let i = 0; i < n; i++) {
        if (!anchored[i]) continue;
        if (!sHit && endpointTouchesBand(bj, bj.start, bands[i], strictTouchTol)) sHit = true;
        if (!eHit && endpointTouchesBand(bj, bj.end, bands[i], strictTouchTol)) eHit = true;
        if (sHit && eHit) break;
      }

      if (sHit || eHit) {
        anchored[j] = 1;
        changed = true;
      }
    }
  }

  // Pha 3: Kiểm tra trạng thái neo của từng đầu mút & cắt bỏ cành nội thất mảnh cụt (như cạnh tủ/giường)
  // chỉ giữ vách mảnh nếu (a) neo cả 2 đầu, HOẶC (b) neo 1 đầu và đầu kia hướng thẳng tới khe cửa chạm tường khác!
  let kept = bands.filter((_, i) => anchored[i] === 1);

  for (let pass = 0; pass < 3; pass++) {
    const nextKept: RawWallBand[] = [];
    for (const b of kept) {
      let sTouch = endpointTouchesPerimeter(b, b.start);
      let eTouch = endpointTouchesPerimeter(b, b.end);
      for (const other of kept) {
        if (other === b) continue;
        if (!sTouch && endpointTouchesBand(b, b.start, other, strictTouchTol)) sTouch = true;
        if (!eTouch && endpointTouchesBand(b, b.end, other, strictTouchTol)) eTouch = true;
      }
      b.anchoredStart = sTouch;
      b.anchoredEnd = eTouch;

      if (!b.isThinInterior) {
        // Trong chế độ AutoCAD xám: chỉ bỏ các mẩu đồ nội thất ngắn trôi nổi hoàn toàn (không chạm tường, không chạm cột
        // và không bắc qua cửa/cửa sổ tới tường nào — ví dụ đầu giường / bếp từ / tab đầu giường!)
        const len = b.end - b.start;
        if (isAutoCadGray && !sTouch && !eTouch && countTouchedColumns(b) === 0 && len < 34) {
          const alignsOtherWall = kept.some((other) => {
            if (other === b) return false;
            if (other.axis === b.axis) {
              if (Math.abs(other.pos - b.pos) > 5) return false;
              const gap = Math.max(other.start, b.start) - Math.min(other.end, b.end);
              return gap >= 2 && gap <= boldConnectTol;
            }
            return false;
          });
          if (!alignsOtherWall) continue;
        }
        // Cắt các mấu ngắn cụt ngủn từ đồ nội thất đậm (như tab đèn cạnh sofa chạm tường ngoài)
        // nếu ngắn <= 14% cạnh ngắn, chỉ chạm 1 đầu và đầu kia KHÔNG hướng qua cửa tới tường nào!
        const shortLimit = Math.min(cropW, cropH) * 0.14;
        if (
          !b.isTintedOuter &&
          !(isAutoCadGray && countTouchedColumns(b) >= 1) &&
          len <= shortLimit &&
          ((sTouch && !eTouch) || (!sTouch && eTouch))
        ) {
          const freeEnd = sTouch ? b.end : b.start;
          const dir = sTouch ? 1 : -1;
          const boldReach = kept.some((other) => {
            if (other === b) return false;
            if (other.axis === b.axis) {
              if (Math.abs(other.pos - b.pos) > 6) return false;
              const dist = dir === 1 ? other.start - freeEnd : freeEnd - other.end;
              return dist >= 3 && dist <= Math.max(doorReachTol, 54);
            }
            const perpCovers = b.pos >= other.start - 10 && b.pos <= other.end + 10;
            if (!perpCovers) return false;
            const dist = dir === 1 ? other.pos - freeEnd : freeEnd - other.pos;
            return dist >= 3 && dist <= doorReachTol;
          });
          if (!boldReach) continue;
        }
        nextKept.push(b);
        continue;
      }

      if (sTouch && eTouch) {
        nextKept.push(b);
        continue;
      }

      if (!sTouch && !eTouch) {
        // Đoạn mảnh trôi nổi hoàn toàn -> loại bỏ (xe hơi, đảo bếp, bàn ăn!)
        continue;
      }

      // Chỉ neo 1 đầu: kiểm tra đầu còn lại có nối qua khe cửa đi tới tường vuông góc / tường cùng trục không
      const freeEnd = sTouch ? b.end : b.start;
      const dir = sTouch ? 1 : -1;
      const reachesAcrossDoor = kept.some((other) => {
        if (other === b) return false;
        if (other.axis === b.axis) {
          if (Math.abs(other.pos - b.pos) > 6) return false;
          const dist = dir === 1 ? other.start - freeEnd : freeEnd - other.end;
          return dist >= 3 && dist <= doorReachTol;
        }
        const perpCovers = b.pos >= other.start - 10 && b.pos <= other.end + 10;
        if (!perpCovers) return false;
        const dist = dir === 1 ? other.pos - freeEnd : freeEnd - other.pos;
        return dist >= 3 && dist <= doorReachTol;
      });

      const len = b.end - b.start;
      if (reachesAcrossDoor && len >= 14) {
        nextKept.push(b);
      }
    }
    if (nextKept.length === kept.length) break;
    kept = nextKept;
  }

  return kept.length >= 4 ? kept : bands;
}

function drawWallOnGrid(
  grid: Uint8Array,
  w: number,
  h: number,
  axis: "h" | "v",
  pos: number,
  start: number,
  end: number,
  halfThick = 1,
): void {
  const s = clamp(Math.round(Math.min(start, end)), 0, (axis === "h" ? w : h) - 1);
  const e = clamp(Math.round(Math.max(start, end)), 0, (axis === "h" ? w : h) - 1);
  const p0 = clamp(Math.round(pos) - halfThick, 0, (axis === "h" ? h : w) - 1);
  const p1 = clamp(Math.round(pos) + halfThick, 0, (axis === "h" ? h : w) - 1);

  if (axis === "h") {
    for (let y = p0; y <= p1; y++) {
      const row = y * w;
      for (let x = s; x <= e; x++) grid[row + x] = 1;
    }
  } else {
    for (let y = s; y <= e; y++) {
      const row = y * w;
      for (let x = p0; x <= p1; x++) grid[row + x] = 1;
    }
  }
}

function hasGlazingOrFrameInkAlongGap(
  cropLum: Uint8Array,
  cropW: number,
  cropH: number,
  axis: "h" | "v",
  pos: number,
  start: number,
  end: number,
): boolean {
  const s = clamp(Math.round(Math.min(start, end)), 0, (axis === "h" ? cropW : cropH) - 1);
  const e = clamp(Math.round(Math.max(start, end)), 0, (axis === "h" ? cropW : cropH) - 1);
  const len = e - s + 1;
  if (len <= 2) return true;

  let hit = 0;
  for (let t = s; t <= e; t++) {
    let found = false;
    for (let off = -4; off <= 4; off++) {
      const x = axis === "h" ? t : clamp(pos + off, 0, cropW - 1);
      const y = axis === "h" ? clamp(pos + off, 0, cropH - 1) : t;
      if (cropLum[y * cropW + x] < 214) {
        found = true;
        break;
      }
    }
    if (found) hit += 1;
  }
  return hit / len >= 0.45;
}

/**
 * Dựng lưới ngăn cách tường kín nước & bắc cầu khe cửa đi/cửa sổ chính xác.
 * Chỉ bắc cầu góc cho tường đã neo đầu đối diện (khóa tuyệt đối lỗi nối nhầm xe hơi / nội thất!).
 */
function buildPartitionGridAndDetectDoorGaps(
  bands: RawWallBand[],
  cropLum: Uint8Array,
  cropW: number,
  cropH: number,
  isAutoCadGray = false,
  cropColumns: DetectedStructuralColumn[] = [],
): { partitionGrid: Uint8Array; candidateDoors: CandidateDoorGap[] } {
  const partitionGrid = new Uint8Array(cropW * cropH);
  const candidateDoors: CandidateDoorGap[] = [];

  for (const b of bands) {
    drawWallOnGrid(partitionGrid, cropW, cropH, b.axis, b.pos, b.start, b.end, 1);
  }

  // Trong AutoCAD nét xám & cột: nối kín các khớp ngắn (<= 24px) từ đầu tường xám tới tâm cột kết cấu liền kề
  // (ví dụ đoạn tường giật cấp giữa cột 4* và cột 4 hoặc khớp cột góc cửa đi/cửa sổ)
  if (isAutoCadGray && cropColumns.length > 0) {
    for (const b of bands) {
      for (const col of cropColumns) {
        const colPerp = b.axis === "h" ? col.cy : col.cx;
        const colAlong = b.axis === "h" ? col.cx : col.cy;
        if (Math.abs(b.pos - colPerp) > 8) continue;
        const gapStart = b.start - colAlong;
        if (
          gapStart >= 2 &&
          gapStart <= 24 &&
          hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, b.axis, b.pos, colAlong, b.start)
        ) {
          drawWallOnGrid(partitionGrid, cropW, cropH, b.axis, b.pos, colAlong, b.start, 1);
        }
        const gapEnd = colAlong - b.end;
        if (
          gapEnd >= 2 &&
          gapEnd <= 24 &&
          hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, b.axis, b.pos, b.end, colAlong)
        ) {
          drawWallOnGrid(partitionGrid, cropW, cropH, b.axis, b.pos, b.end, colAlong, 1);
        }
      }
    }
  }

  const minDim = Math.min(cropW, cropH);
  const doorMinPx = 4;
  const collinearDoorMaxPx = clamp(Math.round(minDim * 0.28), 28, 96);
  const glazedOuterMaxPx = clamp(Math.round(Math.max(cropW, cropH) * 0.55), 80, 260);
  // Nới nhẹ khe cửa góc nội thất lên 0.25*minDim để nối gọn cửa WC2 trên BP2 Floor 2 (~28–32px trên 160px)!
  const cornerDoorMaxPx = clamp(Math.round(minDim * 0.25), 24, 72);
  const outerCornerDoorMaxPx = clamp(Math.round(minDim * 0.3), 36, 98);

  const hBands = bands.filter((b) => b.axis === "h");
  const vBands = bands.filter((b) => b.axis === "v");
  const edgeTol = 14;

  const isBoundaryBand = (b: RawWallBand): boolean => {
    if (b.isTintedOuter) return true;
    const crossMax = b.axis === "h" ? cropH - 1 : cropW - 1;
    return b.pos <= edgeTol || b.pos >= crossMax - edgeTol;
  };

  // 1. Khe cửa đồng tuyến giữa 2 đoạn tường cùng trục
  // Quy tắc kiến trúc: KHÔNG bắc cầu giữa 2 đầu tường đều ĐÃ kết thúc ở ngã ba chữ T vuông góc
  // (vì khoảng giữa 2 vách kết thúc chữ T là HÀNH LANG mở như Clearance ở BP1, không phải lỗ cửa!),
  // trừ khi có nét khung kính/cửa lùa thực sự dọc khe hở (như vách Sảnh tầng <-> 1570 ở BP2 T2)!
  for (const axis of ["h", "v"] as const) {
    const list = (axis === "h" ? hBands : vBands)
      .slice()
      .sort((a, b) => a.pos - b.pos || a.start - b.start);
    const crossMax = axis === "h" ? cropH - 1 : cropW - 1;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (Math.abs(list[i].pos - list[j].pos) > 6) continue;
        const gap = list[j].start - list[i].end;
        const midPos = Math.round((list[i].pos + list[j].pos) / 2);
        const isOuterAxis =
          midPos <= edgeTol ||
          midPos >= crossMax - edgeTol ||
          Boolean(list[i].isTintedOuter && list[j].isTintedOuter);

        const bothTerminatedAtTee = Boolean(list[i].anchoredEnd && list[j].anchoredStart);
        const hasFrameInk =
          gap >= doorMinPx &&
          gap <= glazedOuterMaxPx &&
          hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, axis, midPos, list[i].end, list[j].start);

        const withinDoor =
          gap >= doorMinPx &&
          gap <= collinearDoorMaxPx &&
          (!bothTerminatedAtTee || isOuterAxis || hasFrameInk);
        const withinGlazedWindow =
          (isOuterAxis || hasFrameInk) &&
          gap > collinearDoorMaxPx &&
          gap <= (isOuterAxis ? glazedOuterMaxPx : Math.round(minDim * 0.38)) &&
          hasFrameInk;

        if (withinDoor || withinGlazedWindow) {
          drawWallOnGrid(partitionGrid, cropW, cropH, axis, midPos, list[i].end, list[j].start, 1);
          if (gap <= collinearDoorMaxPx) {
            candidateDoors.push({
              orientation: axis,
              posPx: midPos,
              startPx: list[i].end,
              endPx: list[j].start,
            });
          }
        }
        break;
      }
    }
  }

  // 2. Khe cửa sát góc nối tới tường vuông góc THỰC TẾ:
  // - Không bao giờ bắc cầu đầu ĐÃ kết thúc ở ngã ba chữ T (giữ hành lang Clearance không bị cắt ngang!)
  // - Không bao giờ bắc cầu 2 đầu của đoạn tường mảnh chưa neo (loại xe hơi / nội thất!)
  // - Nếu có nét tường/vách kính mờ đậm (>= 75% lum < 185) dọc suốt trục nối tới tường vuông góc gần nhất (<= 46% minDim), nối kín!
  const hasStrongWallInkAlongGap = (
    axis: "h" | "v",
    pos: number,
    start: number,
    end: number,
  ): boolean => {
    const s = clamp(Math.round(Math.min(start, end)), 0, (axis === "h" ? cropW : cropH) - 1);
    const e = clamp(Math.round(Math.max(start, end)), 0, (axis === "h" ? cropW : cropH) - 1);
    const len = e - s + 1;
    if (len <= 2) return true;
    let hits = 0;
    for (let t = s; t <= e; t++) {
      let ok = false;
      for (let off = -2; off <= 2; off++) {
        const x = axis === "h" ? t : clamp(pos + off, 0, cropW - 1);
        const y = axis === "h" ? clamp(pos + off, 0, cropH - 1) : t;
        if (cropLum[y * cropW + x] < 185) {
          ok = true;
          break;
        }
      }
      if (ok) hits += 1;
    }
    return hits / len >= 0.78;
  };

  const glazedCornerMaxPx = clamp(Math.round(minDim * 0.46), 44, 110);
  const canBridgeStart = (b: RawWallBand): boolean =>
    !b.anchoredStart && (!b.isThinInterior || Boolean(b.anchoredEnd));
  const canBridgeEnd = (b: RawWallBand): boolean =>
    !b.anchoredEnd && (!b.isThinInterior || Boolean(b.anchoredStart));

  for (const hb of hBands) {
    const hbOuter = isBoundaryBand(hb);
    if (canBridgeStart(hb)) {
      let bestLeftX = -1;
      let bestLeftDist = glazedCornerMaxPx + 1;
      for (const vb of vBands) {
        if (vb.start - 10 <= hb.pos && vb.end + 10 >= hb.pos) {
          const dist = hb.start - vb.pos;
          const baseLimit = hbOuter && isBoundaryBand(vb) ? outerCornerDoorMaxPx : cornerDoorMaxPx;
          const ok =
            (dist >= doorMinPx && dist <= baseLimit) ||
            (dist > baseLimit &&
              dist <= glazedCornerMaxPx &&
              hasStrongWallInkAlongGap("h", hb.pos, vb.pos, hb.start));
          if (ok && dist < bestLeftDist) {
            bestLeftDist = dist;
            bestLeftX = vb.pos;
          }
        }
      }
      if (bestLeftX >= 0) {
        const blocked = hBands.some(
          (o) => o !== hb && Math.abs(o.pos - hb.pos) <= 5 && o.end > bestLeftX && o.start < hb.start,
        );
        if (!blocked) {
          drawWallOnGrid(partitionGrid, cropW, cropH, "h", hb.pos, bestLeftX, hb.start, 1);
          if (bestLeftDist <= outerCornerDoorMaxPx) {
            candidateDoors.push({ orientation: "h", posPx: hb.pos, startPx: bestLeftX, endPx: hb.start });
          }
        }
      }
    }

    if (canBridgeEnd(hb)) {
      let bestRightX = -1;
      let bestRightDist = glazedCornerMaxPx + 1;
      for (const vb of vBands) {
        if (vb.start - 10 <= hb.pos && vb.end + 10 >= hb.pos) {
          const dist = vb.pos - hb.end;
          const baseLimit = hbOuter && isBoundaryBand(vb) ? outerCornerDoorMaxPx : cornerDoorMaxPx;
          const ok =
            (dist >= doorMinPx && dist <= baseLimit) ||
            (dist > baseLimit &&
              dist <= glazedCornerMaxPx &&
              hasStrongWallInkAlongGap("h", hb.pos, hb.end, vb.pos));
          if (ok && dist < bestRightDist) {
            bestRightDist = dist;
            bestRightX = vb.pos;
          }
        }
      }
      if (bestRightX >= 0) {
        const blocked = hBands.some(
          (o) => o !== hb && Math.abs(o.pos - hb.pos) <= 5 && o.start < bestRightX && o.end > hb.end,
        );
        if (!blocked) {
          drawWallOnGrid(partitionGrid, cropW, cropH, "h", hb.pos, hb.end, bestRightX, 1);
          if (bestRightDist <= outerCornerDoorMaxPx) {
            candidateDoors.push({ orientation: "h", posPx: hb.pos, startPx: hb.end, endPx: bestRightX });
          }
        }
      }
    }
  }

  for (const vb of vBands) {
    const vbOuter = isBoundaryBand(vb);
    if (canBridgeStart(vb)) {
      let bestTopY = -1;
      let bestTopDist = glazedCornerMaxPx + 1;
      for (const hb of hBands) {
        if (hb.start - 10 <= vb.pos && hb.end + 10 >= vb.pos) {
          const dist = vb.start - hb.pos;
          const baseLimit = vbOuter && isBoundaryBand(hb) ? outerCornerDoorMaxPx : cornerDoorMaxPx;
          const ok =
            (dist >= doorMinPx && dist <= baseLimit) ||
            (dist > baseLimit &&
              dist <= glazedCornerMaxPx &&
              hasStrongWallInkAlongGap("v", vb.pos, hb.pos, vb.start));
          if (ok && dist < bestTopDist) {
            bestTopDist = dist;
            bestTopY = hb.pos;
          }
        }
      }
      if (bestTopY >= 0) {
        const blocked = vBands.some(
          (o) => o !== vb && Math.abs(o.pos - vb.pos) <= 5 && o.end > bestTopY && o.start < vb.start,
        );
        if (!blocked) {
          drawWallOnGrid(partitionGrid, cropW, cropH, "v", vb.pos, bestTopY, vb.start, 1);
          if (bestTopDist <= outerCornerDoorMaxPx) {
            candidateDoors.push({ orientation: "v", posPx: vb.pos, startPx: bestTopY, endPx: vb.start });
          }
        }
      }
    }

    if (canBridgeEnd(vb)) {
      let bestBotY = -1;
      let bestBotDist = glazedCornerMaxPx + 1;
      for (const hb of hBands) {
        if (hb.start - 10 <= vb.pos && hb.end + 10 >= vb.pos) {
          const dist = hb.pos - vb.end;
          const baseLimit = vbOuter && isBoundaryBand(hb) ? outerCornerDoorMaxPx : cornerDoorMaxPx;
          const ok =
            (dist >= doorMinPx && dist <= baseLimit) ||
            (dist > baseLimit &&
              dist <= glazedCornerMaxPx &&
              hasStrongWallInkAlongGap("v", vb.pos, vb.end, hb.pos));
          if (ok && dist < bestBotDist) {
            bestBotDist = dist;
            bestBotY = hb.pos;
          }
        }
      }
      if (bestBotY >= 0) {
        const blocked = vBands.some(
          (o) => o !== vb && Math.abs(o.pos - vb.pos) <= 5 && o.start < bestBotY && o.end > vb.end,
        );
        if (!blocked) {
          drawWallOnGrid(partitionGrid, cropW, cropH, "v", vb.pos, vb.end, bestBotY, 1);
          if (bestBotDist <= outerCornerDoorMaxPx) {
            candidateDoors.push({ orientation: "v", posPx: vb.pos, startPx: vb.end, endPx: bestBotY });
          }
        }
      }
    }
  }

  // 2b. Trong AutoCAD nét xám: khép kín khớp tường giật cấp mặt tiền (stepped facade jog <= 26px)
  // khi hai đầu tường song song cùng phương lệch trục dừng sát nhau và có nét tường thực nối ngang giữa 2 đầu!
  if (isAutoCadGray) {
    for (const axis of ["h", "v"] as const) {
      const list = axis === "h" ? hBands : vBands;
      const perpAxis = axis === "h" ? "v" : "h";
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const posDiff = Math.abs(a.pos - b.pos);
          if (posDiff <= 6 || posDiff > 26) continue;
          const endPairs: Array<[number, number, boolean]> = [
            [a.end, b.start, !a.anchoredEnd && !b.anchoredStart],
            [b.end, a.start, !b.anchoredEnd && !a.anchoredStart],
            [a.start, b.start, !a.anchoredStart && !b.anchoredStart],
            [a.end, b.end, !a.anchoredEnd && !b.anchoredEnd],
          ];
          for (const [p1, p2, bothFree] of endPairs) {
            if (!bothFree || Math.abs(p1 - p2) > 12) continue;
            const jogPos = Math.round((p1 + p2) / 2);
            const lo = Math.min(a.pos, b.pos);
            const hi = Math.max(a.pos, b.pos);
            if (hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, perpAxis, jogPos, lo, hi)) {
              drawWallOnGrid(partitionGrid, cropW, cropH, perpAxis, jogPos, lo, hi, 1);
              drawWallOnGrid(partitionGrid, cropW, cropH, axis, a.pos, p1, jogPos, 1);
              drawWallOnGrid(partitionGrid, cropW, cropH, axis, b.pos, p2, jogPos, 1);
            }
          }
        }
      }
    }
  }

  // 3. Khép kín vách kính/cửa sổ mặt tiền/mặt hậu khi có nét khung kính thực tế dọc biên
  // (tuyệt đối KHÔNG đóng ngang khoảng lùi ngoài trời nếu ngay phía sau đã có tường giật cấp như Trục 4*!)
  const tryCloseOuterGlazedEdge = (
    axis: "h" | "v",
    pos: number,
    sameAxisBands: RawWallBand[],
    perpBands: RawWallBand[],
    maxSpan: number,
  ) => {
    const reachTol = Math.max(edgeTol, Math.round((axis === "v" ? cropW : cropH) * 0.16));
    const anchoredEnds: Array<{ pt: number; gapToEdge: number; isStart: boolean }> = [];
    for (const pb of perpBands) {
      if (axis === "v") {
        if (pos <= edgeTol && pb.start <= reachTol) {
          anchoredEnds.push({ pt: pb.pos, gapToEdge: pb.start, isStart: true });
        } else if (pos >= cropW - 1 - edgeTol && cropW - 1 - pb.end <= reachTol) {
          anchoredEnds.push({ pt: pb.pos, gapToEdge: cropW - 1 - pb.end, isStart: false });
        }
      } else {
        if (pos <= edgeTol && pb.start <= reachTol) {
          anchoredEnds.push({ pt: pb.pos, gapToEdge: pb.start, isStart: true });
        } else if (pos >= cropH - 1 - edgeTol && cropH - 1 - pb.end <= reachTol) {
          anchoredEnds.push({ pt: pb.pos, gapToEdge: cropH - 1 - pb.end, isStart: false });
        }
      }
    }
    if (anchoredEnds.length < 2) return;
    anchoredEnds.sort((a, b) => a.pt - b.pt);
    const first = anchoredEnds[0];
    const last = anchoredEnds[anchoredEnds.length - 1];
    const pMin = first.pt;
    const pMax = last.pt;
    if (pMax - pMin < 14 || pMax - pMin > maxSpan) return;
    if (Math.min(first.gapToEdge, last.gapToEdge) > edgeTol) return;
    // Trong AutoCAD xám: nếu có tường giật cấp song song nằm cách biên 10..42px (ví dụ tường mặt tiền Trục 4* lùi vào so với Trục 4),
    // không được kéo tường ảo dọc biên ngoài đóng kín khoảng hở ngoài trời!
    if (isAutoCadGray) {
      const recessedCoverage = sameAxisBands.reduce((acc, sb) => {
        const d = Math.abs(sb.pos - pos);
        if (d <= edgeTol || d > 42) return acc;
        const ov = Math.min(sb.end, pMax) - Math.max(sb.start, pMin);
        return ov > 0 ? acc + ov : acc;
      }, 0);
      if (recessedCoverage >= (pMax - pMin) * 0.22) return;
    }
    if (!hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, axis, pos, pMin, pMax)) return;

    drawWallOnGrid(partitionGrid, cropW, cropH, axis, pos, pMin, pMax, 1);
    for (const endItem of [first, last]) {
      if (endItem.gapToEdge > 2) {
        const perpAxis = axis === "v" ? "h" : "v";
        const segA = endItem.isStart ? pos : (axis === "v" ? cropW - 1 : cropH - 1) - endItem.gapToEdge;
        const segB = endItem.isStart ? endItem.gapToEdge : pos;
        if (hasGlazingOrFrameInkAlongGap(cropLum, cropW, cropH, perpAxis, endItem.pt, segA, segB)) {
          drawWallOnGrid(partitionGrid, cropW, cropH, perpAxis, endItem.pt, segA, segB, 1);
        }
      }
    }
  };

  tryCloseOuterGlazedEdge("v", 2, vBands, hBands, cropH);
  tryCloseOuterGlazedEdge("v", cropW - 3, vBands, hBands, cropH);
  tryCloseOuterGlazedEdge("h", 2, hBands, vBands, cropW);
  tryCloseOuterGlazedEdge("h", cropH - 3, hBands, vBands, cropW);

  // 4. Đóng cửa cuốn Gara / cửa chính nằm giữa 2 tường dọc/ngang chạm biên ngoài
  const tryCloseOuterPortalBetweenPerpWalls = (
    axis: "h" | "v",
    pos: number,
    sameAxisBands: RawWallBand[],
    perpBands: RawWallBand[],
  ) => {
    const hasOuterSameAxis = sameAxisBands.some((b) => Math.abs(b.pos - pos) <= edgeTol);
    if (!hasOuterSameAxis) return;
    const touching = perpBands
      .filter((pb) =>
        pos <= edgeTol ? pb.start <= edgeTol : pb.end >= (axis === "h" ? cropH : cropW) - 1 - edgeTol,
      )
      .map((pb) => pb.pos)
      .sort((a, b) => a - b);
    for (let i = 0; i < touching.length - 1; i++) {
      const a = touching[i];
      const b = touching[i + 1];
      const gap = b - a;
      if (gap < doorMinPx || gap > outerCornerDoorMaxPx) continue;
      const alreadyCovered = sameAxisBands.some(
        (sb) => Math.abs(sb.pos - pos) <= edgeTol && sb.start <= a + 6 && sb.end >= b - 6,
      );
      // Không đóng nhầm hốc thụt ngoài trời nông (< 28px) nếu ngay phía sau đã có tường bao song song (như hốc sân phơi trên WC BP2 T1!)
      const hasRecessedWallDirectlyBehind = sameAxisBands.some((sb) => {
        const distBehind = Math.abs(sb.pos - pos);
        const ov = Math.min(sb.end, b) - Math.max(sb.start, a);
        return distBehind > edgeTol && distBehind <= 28 && ov >= gap * 0.6;
      });
      if (!alreadyCovered && !hasRecessedWallDirectlyBehind) {
        drawWallOnGrid(partitionGrid, cropW, cropH, axis, pos, a, b, 1);
        candidateDoors.push({
          orientation: axis,
          posPx: pos,
          startPx: a,
          endPx: b,
          isGaragePortal: gap >= Math.max(32, Math.round(minDim * 0.12)),
        });
      }
    }
  };

  tryCloseOuterPortalBetweenPerpWalls("h", 2, hBands, vBands);
  tryCloseOuterPortalBetweenPerpWalls("h", cropH - 3, hBands, vBands);
  tryCloseOuterPortalBetweenPerpWalls("v", 2, vBands, hBands);
  tryCloseOuterPortalBetweenPerpWalls("v", cropW - 3, vBands, hBands);

  const closed = morphClose(partitionGrid, cropW, cropH, 2);
  return { partitionGrid: closed, candidateDoors };
}

/**
 * Bộ nhận diện Cầu thang song song ngoại tuyến 100% (Parallel-Tread Staircase Detector):
 * Quét ảnh xám bên trong khung công trình để tìm các chuỗi 5–15 đường bậc cầu thang song song
 * cách đều nhau (3–14px, độ lệch chuẩn thấp), tự gom nhánh chữ L/U (như BP1 Hopper & BP2 Tầng 1/2)!
 */
function detectStaircaseRegions(
  cropLum: Uint8Array,
  cropBoldMask: Uint8Array,
  wallBands: RawWallBand[],
  insideFootprint: Uint8Array,
  cropW: number,
  cropH: number,
  isLightLines: boolean,
): DetectedStairBox[] {
  const totalInside = countMaskPixels(insideFootprint);
  if (totalInside < 400) return [];

  // Loại trừ các pixel nằm trên tường dày đặc để tránh đếm nhầm nét viền tường
  const wallDilated = dilateMask(cropBoldMask, cropW, cropH, 1);
  // Ngưỡng độ tối thích ứng: bản vẽ light-lines (BP1 Hopper) có nét bậc thang xám nhạt (~195..225)
  const treadLumThresh = isLightLines ? 228 : 212;

  interface TreadLine {
    coord: number; // x (cho bậc dọc) hoặc y (cho bậc ngang)
    s: number; // start dọc theo chiều dài bậc
    e: number; // end dọc theo chiều dài bậc
    len: number;
  }

  const extractVerticalTreads = (): TreadLine[] => {
    const minLen = clamp(Math.round(cropH * 0.068), 10, 22);
    const maxLen = Math.round(cropH * 0.58);
    const raw: TreadLine[] = [];

    for (let x = 3; x < cropW - 3; x++) {
      let y = 3;
      while (y < cropH - 3) {
        const idx = y * cropW + x;
        if (!insideFootprint[idx] || wallDilated[idx] || cropLum[idx] >= treadLumThresh) {
          y += 1;
          continue;
        }
        const s = y;
        let gap = 0;
        let lastHit = y;
        let thinHits = 0;
        let totalHits = 0;
        while (y < cropH - 3) {
          const curIdx = y * cropW + x;
          if (insideFootprint[curIdx] && !wallDilated[curIdx] && cropLum[curIdx] < treadLumThresh) {
            gap = 0;
            lastHit = y;
            totalHits += 1;
            const leftDark = cropLum[curIdx - 2] < 150 ? 1 : 0;
            const rightDark = cropLum[curIdx + 2] < 150 ? 1 : 0;
            if (leftDark + rightDark < 2) thinHits += 1;
            y += 1;
          } else if (gap < 2) {
            gap += 1;
            y += 1;
          } else {
            break;
          }
        }
        const len = lastHit - s + 1;
        if (len >= minLen && len <= maxLen && totalHits >= len * 0.58 && thinHits >= totalHits * 0.55) {
          raw.push({ coord: x, s, e: lastHit, len });
        }
      }
    }

    raw.sort((a, b) => a.coord - b.coord || a.s - b.s);
    const merged: TreadLine[] = [];
    for (const r of raw) {
      const prev = merged.find(
        (m) =>
          Math.abs(m.coord - r.coord) <= 2 &&
          Math.min(m.e, r.e) - Math.max(m.s, r.s) >= Math.min(m.len, r.len) * 0.5,
      );
      if (prev) {
        prev.coord = (prev.coord + r.coord) / 2;
        prev.s = Math.min(prev.s, r.s);
        prev.e = Math.max(prev.e, r.e);
        prev.len = prev.e - prev.s + 1;
      } else {
        merged.push({ ...r });
      }
    }
    return merged;
  };

  const extractHorizontalTreads = (): TreadLine[] => {
    const minLen = clamp(Math.round(cropW * 0.042), 10, 22);
    const maxLen = Math.round(cropW * 0.42);
    const raw: TreadLine[] = [];

    for (let y = 3; y < cropH - 3; y++) {
      const row = y * cropW;
      let x = 3;
      while (x < cropW - 3) {
        const idx = row + x;
        if (!insideFootprint[idx] || wallDilated[idx] || cropLum[idx] >= treadLumThresh) {
          x += 1;
          continue;
        }
        const s = x;
        let gap = 0;
        let lastHit = x;
        let thinHits = 0;
        let totalHits = 0;
        while (x < cropW - 3) {
          const curIdx = row + x;
          if (insideFootprint[curIdx] && !wallDilated[curIdx] && cropLum[curIdx] < treadLumThresh) {
            gap = 0;
            lastHit = x;
            totalHits += 1;
            const upDark = cropLum[(y - 2) * cropW + x] < 150 ? 1 : 0;
            const downDark = cropLum[(y + 2) * cropW + x] < 150 ? 1 : 0;
            if (upDark + downDark < 2) thinHits += 1;
            x += 1;
          } else if (gap < 2) {
            gap += 1;
            x += 1;
          } else {
            break;
          }
        }
        const len = lastHit - s + 1;
        if (len >= minLen && len <= maxLen && totalHits >= len * 0.58 && thinHits >= totalHits * 0.55) {
          raw.push({ coord: y, s, e: lastHit, len });
        }
      }
    }

    raw.sort((a, b) => a.coord - b.coord || a.s - b.s);
    const merged: TreadLine[] = [];
    for (const r of raw) {
      const prev = merged.find(
        (m) =>
          Math.abs(m.coord - r.coord) <= 2 &&
          Math.min(m.e, r.e) - Math.max(m.s, r.s) >= Math.min(m.len, r.len) * 0.5,
      );
      if (prev) {
        prev.coord = (prev.coord + r.coord) / 2;
        prev.s = Math.min(prev.s, r.s);
        prev.e = Math.max(prev.e, r.e);
        prev.len = prev.e - prev.s + 1;
      } else {
        merged.push({ ...r });
      }
    }
    return merged;
  };

  const findPeriodicChains = (
    treads: TreadLine[],
    flightOrientation: "h" | "v",
  ): DetectedStairBox[] => {
    const sorted = treads.slice().sort((a, b) => a.coord - b.coord);
    const used = new Uint8Array(sorted.length);
    const boxes: DetectedStairBox[] = [];
    // Bề rộng bậc cầu thang thực (25–30cm) ở độ phân giải 400–720px luôn nằm trong 2.8..10.8px!
    // Khóa trần <= 11px giúp loại sạch 100% đường giường/sofa/gối cách nhau 13–19px!
    const maxStepPx = clamp(Math.max(cropW, cropH) * 0.024, 9.2, 11.0);

    for (let i = 0; i < sorted.length; i++) {
      if (used[i]) continue;
      let bestChain: number[] = [];
      let bestMeanSp = 0;
      let bestScore = 0;

      for (let j = i + 1; j < sorted.length; j++) {
        const d0 = sorted[j].coord - sorted[i].coord;
        if (d0 < 2.8) continue;
        if (d0 > maxStepPx) break;
        const ov0 = Math.min(sorted[i].e, sorted[j].e) - Math.max(sorted[i].s, sorted[j].s);
        if (ov0 < Math.min(sorted[i].len, sorted[j].len) * 0.52) continue;

        const chain = [i, j];
        const spacings = [d0];
        let lastIdx = j;
        let meanSp = d0;

        for (let k = j + 1; k < sorted.length; k++) {
          const dk = sorted[k].coord - sorted[lastIdx].coord;
          if (dk > Math.min(maxStepPx + 1.2, meanSp * 1.48 + 2.0)) break;
          if (dk < Math.max(2.4, meanSp * 0.55)) continue;
          const ov =
            Math.min(sorted[lastIdx].e, sorted[k].e) - Math.max(sorted[lastIdx].s, sorted[k].s);
          if (ov < Math.min(sorted[lastIdx].len, sorted[k].len) * 0.48) continue;
          const ref = sorted[chain[0]];
          const ovRef = Math.min(ref.e, sorted[k].e) - Math.max(ref.s, sorted[k].s);
          if (ovRef < Math.min(ref.len, sorted[k].len) * 0.4) continue;

          chain.push(k);
          spacings.push(dk);
          meanSp = spacings.reduce((a, b) => a + b, 0) / spacings.length;
          lastIdx = k;
        }

        if (chain.length >= 6 && meanSp <= maxStepPx) {
          const variance =
            spacings.reduce((acc, s) => acc + (s - meanSp) * (s - meanSp), 0) / spacings.length;
          const cv = Math.sqrt(variance) / Math.max(1, meanSp);
          const score = chain.length * (1.2 - cv);
          if (cv <= 0.34 && score > bestScore) {
            bestChain = chain;
            bestMeanSp = meanSp;
            bestScore = score;
          }
        }
      }

      if (bestChain.length >= 6) {
        for (const idx of bestChain) used[idx] = 1;
        const items = bestChain.map((idx) => sorted[idx]);
        const cMin = items[0].coord;
        const cMax = items[items.length - 1].coord;
        const sMed = median(items.map((t) => t.s));
        const eMed = median(items.map((t) => t.e));
        const padAlong = Math.round(bestMeanSp * 1.1);

        const box: DetectedStairBox =
          flightOrientation === "h"
            ? {
                minX: clamp(Math.round(cMin - padAlong), 0, cropW - 1),
                maxX: clamp(Math.round(cMax + padAlong), 0, cropW - 1),
                minY: clamp(Math.round(sMed - 2), 0, cropH - 1),
                maxY: clamp(Math.round(eMed + 2), 0, cropH - 1),
                orientation: "h",
                treadCount: bestChain.length,
                meanSpacingPx: bestMeanSp,
              }
            : {
                minX: clamp(Math.round(sMed - 2), 0, cropW - 1),
                maxX: clamp(Math.round(eMed + 2), 0, cropW - 1),
                minY: clamp(Math.round(cMin - padAlong), 0, cropH - 1),
                maxY: clamp(Math.round(cMax + padAlong), 0, cropH - 1),
                orientation: "v",
                treadCount: bestChain.length,
                meanSpacingPx: bestMeanSp,
              };
        boxes.push(box);
      }
    }

    return boxes;
  };

  const vChains = findPeriodicChains(extractVerticalTreads(), "h");
  const hChains = findPeriodicChains(extractHorizontalTreads(), "v");
  const allRaw = [...vChains, ...hChains];
  if (allRaw.length === 0) return [];

  // Mở rộng vế thang chữ U nét đứt liền kề (quy chuẩn AutoCAD mặt cắt tầng 1: vế dưới vẽ nét liền, vế trên vẽ nét đứt
  // có cùng bước bậc `meanSpacingPx` nằm sát ngay cạnh vế nét liền!).
  const expandWithDashedReturnFlight = (box: DetectedStairBox) => {
    const sp = box.meanSpacingPx;
    if (sp < 2.6 || sp > 12) return;
    const isHorizTreads = box.orientation === "v";
    if (isHorizTreads) {
      const fw = box.maxX - box.minX + 1;
      if (fw < 14 || fw > cropW * 0.25) return;
      const candidates: Array<[number, number]> = [
        [Math.max(2, box.minX - fw - 4), Math.max(2, box.minX - 2)],
        [Math.min(cropW - 3, box.maxX + 2), Math.min(cropW - 3, box.maxX + fw + 4)],
      ];
      for (const [sx0, sx1] of candidates) {
        const sw = sx1 - sx0 + 1;
        if (sw < 14) continue;
        // Không bao giờ mở rộng xuyên qua một bức tường đặc nằm giữa vế thang và phòng kế bên!
        const borderX = sx1 < box.minX ? clamp(box.minX - 1, 0, cropW - 1) : clamp(box.maxX + 1, 0, cropW - 1);
        let wallBorderHits = 0;
        let wallBorderSpan = 0;
        for (let y = Math.max(0, box.minY); y <= Math.min(cropH - 1, box.maxY); y++) {
          wallBorderSpan += 1;
          if (
            wallDilated[y * cropW + borderX] ||
            (borderX > 0 && wallDilated[y * cropW + borderX - 1]) ||
            (borderX + 1 < cropW && wallDilated[y * cropW + borderX + 1])
          ) {
            wallBorderHits += 1;
          }
        }
        if (wallBorderSpan > 0 && wallBorderHits / wallBorderSpan >= 0.42) continue;
        const yLo = Math.max(3, box.minY - Math.round(sp * 1.5));
        const yHi = Math.min(cropH - 4, box.maxY + Math.round(sp * 4.5));
        const matchingRows: number[] = [];
        for (let y = yLo; y <= yHi; y++) {
          let darkCnt = 0;
          let validCnt = 0;
          let thinCnt = 0;
          for (let x = sx0; x <= sx1; x++) {
            const idx = y * cropW + x;
            if (!insideFootprint[idx] || wallDilated[idx]) continue;
            validCnt += 1;
            const lv = Math.min(
              cropLum[idx],
              cropLum[(y - 1) * cropW + x],
              cropLum[(y + 1) * cropW + x],
            );
            if (lv < treadLumThresh) {
              darkCnt += 1;
              if (cropLum[(y - 2) * cropW + x] >= 185 || cropLum[(y + 2) * cropW + x] >= 185) {
                thinCnt += 1;
              }
            }
          }
          if (validCnt >= sw * 0.6 && darkCnt >= validCnt * 0.28 && thinCnt >= darkCnt * 0.55) {
            matchingRows.push(y);
          }
        }
        // Gom các hàng kề nhau thành tâm nét đứt và đếm chuỗi cách đều ~sp
        const centers: number[] = [];
        for (const r of matchingRows) {
          if (centers.length === 0 || r - centers[centers.length - 1] > 2.5) {
            centers.push(r);
          } else {
            centers[centers.length - 1] = (centers[centers.length - 1] + r) / 2;
          }
        }
        let bestRun = 0;
        let runStart = 0;
        let runEnd = 0;
        for (let a = 0; a < centers.length; a++) {
          let cur = 1;
          let last = centers[a];
          for (let b = a + 1; b < centers.length; b++) {
            const d = centers[b] - last;
            if (d >= sp * 0.62 && d <= sp * 1.48) {
              cur += 1;
              last = centers[b];
            } else if (d > sp * 1.48) {
              break;
            }
          }
          if (cur > bestRun) {
            bestRun = cur;
            runStart = centers[a];
            runEnd = last;
          }
        }
        if (bestRun >= 4) {
          box.minX = Math.min(box.minX, sx0);
          box.maxX = Math.max(box.maxX, sx1);
          box.minY = Math.min(box.minY, clamp(Math.round(runStart - sp), 0, cropH - 1));
          box.maxY = Math.max(box.maxY, clamp(Math.round(runEnd + sp), 0, cropH - 1));
          box.treadCount += bestRun;
          break;
        }
      }
    } else {
      const fh = box.maxY - box.minY + 1;
      if (fh < 14 || fh > cropH * 0.25) return;
      const candidates: Array<[number, number]> = [
        [Math.max(2, box.minY - fh - 4), Math.max(2, box.minY - 2)],
        [Math.min(cropH - 3, box.maxY + 2), Math.min(cropH - 3, box.maxY + fh + 4)],
      ];
      for (const [sy0, sy1] of candidates) {
        const sh = sy1 - sy0 + 1;
        if (sh < 14) continue;
        // Không bao giờ mở rộng xuyên qua một bức tường đặc nằm giữa vế thang và phòng kế bên!
        const borderY = sy1 < box.minY ? clamp(box.minY - 1, 0, cropH - 1) : clamp(box.maxY + 1, 0, cropH - 1);
        let wallBorderHits = 0;
        let wallBorderSpan = 0;
        for (let x = Math.max(0, box.minX); x <= Math.min(cropW - 1, box.maxX); x++) {
          wallBorderSpan += 1;
          if (
            wallDilated[borderY * cropW + x] ||
            (borderY > 0 && wallDilated[(borderY - 1) * cropW + x]) ||
            (borderY + 1 < cropH && wallDilated[(borderY + 1) * cropW + x])
          ) {
            wallBorderHits += 1;
          }
        }
        if (wallBorderSpan > 0 && wallBorderHits / wallBorderSpan >= 0.42) continue;
        const xLo = Math.max(3, box.minX - Math.round(sp * 1.5));
        const xHi = Math.min(cropW - 4, box.maxX + Math.round(sp * 4.5));
        const matchingCols: number[] = [];
        for (let x = xLo; x <= xHi; x++) {
          let darkCnt = 0;
          let validCnt = 0;
          let thinCnt = 0;
          for (let y = sy0; y <= sy1; y++) {
            const idx = y * cropW + x;
            if (!insideFootprint[idx] || wallDilated[idx]) continue;
            validCnt += 1;
            const lv = Math.min(cropLum[idx], cropLum[idx - 1], cropLum[idx + 1]);
            if (lv < treadLumThresh) {
              darkCnt += 1;
              if (cropLum[idx - 2] >= 185 || cropLum[idx + 2] >= 185) thinCnt += 1;
            }
          }
          if (validCnt >= sh * 0.6 && darkCnt >= validCnt * 0.28 && thinCnt >= darkCnt * 0.55) {
            matchingCols.push(x);
          }
        }
        const centers: number[] = [];
        for (const c of matchingCols) {
          if (centers.length === 0 || c - centers[centers.length - 1] > 2.5) {
            centers.push(c);
          } else {
            centers[centers.length - 1] = (centers[centers.length - 1] + c) / 2;
          }
        }
        let bestRun = 0;
        let runStart = 0;
        let runEnd = 0;
        for (let a = 0; a < centers.length; a++) {
          let cur = 1;
          let last = centers[a];
          for (let b = a + 1; b < centers.length; b++) {
            const d = centers[b] - last;
            if (d >= sp * 0.62 && d <= sp * 1.48) {
              cur += 1;
              last = centers[b];
            } else if (d > sp * 1.48) {
              break;
            }
          }
          if (cur > bestRun) {
            bestRun = cur;
            runStart = centers[a];
            runEnd = last;
          }
        }
        if (bestRun >= 4) {
          box.minY = Math.min(box.minY, sy0);
          box.maxY = Math.max(box.maxY, sy1);
          box.minX = Math.min(box.minX, clamp(Math.round(runStart - sp), 0, cropW - 1));
          box.maxX = Math.max(box.maxX, clamp(Math.round(runEnd + sp), 0, cropW - 1));
          box.treadCount += bestRun;
          break;
        }
      }
    }
  };

  if (isLightLines) {
    for (const b of allRaw) {
      expandWithDashedReturnFlight(b);
    }
  }

  // Gom các nhánh cầu thang liền kề / giao nhau (thang chữ U, chữ L như Hopper ở BP1!)
  const merged: DetectedStairBox[] = [];
  const mergeGap = 16;
  for (const b of allRaw) {
    const existing = merged.find(
      (m) =>
        b.minX <= m.maxX + mergeGap &&
        b.maxX >= m.minX - mergeGap &&
        b.minY <= m.maxY + mergeGap &&
        b.maxY >= m.minY - mergeGap,
    );
    if (existing) {
      existing.minX = Math.min(existing.minX, b.minX);
      existing.minY = Math.min(existing.minY, b.minY);
      existing.maxX = Math.max(existing.maxX, b.maxX);
      existing.maxY = Math.max(existing.maxY, b.maxY);
      existing.treadCount += b.treadCount;
      existing.orientation =
        existing.maxX - existing.minX >= existing.maxY - existing.minY ? "h" : "v";
    } else {
      merged.push({ ...b });
    }
  }

  // Khớp cạnh hộp cầu thang vào tường bao/vách kề gần nhất (<= 15px) và lọc diện tích hợp lệ
  const hWalls = wallBands.filter((w) => w.axis === "h");
  const vWalls = wallBands.filter((w) => w.axis === "v");
  const snapTol = 15;

  const validated: DetectedStairBox[] = [];
  for (const b of merged) {
    for (const hw of hWalls) {
      if (hw.start <= b.maxX + 12 && hw.end >= b.minX - 12) {
        if (Math.abs(b.minY - hw.pos) <= snapTol) b.minY = hw.pos;
        if (Math.abs(b.maxY - hw.pos) <= snapTol) b.maxY = hw.pos;
      }
    }
    for (const vw of vWalls) {
      if (vw.start <= b.maxY + 12 && vw.end >= b.minY - 12) {
        if (Math.abs(b.minX - vw.pos) <= snapTol) b.minX = vw.pos;
        if (Math.abs(b.maxX - vw.pos) <= snapTol) b.maxX = vw.pos;
      }
    }

    const bw = b.maxX - b.minX + 1;
    const bh = b.maxY - b.minY + 1;
    const boxArea = bw * bh;
    if (bw < 16 || bh < 16) continue;
    if (boxArea < totalInside * 0.015 || boxArea > totalInside * 0.24) continue;

    // Xác minh nằm bên trong công trình (>= 65%)
    let inCount = 0;
    for (let y = b.minY; y <= b.maxY; y++) {
      const row = y * cropW;
      for (let x = b.minX; x <= b.maxX; x++) {
        if (insideFootprint[row + x]) inCount += 1;
      }
    }
    if (inCount / Math.max(1, boxArea) < 0.65) continue;

    b.orientation = bw >= bh ? "h" : "v";
    validated.push(b);
  }

  validated.sort((a, b) => b.treadCount - a.treadCount);
  if (validated.length <= 1) return validated;
  // Trên 1 tầng nhà ở thường chỉ có 1 cầu thang chính; chỉ giữ thang thứ 2 nếu thật sự sắc nét (>= 9 bậc & >= 70% thang chính)
  const top = validated[0];
  return validated.filter(
    (v, idx) => idx === 0 || (v.treadCount >= 9 && v.treadCount >= top.treadCount * 0.7),
  );
}

/**
 * Xoá nét bậc cầu thang & tay vịn MẢNH (<= 3px) bên trong lòng khoang thang khỏi mặt nạ tường TRƯỚC khi tách dải tường,
 * tuyệt đối BẢO TOÀN 100% tường đặc dày (>= 4px theo cả H & V), tường đen `boldMask`, tường bao màu & cột kết cấu!
 */
function suppressStairTreadsFromWallMask(
  cropMask: Uint8Array,
  cropBoldMask: Uint8Array,
  cropOuterMask: Uint8Array | null,
  cropColumns: DetectedStructuralColumn[],
  preWallStairs: DetectedStairBox[],
  cropW: number,
  cropH: number,
): Uint8Array {
  if (preWallStairs.length === 0) return cropMask;
  const out = new Uint8Array(cropMask);
  const colProtect = new Uint8Array(cropW * cropH);
  for (const c of cropColumns) {
    for (let y = Math.max(0, c.minY - 2); y <= Math.min(cropH - 1, c.maxY + 2); y++) {
      const row = y * cropW;
      for (let x = Math.max(0, c.minX - 2); x <= Math.min(cropW - 1, c.maxX + 2); x++) {
        colProtect[row + x] = 1;
      }
    }
  }
  const edgeProtect = 7;
  for (const sb of preWallStairs) {
    const x0 = clamp(sb.minX + 3, edgeProtect, cropW - 1 - edgeProtect);
    const x1 = clamp(sb.maxX - 3, edgeProtect, cropW - 1 - edgeProtect);
    const y0 = clamp(sb.minY + 3, edgeProtect, cropH - 1 - edgeProtect);
    const y1 = clamp(sb.maxY - 3, edgeProtect, cropH - 1 - edgeProtect);
    if (x1 <= x0 || y1 <= y0) continue;
    for (let y = y0; y <= y1; y++) {
      const row = y * cropW;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        if (!cropMask[idx] || colProtect[idx] || cropBoldMask[idx] || cropOuterMask?.[idx]) continue;
        // Đo bề dày thực tại pixel (x, y) — chỉ xoá nét mảnh (<= 3px), giữ nguyên mọi bức tường dày >= 4px!
        let hRun = 1;
        for (let dx = 1; dx <= 4 && x - dx >= 0 && cropMask[row + x - dx]; dx++) hRun += 1;
        for (let dx = 1; dx <= 4 && x + dx < cropW && cropMask[row + x + dx]; dx++) hRun += 1;
        let vRun = 1;
        for (let dy = 1; dy <= 4 && y - dy >= 0 && cropMask[(y - dy) * cropW + x]; dy++) vRun += 1;
        for (let dy = 1; dy <= 4 && y + dy < cropH && cropMask[(y + dy) * cropW + x]; dy++) vRun += 1;
        if (hRun >= 4 && vRun >= 4) continue;
        out[idx] = 0;
      }
    }
  }
  return out;
}

/**
 * Mở rộng nhãn phòng (multi-source wave-front BFS) vào đúng đường tim tường giữa 2 phòng
 * để mọi đa giác phòng tiếp giáp khít 100% — KHÔNG có khe hở và KHÔNG chồng lấp!
 */
function expandLabelsToWallCenterlines(
  labelGrid: Int16Array,
  cropW: number,
  cropH: number,
  maxSteps = 8,
): Int16Array {
  const expanded = new Int16Array(labelGrid);
  const dist = new Int8Array(cropW * cropH);
  dist.fill(-1);
  const queue = new Int32Array(cropW * cropH);
  let head = 0;
  let tail = 0;

  for (let y = 0; y < cropH; y++) {
    const row = y * cropW;
    for (let x = 0; x < cropW; x++) {
      const idx = row + x;
      if (expanded[idx] <= 0) continue;
      if (
        (x > 0 && expanded[idx - 1] === -1) ||
        (x + 1 < cropW && expanded[idx + 1] === -1) ||
        (y > 0 && expanded[idx - cropW] === -1) ||
        (y + 1 < cropH && expanded[idx + cropW] === -1)
      ) {
        dist[idx] = 0;
        queue[tail++] = idx;
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    if (d >= maxSteps) continue;
    const lid = expanded[cur];
    const cx = cur % cropW;
    const cy = (cur - cx) / cropW;

    const tryStep = (nIdx: number) => {
      if (expanded[nIdx] === -1) {
        expanded[nIdx] = lid;
        dist[nIdx] = d + 1;
        queue[tail++] = nIdx;
      }
    };
    if (cx > 0) tryStep(cur - 1);
    if (cx + 1 < cropW) tryStep(cur + 1);
    if (cy > 0) tryStep(cur - cropW);
    if (cy + 1 < cropH) tryStep(cur + cropW);
  }

  return expanded;
}

/**
 * Trích xuất đa giác trực giao sạch từ lưới nhãn cho 1 vùng `labelId`
 * (Grid-Edge Contour Tracing -> Merge collinear -> Remove tiny stair-step jogs).
 */
function traceOrthogonalPolygonPx(
  grid: Int16Array,
  cropW: number,
  cropH: number,
  targetLabel: number,
  minJogPx: number,
): BlueprintPoint2D[] | null {
  const stride = cropW + 1;
  // Map mỗi đỉnh (vy*stride + vx) -> danh sách cạnh hướng ra [nextVertex, dir(0=R,1=D,2=L,3=U)]
  const outEdges = new Map<number, Array<{ to: number; dir: number; used: boolean }>>();

  const addEdge = (x0: number, y0: number, x1: number, y1: number, dir: number) => {
    const u = y0 * stride + x0;
    const v = y1 * stride + x1;
    let list = outEdges.get(u);
    if (!list) {
      list = [];
      outEdges.set(u, list);
    }
    list.push({ to: v, dir, used: false });
  };

  for (let y = 0; y < cropH; y++) {
    const row = y * cropW;
    for (let x = 0; x < cropW; x++) {
      if (grid[row + x] !== targetLabel) continue;
      if (y === 0 || grid[(y - 1) * cropW + x] !== targetLabel) {
        addEdge(x, y, x + 1, y, 0);
      }
      if (x === cropW - 1 || grid[row + x + 1] !== targetLabel) {
        addEdge(x + 1, y, x + 1, y + 1, 1);
      }
      if (y === cropH - 1 || grid[(y + 1) * cropW + x] !== targetLabel) {
        addEdge(x + 1, y + 1, x, y + 1, 2);
      }
      if (x === 0 || grid[row + x - 1] !== targetLabel) {
        addEdge(x, y + 1, x, y, 3);
      }
    }
  }

  if (outEdges.size === 0) return null;

  let bestLoop: BlueprintPoint2D[] | null = null;
  let bestArea = 0;

  for (const [startV, edges] of outEdges.entries()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      const loop: BlueprintPoint2D[] = [];
      let curV = startV;
      let curEdge: { to: number; dir: number; used: boolean } | undefined = startEdge;
      let guard = 0;
      const maxSteps = outEdges.size * 4 + 8;

      while (curEdge && !curEdge.used && guard < maxSteps) {
        guard += 1;
        curEdge.used = true;
        const vx = curV % stride;
        const vy = (curV - vx) / stride;
        loop.push({ x: vx, y: vy });
        const prevDir: number = curEdge.dir;
        curV = curEdge.to;
        if (curV === startV) break;

        const nextList = outEdges.get(curV);
        if (!nextList) break;
        const avail = nextList.filter((e) => !e.used);
        if (avail.length === 0) break;
        if (avail.length === 1) {
          curEdge = avail[0];
        } else {
          // Ưu tiên rẽ phải trước để không tạo vòng số 8 tại đỉnh chạm chéo
          const prefOrder: number[] = [(prevDir + 1) % 4, prevDir, (prevDir + 3) % 4, (prevDir + 2) % 4];
          curEdge = avail.find((e) => e.dir === prefOrder[0]) ??
            avail.find((e) => e.dir === prefOrder[1]) ??
            avail.find((e) => e.dir === prefOrder[2]) ??
            avail[0];
        }
      }

      if (loop.length >= 4) {
        const area = computePolygonAreaM2(loop);
        if (area > bestArea) {
          bestArea = area;
          bestLoop = loop;
        }
      }
    }
  }

  if (!bestLoop) return null;
  return simplifyOrthogonalPolygon(bestLoop, minJogPx);
}

function mergeCollinearVertices(pts: BlueprintPoint2D[], eps = 1e-3): BlueprintPoint2D[] {
  let cur = pts.slice();
  let changed = true;
  let guard = 0;
  while (changed && cur.length >= 3 && guard < 24) {
    changed = false;
    guard += 1;

    // Bước 1: Khử trùng đỉnh liên tiếp tuần tự (so với đỉnh cuối đã giữ, KHÔNG xóa kép 2 đầu góc!)
    const dedup: BlueprintPoint2D[] = [];
    for (const p of cur) {
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > eps) {
        dedup.push(p);
      } else {
        changed = true;
      }
    }
    while (
      dedup.length >= 2 &&
      Math.hypot(dedup[0].x - dedup[dedup.length - 1].x, dedup[0].y - dedup[dedup.length - 1].y) <=
        eps
    ) {
      dedup.pop();
      changed = true;
    }
    if (dedup.length < 3) return dedup;

    // Bước 2: Bỏ các đỉnh thẳng hàng (cùng X hoặc cùng Y) hoặc gai quay ngược 180°
    const next: BlueprintPoint2D[] = [];
    const n = dedup.length;
    for (let i = 0; i < n; i++) {
      const a = dedup[(i - 1 + n) % n];
      const b = dedup[i];
      const c = dedup[(i + 1) % n];
      const sameX = Math.abs(a.x - b.x) <= eps && Math.abs(b.x - c.x) <= eps;
      const sameY = Math.abs(a.y - b.y) <= eps && Math.abs(b.y - c.y) <= eps;
      if (sameX || sameY) {
        changed = true;
        continue;
      }
      next.push(b);
    }
    cur = next;
  }
  return cur;
}

/**
 * Loại bỏ các nấc bậc thang nhỏ (< minJogPx) trên biên đa giác trực giao nhưng vẫn bảo toàn
 * hoàn hảo hình chữ L / hốc WC thật và bảo đảm 100% mọi cạnh luôn vuông góc (không bao giờ chéo)!
 */
function simplifyOrthogonalPolygon(pts: BlueprintPoint2D[], minJogPx: number): BlueprintPoint2D[] {
  let cur = mergeCollinearVertices(pts, 0.25);

  for (let iter = 0; iter < 64 && cur.length > 4; iter++) {
    let shortestIdx = -1;
    let shortestLen = minJogPx;

    const n = cur.length;
    for (let i = 0; i < n; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      const isOrtho = Math.abs(a.x - b.x) <= 0.25 || Math.abs(a.y - b.y) <= 0.25;
      if (!isOrtho) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < shortestLen) {
        shortestLen = len;
        shortestIdx = i;
      }
    }

    if (shortestIdx === -1) break;

    const prevIdx = (shortestIdx - 1 + n) % n;
    const aIdx = shortestIdx;
    const bIdx = (shortestIdx + 1) % n;
    const nextIdx = (shortestIdx + 2) % n;

    const pPrev = cur[prevIdx];
    const pA = cur[aIdx];
    const pB = cur[bIdx];
    const pNext = cur[nextIdx];

    const isShortHoriz = Math.abs(pA.y - pB.y) <= 0.25;
    if (isShortHoriz) {
      // Xác minh 2 cạnh kề là cạnh dọc
      if (Math.abs(pPrev.x - pA.x) > 0.25 || Math.abs(pNext.x - pB.x) > 0.25) break;
      const lenPrev = Math.abs(pA.y - pPrev.y);
      const lenNext = Math.abs(pNext.y - pB.y);
      if (lenPrev >= lenNext) {
        cur[bIdx] = { x: pA.x, y: pB.y };
        cur[nextIdx] = { x: pA.x, y: pNext.y };
      } else {
        cur[aIdx] = { x: pB.x, y: pA.y };
        cur[prevIdx] = { x: pB.x, y: pPrev.y };
      }
    } else {
      // Xác minh 2 cạnh kề là cạnh ngang
      if (Math.abs(pPrev.y - pA.y) > 0.25 || Math.abs(pNext.y - pB.y) > 0.25) break;
      const lenPrev = Math.abs(pA.x - pPrev.x);
      const lenNext = Math.abs(pNext.x - pB.x);
      if (lenPrev >= lenNext) {
        cur[bIdx] = { x: pB.x, y: pA.y };
        cur[nextIdx] = { x: pNext.x, y: pA.y };
      } else {
        cur[aIdx] = { x: pA.x, y: pB.y };
        cur[prevIdx] = { x: pPrev.x, y: pB.y };
      }
    }

    cur = mergeCollinearVertices(cur, 0.25);
  }

  return cur;
}

/**
 * Flood-fill ngoại thất, phát hiện cầu thang song song, trích xuất từng vùng phòng & đa giác trực giao thật
 * (`room.polygon`) đảm bảo 0% chồng lấp (PN 2 ôm gọn WC2, Phòng khách ôm gọn Cầu thang!).
 */
function segmentRoomsAndFootprint(
  barrierGrid: Uint8Array,
  wallBands: RawWallBand[],
  cropLum: Uint8Array,
  cropBoldMask: Uint8Array,
  candidateDoors: CandidateDoorGap[],
  cropW: number,
  cropH: number,
  isLightLines: boolean,
  isAutoCadGray = false,
  cropColumns: DetectedStructuralColumn[] = [],
  preWallStairBoxes: DetectedStairBox[] = [],
): {
  labelGrid: Int16Array;
  expandedGrid: Int16Array;
  regions: DetectedRegion[];
  footprintMask: number[][];
  concaveTerrace: DetectedRegion | null;
  stairBoxes: DetectedStairBox[];
} {
  const pw = cropW + 2;
  const ph = cropH + 2;
  const padded = new Int16Array(pw * ph);

  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      if (barrierGrid[y * cropW + x]) {
        padded[(y + 1) * pw + (x + 1)] = -1;
      }
    }
  }

  const queue = new Int32Array(pw * ph);
  let head = 0;
  let tail = 0;
  padded[0] = -2;
  queue[tail++] = 0;

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % pw;
    const cy = (cur - cx) / pw;
    if (cx > 0 && padded[cur - 1] === 0) {
      padded[cur - 1] = -2;
      queue[tail++] = cur - 1;
    }
    if (cx + 1 < pw && padded[cur + 1] === 0) {
      padded[cur + 1] = -2;
      queue[tail++] = cur + 1;
    }
    if (cy > 0 && padded[cur - pw] === 0) {
      padded[cur - pw] = -2;
      queue[tail++] = cur - pw;
    }
    if (cy + 1 < ph && padded[cur + pw] === 0) {
      padded[cur + pw] = -2;
      queue[tail++] = cur + pw;
    }
  }

  // Mặt nạ toàn bộ nội thất công trình (1 = trong nhà, 0 = ngoài trời)
  const insideFootprint = new Uint8Array(cropW * cropH);
  let exteriorPxCount = 0;
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      if (padded[(y + 1) * pw + (x + 1)] === -2) {
        exteriorPxCount += 1;
      } else {
        insideFootprint[y * cropW + x] = 1;
      }
    }
  }

  // FootprintMask thô (24×18)
  const maskCols = 24;
  const maskRows = 18;
  const footprintMask: number[][] = [];
  for (let r = 0; r < maskRows; r++) {
    const rowArr: number[] = [];
    const y0 = Math.floor((r * cropH) / maskRows);
    const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * cropH) / maskRows));
    for (let c = 0; c < maskCols; c++) {
      const x0 = Math.floor((c * cropW) / maskCols);
      const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * cropW) / maskCols));
      let inside = 0;
      let total = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          total += 1;
          if (insideFootprint[yy * cropW + xx]) inside += 1;
        }
      }
      rowArr.push(inside * 2 >= total ? 1 : 0);
    }
    footprintMask.push(rowArr);
  }

  // Phát hiện cầu thang song song trên vùng bên trong công trình (kết hợp với kết quả tiền tách tường!)
  const postWallStairs = detectStaircaseRegions(
    cropLum,
    cropBoldMask,
    wallBands,
    insideFootprint,
    cropW,
    cropH,
    isLightLines || isAutoCadGray,
  );
  const stairBoxes: DetectedStairBox[] = postWallStairs.slice();
  if (preWallStairBoxes.length > 0) {
    const hWallsS = wallBands.filter((w) => w.axis === "h");
    const vWallsS = wallBands.filter((w) => w.axis === "v");
    const totalInsidePx = Math.max(1, countMaskPixels(insideFootprint));
    for (const pre of preWallStairBoxes) {
      const alreadyMatched = stairBoxes.some(
        (p) =>
          pre.minX <= p.maxX + 12 &&
          pre.maxX >= p.minX - 12 &&
          pre.minY <= p.maxY + 12 &&
          pre.maxY >= p.minY - 12,
      );
      if (alreadyMatched) continue;
      const b: DetectedStairBox = { ...pre };
      for (const hw of hWallsS) {
        if (hw.start <= b.maxX + 12 && hw.end >= b.minX - 12) {
          if (Math.abs(b.minY - hw.pos) <= 18) b.minY = hw.pos;
          if (Math.abs(b.maxY - hw.pos) <= 18) b.maxY = hw.pos;
        }
      }
      for (const vw of vWallsS) {
        if (vw.start <= b.maxY + 12 && vw.end >= b.minY - 12) {
          if (Math.abs(b.minX - vw.pos) <= 18) b.minX = vw.pos;
          if (Math.abs(b.maxX - vw.pos) <= 18) b.maxX = vw.pos;
        }
      }
      const bw = b.maxX - b.minX + 1;
      const bh = b.maxY - b.minY + 1;
      const boxArea = bw * bh;
      if (bw < 16 || bh < 16 || boxArea < totalInsidePx * 0.015 || boxArea > totalInsidePx * 0.24) {
        continue;
      }
      let inCnt = 0;
      for (let y = b.minY; y <= b.maxY; y++) {
        const row = y * cropW;
        for (let x = b.minX; x <= b.maxX; x++) {
          if (insideFootprint[row + x]) inCnt += 1;
        }
      }
      if (inCnt / Math.max(1, boxArea) >= 0.65) {
        b.orientation = bw >= bh ? "h" : "v";
        stairBoxes.push(b);
      }
    }
  }

  // Phát hiện vùng sân vườn / Terrace chữ L lõm ngoài trời (KÈM KHIÊN CHỐNG RÒ RỈ ANTI-LEAK TERRACE GUARD!)
  // Tuyệt đối không bao giờ gán nhầm vùng rò rỉ > 45% khung nhà hoặc vùng ôm cầu thang/cột nội thất làm Terrace!
  let concaveTerrace: DetectedRegion | null = null;
  if (exteriorPxCount >= cropW * cropH * 0.06) {
    const extVis = new Uint8Array(cropW * cropH);
    interface ExtComp {
      pixels: number[];
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
      sumX: number;
      sumY: number;
      fill: number;
    }
    let bestNotch: ExtComp | null = null;
    let bestPorch: ExtComp | null = null;

    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const idx = y * cropW + x;
        if (extVis[idx] || padded[(y + 1) * pw + (x + 1)] !== -2) continue;
        let qh = 0;
        let qt = 0;
        extVis[idx] = 1;
        queue[qt++] = idx;
        const pix: number[] = [];
        let minX = cropW;
        let minY = cropH;
        let maxX = 0;
        let maxY = 0;
        let sumX = 0;
        let sumY = 0;

        while (qh < qt) {
          const cur = queue[qh++];
          const cx = cur % cropW;
          const cy = (cur - cx) / cropW;
          pix.push(cur);
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          if (cx > 0 && !extVis[cur - 1] && padded[(cy + 1) * pw + cx] === -2) {
            extVis[cur - 1] = 1;
            queue[qt++] = cur - 1;
          }
          if (cx + 1 < cropW && !extVis[cur + 1] && padded[(cy + 1) * pw + cx + 2] === -2) {
            extVis[cur + 1] = 1;
            queue[qt++] = cur + 1;
          }
          if (cy > 0 && !extVis[cur - cropW] && padded[cy * pw + cx + 1] === -2) {
            extVis[cur - cropW] = 1;
            queue[qt++] = cur - cropW;
          }
          if (cy + 1 < cropH && !extVis[cur + cropW] && padded[(cy + 2) * pw + cx + 1] === -2) {
            extVis[cur + cropW] = 1;
            queue[qt++] = cur + cropW;
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const fill = pix.length / Math.max(1, bw * bh);
        const areaRatio = pix.length / Math.max(1, cropW * cropH);

        // Khiên chống rò rỉ: tuyệt đối loại vùng > 45% khung nhà hoặc bao bọc cầu thang / >= 2 cột kết cấu nội thất!
        const enclosesStair = stairBoxes.some((sb) => {
          const ovX = Math.max(0, Math.min(maxX, sb.maxX) - Math.max(minX, sb.minX));
          const ovY = Math.max(0, Math.min(maxY, sb.maxY) - Math.max(minY, sb.minY));
          const sbA = Math.max(1, (sb.maxX - sb.minX + 1) * (sb.maxY - sb.minY + 1));
          return (ovX * ovY) / sbA >= 0.25;
        });
        const interiorColsInNotch = cropColumns.filter(
          (c) =>
            c.cx >= minX + 12 &&
            c.cx <= maxX - 12 &&
            c.cy >= minY + 12 &&
            c.cy <= maxY - 12,
        ).length;
        if (areaRatio > 0.45 || enclosesStair || interiorColsInNotch >= 2) {
          continue;
        }

        const touchesLeft = minX <= 4;
        const touchesRight = maxX >= cropW - 5;
        const touchesTop = minY <= 4;
        const touchesBottom = maxY >= cropH - 5;
        const touchesPerpCorner = (touchesLeft || touchesRight) && (touchesTop || touchesBottom);

        if (
          areaRatio >= 0.12 &&
          areaRatio <= 0.45 &&
          bw >= cropW * 0.25 &&
          bh >= cropH * 0.25 &&
          fill >= 0.65 &&
          touchesPerpCorner &&
          (!bestNotch || pix.length > bestNotch.pixels.length)
        ) {
          bestNotch = { pixels: pix, minX, minY, maxX, maxY, sumX, sumY, fill };
        } else if (
          isAutoCadGray &&
          cropColumns.length >= 6 &&
          areaRatio >= 0.06 &&
          areaRatio <= 0.26 &&
          fill >= 0.62 &&
          (touchesLeft || touchesRight || touchesTop || touchesBottom)
        ) {
          // Tiền sảnh / Hiên có mái cột kết cấu (ví dụ khoảng giữa Trục 4 và Trục 5 có cột (5,A)-(5,C))
          const outerEdgeCols = cropColumns.filter((c) => {
            if (touchesRight && Math.abs(c.cx - maxX) <= 14 && c.cy >= minY - 10 && c.cy <= maxY + 10) return true;
            if (touchesLeft && Math.abs(c.cx - minX) <= 14 && c.cy >= minY - 10 && c.cy <= maxY + 10) return true;
            if (touchesTop && Math.abs(c.cy - minY) <= 14 && c.cx >= minX - 10 && c.cx <= maxX + 10) return true;
            if (touchesBottom && Math.abs(c.cy - maxY) <= 14 && c.cx >= minX - 10 && c.cx <= maxX + 10) return true;
            return false;
          }).length;
          if (outerEdgeCols >= 2 && (!bestPorch || pix.length > bestPorch.pixels.length)) {
            bestPorch = { pixels: pix, minX, minY, maxX, maxY, sumX, sumY, fill };
          }
        }
      }
    }

    const chosenOutdoor = bestNotch ?? bestPorch;
    const outdoorKind: "terrace" | "porch" = bestNotch ? "terrace" : "porch";
    if (chosenOutdoor) {
      const terraceGrid = new Int16Array(cropW * cropH);
      for (const p of chosenOutdoor.pixels) terraceGrid[p] = 999;
      const minJog = clamp(Math.round(Math.min(cropW, cropH) * 0.032), 4, 10);
      const tPoly = traceOrthogonalPolygonPx(terraceGrid, cropW, cropH, 999, minJog);
      concaveTerrace = {
        labelId: 999,
        pixelCount: chosenOutdoor.pixels.length,
        minX: chosenOutdoor.minX,
        minY: chosenOutdoor.minY,
        maxX: chosenOutdoor.maxX,
        maxY: chosenOutdoor.maxY,
        centroidX: chosenOutdoor.sumX / chosenOutdoor.pixels.length,
        centroidY: chosenOutdoor.sumY / chosenOutdoor.pixels.length,
        isOutdoorNotch: true,
        outdoorKind,
        polygonPx: tPoly ?? undefined,
        polyAreaPx: tPoly ? computePolygonAreaM2(tPoly) : chosenOutdoor.pixels.length,
      };
    }
  }

  // Trước khi flood-fill phòng: nếu cầu thang mở (không có tường vây 4 mặt, như BP2 T1 hoặc BP1 Hopper)
  // nằm gọn trong một không gian lớn mở, ta vạch đường ranh giới ảo trên `padded` (KHÔNG thêm tường đặc vào `customWalls`!)
  // để tách khoang cầu thang thành 1 phòng `circulation` riêng và phòng kế bên ôm đa giác sạch 0% chồng lấp!
  const floodGrid = new Int16Array(padded);
  // Flood-fill thử vòng 1 để xem mỗi cầu thang nằm trong phòng to hay đã có phòng riêng
  const probeGrid = new Int16Array(padded);
  let probeId = 1;
  const probeCounts = new Map<number, number>();
  for (let y = 1; y <= cropH; y++) {
    for (let x = 1; x <= cropW; x++) {
      const idx = y * pw + x;
      if (probeGrid[idx] !== 0) continue;
      const pid = probeId++;
      head = 0;
      tail = 0;
      probeGrid[idx] = pid;
      queue[tail++] = idx;
      let c = 0;
      while (head < tail) {
        const cur = queue[head++];
        c += 1;
        if (cur % pw > 0 && probeGrid[cur - 1] === 0) {
          probeGrid[cur - 1] = pid;
          queue[tail++] = cur - 1;
        }
        if ((cur % pw) + 1 < pw && probeGrid[cur + 1] === 0) {
          probeGrid[cur + 1] = pid;
          queue[tail++] = cur + 1;
        }
        if (cur >= pw && probeGrid[cur - pw] === 0) {
          probeGrid[cur - pw] = pid;
          queue[tail++] = cur - pw;
        }
        if (cur + pw < pw * ph && probeGrid[cur + pw] === 0) {
          probeGrid[cur + pw] = pid;
          queue[tail++] = cur + pw;
        }
      }
      probeCounts.set(pid, c);
    }
  }

  for (const sb of stairBoxes) {
    // Tìm phòng chứa phần lớn hộp cầu thang
    const hitCount = new Map<number, number>();
    let sbValidPx = 0;
    for (let y = sb.minY; y <= sb.maxY; y++) {
      for (let x = sb.minX; x <= sb.maxX; x++) {
        const pid = probeGrid[(y + 1) * pw + (x + 1)];
        if (pid > 0) {
          sbValidPx += 1;
          hitCount.set(pid, (hitCount.get(pid) ?? 0) + 1);
        }
      }
    }
    let dominantPid = 0;
    let dominantHits = 0;
    for (const [pid, cnt] of hitCount.entries()) {
      if (cnt > dominantHits) {
        dominantHits = cnt;
        dominantPid = pid;
      }
    }
    const parentArea = probeCounts.get(dominantPid) ?? 0;
    // Nếu khoang cầu thang nằm trong phòng mở lớn hơn nó >= 2.2x -> tách ranh giới ảo quanh hộp cầu thang!
    if (dominantPid > 0 && sbValidPx >= 120 && parentArea >= sbValidPx * 2.2) {
      const x0 = clamp(sb.minX, 0, cropW - 1);
      const x1 = clamp(sb.maxX, 0, cropW - 1);
      const y0 = clamp(sb.minY, 0, cropH - 1);
      const y1 = clamp(sb.maxY, 0, cropH - 1);
      for (let x = x0; x <= x1; x++) {
        if (floodGrid[(y0 + 1) * pw + (x + 1)] === 0) floodGrid[(y0 + 1) * pw + (x + 1)] = -1;
        if (floodGrid[(y1 + 1) * pw + (x + 1)] === 0) floodGrid[(y1 + 1) * pw + (x + 1)] = -1;
      }
      for (let y = y0; y <= y1; y++) {
        if (floodGrid[(y + 1) * pw + (x0 + 1)] === 0) floodGrid[(y + 1) * pw + (x0 + 1)] = -1;
        if (floodGrid[(y + 1) * pw + (x1 + 1)] === 0) floodGrid[(y + 1) * pw + (x1 + 1)] = -1;
      }
    }
  }

  // Flood-fill chính thức từng không gian phòng bên trong
  let nextLabel = 1;
  const rawComponents: Array<{ labelId: number; pixels: number[] }> = [];

  for (let y = 1; y <= cropH; y++) {
    for (let x = 1; x <= cropW; x++) {
      const startIdx = y * pw + x;
      if (floodGrid[startIdx] !== 0) continue;

      const labelId = nextLabel++;
      head = 0;
      tail = 0;
      floodGrid[startIdx] = labelId;
      queue[tail++] = startIdx;

      const pixels: number[] = [];
      while (head < tail) {
        const cur = queue[head++];
        const px = (cur % pw) - 1;
        const py = (cur - (cur % pw)) / pw - 1;
        pixels.push(py * cropW + px);

        if (cur % pw > 0 && floodGrid[cur - 1] === 0) {
          floodGrid[cur - 1] = labelId;
          queue[tail++] = cur - 1;
        }
        if ((cur % pw) + 1 < pw && floodGrid[cur + 1] === 0) {
          floodGrid[cur + 1] = labelId;
          queue[tail++] = cur + 1;
        }
        if (cur >= pw && floodGrid[cur - pw] === 0) {
          floodGrid[cur - pw] = labelId;
          queue[tail++] = cur - pw;
        }
        if (cur + pw < pw * ph && floodGrid[cur + pw] === 0) {
          floodGrid[cur + pw] = labelId;
          queue[tail++] = cur + pw;
        }
      }

      rawComponents.push({ labelId, pixels });
    }
  }

  const totalInteriorPx = rawComponents.reduce((acc, c) => acc + c.pixels.length, 0);
  // Ngưỡng phòng nhỏ vừa đủ giữ WC nhỏ (như Bathroom 24.90 ft² ≈ 1.4% hoặc WC1/WC2 ≈ 2.2%) nhưng bỏ tủ âm tường bé xíu (< 1.1%)
  const minRoomPx = Math.max(95, Math.round(totalInteriorPx * 0.0115));

  const measurePixels = (pix: number[]) => {
    let minX = cropW;
    let minY = cropH;
    let maxX = 0;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    for (const p of pix) {
      const x = p % cropW;
      const y = (p - x) / cropW;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const fill = pix.length / Math.max(1, bw * bh);
    return { minX, minY, maxX, maxY, bw, bh, sumX, sumY, fill };
  };

  // Chỉ tách 1 không gian MỞ RẤT LỚN (ví dụ Bếp + Phòng khách liền mạch hình chữ L chiếm > 28% nhà và kéo dài ngang góc lõm L của nhà!)
  // Tuyệt đối KHÔNG băm nát các phòng chữ L bọc quanh WC như PN 2 ôm WC2!
  const hExtAxes = Array.from(
    new Set(
      wallBands
        .filter((b) => b.axis === "h" && (b.isTintedOuter || b.end - b.start >= cropW * 0.25))
        .map((b) => b.pos),
    ),
  );
  const vExtAxes = Array.from(
    new Set(
      wallBands
        .filter((b) => b.axis === "v" && (b.isTintedOuter || b.end - b.start >= cropH * 0.25))
        .map((b) => b.pos),
    ),
  );

  // Gom trục lưới cột kết cấu H/V cho chế độ AutoCAD xám (dùng để phân tách không gian mở liên thông
  // như Phòng bếp+Ăn | Sảnh thang | Phòng khách dọc đúng trục cột kết cấu có vách/cầu thang đồng trục!).
  const clusterColAxes = (vals: number[]): number[] => {
    if (vals.length === 0) return [];
    const sorted = vals.slice().sort((a, b) => a - b);
    const groups: number[][] = [];
    for (const v of sorted) {
      const last = groups[groups.length - 1];
      if (!last || v - last[last.length - 1] > 12) {
        groups.push([v]);
      } else {
        last.push(v);
      }
    }
    return groups
      .filter((g) => g.length >= 2)
      .map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length));
  };
  const reinforcedColAxesX =
    isAutoCadGray && cropColumns.length >= 6
      ? clusterColAxes(cropColumns.map((c) => c.cx)).filter(
          (vx) =>
            wallBands.some(
              (w) => w.axis === "v" && w.end - w.start >= 22 && Math.abs(w.pos - vx) <= 9,
            ) ||
            stairBoxes.some((sb) => Math.abs(sb.minX - vx) <= 12 || Math.abs(sb.maxX - vx) <= 12),
        )
      : [];
  const reinforcedColAxesY =
    isAutoCadGray && cropColumns.length >= 6
      ? clusterColAxes(cropColumns.map((c) => c.cy)).filter((hy) =>
          wallBands.some(
            (w) => w.axis === "h" && w.end - w.start >= 24 && Math.abs(w.pos - hy) <= 9,
          ),
        )
      : [];

  const splitOpenPlanByColumnGrid = (pix: number[], depth: number): number[][] => {
    if (depth >= 2) return [pix];
    const m = measurePixels(pix);
    const share = pix.length / Math.max(1, totalInteriorPx);
    // Dừng tách khi khoang đã đủ gọn (dưới 25% diện tích hoặc hình chữ nhật gọn ở cấp 2)
    if (share < 0.25) return [pix];
    if (depth === 1 && share < 0.42 && m.fill >= 0.85 && Math.max(m.bw, m.bh) / Math.max(1, Math.min(m.bw, m.bh)) < 1.35) {
      return [pix];
    }

    let bestScore = -1;
    let bestSplit: [number[], number[]] | null = null;

    const candidates: Array<{ axis: "x" | "y"; cutVal: number }> = [
      ...reinforcedColAxesX.map((cutVal) => ({ axis: "x" as const, cutVal })),
      ...reinforcedColAxesY.map((cutVal) => ({ axis: "y" as const, cutVal })),
    ];

    for (const { axis, cutVal } of candidates) {
      const spanMin = axis === "x" ? m.minX : m.minY;
      const spanMax = axis === "x" ? m.maxX : m.maxY;
      const spanLen = spanMax - spanMin + 1;
      if (cutVal <= spanMin + spanLen * 0.16 || cutVal >= spanMax - spanLen * 0.16) continue;
      const a: number[] = [];
      const b: number[] = [];
      for (const p of pix) {
        const coord = axis === "x" ? p % cropW : (p - (p % cropW)) / cropW;
        (coord < cutVal ? a : b).push(p);
      }
      if (a.length < totalInteriorPx * 0.08 || b.length < totalInteriorPx * 0.08) continue;
      const ma = measurePixels(a);
      const mb = measurePixels(b);
      if (Math.min(ma.bw, ma.bh) < 22 || Math.min(mb.bw, mb.bh) < 22) continue;
      const weightedFill = (ma.fill * a.length + mb.fill * b.length) / pix.length;
      const fillGain = weightedFill - m.fill;
      const alignsStair = stairBoxes.some((sb) =>
        axis === "x"
          ? Math.abs(sb.minX - cutVal) <= 12 || Math.abs(sb.maxX - cutVal) <= 12
          : Math.abs(sb.minY - cutVal) <= 12 || Math.abs(sb.maxY - cutVal) <= 12,
      );
      const alignsWall = wallBands.some((w) =>
        axis === "x"
          ? w.axis === "v" && Math.abs(w.pos - cutVal) <= 9
          : w.axis === "h" && Math.abs(w.pos - cutVal) <= 9,
      );
      const isElongated = Math.max(m.bw, m.bh) / Math.max(1, Math.min(m.bw, m.bh)) >= 1.25;
      // Chỉ chấp nhận nhát cắt kiến trúc nếu tăng mạnh độ vuông vắn (khử hình chữ L/T) HOẶC cắt ngang khoang kéo dài dọc trục cột chạm cầu thang/vách!
      if (fillGain >= 0.07 || (isElongated && alignsWall && alignsStair)) {
        const score = weightedFill + fillGain * 2.5 + (alignsStair ? 0.18 : 0) + (alignsWall ? 0.12 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestSplit = [a, b];
        }
      }
    }

    if (!bestSplit) return [pix];
    const [partA, partB] = bestSplit;
    return [
      ...splitOpenPlanByColumnGrid(partA, depth + 1),
      ...splitOpenPlanByColumnGrid(partB, depth + 1),
    ];
  };

  const splitGiantOpenPlanOnly = (pix: number[]): number[][] => {
    if (pix.length < totalInteriorPx * 0.28) return [pix];
    const m = measurePixels(pix);
    // Nếu có góc lõm Terrace chữ L (không phải hiên dọc mặt tiền), đường ngang cạnh trên của Terrace là ranh giới tự nhiên giữa Bếp & Phòng khách!
    if (concaveTerrace && concaveTerrace.outdoorKind !== "porch") {
      const cutCandidatesY = [concaveTerrace.minY, ...hExtAxes];
      for (const hy of cutCandidatesY) {
        if (hy <= m.minY + m.bh * 0.22 || hy >= m.maxY - m.bh * 0.22) continue;
        const top: number[] = [];
        const bot: number[] = [];
        for (const p of pix) {
          const y = (p - (p % cropW)) / cropW;
          if (y < hy) top.push(p);
          else bot.push(p);
        }
        if (top.length >= totalInteriorPx * 0.08 && bot.length >= totalInteriorPx * 0.1) {
          return [top, bot];
        }
      }
    }
    // Trong bản vẽ AutoCAD có lưới cột kết cấu rõ ràng: tách không gian mở siêu lớn dọc trục cột kết cấu có vách/cầu thang đồng trục!
    if (
      isAutoCadGray &&
      pix.length >= totalInteriorPx * 0.36 &&
      (reinforcedColAxesX.length > 0 || reinforcedColAxesY.length > 0)
    ) {
      const colParts = splitOpenPlanByColumnGrid(pix, 0);
      if (colParts.length >= 2) return colParts;
    }
    // Nếu không có Terrace nhưng một vùng chữ L cực đại (fill < 0.72) kéo ngang qua góc tường lớn -> tách 1 lần sạch
    if (m.fill < 0.72) {
      let bestScore = m.fill + 0.12;
      let bestSplit: [number[], number[]] | null = null;
      for (const vx of vExtAxes) {
        if (vx <= m.minX + m.bw * 0.2 || vx >= m.maxX - m.bw * 0.2) continue;
        const a: number[] = [];
        const b: number[] = [];
        for (const p of pix) (p % cropW < vx ? a : b).push(p);
        if (a.length < totalInteriorPx * 0.1 || b.length < totalInteriorPx * 0.1) continue;
        const ma = measurePixels(a);
        const mb = measurePixels(b);
        const score = (ma.fill * a.length + mb.fill * b.length) / pix.length;
        if (score > bestScore) {
          bestScore = score;
          bestSplit = [a, b];
        }
      }
      for (const hy of hExtAxes) {
        if (hy <= m.minY + m.bh * 0.2 || hy >= m.maxY - m.bh * 0.2) continue;
        const a: number[] = [];
        const b: number[] = [];
        for (const p of pix) ((p - (p % cropW)) / cropW < hy ? a : b).push(p);
        if (a.length < totalInteriorPx * 0.1 || b.length < totalInteriorPx * 0.1) continue;
        const ma = measurePixels(a);
        const mb = measurePixels(b);
        const score = (ma.fill * a.length + mb.fill * b.length) / pix.length;
        if (score > bestScore) {
          bestScore = score;
          bestSplit = [a, b];
        }
      }
      if (bestSplit) return bestSplit;
    }
    return [pix];
  };

  const labelGrid = new Int16Array(cropW * cropH);
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const val = floodGrid[(y + 1) * pw + (x + 1)];
      labelGrid[y * cropW + x] = val === -2 ? 0 : val === -1 ? -1 : 0;
    }
  }

  // Lọc tủ âm tường / hốc siêu hẹp (như tủ quần áo X trong Bedroom 133/170 hoặc tủ áo nhỏ < 1.2% diện tích / siêu mảnh)
  const keptPixelSets: Array<{ lid: number; pixels: number[]; m: ReturnType<typeof measurePixels> }> = [];
  let assignedLabel = 1;

  for (const comp of rawComponents) {
    if (comp.pixels.length < minRoomPx) continue;
    const subParts = splitGiantOpenPlanOnly(comp.pixels);
    for (const part of subParts) {
      if (part.length < minRoomPx) continue;
      const m = measurePixels(part);
      const minSidePx = Math.min(m.bw, m.bh);
      // Bỏ khe siêu hẹp giống tủ âm tường / kệ TV (dưới 10px, hoặc < 13px trong AutoCAD xám)
      if (minSidePx < (isAutoCadGray ? 13 : 10)) continue;
      if (isAutoCadGray && part.length < totalInteriorPx * 0.018 && minSidePx < 20) continue;
      if (minSidePx < Math.min(cropW, cropH) * 0.055 && part.length < totalInteriorPx * 0.024) {
        continue;
      }
      const lid = assignedLabel++;
      for (const p of part) labelGrid[p] = lid;
      keptPixelSets.push({ lid, pixels: part, m });
    }
  }

  // Hợp nhất các ô nhỏ bị loại bỏ (như hốc tủ quần áo) vào phòng kề lớn hơn trên `labelGrid` -> coi như tường để BFS mở rộng phủ sạch!
  for (let i = 0; i < labelGrid.length; i++) {
    if (insideFootprint[i] && labelGrid[i] === 0) {
      labelGrid[i] = -1;
    }
  }

  // Giữ tối đa 14 phòng lớn nhất
  keptPixelSets.sort((a, b) => b.pixels.length - a.pixels.length);
  const topSets = keptPixelSets.slice(0, 14);
  const topSetIds = new Set(topSets.map((s) => s.lid));
  if (topSets.length < keptPixelSets.length) {
    for (let i = 0; i < labelGrid.length; i++) {
      if (labelGrid[i] > 0 && !topSetIds.has(labelGrid[i])) {
        labelGrid[i] = -1;
      }
    }
  }

  // Mở rộng nhãn tới đúng tim tường giữa các phòng -> trích xuất đa giác trực giao sạch 0 chồng lấp!
  const expandedGrid = expandLabelsToWallCenterlines(labelGrid, cropW, cropH, 9);
  const minJogPx = clamp(Math.round(Math.min(cropW, cropH) * 0.03), 4, 10);

  const finalRegions: DetectedRegion[] = [];
  for (const item of topSets) {
    const polyPx = traceOrthogonalPolygonPx(expandedGrid, cropW, cropH, item.lid, minJogPx);
    const polyAreaPx = polyPx ? computePolygonAreaM2(polyPx) : item.pixels.length;

    // Kiểm tra trùng khớp với hộp cầu thang đã phát hiện
    let isStaircase = false;
    let stairOrientation: "h" | "v" | undefined;
    for (const sb of stairBoxes) {
      let overlapPx = 0;
      for (const p of item.pixels) {
        const x = p % cropW;
        const y = (p - x) / cropW;
        if (x >= sb.minX - 2 && x <= sb.maxX + 2 && y >= sb.minY - 2 && y <= sb.maxY + 2) {
          overlapPx += 1;
        }
      }
      const sbArea = Math.max(1, (sb.maxX - sb.minX + 1) * (sb.maxY - sb.minY + 1));
      if (overlapPx >= item.pixels.length * 0.34 || overlapPx >= sbArea * 0.55) {
        isStaircase = true;
        stairOrientation = sb.orientation;
        break;
      }
    }

    // Kiểm tra tiếp giáp cửa cuốn Gara rộng
    let hasGaragePortal = false;
    for (const cd of candidateDoors) {
      if (!cd.isGaragePortal) continue;
      const midAlong = Math.round((cd.startPx + cd.endPx) / 2);
      for (const off of [8, 16, 24]) {
        const x = cd.orientation === "h" ? clamp(midAlong, 0, cropW - 1) : clamp(cd.posPx + off, 0, cropW - 1);
        const y = cd.orientation === "h" ? clamp(cd.posPx + off, 0, cropH - 1) : clamp(midAlong, 0, cropH - 1);
        const x2 = cd.orientation === "h" ? clamp(midAlong, 0, cropW - 1) : clamp(cd.posPx - off, 0, cropW - 1);
        const y2 = cd.orientation === "h" ? clamp(cd.posPx - off, 0, cropH - 1) : clamp(midAlong, 0, cropH - 1);
        if (expandedGrid[y * cropW + x] === item.lid || expandedGrid[y2 * cropW + x2] === item.lid) {
          hasGaragePortal = true;
          break;
        }
      }
    }

    // Mật độ nét vẽ bên trong phòng (hữu ích phân biệt Gara có vẽ xe hơi / WC có thiết bị vệ sinh dày đặc)
    let inkPx = 0;
    for (const p of item.pixels) {
      if (cropLum[p] < 190) inkPx += 1;
    }
    const interiorInkDensity = inkPx / Math.max(1, item.pixels.length);

    let minX = item.m.minX;
    let minY = item.m.minY;
    let maxX = item.m.maxX;
    let maxY = item.m.maxY;
    if (polyPx && polyPx.length >= 3) {
      minX = Math.min(...polyPx.map((p) => p.x));
      maxX = Math.max(...polyPx.map((p) => p.x));
      minY = Math.min(...polyPx.map((p) => p.y));
      maxY = Math.max(...polyPx.map((p) => p.y));
    }

    finalRegions.push({
      labelId: item.lid,
      pixelCount: item.pixels.length,
      minX,
      minY,
      maxX,
      maxY,
      centroidX: item.m.sumX / item.pixels.length,
      centroidY: item.m.sumY / item.pixels.length,
      isStaircase,
      stairOrientation,
      hasGaragePortal,
      interiorInkDensity,
      polygonPx: polyPx ?? undefined,
      polyAreaPx,
    });
  }

  return {
    labelGrid,
    expandedGrid,
    regions: finalRegions,
    footprintMask,
    concaveTerrace,
    stairBoxes,
  };
}

function classifyWallExterior(
  band: RawWallBand,
  labelGrid: Int16Array,
  cropW: number,
  cropH: number,
): boolean {
  if (band.isTintedOuter) return true;
  const edgeMargin = Math.max(6, Math.round(Math.min(cropW, cropH) * 0.032));
  if (band.axis === "h") {
    if (band.pos <= edgeMargin || band.pos >= cropH - 1 - edgeMargin) return true;
  } else {
    if (band.pos <= edgeMargin || band.pos >= cropW - 1 - edgeMargin) return true;
  }

  let sideAExt = 0;
  let sideBExt = 0;
  const offset = Math.max(6, Math.ceil(band.thicknessPx / 2) + 4);
  for (const t of [0.22, 0.5, 0.78]) {
    const along = Math.round(band.start + (band.end - band.start) * t);
    if (band.axis === "h") {
      const x = clamp(along, 0, cropW - 1);
      const yA = clamp(band.pos - offset, 0, cropH - 1);
      const yB = clamp(band.pos + offset, 0, cropH - 1);
      if (labelGrid[yA * cropW + x] === 0) sideAExt += 1;
      if (labelGrid[yB * cropW + x] === 0) sideBExt += 1;
    } else {
      const y = clamp(along, 0, cropH - 1);
      const xA = clamp(band.pos - offset, 0, cropW - 1);
      const xB = clamp(band.pos + offset, 0, cropW - 1);
      if (labelGrid[y * cropW + xA] === 0) sideAExt += 1;
      if (labelGrid[y * cropW + xB] === 0) sideBExt += 1;
    }
  }
  return sideAExt >= 2 || sideBExt >= 2;
}

function cutDoorsFromCustomWalls(
  walls: BlueprintWallSegment[],
  doors: BlueprintDoor[],
  idPrefix: string,
): BlueprintWallSegment[] {
  const EPS = 0.04;
  const out: BlueprintWallSegment[] = [];
  let seq = 1;

  for (const w of walls) {
    const isH = Math.abs(w.x2M - w.x1M) >= Math.abs(w.y2M - w.y1M);
    const fixed = isH ? (w.y1M + w.y2M) / 2 : (w.x1M + w.x2M) / 2;
    const wStart = isH ? Math.min(w.x1M, w.x2M) : Math.min(w.y1M, w.y2M);
    const wEnd = isH ? Math.max(w.x1M, w.x2M) : Math.max(w.y1M, w.y2M);

    const relevantDoors = doors.filter((d) => {
      if ((isH && d.orientation !== "h") || (!isH && d.orientation !== "v")) return false;
      const dFixed = isH ? d.my : d.mx;
      const dCenter = isH ? d.mx : d.my;
      return Math.abs(dFixed - fixed) <= 0.28 && dCenter >= wStart - 0.18 && dCenter <= wEnd + 0.18;
    });

    if (relevantDoors.length === 0) {
      out.push({ ...w, id: `${idPrefix}cw-${seq++}` });
      continue;
    }

    let intervals: [number, number][] = [[wStart, wEnd]];
    for (const d of relevantDoors) {
      const center = isH ? d.mx : d.my;
      const cutA = center - d.widthM / 2;
      const cutB = center + d.widthM / 2;
      const next: [number, number][] = [];
      for (const [a, b] of intervals) {
        if (cutB <= a + EPS || cutA >= b - EPS) {
          next.push([a, b]);
        } else {
          if (cutA - a > 0.1) next.push([a, cutA]);
          if (b - cutB > 0.1) next.push([cutB, b]);
        }
      }
      intervals = next;
    }

    for (const [a, b] of intervals) {
      if (b - a < 0.1) continue;
      out.push({
        id: `${idPrefix}cw-${seq++}`,
        x1M: round2(isH ? a : fixed),
        y1M: round2(isH ? fixed : a),
        x2M: round2(isH ? b : fixed),
        y2M: round2(isH ? fixed : b),
        thicknessM: w.thicknessM,
        isExterior: w.isExterior,
      });
    }
  }

  return out;
}

interface AxisEdge {
  orientation: "h" | "v";
  fixed: number;
  start: number;
  end: number;
}

function getRoomAxisEdges(room: BlueprintRoom): AxisEdge[] {
  if (room.polygon && room.polygon.length >= 3) {
    const edges: AxisEdge[] = [];
    const pts = room.polygon;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (Math.abs(a.y - b.y) <= 0.04) {
        const s = Math.min(a.x, b.x);
        const e = Math.max(a.x, b.x);
        if (e - s >= 0.25) {
          edges.push({ orientation: "h", fixed: (a.y + b.y) / 2, start: s, end: e });
        }
      } else if (Math.abs(a.x - b.x) <= 0.04) {
        const s = Math.min(a.y, b.y);
        const e = Math.max(a.y, b.y);
        if (e - s >= 0.25) {
          edges.push({ orientation: "v", fixed: (a.x + b.x) / 2, start: s, end: e });
        }
      }
    }
    if (edges.length >= 3) return edges;
  }
  return [
    { orientation: "h", fixed: room.my, start: room.mx, end: room.mx + room.mw },
    { orientation: "h", fixed: room.my + room.md, start: room.mx, end: room.mx + room.mw },
    { orientation: "v", fixed: room.mx, start: room.my, end: room.my + room.md },
    { orientation: "v", fixed: room.mx + room.mw, start: room.my, end: room.my + room.md },
  ];
}

/**
 * Tìm cạnh tường chung thực sự giữa 2 đa giác phòng (hỗ trợ hoàn hảo phòng chữ L bọc quanh WC/Cầu thang!).
 */
function findSharedBoundary(a: BlueprintRoom, b: BlueprintRoom): SharedEdge | null {
  const TOL = 0.36;
  const edgesA = getRoomAxisEdges(a);
  const edgesB = getRoomAxisEdges(b);

  let best: SharedEdge | null = null;
  for (const ea of edgesA) {
    for (const eb of edgesB) {
      if (ea.orientation !== eb.orientation) continue;
      if (Math.abs(ea.fixed - eb.fixed) > TOL) continue;
      const ovStart = Math.max(ea.start, eb.start);
      const ovEnd = Math.min(ea.end, eb.end);
      const len = ovEnd - ovStart;
      if (len >= 0.42 && (!best || len > best.lengthM)) {
        best = {
          orientation: ea.orientation,
          fixedM: round2((ea.fixed + eb.fixed) / 2),
          startM: round2(ovStart),
          endM: round2(ovEnd),
          lengthM: round2(len),
        };
      }
    }
  }
  return best;
}

interface RawRoomInput {
  id: string;
  labelId: number;
  mx: number;
  my: number;
  mw: number;
  md: number;
  areaM2: number;
  polygon?: BlueprintPoint2D[];
  isOutdoorNotch?: boolean;
  outdoorKind?: "terrace" | "porch" | "yard";
  isStaircase?: boolean;
  hasGaragePortal?: boolean;
  interiorInkDensity?: number;
}

/**
 * Kiểm tra xem dọc cạnh chung giữa 2 phòng có tồn tại bức tường đặc thật (`customWalls`) hay là lối thông mở (`open-plan`).
 */
function hasSolidWallAlongSharedEdge(
  edge: SharedEdge,
  customWalls: BlueprintWallSegment[],
): boolean {
  if (customWalls.length === 0) return true;
  let covered = 0;
  for (const cw of customWalls) {
    const isH = Math.abs(cw.x2M - cw.x1M) >= Math.abs(cw.y2M - cw.y1M);
    if ((edge.orientation === "h") !== isH) continue;
    const cwFixed = isH ? (cw.y1M + cw.y2M) / 2 : (cw.x1M + cw.x2M) / 2;
    if (Math.abs(cwFixed - edge.fixedM) > 0.36) continue;
    const cwStart = isH ? Math.min(cw.x1M, cw.x2M) : Math.min(cw.y1M, cw.y2M);
    const cwEnd = isH ? Math.max(cw.x1M, cw.x2M) : Math.max(cw.y1M, cw.y2M);
    const ov = Math.min(cwEnd, edge.endM) - Math.max(cwStart, edge.startM);
    if (ov > 0.12) covered += ov;
  }
  return covered >= Math.min(0.85, edge.lengthM * 0.32);
}

/**
 * Bộ phân loại công năng phòng nâng cấp v3:
 * Nhận diện chính xác Cầu thang (Parallel-Tread), Sảnh thang liên kết cầu thang, Tiền sảnh/Hiên có mái,
 * Gara (ưu tiên cửa cuốn thực), WC khép kín, Phòng khách tiếp giáp sảnh/mặt tiền, Bếp liên thông mở & Phòng ngủ kín!
 */
function classifyDetectedRoomsForLevel(
  rawRooms: RawRoomInput[],
  widthM: number,
  depthM: number,
  levelNum: number,
  totalFloors: number,
  options: BlueprintAnalysisOptions,
  customWalls: BlueprintWallSegment[] = [],
): { rooms: BlueprintRoom[]; entranceRoomId: string } {
  const isOffice = options.propertyType === "van-phong";
  const isUpperFloor = levelNum >= 2;
  const indoorRaw = rawRooms.filter((r) => !r.isOutdoorNotch);
  const N = indoorRaw.length;
  const totalIndoorArea = indoorRaw.reduce((acc, r) => acc + r.areaM2, 0) || 60;

  const rawById = new Map(rawRooms.map((r) => [r.id, r]));

  const tempRooms: BlueprintRoom[] = rawRooms.map((r) => ({
    id: r.id,
    name: "Phòng chức năng",
    shortLabel: "Phòng",
    note: "",
    zone: r.isOutdoorNotch ? "outdoor" : "living",
    floorMaterial: r.isOutdoorNotch ? "teak_deck" : "oak_herringbone",
    isWetZone: Boolean(r.isOutdoorNotch),
    isExterior: Boolean(r.isOutdoorNotch),
    areaM2: r.areaM2,
    widthM: Math.max(0.6, round1(Math.min(r.mw, r.md))),
    lengthM: Math.max(0.8, round1(Math.max(r.mw, r.md))),
    mx: r.mx,
    my: r.my,
    mw: r.mw,
    md: r.md,
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    ...(r.polygon ? { polygon: r.polygon } : {}),
  }));

  const adjacency = new Map<string, Set<string>>();
  const openAdjacency = new Map<string, Set<string>>();
  for (const r of tempRooms) {
    adjacency.set(r.id, new Set());
    openAdjacency.set(r.id, new Set());
  }
  for (let i = 0; i < tempRooms.length; i++) {
    for (let j = i + 1; j < tempRooms.length; j++) {
      const shared = findSharedBoundary(tempRooms[i], tempRooms[j]);
      if (shared) {
        adjacency.get(tempRooms[i].id)!.add(tempRooms[j].id);
        adjacency.get(tempRooms[j].id)!.add(tempRooms[i].id);
        if (
          !tempRooms[i].isExterior &&
          !tempRooms[j].isExterior &&
          customWalls.length > 0 &&
          !hasSolidWallAlongSharedEdge(shared, customWalls)
        ) {
          openAdjacency.get(tempRooms[i].id)!.add(tempRooms[j].id);
          openAdjacency.get(tempRooms[j].id)!.add(tempRooms[i].id);
        }
      }
    }
  }

  const exteriorRoomIds = new Set(tempRooms.filter((r) => r.isExterior).map((r) => r.id));
  const touchesPerimeter = (r: BlueprintRoom): boolean =>
    r.mx <= 0.35 ||
    r.my <= 0.35 ||
    r.mx + r.mw >= widthM - 0.35 ||
    r.my + r.md >= depthM - 0.35 ||
    Array.from(adjacency.get(r.id) ?? []).some((nid) => exteriorRoomIds.has(nid));

  const assigned = new Map<string, { zone: BlueprintZone; name: string }>();
  let livingId: string | null = null;
  let entryId: string | null = null;
  let stairCount = 0;

  // 0. Vùng lõm chữ L ngoài trời -> Sân vườn / Terrace, hoặc hiên trước có cột -> Tiền sảnh / Hiên
  for (const raw of rawRooms) {
    if (raw.isOutdoorNotch) {
      assigned.set(raw.id, {
        zone: "outdoor",
        name:
          raw.outdoorKind === "porch"
            ? "Tiền sảnh / Hiên"
            : raw.outdoorKind === "yard"
              ? "Sân ướt / Ban công"
              : "Sân vườn / Terrace",
      });
    }
  }

  const indoorRooms = tempRooms.filter((r) => !assigned.has(r.id));

  // 1. ƯU TIÊN SỐ 1: Các phòng có Cầu thang song song được phát hiện bởi Parallel-Tread Detector!
  for (const r of indoorRooms) {
    if (rawById.get(r.id)?.isStaircase) {
      stairCount += 1;
      const deg = adjacency.get(r.id)?.size ?? 0;
      const isHallAndStair = isUpperFloor && (r.areaM2 >= 8.5 || deg >= 3);
      if (isUpperFloor && !entryId) entryId = r.id;
      assigned.set(r.id, {
        zone: "circulation",
        name: isHallAndStair
          ? "Sảnh tầng & Cầu thang"
          : totalFloors >= 2 && isUpperFloor
            ? `Cầu thang T${levelNum}`
            : "Cầu thang",
      });
    }
  }

  // 2. Gara ô tô tầng 1 (chỉ khoang biên đủ dài đậu ô tô >= 11.5m² & cạnh dài >= 4.2m;
  // yêu cầu cửa cuốn Gara thực hoặc mặt bằng nhiều phòng N >= 9 có khoang xe dài hẹp kín riêng — tránh nhận nhầm Bếp ăn mở!)
  if (!isUpperFloor && !isOffice && N >= 6) {
    const garageCand = indoorRooms
      .filter((r) => {
        if (assigned.has(r.id)) return false;
        const meta = rawById.get(r.id);
        const longSide = Math.max(r.mw, r.md);
        const shortSide = Math.min(r.mw, r.md);
        const aspect = longSide / Math.max(0.5, shortSide);
        if (
          meta?.hasGaragePortal &&
          r.areaM2 >= 11.0 &&
          r.areaM2 <= 28 &&
          longSide >= 4.1 &&
          shortSide >= 2.3
        ) {
          return true;
        }
        const hasOpenPlanNeighbor = (openAdjacency.get(r.id)?.size ?? 0) > 0;
        return (
          N >= 9 &&
          !hasOpenPlanNeighbor &&
          touchesPerimeter(r) &&
          r.areaM2 >= 11.5 &&
          r.areaM2 <= 24 &&
          longSide >= 4.4 &&
          aspect >= 1.6 &&
          aspect <= 2.6 &&
          (adjacency.get(r.id)?.size ?? 0) <= 2 &&
          (meta?.interiorInkDensity ?? 0) >= 0.08
        );
      })
      .sort((a, b) => {
        const aPortal = rawById.get(a.id)?.hasGaragePortal ? 1 : 0;
        const bPortal = rawById.get(b.id)?.hasGaragePortal ? 1 : 0;
        if (aPortal !== bPortal) return bPortal - aPortal;
        const aAsp = Math.max(a.mw, a.md) / Math.max(0.5, Math.min(a.mw, a.md));
        const bAsp = Math.max(b.mw, b.md) / Math.max(0.5, Math.min(b.mw, b.md));
        const aIdeal = Math.abs(aAsp - 1.85);
        const bIdeal = Math.abs(bAsp - 1.85);
        return aIdeal - bIdeal;
      })[0];

    if (garageCand) {
      entryId = garageCand.id;
      assigned.set(garageCand.id, {
        zone: "entry",
        name: "Gara ô tô",
      });
    }
  }

  // 3. Hành lang kết nối / Sảnh tầng (dài hẹp tiếp giáp >= 3 phòng, hoặc sảnh nối trực tiếp Cầu thang trên tầng lầu!)
  let circCount = stairCount;
  const stairRoomIds = new Set(
    indoorRooms.filter((r) => rawById.get(r.id)?.isStaircase).map((r) => r.id),
  );
  if (!isOffice && N >= 4) {
    if (isUpperFloor && stairCount === 0 && N >= 5) {
      const centralStair = indoorRooms
        .filter((r) => {
          if (assigned.has(r.id)) return false;
          const deg = adjacency.get(r.id)?.size ?? 0;
          const cx = r.mx + r.mw / 2;
          const touchesLeftOrRight = r.mx <= 0.4 || r.mx + r.mw >= widthM - 0.4;
          const share = r.areaM2 / totalIndoorArea;
          return (
            deg >= 3 &&
            !touchesLeftOrRight &&
            cx > widthM * 0.25 &&
            cx < widthM * 0.75 &&
            share >= 0.1 &&
            share <= 0.28
          );
        })
        .sort(
          (a, b) =>
            (adjacency.get(b.id)?.size ?? 0) - (adjacency.get(a.id)?.size ?? 0) ||
            b.areaM2 - a.areaM2,
        )[0];
      if (centralStair) {
        circCount += 1;
        entryId = centralStair.id;
        assigned.set(centralStair.id, {
          zone: "circulation",
          name: "Sảnh tầng & Cầu thang",
        });
      }
    }

    const maxUnassignedArea = Math.max(
      0,
      ...indoorRooms.filter((r) => !assigned.has(r.id)).map((r) => r.areaM2),
    );
    const corrCandidates = indoorRooms
      .filter((r) => {
        if (assigned.has(r.id)) return false;
        const shortSide = Math.min(r.mw, r.md);
        const longSide = Math.max(r.mw, r.md);
        const aspect = longSide / Math.max(0.3, shortSide);
        const share = r.areaM2 / totalIndoorArea;
        const deg = adjacency.get(r.id)?.size ?? 0;
        const adjStair = Array.from(adjacency.get(r.id) ?? []).some((nid) => stairRoomIds.has(nid));
        const isElongatedHall =
          aspect >= 2.0 && shortSide <= 2.4 && longSide >= 3.0 && r.areaM2 >= 4.0 && share <= 0.2 && deg >= 3;
        const isCentralVestibule = !touchesPerimeter(r) && deg >= 3 && r.areaM2 <= 10.5;
        const isHighDegreeCorridor = deg >= 5 && share <= 0.14 && r.areaM2 <= 16;
        const isUpperStairHall =
          isUpperFloor && adjStair && deg >= 4 && r.areaM2 <= totalIndoorArea * 0.22;
        const cx = r.mx + r.mw / 2;
        const hasOpenConn = (openAdjacency.get(r.id)?.size ?? 0) >= 1;
        const isGroundStairLobby =
          !isUpperFloor &&
          stairCount >= 1 &&
          N >= 5 &&
          adjStair &&
          hasOpenConn &&
          deg >= 3 &&
          r.areaM2 >= 5.0 &&
          r.areaM2 < maxUnassignedArea * 0.72 &&
          share <= 0.24 &&
          cx >= widthM * 0.2 &&
          cx <= widthM * 0.8;
        return (
          isElongatedHall ||
          isCentralVestibule ||
          isHighDegreeCorridor ||
          isUpperStairHall ||
          isGroundStairLobby
        );
      })
      .sort((a, b) => (adjacency.get(b.id)?.size ?? 0) - (adjacency.get(a.id)?.size ?? 0));

    for (const c of corrCandidates.slice(0, 2)) {
      circCount += 1;
      const isCentralUpperHall = isUpperFloor && c.areaM2 >= 4.0;
      const adjStair = Array.from(adjacency.get(c.id) ?? []).some((nid) => stairRoomIds.has(nid));
      if (isCentralUpperHall && !entryId) entryId = c.id;
      assigned.set(c.id, {
        zone: "circulation",
        name:
          isCentralUpperHall
            ? "Sảnh tầng"
            : !isUpperFloor && adjStair && c.areaM2 >= 5.0
              ? "Sảnh thang"
              : stairCount === 0 && totalFloors >= 2
                ? isUpperFloor
                  ? "Sảnh tầng & Cầu thang"
                  : "Cầu thang & Hành lang"
                : c.areaM2 < 4.0
                  ? "Sảnh đệm"
                  : "Hành lang kết nối",
      });
    }
  }

  // 4. Ban công / Logia ngoài biên (chỉ dải siêu hẹp <= 1.4m bám viền ngoài khi nhiều phòng)
  let outdoorCount = 0;
  if (!isOffice && N >= 6) {
    for (const r of indoorRooms) {
      if (assigned.has(r.id)) continue;
      const shortSide = Math.min(r.mw, r.md);
      const longSide = Math.max(r.mw, r.md);
      const aspect = longSide / Math.max(0.3, shortSide);
      const share = r.areaM2 / totalIndoorArea;
      if (
        touchesPerimeter(r) &&
        shortSide <= 1.35 &&
        aspect >= 2.8 &&
        share <= 0.1 &&
        outdoorCount < 1
      ) {
        outdoorCount += 1;
        assigned.set(r.id, {
          zone: "outdoor",
          name: isUpperFloor ? `Ban công tầng ${levelNum}` : "Ban công / Sân phơi",
        });
      }
    }
  }

  // 5. Phòng tắm / WC (các khoang nhỏ gọn khép kín; loại bỏ sảnh đệm giao 3+ phòng!)
  const unassignedAsc = () =>
    indoorRooms.filter((r) => !assigned.has(r.id)).sort((a, b) => a.areaM2 - b.areaM2);

  const compactSmallRooms = unassignedAsc().filter((r) => {
    const shortSide = Math.min(r.mw, r.md);
    const aspect = Math.max(r.mw, r.md) / Math.max(0.4, shortSide);
    const deg = adjacency.get(r.id)?.size ?? 0;
    return (
      r.areaM2 <= Math.max(9.8, totalIndoorArea * 0.1) &&
      shortSide <= 2.9 &&
      aspect <= 2.6 &&
      (deg <= 2 || touchesPerimeter(r))
    );
  });

  const targetWc = (() => {
    if (totalFloors === 1 && options.bathroomsHint !== undefined && options.bathroomsHint >= 0) {
      return clamp(
        Math.round(options.bathroomsHint),
        N >= 3 ? 1 : 0,
        Math.max(1, Math.floor(N / 2)),
      );
    }
    if (compactSmallRooms.length >= 4 && N >= 9) return 3;
    if (compactSmallRooms.length >= 3 && N >= 6) return 3;
    if (compactSmallRooms.length >= 2 && N >= 5) return 2;
    if (N >= 3) return 1;
    return 0;
  })();

  // Ưu tiên phòng tắm khép kín 1 cửa (deg === 1, như WC1, P. Tắm 1, WC2) và phòng giáp biên hơn các hốc tủ 2+ cửa
  const wcRanked = unassignedAsc().sort((a, b) => {
    const aDeg = adjacency.get(a.id)?.size ?? 0;
    const bDeg = adjacency.get(b.id)?.size ?? 0;
    const aPriv = aDeg === 1 && a.areaM2 >= 1.8 && a.areaM2 <= 9.5 ? 2 : aDeg <= 2 && a.areaM2 >= 1.8 && a.areaM2 <= 9.5 ? 1 : 0;
    const bPriv = bDeg === 1 && b.areaM2 >= 1.8 && b.areaM2 <= 9.5 ? 2 : bDeg <= 2 && b.areaM2 >= 1.8 && b.areaM2 <= 9.5 ? 1 : 0;
    if (aPriv !== bPriv) return bPriv - aPriv;
    return a.areaM2 - b.areaM2;
  });

  let wcCount = 0;
  for (const r of wcRanked) {
    if (wcCount >= targetWc) break;
    const shortSide = Math.min(r.mw, r.md);
    const aspect = Math.max(r.mw, r.md) / Math.max(0.4, shortSide);
    const deg = adjacency.get(r.id)?.size ?? 0;
    const fitsWc =
      (r.areaM2 <= Math.max(9.8, totalIndoorArea * 0.14) &&
        aspect <= 2.8 &&
        (deg <= 2 || touchesPerimeter(r))) ||
      wcCount === 0;
    if (fitsWc) {
      wcCount += 1;
      assigned.set(r.id, {
        zone: "wet",
        name:
          targetWc === 1
            ? isUpperFloor
              ? `Phòng tắm T${levelNum}`
              : "Phòng tắm & WC"
            : `Phòng tắm WC ${wcCount}${isUpperFloor ? ` (T${levelNum})` : ""}`,
      });
    }
  }

  // === PHÂN NHÁNH THEO TẦNG ===
  if (isUpperFloor && !isOffice) {
    const remUpper = indoorRooms
      .filter((r) => !assigned.has(r.id))
      .sort((a, b) => b.areaM2 - a.areaM2);

    if (circCount === 0 && remUpper.length >= 3) {
      const stairCand = remUpper
        .slice(1)
        .filter((r) => r.areaM2 <= totalIndoorArea * 0.24)
        .sort((a, b) => {
          const aCenter = Math.abs(a.mx + a.mw / 2 - widthM / 2);
          const bCenter = Math.abs(b.mx + b.mw / 2 - widthM / 2);
          return aCenter - bCenter;
        })[0];
      if (stairCand) {
        circCount += 1;
        entryId = stairCand.id;
        assigned.set(stairCand.id, {
          zone: "circulation",
          name: "Sảnh tầng & Cầu thang",
        });
      }
    }

    const bedsRem = indoorRooms
      .filter((r) => !assigned.has(r.id))
      .sort((a, b) => b.areaM2 - a.areaM2);

    let bedIdx = 0;
    let extraIdx = 0;
    for (const r of bedsRem) {
      // Phòng ngủ trên tầng lầu (>= 9m² hoặc 2 phòng lớn nhất)
      const isGoodBedroom =
        (bedIdx < 2 && r.areaM2 >= 7.0) ||
        (bedIdx < 4 && r.areaM2 >= Math.max(9.5, totalIndoorArea * 0.14));
      if (isGoodBedroom) {
        bedIdx += 1;
        assigned.set(r.id, {
          zone: "bedroom",
          name:
            bedIdx === 1
              ? `Phòng ngủ Master (T${levelNum})`
              : `Phòng ngủ ${bedIdx} (T${levelNum})`,
        });
      } else {
        extraIdx += 1;
        const isSmall = r.areaM2 < 6.5 || Math.min(r.mw, r.md) < 1.7;
        assigned.set(r.id, {
          zone: isSmall ? "circulation" : "workspace",
          name: isSmall
            ? `Phòng giặt / Kho (T${levelNum})`
            : `Phòng sinh hoạt chung${extraIdx > 1 ? ` ${extraIdx}` : ""}`,
        });
      }
    }
  } else {
    // TẦNG 1 (Tầng trệt hoặc căn hộ / biệt thự 1 tầng)
    // Ưu tiên phòng lớn nhất tiếp giáp Tiền sảnh / mặt tiền làm Phòng khách
    const porchRoomIds = new Set(
      rawRooms.filter((r) => r.outdoorKind === "porch").map((r) => r.id),
    );
    const remainingForLiving = indoorRooms
      .filter((r) => !assigned.has(r.id))
      .sort((a, b) => {
        const aPorch = Array.from(adjacency.get(a.id) ?? []).some((nid) => porchRoomIds.has(nid)) ? 12 : 0;
        const bPorch = Array.from(adjacency.get(b.id) ?? []).some((nid) => porchRoomIds.has(nid)) ? 12 : 0;
        const scoreA = a.areaM2 + (adjacency.get(a.id)?.size ?? 0) * 2.5 + aPorch;
        const scoreB = b.areaM2 + (adjacency.get(b.id)?.size ?? 0) * 2.5 + bPorch;
        return scoreB - scoreA;
      });

    if (remainingForLiving.length > 0) {
      const livingRoom = remainingForLiving[0];
      livingId = livingRoom.id;
      assigned.set(livingRoom.id, {
        zone: isOffice ? "workspace" : "living",
        name: isOffice
          ? "Không gian làm việc chính"
          : N === 1
            ? "Không gian Studio mở"
            : "Phòng khách",
      });
    }

    // Khu Bếp & Bàn ăn (ưu tiên không gian liên thông mở với Phòng khách hoặc Sảnh thang hơn phòng ngủ kín 1 cửa!)
    const remainingAfterLiving = indoorRooms.filter((r) => !assigned.has(r.id));
    if (
      remainingAfterLiving.length >= 2 ||
      (!isOffice && remainingAfterLiving.length === 1 && N >= 3 && (options.bedroomsHint ?? 1) === 0)
    ) {
      const livingNeighbors = livingId ? adjacency.get(livingId) ?? new Set<string>() : new Set<string>();
      const lobbyIds = new Set(
        Array.from(assigned.entries())
          .filter(([, v]) => v.zone === "circulation" && /sảnh thang|hành lang/i.test(v.name))
          .map(([id]) => id),
      );
      const kitchenCandidates = remainingAfterLiving
        .filter((r) => r.areaM2 >= 5.0)
        .sort((a, b) => {
          const aOpen = (openAdjacency.get(a.id)?.size ?? 0) > 0 ? 1 : 0;
          const bOpen = (openAdjacency.get(b.id)?.size ?? 0) > 0 ? 1 : 0;
          if (aOpen !== bOpen) return bOpen - aOpen;
          const aAdj = livingNeighbors.has(a.id) ? 2 : Array.from(adjacency.get(a.id) ?? []).some((nid) => lobbyIds.has(nid)) ? 1 : 0;
          const bAdj = livingNeighbors.has(b.id) ? 2 : Array.from(adjacency.get(b.id) ?? []).some((nid) => lobbyIds.has(nid)) ? 1 : 0;
          if (aAdj !== bAdj) return bAdj - aAdj;
          const idealKitchen = totalIndoorArea * 0.17;
          return Math.abs(a.areaM2 - idealKitchen) - Math.abs(b.areaM2 - idealKitchen);
        });
      const kitchenRoom = kitchenCandidates[0];
      // Nếu là nhà phố 2 tầng mà tầng trệt chỉ còn 2 phòng nhỏ ở cuối nhà (PN trệt + sảnh sau), không gán nhầm PN trệt thành bếp
      const skipKitchenForTownhouseRear =
        totalFloors >= 2 &&
        remainingAfterLiving.length <= 2 &&
        kitchenRoom &&
        !livingNeighbors.has(kitchenRoom.id);
      if (kitchenRoom && !skipKitchenForTownhouseRear) {
        assigned.set(kitchenRoom.id, {
          zone: "kitchen",
          name: isOffice ? "Khu Pantry & Tiếp khách" : "Khu bếp & Bàn ăn",
        });
      }
    }

    // Các phòng nhỏ dạng Kho/Giặt/Sảnh phụ còn lại trước khi gán Phòng ngủ
    const expectedBeds =
      totalFloors === 1 && options.bedroomsHint !== undefined && options.bedroomsHint >= 0
        ? Math.round(options.bedroomsHint)
        : isOffice
          ? 0
          : totalFloors >= 2
            ? Math.min(2, Math.max(1, indoorRooms.filter((r) => !assigned.has(r.id)).length))
            : Math.max(1, Math.min(4, indoorRooms.filter((r) => !assigned.has(r.id)).length));

    const remainingFinal = indoorRooms
      .filter((r) => !assigned.has(r.id))
      .sort((a, b) => b.areaM2 - a.areaM2);

    let bedIdx = 0;
    let extraIdx = 0;
    for (const r of remainingFinal) {
      if (isOffice) {
        extraIdx += 1;
        assigned.set(r.id, {
          zone: "workspace",
          name:
            extraIdx === 1
              ? "Phòng họp Executive"
              : extraIdx === 2
                ? "Phòng Giám đốc"
                : `Phòng chức năng ${extraIdx}`,
        });
      } else if (
        bedIdx < Math.max(1, expectedBeds) &&
        r.areaM2 >= Math.max(6.2, totalIndoorArea * 0.05) &&
        Math.min(r.mw, r.md) >= 1.75
      ) {
        bedIdx += 1;
        assigned.set(r.id, {
          zone: "bedroom",
          name:
            bedIdx === 1
              ? totalFloors >= 2
                ? "Phòng ngủ Tầng trệt"
                : "Phòng ngủ Master"
              : `Phòng ngủ ${bedIdx}`,
        });
      } else {
        extraIdx += 1;
        const isSmallUtility = r.areaM2 < 6.5 || Math.min(r.mw, r.md) < 1.7;
        assigned.set(r.id, {
          zone: isSmallUtility ? "circulation" : "workspace",
          name: isSmallUtility
            ? totalFloors >= 2 && circCount === 0
              ? "Cầu thang & Sảnh"
              : "Kho / Giặt phơi"
            : `Phòng làm việc / Đa năng${extraIdx > 1 ? ` ${extraIdx}` : ""}`,
        });
        if (isSmallUtility && totalFloors >= 2 && circCount === 0) circCount += 1;
      }
    }
  }

  const finalRooms: BlueprintRoom[] = tempRooms.map((r) => {
    const info = assigned.get(r.id) ?? {
      zone: "living" as BlueprintZone,
      name: "Không gian sinh hoạt",
    };
    const defs = getZoneDefaults(info.zone);
    return {
      ...r,
      name: info.name,
      shortLabel: deriveShortRoomLabel(info.name),
      zone: info.zone,
      floorMaterial: defs.floorMaterial,
      isWetZone: defs.isWetZone,
      isExterior: defs.isExterior,
      note: defs.defaultNote,
    };
  });

  const entranceRoomId =
    entryId ??
    livingId ??
    finalRooms.find((r) => !r.isExterior)?.id ??
    finalRooms[0]?.id ??
    "room_1";

  return { rooms: finalRooms, entranceRoomId };
}

function buildDoorsAndEnsureReachability(
  rooms: BlueprintRoom[],
  entranceRoomId: string,
  candidateDoors: CandidateDoorGap[],
  expandedGrid: Int16Array,
  labelToRoomId: Map<number, string>,
  cropW: number,
  cropH: number,
  widthM: number,
  depthM: number,
  idPrefix: string,
  isUpperFloor: boolean,
  customWalls: BlueprintWallSegment[] = [],
): BlueprintDoor[] {
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const pxToMX = (px: number) => round2((clamp(px, 0, cropW - 1) / Math.max(1, cropW - 1)) * widthM);
  const pxToMY = (py: number) => round2((clamp(py, 0, cropH - 1) / Math.max(1, cropH - 1)) * depthM);

  const doors: BlueprintDoor[] = [];
  const pairSet = new Set<string>();
  let doorSeq = 1;
  const pairKey = (a: string, b: string) => (a < b ? `${a}::${b}` : `${b}::${a}`);

  for (const gap of candidateDoors) {
    const midAlong = Math.round((gap.startPx + gap.endPx) / 2);
    const probeOffsets = [6, 12, 20];
    let sideALabel: number | null = null;
    let sideBLabel: number | null = null;

    for (const off of probeOffsets) {
      if (gap.orientation === "h") {
        const x = clamp(midAlong, 0, cropW - 1);
        const yA = clamp(gap.posPx - off, 0, cropH - 1);
        const yB = clamp(gap.posPx + off, 0, cropH - 1);
        if (sideALabel === null && expandedGrid[yA * cropW + x] >= 0) sideALabel = expandedGrid[yA * cropW + x];
        if (sideBLabel === null && expandedGrid[yB * cropW + x] >= 0) sideBLabel = expandedGrid[yB * cropW + x];
      } else {
        const y = clamp(midAlong, 0, cropH - 1);
        const xA = clamp(gap.posPx - off, 0, cropW - 1);
        const xB = clamp(gap.posPx + off, 0, cropW - 1);
        if (sideALabel === null && expandedGrid[y * cropW + xA] >= 0) sideALabel = expandedGrid[y * cropW + xA];
        if (sideBLabel === null && expandedGrid[y * cropW + xB] >= 0) sideBLabel = expandedGrid[y * cropW + xB];
      }
    }

    if (sideALabel === null || sideBLabel === null || sideALabel === sideBLabel) continue;
    const idA = sideALabel === 0 ? "exterior" : labelToRoomId.get(sideALabel);
    const idB = sideBLabel === 0 ? "exterior" : labelToRoomId.get(sideBLabel);
    if (!idA || !idB || (idA === "exterior" && idB === "exterior")) continue;

    const isExtDoor = idA === "exterior" || idB === "exterior";
    if (isExtDoor && (isUpperFloor || doors.some((d) => d.kind === "entry"))) continue;

    const pk = pairKey(idA, idB);
    if (pairSet.has(pk)) continue;

    const rA = roomById.get(idA);
    const rB = roomById.get(idB);
    const mx = gap.orientation === "h" ? pxToMX(midAlong) : pxToMX(gap.posPx);
    const my = gap.orientation === "h" ? pxToMY(gap.posPx) : pxToMY(midAlong);
    const rawW =
      gap.orientation === "h"
        ? ((gap.endPx - gap.startPx) / Math.max(1, cropW - 1)) * widthM
        : ((gap.endPx - gap.startPx) / Math.max(1, cropH - 1)) * depthM;

    // Lọc các khe bất thường quá rộng không phải cửa đi (ví dụ khoảng cửa sổ rộng không có khung)
    if (!gap.isGaragePortal && rawW > 2.8) continue;

    let kind: BlueprintDoor["kind"] = "swing";
    if (isExtDoor) {
      kind = "entry";
    } else if (rA?.isExterior || rB?.isExterior) {
      kind = "sliding";
    } else if (
      rawW >= 1.35 &&
      (rA?.zone === "living" || rB?.zone === "living" || rA?.zone === "circulation" || rB?.zone === "circulation") &&
      (rA?.zone === "kitchen" ||
        rB?.zone === "kitchen" ||
        rA?.zone === "entry" ||
        rB?.zone === "entry" ||
        rA?.zone === "circulation" ||
        rB?.zone === "circulation") &&
      rA?.zone !== "bedroom" &&
      rB?.zone !== "bedroom" &&
      rA?.zone !== "wet" &&
      rB?.zone !== "wet"
    ) {
      kind = "open";
    }

    const widthMVal = round2(
      gap.isGaragePortal
        ? clamp(rawW, 2.2, 3.2)
        : kind === "sliding"
          ? clamp(rawW, 1.2, 2.2)
          : kind === "open"
            ? clamp(rawW, 1.1, 2.2)
            : kind === "entry"
              ? clamp(rawW, 0.9, 2.0)
              : clamp(rawW, 0.72, 1.05),
    );

    const targetRoom = isExtDoor ? (rA ?? rB)! : (rB ?? rA)!;
    const swingSign: 1 | -1 =
      gap.orientation === "h"
        ? targetRoom.my + targetRoom.md / 2 >= my
          ? 1
          : -1
        : targetRoom.mx + targetRoom.mw / 2 >= mx
          ? 1
          : -1;

    pairSet.add(pk);
    doors.push({
      id: `${idPrefix}door-cv-${doorSeq++}`,
      mx,
      my,
      widthM: widthMVal,
      x: 0,
      y: 0,
      width: 0,
      orientation: gap.orientation,
      kind,
      hingeSide: "start",
      swingSign,
      connects: isExtDoor ? ["exterior", (rA ?? rB)!.id] : [idA, idB],
    });
  }

  if (!isUpperFloor && !doors.some((d) => d.kind === "entry")) {
    const pickEntryRoom = (): BlueprintRoom => {
      const pref = roomById.get(entranceRoomId);
      if (
        pref &&
        !pref.isExterior &&
        (pref.my + pref.md >= depthM - 0.35 ||
          pref.my <= 0.35 ||
          pref.mx <= 0.35 ||
          pref.mx + pref.mw >= widthM - 0.35)
      ) {
        return pref;
      }
      const southRoom = rooms.find(
        (r) => !r.isExterior && !r.isWetZone && r.my + r.md >= depthM - 0.35,
      );
      return southRoom ?? pref ?? rooms.find((r) => !r.isExterior) ?? rooms[0];
    };

    const er = pickEntryRoom();
    let orientation: "h" | "v" = "h";
    let mx = round2(er.mx + er.mw * 0.5);
    let my = depthM;
    let swingSign: 1 | -1 = -1;

    if (er.my + er.md >= depthM - 0.35) {
      orientation = "h";
      my = depthM;
      mx = round2(er.mx + er.mw * 0.5);
      swingSign = -1;
    } else if (er.mx <= 0.35) {
      orientation = "v";
      mx = 0;
      my = round2(er.my + er.md * 0.5);
      swingSign = 1;
    } else if (er.mx + er.mw >= widthM - 0.35) {
      orientation = "v";
      mx = widthM;
      my = round2(er.my + er.md * 0.5);
      swingSign = -1;
    } else {
      orientation = "h";
      my = 0;
      mx = round2(er.mx + er.mw * 0.5);
      swingSign = 1;
    }

    doors.unshift({
      id: `${idPrefix}door-entry-${doorSeq++}`,
      mx,
      my,
      widthM: round2(Math.min(1.0, Math.max(0.82, (orientation === "h" ? er.mw : er.md) * 0.4))),
      x: 0,
      y: 0,
      width: 0,
      orientation,
      kind: "entry",
      hingeSide: "start",
      swingSign,
      connects: ["exterior", er.id],
    });
    pairSet.add(pairKey("exterior", er.id));
  }

  // BFS bảo đảm 100% phòng liên thông
  const entryDoor = doors.find((d) => d.kind === "entry");
  const startRoomId = entryDoor?.connects.find((c) => c !== "exterior") ?? entranceRoomId;

  const computeReachable = (): Set<string> => {
    const graph = new Map<string, Set<string>>();
    for (const r of rooms) graph.set(r.id, new Set());
    for (const d of doors) {
      const [a, b] = d.connects;
      if (a !== "exterior" && b !== "exterior") {
        graph.get(a)?.add(b);
        graph.get(b)?.add(a);
      }
    }
    const vis = new Set<string>();
    const q: string[] = [startRoomId];
    vis.add(startRoomId);
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const nxt of graph.get(cur) ?? []) {
        if (!vis.has(nxt)) {
          vis.add(nxt);
          q.push(nxt);
        }
      }
    }
    return vis;
  };

  for (let guard = 0; guard < rooms.length + 2; guard++) {
    const reachable = computeReachable();
    const unreachable = rooms.filter((r) => !reachable.has(r.id));
    if (unreachable.length === 0) break;

    let bestPair: { reach: BlueprintRoom; unreach: BlueprintRoom; edge: SharedEdge } | null = null;
    for (const u of unreachable) {
      for (const rId of reachable) {
        const r = roomById.get(rId);
        if (!r) continue;
        const shared = findSharedBoundary(r, u);
        if (shared && (!bestPair || shared.lengthM > bestPair.edge.lengthM)) {
          bestPair = { reach: r, unreach: u, edge: shared };
        }
      }
    }

    if (!bestPair) {
      let bestDist = Infinity;
      let fallbackPair: { reach: BlueprintRoom; unreach: BlueprintRoom } | null = null;
      for (const u of unreachable) {
        for (const rId of reachable) {
          const r = roomById.get(rId)!;
          const dist = Math.hypot(
            r.mx + r.mw / 2 - (u.mx + u.mw / 2),
            r.my + r.md / 2 - (u.my + u.md / 2),
          );
          if (dist < bestDist) {
            bestDist = dist;
            fallbackPair = { reach: r, unreach: u };
          }
        }
      }
      if (!fallbackPair) break;
      const { reach, unreach } = fallbackPair;
      const dx = Math.abs(reach.mx + reach.mw / 2 - (unreach.mx + unreach.mw / 2));
      const dy = Math.abs(reach.my + reach.md / 2 - (unreach.my + unreach.md / 2));
      const orient: "h" | "v" = dy >= dx ? "h" : "v";
      const mx = round2((reach.mx + reach.mw / 2 + unreach.mx + unreach.mw / 2) / 2);
      const my = round2((reach.my + reach.md / 2 + unreach.my + unreach.md / 2) / 2);
      bestPair = {
        reach,
        unreach,
        edge: {
          orientation: orient,
          fixedM: orient === "h" ? my : mx,
          startM: (orient === "h" ? mx : my) - 0.5,
          endM: (orient === "h" ? mx : my) + 0.5,
          lengthM: 1.0,
        },
      };
    }

    const { reach, unreach, edge } = bestPair;
    const isSliding = reach.isExterior || unreach.isExterior;
    const isOpenBoundaryNoWall =
      !isSliding &&
      customWalls.length > 0 &&
      !hasSolidWallAlongSharedEdge(edge, customWalls) &&
      reach.zone !== "bedroom" &&
      unreach.zone !== "bedroom" &&
      reach.zone !== "wet" &&
      unreach.zone !== "wet";
    const isOpen =
      isOpenBoundaryNoWall ||
      (!isSliding &&
        ((reach.zone === "living" &&
          (unreach.zone === "kitchen" || unreach.zone === "entry" || unreach.zone === "circulation")) ||
          (unreach.zone === "living" &&
            (reach.zone === "kitchen" || reach.zone === "entry" || reach.zone === "circulation"))));
    const kind: BlueprintDoor["kind"] = isSliding ? "sliding" : isOpen ? "open" : "swing";
    const maxAllowed = Math.max(0.72, edge.lengthM - 0.24);
    const widthMVal = round2(
      kind === "sliding"
        ? clamp(edge.lengthM * 0.56, 1.1, Math.min(2.2, maxAllowed))
        : kind === "open"
          ? clamp(edge.lengthM * 0.52, 1.1, Math.min(2.2, maxAllowed))
          : clamp(0.86, 0.72, Math.min(0.95, maxAllowed)),
    );
    const mid = round2((edge.startM + edge.endM) / 2);
    const mx = edge.orientation === "h" ? mid : edge.fixedM;
    const my = edge.orientation === "h" ? edge.fixedM : mid;
    const swingSign: 1 | -1 =
      edge.orientation === "h"
        ? unreach.my + unreach.md / 2 >= my
          ? 1
          : -1
        : unreach.mx + unreach.mw / 2 >= mx
          ? 1
          : -1;

    doors.push({
      id: `${idPrefix}door-bfs-${doorSeq++}`,
      mx,
      my,
      widthM: widthMVal,
      x: 0,
      y: 0,
      width: 0,
      orientation: edge.orientation,
      kind,
      hingeSide: "start",
      swingSign,
      connects: [reach.id, unreach.id],
    });
    pairSet.add(pairKey(reach.id, unreach.id));
  }

  return doors;
}

/**
 * Quét trực tiếp các dải cửa sổ kính thực trên tường bao ngoài (glazing strip scanner)
 * và bổ sung an toàn cho các bản vẽ CAD tối giản không vẽ nét kính riêng.
 */
function detectAndGenerateExteriorWindows(params: {
  rooms: BlueprintRoom[];
  doors: BlueprintDoor[];
  customWalls: BlueprintWallSegment[];
  cropLum: Uint8Array;
  cropOuterMask: Uint8Array | null;
  cropBoldMask: Uint8Array;
  expandedGrid: Int16Array;
  labelToRoomId: Map<number, string>;
  cropW: number;
  cropH: number;
  widthM: number;
  depthM: number;
  idPrefix: string;
}): BlueprintWindow[] {
  const {
    rooms,
    doors,
    customWalls,
    cropLum,
    cropOuterMask,
    cropBoldMask,
    expandedGrid,
    labelToRoomId,
    cropW,
    cropH,
    widthM,
    depthM,
    idPrefix,
  } = params;

  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const windows: BlueprintWindow[] = [];
  let winSeq = 1;

  const overlapsDoor = (orient: "h" | "v", fixed: number, start: number, end: number): boolean =>
    doors.some((d) => {
      if (d.orientation !== orient) return false;
      const dFixed = orient === "h" ? d.my : d.mx;
      if (Math.abs(dFixed - fixed) > 0.38) return false;
      const dCenter = orient === "h" ? d.mx : d.my;
      const dA = dCenter - d.widthM / 2 - 0.15;
      const dB = dCenter + d.widthM / 2 + 0.15;
      return Math.min(end, dB) - Math.max(start, dA) > 0.08;
    });

  const overlapsWindow = (orient: "h" | "v", fixed: number, start: number, end: number): boolean =>
    windows.some((w) => {
      if (w.orientation !== orient) return false;
      const wFixed = orient === "h" ? w.my : w.mx;
      if (Math.abs(wFixed - fixed) > 0.35) return false;
      const wCenter = orient === "h" ? w.mx : w.my;
      const wA = wCenter - w.lengthM / 2 - 0.1;
      const wB = wCenter + w.lengthM / 2 + 0.1;
      return Math.min(end, wB) - Math.max(start, wA) > 0.08;
    });

  const pxToMX = (px: number) => round2((clamp(px, 0, cropW - 1) / Math.max(1, cropW - 1)) * widthM);
  const pxToMY = (py: number) => round2((clamp(py, 0, cropH - 1) / Math.max(1, cropH - 1)) * depthM);

  // Quét khe cửa sổ kính trên các cạnh tường bao ngoài (cả tường màu be lẫn tường đen đặc)
  const exteriorWalls = customWalls.filter((w) => w.isExterior);
  const extHorizAxes = Array.from(
    new Set(
      exteriorWalls
        .filter((w) => Math.abs(w.x2M - w.x1M) >= Math.abs(w.y2M - w.y1M))
        .map((w) => round2((w.y1M + w.y2M) / 2)),
    ),
  );
  const extVertAxes = Array.from(
    new Set(
      exteriorWalls
        .filter((w) => Math.abs(w.y2M - w.y1M) > Math.abs(w.x2M - w.x1M))
        .map((w) => round2((w.x1M + w.x2M) / 2)),
    ),
  );

  const scanGlazingOnAxis = (orient: "h" | "v", fixedM: number) => {
    const fixedPx =
      orient === "h"
        ? clamp(Math.round((fixedM / Math.max(0.1, depthM)) * (cropH - 1)), 0, cropH - 1)
        : clamp(Math.round((fixedM / Math.max(0.1, widthM)) * (cropW - 1)), 0, cropW - 1);
    const spanPx = orient === "h" ? cropW : cropH;
    const spanM = orient === "h" ? widthM : depthM;

    const isGlazingAt = (t: number): boolean => {
      // Kiểm tra 1 phía là phòng nội thất, phía kia là ngoài trời (hoặc sân Terrace)
      const off = 9;
      let hasInside = false;
      let hasOutside = false;
      for (const sgn of [-1, 1]) {
        const px = orient === "h" ? t : clamp(fixedPx + sgn * off, 0, cropW - 1);
        const py = orient === "h" ? clamp(fixedPx + sgn * off, 0, cropH - 1) : t;
        const lbl = expandedGrid[py * cropW + px];
        if (lbl > 0) hasInside = true;
        else if (lbl === 0) hasOutside = true;
      }
      if (!hasInside || !hasOutside) return false;

      // Dọc theo bề dày dải tường (±3px): không phải tường đặc, nhưng có nét khung cửa sổ/kính!
      let solidWallHits = 0;
      let frameInkHits = 0;
      let brightCoreHits = 0;
      for (let d = -3; d <= 3; d++) {
        const px = orient === "h" ? t : clamp(fixedPx + d, 0, cropW - 1);
        const py = orient === "h" ? clamp(fixedPx + d, 0, cropH - 1) : t;
        const idx = py * cropW + px;
        if (cropOuterMask ? cropOuterMask[idx] : cropBoldMask[idx]) solidWallHits += 1;
        if (cropLum[idx] < 215) frameInkHits += 1;
        if (cropLum[idx] >= 200) brightCoreHits += 1;
      }
      return solidWallHits <= 1 && frameInkHits >= 1 && brightCoreHits >= 2;
    };

    let t = 4;
    while (t < spanPx - 4) {
      if (!isGlazingAt(t)) {
        t += 1;
        continue;
      }
      const s = t;
      let gap = 0;
      let lastHit = t;
      while (t < spanPx - 4) {
        if (isGlazingAt(t)) {
          gap = 0;
          lastHit = t;
          t += 1;
        } else if (gap < 2) {
          gap += 1;
          t += 1;
        } else {
          break;
        }
      }
      const lenPx = lastHit - s + 1;
      const lenM = (lenPx / Math.max(1, spanPx - 1)) * spanM;
      if (lenM >= 0.55 && lenM <= 3.6) {
        const midPx = Math.round((s + lastHit) / 2);
        const startM = orient === "h" ? pxToMX(s) : pxToMY(s);
        const endM = orient === "h" ? pxToMX(lastHit) : pxToMY(lastHit);
        if (overlapsDoor(orient, fixedM, startM, endM) || overlapsWindow(orient, fixedM, startM, endM)) {
          continue;
        }

        // Tìm phòng nội thất tiếp giáp cửa sổ
        let roomId: string | undefined;
        let wallSide: BlueprintWindow["wallSide"] =
          orient === "h" ? (fixedM <= depthM / 2 ? "north" : "south") : fixedM <= widthM / 2 ? "west" : "east";
        for (const off of [8, 14, 22]) {
          for (const sgn of [-1, 1]) {
            const px = orient === "h" ? midPx : clamp(fixedPx + sgn * off, 0, cropW - 1);
            const py = orient === "h" ? clamp(fixedPx + sgn * off, 0, cropH - 1) : midPx;
            const lbl = expandedGrid[py * cropW + px];
            if (lbl > 0) {
              const rid = labelToRoomId.get(lbl);
              if (rid && !roomById.get(rid)?.isExterior) {
                roomId = rid;
                wallSide =
                  orient === "h"
                    ? sgn > 0
                      ? "north"
                      : "south"
                    : sgn > 0
                      ? "west"
                      : "east";
                break;
              }
            }
          }
          if (roomId) break;
        }

        if (!roomId) continue;
        const room = roomById.get(roomId)!;
        const isWet = room.isWetZone;
        const cleanLen = round2(clamp(lenM, 0.55, 3.2));
        const mx = orient === "h" ? pxToMX(midPx) : round2(fixedM);
        const my = orient === "h" ? round2(fixedM) : pxToMY(midPx);
        windows.push({
          id: `${idPrefix}win-cv-${winSeq++}`,
          roomId,
          mx,
          my,
          lengthM: cleanLen,
          widthM: cleanLen,
          x: 0,
          y: 0,
          length: 0,
          sillHeightM: isWet ? 1.45 : room.zone === "kitchen" ? 1.05 : room.zone === "living" ? 0.35 : 0.48,
          headHeightM: isWet ? 2.22 : 2.38,
          orientation: orient,
          wallOrientation: orient,
          wallSide,
        });
      }
    }
  };

  for (const hy of extHorizAxes) scanGlazingOnAxis("h", hy);
  for (const vx of extVertAxes) scanGlazingOnAxis("v", vx);

  // Bổ sung cửa sổ ngoại thất cho các phòng giáp tường bao ngoài chưa có cửa sổ nào (hỗ trợ bản vẽ CAD tường đặc kín)
  const roomsWithWin = new Set(windows.map((w) => w.roomId));
  const EDGE_TOL = 0.28;

  const hasExteriorWallNear = (
    orient: "h" | "v",
    fixed: number,
    start: number,
    end: number,
  ): boolean => {
    if (customWalls.length === 0) return true;
    return customWalls.some((cw) => {
      if (!cw.isExterior) return false;
      const isH = Math.abs(cw.x2M - cw.x1M) >= Math.abs(cw.y2M - cw.y1M);
      if ((orient === "h") !== isH) return false;
      const cwFixed = isH ? (cw.y1M + cw.y2M) / 2 : (cw.x1M + cw.x2M) / 2;
      if (Math.abs(cwFixed - fixed) > 0.35) return false;
      const cwStart = isH ? Math.min(cw.x1M, cw.x2M) : Math.min(cw.y1M, cw.y2M);
      const cwEnd = isH ? Math.max(cw.x1M, cw.x2M) : Math.max(cw.y1M, cw.y2M);
      return Math.min(cwEnd, end) - Math.max(cwStart, start) >= 0.65;
    });
  };

  for (const room of rooms) {
    if (room.isExterior || roomsWithWin.has(room.id)) continue;
    if (room.zone === "circulation" && /cầu thang|stair/i.test(room.name)) continue;

    const candidateSides: Array<{
      side: BlueprintWindow["wallSide"];
      orientation: "h" | "v";
      fixed: number;
      start: number;
      end: number;
    }> = [];

    for (const edge of getRoomAxisEdges(room)) {
      if (edge.orientation === "h") {
        if (edge.fixed <= EDGE_TOL) {
          candidateSides.push({ side: "north", orientation: "h", fixed: 0, start: edge.start, end: edge.end });
        } else if (edge.fixed >= depthM - EDGE_TOL) {
          candidateSides.push({ side: "south", orientation: "h", fixed: depthM, start: edge.start, end: edge.end });
        } else if (hasExteriorWallNear("h", edge.fixed, edge.start, edge.end)) {
          candidateSides.push({
            side: edge.fixed <= room.my + room.md / 2 ? "north" : "south",
            orientation: "h",
            fixed: edge.fixed,
            start: edge.start,
            end: edge.end,
          });
        }
      } else {
        if (edge.fixed <= EDGE_TOL) {
          candidateSides.push({ side: "west", orientation: "v", fixed: 0, start: edge.start, end: edge.end });
        } else if (edge.fixed >= widthM - EDGE_TOL) {
          candidateSides.push({ side: "east", orientation: "v", fixed: widthM, start: edge.start, end: edge.end });
        } else if (hasExteriorWallNear("v", edge.fixed, edge.start, edge.end)) {
          candidateSides.push({
            side: edge.fixed <= room.mx + room.mw / 2 ? "west" : "east",
            orientation: "v",
            fixed: edge.fixed,
            start: edge.start,
            end: edge.end,
          });
        }
      }
    }

    let placedForRoom = 0;
    const maxWinPerRoom = room.zone === "living" || room.zone === "bedroom" ? 1 : 1;

    for (const c of candidateSides) {
      if (placedForRoom >= maxWinPerRoom) break;
      const edgeLen = c.end - c.start;
      if (edgeLen < 1.15) continue;
      if (!hasExteriorWallNear(c.orientation, c.fixed, c.start, c.end)) continue;
      if (overlapsDoor(c.orientation, c.fixed, c.start, c.end)) continue;
      if (overlapsWindow(c.orientation, c.fixed, c.start, c.end)) continue;

      const isWet = room.isWetZone;
      const ratio = isWet ? 0.38 : room.zone === "living" ? 0.54 : 0.46;
      const winLen = round2(
        clamp(edgeLen * ratio, isWet ? 0.55 : 0.95, isWet ? 0.95 : Math.min(2.8, edgeLen - 0.5)),
      );
      if (winLen < 0.5) continue;

      const mid = round2((c.start + c.end) / 2);
      windows.push({
        id: `${idPrefix}win-fb-${winSeq++}`,
        roomId: room.id,
        mx: c.orientation === "h" ? mid : round2(c.fixed),
        my: c.orientation === "h" ? round2(c.fixed) : mid,
        lengthM: winLen,
        widthM: winLen,
        x: 0,
        y: 0,
        length: 0,
        sillHeightM: isWet ? 1.45 : room.zone === "kitchen" ? 1.05 : room.zone === "living" ? 0.35 : 0.48,
        headHeightM: isWet ? 2.22 : 2.38,
        orientation: c.orientation,
        wallOrientation: c.orientation,
        wallSide: c.side,
      });
      placedForRoom += 1;
    }
  }

  return windows;
}

/**
 * Giai đoạn 1 trên từng tầng: tách tường, cầu thang, phân vùng & đa giác trên toạ độ pixel
 * để tính tỷ lệ mét/px ĐỒNG NHẤT toàn công trình trước khi dựng toạ độ mét!
 */
function prepareFloorGeometryPx(params: {
  structMask: Uint8Array;
  boldMask: Uint8Array;
  lum: Uint8Array;
  outerEnvelopeMask: Uint8Array | null;
  columns: DetectedStructuralColumn[];
  gridW: number;
  region: FloorRegionBox;
  isLightLines: boolean;
  isAutoCadGray: boolean;
}): PreparedFloorGeometry {
  const {
    structMask,
    boldMask,
    lum,
    outerEnvelopeMask,
    columns,
    gridW,
    region,
    isLightLines,
    isAutoCadGray,
  } = params;

  const cropW = Math.max(20, region.bx1 - region.bx0 + 1);
  const cropH = Math.max(20, region.by1 - region.by0 + 1);
  const cropMask = new Uint8Array(cropW * cropH);
  const cropBoldMask = new Uint8Array(cropW * cropH);
  const cropLum = new Uint8Array(cropW * cropH);
  const cropOuterMask = outerEnvelopeMask ? new Uint8Array(cropW * cropH) : null;

  for (let y = 0; y < cropH; y++) {
    const srcRow = (region.by0 + y) * gridW + region.bx0;
    const dstRow = y * cropW;
    for (let x = 0; x < cropW; x++) {
      cropMask[dstRow + x] = structMask[srcRow + x];
      cropBoldMask[dstRow + x] = boldMask[srcRow + x];
      cropLum[dstRow + x] = lum[srcRow + x];
      if (cropOuterMask && outerEnvelopeMask) {
        cropOuterMask[dstRow + x] = outerEnvelopeMask[srcRow + x];
      }
    }
  }

  const cropColumns: DetectedStructuralColumn[] = columns
    .filter(
      (c) =>
        c.cx >= region.bx0 - 6 &&
        c.cx <= region.bx1 + 6 &&
        c.cy >= region.by0 - 6 &&
        c.cy <= region.by1 + 6,
    )
    .map((c) => ({
      cx: clamp(c.cx - region.bx0, 0, cropW - 1),
      cy: clamp(c.cy - region.by0, 0, cropH - 1),
      minX: clamp(c.minX - region.bx0, 0, cropW - 1),
      maxX: clamp(c.maxX - region.bx0, 0, cropW - 1),
      minY: clamp(c.minY - region.by0, 0, cropH - 1),
      maxY: clamp(c.maxY - region.by0, 0, cropH - 1),
      bw: c.bw,
      bh: c.bh,
    }));

  // CHẠY NHẬN DIỆN CẦU THANG TRƯỚC KHI TÁCH TƯỜNG!
  // Xoá sạch nét bậc cầu thang song song MẢNH (<= 3px) bên trong lòng thang khỏi mặt nạ tường để bậc thang không bao giờ
  // bị nhận nhầm thành tường giả hay đẻ ra hàng loạt phòng ảo, trong khi giữ nguyên 100% tường đặc & tường vây chu vi!
  const allInsideMask = new Uint8Array(cropW * cropH);
  allInsideMask.fill(1);
  const preWallWallExclude = isAutoCadGray ? cropMask : cropBoldMask;
  const preWallStairBoxes = detectStaircaseRegions(
    cropLum,
    preWallWallExclude,
    [],
    allInsideMask,
    cropW,
    cropH,
    isLightLines || isAutoCadGray,
  );
  const cleanedCropMask = suppressStairTreadsFromWallMask(
    cropMask,
    cropBoldMask,
    cropOuterMask,
    cropColumns,
    preWallStairBoxes,
    cropW,
    cropH,
  );

  let wallBands = extractWallBands(
    cleanedCropMask,
    cropBoldMask,
    cropLum,
    cropW,
    cropH,
    cropOuterMask,
    isAutoCadGray,
    cropColumns,
  );
  const { partitionGrid, candidateDoors } = buildPartitionGridAndDetectDoorGaps(
    wallBands,
    cropLum,
    cropW,
    cropH,
    isAutoCadGray,
    cropColumns,
  );

  let segResult = segmentRoomsAndFootprint(
    partitionGrid,
    wallBands,
    cropLum,
    isAutoCadGray ? cleanedCropMask : cropBoldMask,
    candidateDoors,
    cropW,
    cropH,
    isLightLines,
    isAutoCadGray,
    cropColumns,
    preWallStairBoxes,
  );
  let usedDirectFallback = false;

  if (segResult.regions.length < 2) {
    const directClosed = morphClose(cleanedCropMask, cropW, cropH, 3);
    const directSeg = segmentRoomsAndFootprint(
      directClosed,
      wallBands,
      cropLum,
      isAutoCadGray ? cleanedCropMask : cropBoldMask,
      candidateDoors,
      cropW,
      cropH,
      isLightLines,
      isAutoCadGray,
      cropColumns,
      preWallStairBoxes,
    );
    if (directSeg.regions.length > segResult.regions.length) {
      segResult = directSeg;
      usedDirectFallback = true;
    }
  }

  // Trong AutoCAD xám: loại các đoạn bình phong / vách trang trí lơ lửng hoàn toàn ngoài trời (2 bên đều là ngoại thất = 0)
  // để không sinh tường đặc chắn ngang hiên mở Tiền sảnh!
  if (isAutoCadGray && segResult.regions.length >= 2) {
    const indoorWallBands = wallBands.filter((b) => {
      const off = Math.max(6, Math.ceil(b.thicknessPx / 2) + 5);
      let touchesIndoor = false;
      for (const t of [0.15, 0.5, 0.85]) {
        const along = Math.round(b.start + (b.end - b.start) * t);
        if (b.axis === "h") {
          const x = clamp(along, 0, cropW - 1);
          const yA = clamp(b.pos - off, 0, cropH - 1);
          const yB = clamp(b.pos + off, 0, cropH - 1);
          if (segResult.expandedGrid[yA * cropW + x] > 0 || segResult.expandedGrid[yB * cropW + x] > 0) {
            touchesIndoor = true;
            break;
          }
        } else {
          const y = clamp(along, 0, cropH - 1);
          const xA = clamp(b.pos - off, 0, cropW - 1);
          const xB = clamp(b.pos + off, 0, cropW - 1);
          if (segResult.expandedGrid[y * cropW + xA] > 0 || segResult.expandedGrid[y * cropW + xB] > 0) {
            touchesIndoor = true;
            break;
          }
        }
      }
      return touchesIndoor;
    });
    if (indoorWallBands.length >= 4) {
      wallBands = indoorWallBands;
    }
  }

  const exteriorThicks = wallBands
    .filter((b) => classifyWallExterior(b, segResult.labelGrid, cropW, cropH))
    .map((b) => b.thicknessPx);
  const medianExteriorWallThickPx =
    exteriorThicks.length > 0 ? median(exteriorThicks) : 4;

  const sumPolyPx = segResult.regions.reduce((acc, r) => acc + (r.polyAreaPx ?? r.pixelCount), 0);
  const indoorPolyFillRatio = clamp(sumPolyPx / Math.max(1, cropW * cropH), 0.35, 1.0);

  return {
    region,
    cropW,
    cropH,
    cropMask: cleanedCropMask,
    cropBoldMask,
    cropLum,
    cropOuterMask,
    cropColumns,
    isAutoCadGray,
    wallBands,
    candidateDoors,
    stairBoxes: segResult.stairBoxes,
    segResult: {
      labelGrid: segResult.labelGrid,
      expandedGrid: segResult.expandedGrid,
      regions: segResult.regions,
      footprintMask: segResult.footprintMask,
      concaveTerrace: segResult.concaveTerrace,
    },
    usedDirectFallback,
    medianExteriorWallThickPx,
    indoorPolyFillRatio,
  };
}

/**
 * Hiệu chuẩn tỷ lệ ĐỒNG NHẤT (`metersPerPx`) cho toàn bộ các tầng trong cùng một công trình!
 * Xử lý hoàn hảo trường hợp 2 tầng xếp dọc trong 1 ảnh được phóng to/nhỏ khác nhau (như BP2:
 * Tầng trệt có sân trước/sau nên khung nhà nhỏ hơn Tầng lầu 25% trên ảnh, nhưng thực tế cùng 1 nhà phố!).
 */
function computeUnifiedFloorScales(
  preparedFloors: PreparedFloorGeometry[],
  options: BlueprintAnalysisOptions,
): Array<{ widthM: number; depthM: number; metersPerPx: number; targetAreaM2: number }> {
  const totalFloors = preparedFloors.length;
  const perFloorAreaHint =
    options.areaM2 !== undefined && Number.isFinite(options.areaM2) && options.areaM2 >= 15
      ? totalFloors === 1
        ? options.areaM2
        : options.areaM2 >= totalFloors * 55
          ? options.areaM2 / totalFloors
          : options.areaM2
      : undefined;

  if (totalFloors === 1) {
    const f = preparedFloors[0];
    const aspect = clamp(f.cropW / f.cropH, 0.35, 3.6);
    const roomCount = f.segResult.regions.length;
    const defaultArea = (() => {
      if (options.bedroomsHint !== undefined && options.bedroomsHint > 0) {
        return clamp(
          Math.round(34 + options.bedroomsHint * 23 + (options.bathroomsHint ?? 1) * 7),
          45,
          260,
        );
      }
      if (roomCount >= 2) {
        return clamp(Math.round(roomCount * 13.8), 48, 180);
      }
      return 75;
    })();
    const targetArea =
      perFloorAreaHint !== undefined ? round1(clamp(perFloorAreaHint, 15, 1200)) : defaultArea;
    const widthM = round2(Math.sqrt((targetArea / f.indoorPolyFillRatio) * aspect));
    const depthM = round2(widthM / aspect);
    return [{ widthM, depthM, metersPerPx: widthM / Math.max(1, f.cropW), targetAreaM2: targetArea }];
  }

  // Nhiều tầng: tính khung bao chuẩn (canonical envelope) từ trung vị các tầng
  const aspects = preparedFloors.map((f) => clamp(f.cropW / f.cropH, 0.32, 4.0));
  const medAspect = median(aspects);
  const medFill = median(preparedFloors.map((f) => f.indoorPolyFillRatio));
  const avgRooms =
    preparedFloors.reduce((acc, f) => acc + Math.max(1, f.segResult.regions.length), 0) /
    totalFloors;

  const isNarrowTownhouse = medAspect >= 2.2 || medAspect <= 0.48 || options.propertyType === "nha-pho";
  const canonicalPerFloorArea =
    perFloorAreaHint !== undefined
      ? round1(clamp(perFloorAreaHint, 20, 1200))
      : isNarrowTownhouse
        ? clamp(Math.round(25 * Math.max(medAspect, 1 / medAspect)), 62, 86)
        : clamp(Math.round(avgRooms * 16.5), 55, 220);

  const canonicalWidthM = Math.sqrt((canonicalPerFloorArea / medFill) * medAspect);
  const canonicalDepthM = canonicalWidthM / medAspect;
  const canonicalShortM = Math.min(canonicalWidthM, canonicalDepthM);

  const medShortPx = median(preparedFloors.map((f) => Math.min(f.cropW, f.cropH)));
  const medWallThickPx = median(preparedFloors.map((f) => f.medianExteriorWallThickPx));

  return preparedFloors.map((f, idx) => {
    const aspect = aspects[idx];
    const shortPx = Math.min(f.cropW, f.cropH);
    const aspectRatioDelta = Math.max(aspect / medAspect, medAspect / aspect);
    const thickRatio = f.medianExteriorWallThickPx / Math.max(1, medWallThickPx);
    const shortRatio = shortPx / Math.max(1, medShortPx);

    // Kiểm tra xem tầng này có bị phóng/thu khác tỷ lệ đồ họa so với tầng khác hay cùng tỷ lệ nhưng nhỏ hơn thật (tum mái)
    const likelyZoomMismatch =
      aspectRatioDelta <= 1.28 ||
      (Math.abs(shortRatio - thickRatio) <= 0.35 && Math.abs(shortRatio - 1) >= 0.08);

    let metersPerPx: number;
    if (likelyZoomMismatch) {
      // Khóa cạnh ngắn kết cấu (bề rộng mặt tiền nhà phố / bề rộng khối nhà) 100% thống nhất giữa mọi tầng!
      metersPerPx = canonicalShortM / Math.max(1, shortPx);
    } else {
      // Tầng tum / sân thượng thu hẹp thật trên cùng tỷ lệ vẽ
      metersPerPx = canonicalShortM / Math.max(1, medShortPx);
    }

    const widthM = round2(clamp(f.cropW * metersPerPx, 2.8, 60));
    const depthM = round2(clamp(f.cropH * metersPerPx, 2.8, 60));
    const targetAreaM2 = round1(Math.max(15, widthM * depthM * f.indoorPolyFillRatio));
    return { widthM, depthM, metersPerPx, targetAreaM2 };
  });
}

/**
 * Giai đoạn 2 trên từng tầng: chuyển tường, đa giác phòng (`room.polygon`), cửa đi, cửa sổ & nội thất
 * sang hệ mét chuẩn theo `scale` thống nhất!
 */
function finalizeFloorLevel(params: {
  prepared: PreparedFloorGeometry;
  scale: { widthM: number; depthM: number; metersPerPx: number; targetAreaM2: number };
  levelNum: number;
  totalFloors: number;
  label: string;
  wallHeightM: number;
  contrast: number;
  separability: number;
  sourceImageUrl?: string;
  options: BlueprintAnalysisOptions;
}): SingleFloorExtractionOutput {
  const {
    prepared,
    scale,
    levelNum,
    totalFloors,
    label,
    wallHeightM,
    contrast,
    separability,
    sourceImageUrl,
    options,
  } = params;

  const {
    region,
    cropW,
    cropH,
    cropBoldMask,
    cropLum,
    cropOuterMask,
    wallBands,
    candidateDoors,
    segResult,
    usedDirectFallback,
  } = prepared;

  const { widthM, depthM, metersPerPx, targetAreaM2 } = scale;
  const idPrefix = levelNum === 1 ? "" : `f${levelNum}_`;

  const pxToMX = (px: number) => round2((clamp(px, 0, cropW) / Math.max(1, cropW)) * widthM);
  const pxToMY = (py: number) => round2((clamp(py, 0, cropH) / Math.max(1, cropH)) * depthM);

  const hWallCoords = new Set<number>([0, depthM]);
  const vWallCoords = new Set<number>([0, widthM]);

  const rawCustomWalls: BlueprintWallSegment[] = wallBands.map((band, idx) => {
    const isExt = classifyWallExterior(band, segResult.labelGrid, cropW, cropH);
    const thicknessM = isExt ? 0.2 : 0.11;
    if (band.axis === "h") {
      let yM = pxToMY(band.pos);
      if (yM <= 0.22) yM = 0;
      else if (depthM - yM <= 0.22) yM = depthM;
      hWallCoords.add(yM);
      let x1M = pxToMX(band.start);
      let x2M = pxToMX(band.end);
      if (x1M <= 0.22) x1M = 0;
      if (widthM - x2M <= 0.22) x2M = widthM;
      return {
        id: `${idPrefix}cw-raw-${idx + 1}`,
        x1M,
        y1M: yM,
        x2M,
        y2M: yM,
        thicknessM,
        isExterior: isExt,
      };
    }
    let xM = pxToMX(band.pos);
    if (xM <= 0.22) xM = 0;
    else if (widthM - xM <= 0.22) xM = widthM;
    vWallCoords.add(xM);
    let y1M = pxToMY(band.start);
    let y2M = pxToMY(band.end);
    if (y1M <= 0.22) y1M = 0;
    if (depthM - y2M <= 0.22) y2M = depthM;
    return {
      id: `${idPrefix}cw-raw-${idx + 1}`,
      x1M: xM,
      y1M,
      x2M: xM,
      y2M,
      thicknessM,
      isExterior: isExt,
    };
  });

  const snapToAxis = (val: number, coords: number[], tol = 0.28): number => {
    let best = val;
    let bestDiff = tol;
    for (const c of coords) {
      const diff = Math.abs(val - c);
      if (diff <= bestDiff) {
        bestDiff = diff;
        best = c;
      }
    }
    return round2(best);
  };

  const hCoordsArr = Array.from(hWallCoords);
  const vCoordsArr = Array.from(vWallCoords);

  const snappedCustomWalls = rawCustomWalls
    .map((w) => {
      const isH = Math.abs(w.x2M - w.x1M) >= Math.abs(w.y2M - w.y1M);
      if (isH) {
        return {
          ...w,
          x1M: snapToAxis(w.x1M, vCoordsArr, 0.25),
          x2M: snapToAxis(w.x2M, vCoordsArr, 0.25),
        };
      }
      return {
        ...w,
        y1M: snapToAxis(w.y1M, hCoordsArr, 0.25),
        y2M: snapToAxis(w.y2M, hCoordsArr, 0.25),
      };
    })
    .filter((w) => Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M) >= 0.16);

  // Chuyển đa giác phòng từ pixel -> hệ mét đồng bộ từng trục X/Y để bảo toàn 100% tính trực giao & 0% chồng lấp!
  const convertAndSnapPolygonM = (polyPx: BlueprintPoint2D[] | undefined): BlueprintPoint2D[] | undefined => {
    if (!polyPx || polyPx.length < 3) return undefined;
    const snapXMap = new Map<number, number>();
    const snapYMap = new Map<number, number>();
    for (const pt of polyPx) {
      if (!snapXMap.has(pt.x)) {
        snapXMap.set(pt.x, snapToAxis(pxToMX(pt.x), vCoordsArr, 0.08));
      }
      if (!snapYMap.has(pt.y)) {
        snapYMap.set(pt.y, snapToAxis(pxToMY(pt.y), hCoordsArr, 0.08));
      }
    }
    const rawM = polyPx.map((pt) => ({
      x: snapXMap.get(pt.x)!,
      y: snapYMap.get(pt.y)!,
    }));
    const cleaned = mergeCollinearVertices(rawM, 0.03)
      .slice(0, 32)
      .map((p) => ({ x: round2(clamp(p.x, 0, widthM)), y: round2(clamp(p.y, 0, depthM)) }));
    if (cleaned.length < 3 || computePolygonAreaM2(cleaned) < 0.4) return undefined;
    return cleaned;
  };

  let rawRoomInputs: RawRoomInput[] = [];
  const labelToRoomId = new Map<number, string>();

  if (segResult.regions.length > 0) {
    const exactPolyAreas: number[] = [];
    const builtPolys: Array<BlueprintPoint2D[] | undefined> = [];

    for (const reg of segResult.regions) {
      const polyM = convertAndSnapPolygonM(reg.polygonPx);
      builtPolys.push(polyM);
      const area = polyM ? computePolygonAreaM2(polyM) : (reg.pixelCount / Math.max(1, cropW * cropH)) * widthM * depthM;
      exactPolyAreas.push(Math.max(1.2, area));
    }

    const totalExactArea = exactPolyAreas.reduce((a, b) => a + b, 0) || 1;
    // Bảo toàn tỷ lệ diện tích Shoelace chuẩn; chỉ hiệu chỉnh sai số làm tròn nhỏ khi user nhập areaM2 cố định
    const scaleArea =
      options.areaM2 !== undefined && totalFloors === 1
        ? targetAreaM2 / totalExactArea
        : 1;

    rawRoomInputs = segResult.regions.map((reg, idx) => {
      const id = reg.isStaircase ? `${idPrefix}room_stair_${idx + 1}` : `${idPrefix}room_${idx + 1}`;
      labelToRoomId.set(reg.labelId, id);

      const polyM = builtPolys[idx];
      let x1: number;
      let y1: number;
      let x2: number;
      let y2: number;
      if (polyM && polyM.length >= 3) {
        x1 = Math.min(...polyM.map((p) => p.x));
        x2 = Math.max(...polyM.map((p) => p.x));
        y1 = Math.min(...polyM.map((p) => p.y));
        y2 = Math.max(...polyM.map((p) => p.y));
      } else {
        x1 = snapToAxis(pxToMX(reg.minX), vCoordsArr, 0.3);
        y1 = snapToAxis(pxToMY(reg.minY), hCoordsArr, 0.3);
        x2 = snapToAxis(pxToMX(reg.maxX), vCoordsArr, 0.3);
        y2 = snapToAxis(pxToMY(reg.maxY), hCoordsArr, 0.3);
      }

      const mx = round2(clamp(Math.min(x1, x2), 0, Math.max(0, widthM - 0.5)));
      const my = round2(clamp(Math.min(y1, y2), 0, Math.max(0, depthM - 0.5)));
      const mw = round2(clamp(Math.abs(x2 - x1), 0.6, widthM - mx));
      const md = round2(clamp(Math.abs(y2 - y1), 0.6, depthM - my));

      const rectPolyFallback: BlueprintPoint2D[] = [
        { x: mx, y: my },
        { x: round2(mx + mw), y: my },
        { x: round2(mx + mw), y: round2(my + md) },
        { x: mx, y: round2(my + md) },
      ];
      const finalPoly = polyM ?? rectPolyFallback;
      const areaM2 = Math.max(1.4, round1(exactPolyAreas[idx] * scaleArea));

      return {
        id,
        labelId: reg.labelId,
        mx,
        my,
        mw,
        md,
        areaM2,
        polygon: finalPoly,
        isStaircase: reg.isStaircase,
        hasGaragePortal: reg.hasGaragePortal,
        interiorInkDensity: reg.interiorInkDensity,
      };
    });

    // Vùng sân vườn / Terrace chữ L ngoài trời (chỉ ở tầng 1)
    if (levelNum === 1 && segResult.concaveTerrace) {
      const t = segResult.concaveTerrace;
      const tPoly = convertAndSnapPolygonM(t.polygonPx);
      const tx1 = tPoly ? Math.min(...tPoly.map((p) => p.x)) : snapToAxis(pxToMX(t.minX), vCoordsArr, 0.34);
      const ty1 = tPoly ? Math.min(...tPoly.map((p) => p.y)) : snapToAxis(pxToMY(t.minY), hCoordsArr, 0.34);
      const tx2 = tPoly ? Math.max(...tPoly.map((p) => p.x)) : snapToAxis(pxToMX(t.maxX), vCoordsArr, 0.34);
      const ty2 = tPoly ? Math.max(...tPoly.map((p) => p.y)) : snapToAxis(pxToMY(t.maxY), hCoordsArr, 0.34);
      const tmx = round2(clamp(Math.min(tx1, tx2), 0, Math.max(0, widthM - 1.0)));
      const tmy = round2(clamp(Math.min(ty1, ty2), 0, Math.max(0, depthM - 1.0)));
      const tmw = round2(clamp(Math.abs(tx2 - tx1), 1.0, widthM - tmx));
      const tmd = round2(clamp(Math.abs(ty2 - ty1), 1.0, depthM - tmy));
      const minOutdoorSide = t.outdoorKind === "porch" ? 1.1 : 1.8;
      if (tmw >= minOutdoorSide && tmd >= minOutdoorSide) {
        const finalTPoly = tPoly ?? [
          { x: tmx, y: tmy },
          { x: round2(tmx + tmw), y: tmy },
          { x: round2(tmx + tmw), y: round2(tmy + tmd) },
          { x: tmx, y: round2(tmy + tmd) },
        ];
        rawRoomInputs.push({
          id: `${idPrefix}room_terrace`,
          labelId: t.labelId,
          mx: tmx,
          my: tmy,
          mw: tmw,
          md: tmd,
          areaM2: round1(Math.max(3, computePolygonAreaM2(finalTPoly))),
          polygon: finalTPoly,
          isOutdoorNotch: true,
          outdoorKind: t.outdoorKind ?? "terrace",
        });
      }
    }
  } else {
    const splitX = round2(widthM * 0.56);
    const splitY = round2(depthM * 0.58);
    rawRoomInputs = [
      {
        id: `${idPrefix}room_1`,
        labelId: 1,
        mx: 0,
        my: 0,
        mw: splitX,
        md: depthM,
        areaM2: round1(targetAreaM2 * 0.56),
        polygon: [
          { x: 0, y: 0 },
          { x: splitX, y: 0 },
          { x: splitX, y: depthM },
          { x: 0, y: depthM },
        ],
      },
      {
        id: `${idPrefix}room_2`,
        labelId: 2,
        mx: splitX,
        my: 0,
        mw: round2(widthM - splitX),
        md: splitY,
        areaM2: round1(targetAreaM2 * 0.28),
        polygon: [
          { x: splitX, y: 0 },
          { x: widthM, y: 0 },
          { x: widthM, y: splitY },
          { x: splitX, y: splitY },
        ],
      },
      {
        id: `${idPrefix}room_3`,
        labelId: 3,
        mx: splitX,
        my: splitY,
        mw: round2(widthM - splitX),
        md: round2(depthM - splitY),
        areaM2: round1(targetAreaM2 * 0.16),
        polygon: [
          { x: splitX, y: splitY },
          { x: widthM, y: splitY },
          { x: widthM, y: depthM },
          { x: splitX, y: depthM },
        ],
      },
    ];
  }

  const { rooms: classifiedRooms, entranceRoomId } = classifyDetectedRoomsForLevel(
    rawRoomInputs,
    widthM,
    depthM,
    levelNum,
    totalFloors,
    options,
    snappedCustomWalls,
  );

  const doors = buildDoorsAndEnsureReachability(
    classifiedRooms,
    entranceRoomId,
    candidateDoors,
    segResult.expandedGrid,
    labelToRoomId,
    cropW,
    cropH,
    widthM,
    depthM,
    idPrefix,
    levelNum >= 2,
    snappedCustomWalls,
  );

  let finalCustomWalls: BlueprintWallSegment[];
  if (snappedCustomWalls.length >= 4) {
    finalCustomWalls = cutDoorsFromCustomWalls(snappedCustomWalls, doors, idPrefix);
  } else {
    const synthEdges: BlueprintWallSegment[] = [
      { id: `${idPrefix}cw-f-1`, x1M: 0, y1M: 0, x2M: widthM, y2M: 0, thicknessM: 0.2, isExterior: true },
      { id: `${idPrefix}cw-f-2`, x1M: 0, y1M: depthM, x2M: widthM, y2M: depthM, thicknessM: 0.2, isExterior: true },
      { id: `${idPrefix}cw-f-3`, x1M: 0, y1M: 0, x2M: 0, y2M: depthM, thicknessM: 0.2, isExterior: true },
      { id: `${idPrefix}cw-f-4`, x1M: widthM, y1M: 0, x2M: widthM, y2M: depthM, thicknessM: 0.2, isExterior: true },
    ];
    let sIdx = 5;
    for (const r of classifiedRooms) {
      if (r.isExterior) continue;
      if (r.mx > 0.2) {
        synthEdges.push({
          id: `${idPrefix}cw-f-${sIdx++}`,
          x1M: r.mx,
          y1M: r.my,
          x2M: r.mx,
          y2M: round2(r.my + r.md),
          thicknessM: 0.11,
          isExterior: false,
        });
      }
      if (r.my > 0.2) {
        synthEdges.push({
          id: `${idPrefix}cw-f-${sIdx++}`,
          x1M: r.mx,
          y1M: r.my,
          x2M: round2(r.mx + r.mw),
          y2M: r.my,
          thicknessM: 0.11,
          isExterior: false,
        });
      }
    }
    finalCustomWalls = cutDoorsFromCustomWalls(synthEdges, doors, idPrefix);
  }

  const windows = detectAndGenerateExteriorWindows({
    rooms: classifiedRooms,
    doors,
    customWalls: finalCustomWalls,
    cropLum,
    cropOuterMask,
    cropBoldMask,
    expandedGrid: segResult.expandedGrid,
    labelToRoomId,
    cropW,
    cropH,
    widthM,
    depthM,
    idPrefix,
  });

  let confidence = 54;
  if (contrast >= 80) confidence += 10;
  else if (contrast >= 40) confidence += 5;
  confidence += Math.round(separability * 12);
  if (region.hasStrongStructure) confidence += 8;
  if (snappedCustomWalls.length >= 6) confidence += 8;
  if (segResult.regions.length >= 2 && segResult.regions.length <= 14) confidence += 8;
  if (usedDirectFallback) confidence -= 8;
  if (segResult.regions.length === 0) confidence = 38;
  confidence = clamp(Math.round(confidence), 38, 96);

  const builtLevel = rebuildFixturesForLevel({
    level: levelNum,
    label,
    widthM,
    depthM,
    areaM2: round1(
      classifiedRooms.filter((r) => !r.isExterior).reduce((s, r) => s + r.areaM2, 0) || targetAreaM2,
    ),
    wallHeightM,
    rooms: classifiedRooms,
    doors,
    windows,
    fixtures: [],
    customWalls: finalCustomWalls,
    ...(sourceImageUrl ? { sourceImageUrl } : {}),
    cropBox: region.cropBox,
    footprintMask: segResult.footprintMask,
  });

  return {
    levelData: builtLevel,
    entranceRoomId,
    confidence,
    usedDirectFallback,
    metersPerPx,
    rawWallCount: finalCustomWalls.length,
  };
}

/**
 * Tinh chỉnh tùy chọn nhãn phòng bằng Gemini Vision (khi có `GEMINI_API_KEY`).
 * Đọc nguyên văn chữ in trên bản vẽ và ánh xạ vào đúng đa giác phòng CV!
 */
async function refineRoomsWithGeminiVision(
  buffer: Buffer,
  blueprint: ArchitecturalBlueprint,
): Promise<ArchitecturalBlueprint | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_VISION_TIMEOUT_MS);

  try {
    const compactPng = await sharp(buffer)
      .rotate()
      .flatten({ background: "#ffffff" })
      .resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 8 })
      .toBuffer();

    const levels = blueprint.levels ?? [];
    const targetLevels =
      levels.length > 0
        ? levels
        : [
            {
              level: 1,
              label: blueprint.floorLabel,
              widthM: blueprint.widthM,
              depthM: blueprint.depthM,
              rooms: blueprint.rooms,
              cropBox: blueprint.cropBox,
            },
          ];

    const payloadRooms = targetLevels.map((lvl) => {
      const cb = lvl.cropBox ?? { x: 0, y: 0, w: 1, h: 1 };
      return {
        level: lvl.level,
        floorLabel: lvl.label,
        cropBoxPct: {
          x: Math.round(cb.x * 100),
          y: Math.round(cb.y * 100),
          w: Math.round(cb.w * 100),
          h: Math.round(cb.h * 100),
        },
        rooms: lvl.rooms.map((r) => {
          const localCx = (r.mx + r.mw / 2) / Math.max(0.1, lvl.widthM);
          const localCy = (r.my + r.md / 2) / Math.max(0.1, lvl.depthM);
          return {
            id: r.id,
            xPct: Math.round((r.mx / Math.max(0.1, lvl.widthM)) * 100),
            yPct: Math.round((r.my / Math.max(0.1, lvl.depthM)) * 100),
            wPct: Math.round((r.mw / Math.max(0.1, lvl.widthM)) * 100),
            hPct: Math.round((r.md / Math.max(0.1, lvl.depthM)) * 100),
            imgCxPct: Math.round((cb.x + localCx * cb.w) * 100),
            imgCyPct: Math.round((cb.y + localCy * cb.h) * 100),
            areaM2: r.areaM2,
            currentName: r.name,
            currentZone: r.zone,
          };
        }),
      };
    });

    const prompt =
      "Bạn là kiến trúc sư đọc bản vẽ mặt bằng kiến trúc AutoCAD 2D (có thể gồm 1 hoặc nhiều tầng). Hãy đọc CHÍNH XÁC NGUYÊN VĂN mọi tên phòng và diện tích m² in trên ảnh (ví dụ: PHÒNG KHÁCH 39 M2, PHÒNG BẾP + ĂN 19 M2, SẢNH THANG 11.5 M2, PHÒNG NGỦ 13 M2, WC 3 M2, TIỀN SẢNH, SÂN ƯỚT, P. NGỦ 1, WC1, WC2, Garage, Bathroom, Bedroom, Kitchen, Terrace, Cầu thang...). " +
      "Với mỗi phòng đã tách trong danh sách dưới đây, hãy khớp theo tọa độ `imgCxPct/imgCyPct` (tâm chuẩn hóa 0..100 trên toàn ảnh) và `xPct/yPct/wPct/hPct` (trong tầng), trả về tên tiếng Việt chuẩn, mã `zone` (`living`, `kitchen`, `bedroom`, `wet`, `outdoor`, `workspace`, `entry`, `circulation`), diện tích in `printedAreaM2` (nếu có in số m² rõ ràng trên bản vẽ) và tâm chữ `cxPct`, `cyPct` (0..100 trên ảnh). " +
      'Trả về DUY NHẤT JSON array: [{"id":"...","name":"...","zone":"...","printedAreaM2":19,"cxPct":28,"cyPct":34}]. Không thêm giải thích hay markdown.\n' +
      JSON.stringify(payloadRooms);

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: "image/png",
                    data: compactPng.toString("base64"),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1200,
          },
        }),
        cache: "no-store",
        signal: controller.signal,
      },
    );

    if (!res.ok) return null;
    const payload = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) return null;

    const jsonMatch = /\[[\s\S]*\]/.exec(rawText);
    if (!jsonMatch) return null;
    const parsed: unknown = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    // Lập bản đồ room id + tọa độ tâm toàn ảnh để khớp dự phòng theo centroid nếu Gemini bỏ sót/lệch `id`
    const allKnownRooms: Array<{ id: string; imgCxPct: number; imgCyPct: number; areaM2: number }> = [];
    for (const lvl of payloadRooms) {
      for (const rm of lvl.rooms) {
        allKnownRooms.push({
          id: rm.id,
          imgCxPct: rm.imgCxPct,
          imgCyPct: rm.imgCyPct,
          areaM2: rm.areaM2,
        });
      }
    }
    const knownById = new Map(allKnownRooms.map((r) => [r.id, r]));

    const updateById = new Map<string, { name: string; zone: BlueprintZone; printedAreaM2?: number }>();
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      let id = typeof rec.id === "string" ? rec.id.trim() : "";
      const name =
        typeof rec.name === "string"
          ? rec.name.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 64)
          : "";
      const zone = typeof rec.zone === "string" ? (rec.zone.trim() as BlueprintZone) : null;
      const cxPct = typeof rec.cxPct === "number" && Number.isFinite(rec.cxPct) ? rec.cxPct : undefined;
      const cyPct = typeof rec.cyPct === "number" && Number.isFinite(rec.cyPct) ? rec.cyPct : undefined;
      const rawPrintedArea =
        typeof rec.printedAreaM2 === "number" && Number.isFinite(rec.printedAreaM2) && rec.printedAreaM2 >= 1.2 && rec.printedAreaM2 <= 500
          ? round1(rec.printedAreaM2)
          : undefined;

      if ((!id || !knownById.has(id)) && cxPct !== undefined && cyPct !== undefined) {
        let bestId = "";
        let bestDist = 18;
        for (const kr of allKnownRooms) {
          if (updateById.has(kr.id)) continue;
          const dist = Math.hypot(kr.imgCxPct - cxPct, kr.imgCyPct - cyPct);
          if (dist < bestDist) {
            bestDist = dist;
            bestId = kr.id;
          }
        }
        id = bestId;
      }

      if (id && knownById.has(id) && name && zone && VALID_ZONES.has(zone)) {
        const ref = knownById.get(id)!;
        const validArea =
          rawPrintedArea !== undefined &&
          rawPrintedArea >= ref.areaM2 * 0.4 &&
          rawPrintedArea <= ref.areaM2 * 2.5
            ? rawPrintedArea
            : undefined;
        updateById.set(id, { name, zone, ...(validArea !== undefined ? { printedAreaM2: validArea } : {}) });
      }
    }

    if (updateById.size === 0) return null;

    const applyPatch = (rooms: BlueprintRoom[]) =>
      rooms.map((r) => {
        const patch = updateById.get(r.id);
        if (!patch) return r;
        return {
          ...r,
          name: patch.name,
          shortLabel: deriveShortRoomLabel(patch.name),
          zone: patch.zone,
          ...(patch.printedAreaM2 !== undefined ? { areaM2: patch.printedAreaM2 } : {}),
        };
      });

    if (blueprint.levels && blueprint.levels.length > 0) {
      const patchedLevels = blueprint.levels.map((lvl) =>
        rebuildFixturesForLevel({
          ...lvl,
          rooms: applyPatch(lvl.rooms),
        }),
      );
      return rebuildFixturesForCustomRooms({
        ...blueprint,
        rooms: patchedLevels[0].rooms,
        levels: patchedLevels,
      });
    }

    return rebuildFixturesForCustomRooms({
      ...blueprint,
      rooms: applyPatch(blueprint.rooms),
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function defaultFloorLabel(levelNum: number, totalFloors: number): string {
  if (totalFloors <= 1) return "Tầng 1 (Mặt bằng chính)";
  if (levelNum === 1) return "Tầng 1 (Tầng trệt)";
  if (levelNum === 2) return "Tầng 2 (Tầng lầu)";
  return `Tầng ${levelNum}`;
}

function assembleMultiFloorResult(params: {
  levelOutputs: SingleFloorExtractionOutput[];
  resolvedSensitivity: BlueprintWallSensitivity;
  method: "cv-sharp" | "cv-sharp+gemini";
  wallHeightM: number;
  propertyType?: PropertyType;
  primarySourceUrl?: string;
}): BlueprintAnalysisResult {
  const { levelOutputs, resolvedSensitivity, method, wallHeightM, propertyType, primarySourceUrl } =
    params;
  const levels = levelOutputs.map((o) => o.levelData);
  const primary = levels[0];
  const floorCount = levels.length;

  const avgConfidence = clamp(
    Math.round(
      levelOutputs.reduce((acc, o) => acc + o.confidence, 0) / Math.max(1, levelOutputs.length),
    ),
    38,
    98,
  );

  const totalRooms = levels.reduce((acc, l) => acc + l.rooms.length, 0);
  const totalWalls = levels.reduce((acc, l) => acc + l.customWalls.length, 0);
  const totalBedrooms = levels.reduce(
    (acc, l) => acc + l.rooms.filter((r) => r.zone === "bedroom").length,
    0,
  );
  const totalBathrooms = Math.max(
    1,
    levels.reduce((acc, l) => acc + l.rooms.filter((r) => r.zone === "wet").length, 0),
  );
  const totalArea = round1(
    levels.reduce(
      (acc, l) =>
        acc + (l.rooms.filter((r) => !r.isExterior).reduce((s, r) => s + r.areaM2, 0) || l.areaM2),
      0,
    ),
  );
  const primaryArea = round1(
    primary.rooms.reduce((acc, r) => acc + r.areaM2, 0) || primary.areaM2,
  );

  const { svgWidth, svgHeight, pxPerMeter, originX, originY } = computeSvgTransform(
    primary.widthM,
    primary.depthM,
  );
  const archetype = resolveBlueprintArchetype({
    area: floorCount > 1 ? totalArea : primaryArea,
    bedrooms: totalBedrooms,
    bathrooms: totalBathrooms,
    propertyType: propertyType ?? (floorCount >= 2 ? "nha-pho" : undefined),
    floors: floorCount,
  });

  const floorHeadline =
    floorCount > 1
      ? `Tách tự động ${floorCount} tầng · ${totalWalls} đoạn tường & ${totalRooms} không gian (${primary.widthM.toLocaleString("vi-VN")}m × ${primary.depthM.toLocaleString("vi-VN")}m · độ tin cậy ${avgConfidence}%)`
      : `Tách được ${totalWalls} đoạn tường & ${totalRooms} không gian từ bản vẽ gốc (${primary.widthM.toLocaleString("vi-VN")}m × ${primary.depthM.toLocaleString("vi-VN")}m · độ tin cậy ${avgConfidence}%)`;

  const blueprint: ArchitecturalBlueprint = {
    archetype,
    archetypeLabel:
      floorCount > 1
        ? `Bản vẽ tải lên · Nhà ${floorCount} tầng 3D tự động`
        : "Bản vẽ tải lên · Dựng 3D tự động",
    floorLevel: 1,
    totalFloors: floorCount,
    floorLabel:
      floorCount > 1
        ? `${primary.label} (${floorCount} tầng · ${primary.widthM.toLocaleString("vi-VN")}m × ${primary.depthM.toLocaleString("vi-VN")}m)`
        : `Mặt bằng trích xuất từ bản vẽ (${primary.widthM.toLocaleString("vi-VN")}m × ${primary.depthM.toLocaleString("vi-VN")}m)`,
    widthM: primary.widthM,
    depthM: primary.depthM,
    svgWidth,
    svgHeight,
    originX,
    originY,
    pxPerMeter,
    entranceRoomId: levelOutputs[0].entranceRoomId,
    rooms: primary.rooms,
    doors: primary.doors,
    windows: primary.windows,
    fixtures: primary.fixtures,
    wallSpans: buildWallSpansFromCustomWalls(primary.customWalls, originX, originY, pxPerMeter),
    customWalls: primary.customWalls,
    ...(primarySourceUrl ?? primary.sourceImageUrl
      ? { sourceImageUrl: primarySourceUrl ?? primary.sourceImageUrl }
      : {}),
    wallHeightM,
    isCustomUploaded: true,
    extractionConfidence: avgConfidence,
    extractionSummary: floorHeadline,
    levels,
    floorCount,
    wallSensitivity: resolvedSensitivity,
    ...(primary.cropBox ? { cropBox: primary.cropBox } : {}),
  };

  return {
    blueprint,
    inferredMeta: {
      area: floorCount > 1 ? totalArea : primaryArea,
      bedrooms: totalBedrooms,
      bathrooms: totalBathrooms,
      floors: floorCount,
      lotWidthM: primary.widthM,
      lotDepthM: primary.depthM,
      detectedRooms: totalRooms,
      wallSegments: totalWalls,
      confidence: avgConfidence,
      method,
      sensitivity: resolvedSensitivity,
    },
  };
}

/**
 * Động cơ Thị giác Máy tính v2 (Architectural Vector Wall-Graph + Polygonal Rooms + Parallel-Tread Staircase + Unified Multi-Floor Scale):
 * Phân tích trực tiếp bản vẽ mặt bằng 2D (1 tầng chữ L hoặc nhiều tầng xếp chung 1 tờ!) sang dữ liệu CAD 2D & 3D chính xác.
 */
export async function analyzeBlueprintImage(
  buffer: Buffer,
  options: BlueprintAnalysisOptions = {},
): Promise<BlueprintAnalysisResult> {
  if (!buffer || buffer.byteLength === 0) {
    throw new BlueprintAnalysisError("Dữ liệu ảnh bản vẽ trống hoặc không hợp lệ.");
  }

  const grid = await decodeBlueprintGrid(buffer);
  const requestedSensitivity: BlueprintWallSensitivity = options.sensitivity ?? "auto";
  const struct = extractStructuralWallMasks(grid, requestedSensitivity);

  const floorRegions = detectFloorRegions(
    struct.sheetMask,
    grid.lum,
    grid.w,
    grid.h,
    options.floorCountHint,
  );
  const totalFloors = floorRegions.length;
  const wallHeightM = round2(clamp(options.wallHeightM ?? 3.0, 2.2, 5.0));

  // Giai đoạn 1: Trích xuất tường, cầu thang & phân vùng pixel cho TẤT CẢ các tầng trước
  const preparedFloors = floorRegions.map((region) =>
    prepareFloorGeometryPx({
      structMask: struct.mask,
      boldMask: struct.boldMask,
      lum: grid.lum,
      outerEnvelopeMask: struct.outerEnvelopeMask,
      columns: struct.columns,
      gridW: grid.w,
      region,
      isLightLines: struct.resolvedSensitivity === "light-lines",
      isAutoCadGray: struct.resolvedSensitivity === "autocad-gray",
    }),
  );

  // Giai đoạn 2: Hiệu chuẩn TỶ LỆ ĐỒNG NHẤT toàn công trình (chống lệch Jenga 25% giữa Tầng 1 và Tầng 2!)
  const unifiedScales = computeUnifiedFloorScales(preparedFloors, options);

  // Giai đoạn 3: Chuyển đổi sang hệ mét chuẩn với đa giác phòng thật (`room.polygon`), cửa đi, cửa sổ & cầu thang 3D
  const levelOutputs: SingleFloorExtractionOutput[] = preparedFloors.map((prepared, i) =>
    finalizeFloorLevel({
      prepared,
      scale: unifiedScales[i],
      levelNum: i + 1,
      totalFloors,
      label: defaultFloorLabel(i + 1, totalFloors),
      wallHeightM,
      contrast: struct.contrast,
      separability: struct.separability,
      sourceImageUrl: options.sourceImageUrl,
      options,
    }),
  );

  let result = assembleMultiFloorResult({
    levelOutputs,
    resolvedSensitivity: struct.resolvedSensitivity,
    method: "cv-sharp",
    wallHeightM,
    propertyType: options.propertyType,
    primarySourceUrl: options.sourceImageUrl,
  });

  if (!options.skipGeminiVision && process.env.GEMINI_API_KEY?.trim()) {
    const refined = await refineRoomsWithGeminiVision(buffer, result.blueprint);
    if (refined) {
      const boostedConf = clamp(
        (refined.extractionConfidence ?? result.inferredMeta.confidence) + 5,
        42,
        98,
      );
      const levels = refined.levels ?? [];
      const totalRooms =
        levels.length > 0 ? levels.reduce((s, l) => s + l.rooms.length, 0) : refined.rooms.length;
      const totalWalls =
        levels.length > 0
          ? levels.reduce((s, l) => s + l.customWalls.length, 0)
          : (refined.customWalls?.length ?? refined.wallSpans.length);
      const totalBedrooms =
        levels.length > 0
          ? levels.reduce((s, l) => s + l.rooms.filter((r) => r.zone === "bedroom").length, 0)
          : refined.rooms.filter((r) => r.zone === "bedroom").length;
      const totalBathrooms = Math.max(
        1,
        levels.length > 0
          ? levels.reduce((s, l) => s + l.rooms.filter((r) => r.zone === "wet").length, 0)
          : refined.rooms.filter((r) => r.zone === "wet").length,
      );

      result = {
        blueprint: {
          ...refined,
          extractionConfidence: boostedConf,
          extractionSummary: `Tách được ${totalWalls} đoạn tường & ${totalRooms} không gian${levels.length > 1 ? ` trên ${levels.length} tầng` : ""} (AI Vision hiệu chỉnh nhãn · độ tin cậy ${boostedConf}%)`,
        },
        inferredMeta: {
          ...result.inferredMeta,
          bedrooms: totalBedrooms,
          bathrooms: totalBathrooms,
          detectedRooms: totalRooms,
          wallSegments: totalWalls,
          confidence: boostedConf,
          method: "cv-sharp+gemini",
        },
      };
    }
  }

  return result;
}

/**
 * Phân tích nhiều ảnh mặt bằng (mỗi ảnh tương ứng 1 tầng) và hợp nhất thành mô hình nhiều tầng đồng bộ tỷ lệ.
 */
export async function analyzeBlueprintImages(
  inputs: MultiFloorImageInput[],
  options: BlueprintAnalysisOptions = {},
): Promise<BlueprintAnalysisResult> {
  if (!inputs || inputs.length === 0) {
    throw new BlueprintAnalysisError("Vui lòng chọn ít nhất một ảnh bản vẽ mặt bằng.");
  }

  if (inputs.length === 1) {
    return analyzeBlueprintImage(inputs[0].buffer, {
      ...options,
      sourceImageUrl: inputs[0].sourceImageUrl ?? options.sourceImageUrl,
    });
  }

  const sliced = inputs.slice(0, MAX_DETECTED_FLOORS);
  const totalFloors = sliced.length;
  const wallHeightM = round2(clamp(options.wallHeightM ?? 3.0, 2.2, 5.0));
  const requestedSensitivity: BlueprintWallSensitivity = options.sensitivity ?? "auto";

  const preparedItems: Array<{
    prepared: PreparedFloorGeometry;
    contrast: number;
    separability: number;
    sourceImageUrl?: string;
    label: string;
  }> = [];

  let resolvedSensitivity: BlueprintWallSensitivity = requestedSensitivity;

  for (let i = 0; i < totalFloors; i++) {
    const item = sliced[i];
    const grid = await decodeBlueprintGrid(item.buffer);
    const struct = extractStructuralWallMasks(grid, requestedSensitivity);
    if (i === 0) resolvedSensitivity = struct.resolvedSensitivity;
    const singleRegion = detectFloorRegions(struct.sheetMask, grid.lum, grid.w, grid.h, 1)[0];
    const prepared = prepareFloorGeometryPx({
      structMask: struct.mask,
      boldMask: struct.boldMask,
      lum: grid.lum,
      outerEnvelopeMask: struct.outerEnvelopeMask,
      columns: struct.columns,
      gridW: grid.w,
      region: singleRegion,
      isLightLines: struct.resolvedSensitivity === "light-lines",
      isAutoCadGray: struct.resolvedSensitivity === "autocad-gray",
    });
    preparedItems.push({
      prepared,
      contrast: struct.contrast,
      separability: struct.separability,
      sourceImageUrl: item.sourceImageUrl,
      label: item.label?.trim() || defaultFloorLabel(i + 1, totalFloors),
    });
  }

  const unifiedScales = computeUnifiedFloorScales(
    preparedItems.map((p) => p.prepared),
    options,
  );

  const levelOutputs: SingleFloorExtractionOutput[] = preparedItems.map((item, i) =>
    finalizeFloorLevel({
      prepared: item.prepared,
      scale: unifiedScales[i],
      levelNum: i + 1,
      totalFloors,
      label: item.label,
      wallHeightM,
      contrast: item.contrast,
      separability: item.separability,
      sourceImageUrl: item.sourceImageUrl,
      options,
    }),
  );

  return assembleMultiFloorResult({
    levelOutputs,
    resolvedSensitivity,
    method: "cv-sharp",
    wallHeightM,
    propertyType: options.propertyType ?? "nha-pho",
    primarySourceUrl: sliced[0].sourceImageUrl ?? options.sourceImageUrl,
  });
}
