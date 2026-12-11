"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Box,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  FileImage,
  Images,
  Layers,
  Loader2,
  PencilLine,
  Plus,
  RotateCcw,
  Ruler,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { BlueprintCadCanvas } from "@/components/listing/blueprint-cad-canvas";
import {
  computeSvgTransform,
  rebuildFixturesForCustomRooms,
  rebuildFixturesForLevel,
  type ArchitecturalBlueprint,
  type BlueprintFloorLevel,
  type BlueprintFloorMaterial,
  type BlueprintRoom,
  type BlueprintWallSensitivity,
  type BlueprintZone,
} from "@/lib/floor-plan";
import type { PropertyType } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface BlueprintInferredMeta {
  area: number;
  bedrooms: number;
  bathrooms: number;
  floors?: number;
  lotWidthM: number;
  lotDepthM: number;
  detectedRooms: number;
  wallSegments: number;
  confidence: number;
  method: "cv-sharp" | "cv-sharp+gemini";
  sensitivity?: BlueprintWallSensitivity;
}

interface BlueprintAnalyzeSuccess {
  ok: true;
  blueprintImageUrl: string;
  blueprint: ArchitecturalBlueprint;
  inferredMeta: BlueprintInferredMeta;
}

interface BlueprintAnalyzeFailure {
  ok: false;
  error: string;
}

type BlueprintAnalyzeResponse = BlueprintAnalyzeSuccess | BlueprintAnalyzeFailure;

export interface BlueprintUploaderProps {
  propertyType: PropertyType;
  area?: number;
  bedrooms?: number;
  bathrooms?: number;
  floors?: number;
  blueprintImageUrl: string;
  customBlueprint: ArchitecturalBlueprint | null;
  wallHeightM: number;
  inferredMeta: BlueprintInferredMeta | null;
  onAnalyzed: (result: {
    blueprintImageUrl: string;
    blueprint: ArchitecturalBlueprint;
    inferredMeta: BlueprintInferredMeta;
  }) => void;
  onBlueprintChange: (blueprint: ArchitecturalBlueprint) => void;
  onWallHeightChange: (wallHeightM: number) => void;
  onApplyInferredMeta: (meta: BlueprintInferredMeta) => void;
  onClear: () => void;
  onJumpTo3DPreview?: () => void;
}

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;
const MAX_FLOOR_COUNT = 6;
const MAX_UNDO_HISTORY = 20;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_EXT_RE = /\.(png|jpe?g|webp)$/i;

const SCAN_STEPS = [
  "Tự động phát hiện số tầng & tách từng mặt bằng...",
  "Tách tường kết cấu, phân vùng phòng & cửa đi...",
  "Dựng mô hình kiến trúc đa tầng 3D WebGL...",
] as const;

interface SensitivityOption {
  value: BlueprintWallSensitivity;
  label: string;
  hint: string;
}

const SENSITIVITY_OPTIONS: SensitivityOption[] = [
  {
    value: "auto",
    label: "Tự động",
    hint: "Tự cân bằng ngưỡng tách tường theo độ tương phản bản vẽ",
  },
  {
    value: "bold-cad",
    label: "Tường đậm CAD",
    hint: "Tối ưu bản vẽ CAD nét tường đen dày, lọc sạch ký hiệu nội thất mảnh",
  },
  {
    value: "light-lines",
    label: "Nét mảnh / Bản vẽ màu",
    hint: "Bắt nhạy tường mảnh, tường tô màu nhạt hoặc bản vẽ chụp sáng",
  },
  {
    value: "autocad-gray",
    label: "AutoCAD nét xám & cột",
    hint: "Tối ưu bản vẽ AutoCAD Việt Nam có tường hatch xám 2 nét, cột đen & lưới trục",
  },
];

interface ZoneMetaConfig {
  zone: BlueprintZone;
  label: string;
  defaultRoomName: string;
  shortLabel: string;
  floorMaterial: BlueprintFloorMaterial;
  isWetZone: boolean;
  isExterior: boolean;
  note: string;
  dotClass: string;
  overlayClass: string;
}

const CALIBRATION_ZONES: ZoneMetaConfig[] = [
  {
    zone: "living",
    label: "Phòng khách",
    defaultRoomName: "Phòng khách",
    shortLabel: "Phòng khách",
    floorMaterial: "oak_herringbone",
    isWetZone: false,
    isExterior: false,
    note: "Không gian tiếp khách trung tâm với sofa, bàn trà đá & hệ TV đồng bộ",
    dotClass: "bg-amber-600 dark:bg-amber-400",
    overlayClass: "border-amber-600/85 bg-amber-500/20 hover:bg-amber-500/30",
  },
  {
    zone: "kitchen",
    label: "Bếp & Ăn",
    defaultRoomName: "Bếp & Bàn ăn",
    shortLabel: "Bếp & Ăn",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Khu bếp nấu đá thạch anh kết hợp bàn ăn gia đình tiện nghi",
    dotClass: "bg-orange-600 dark:bg-orange-400",
    overlayClass: "border-orange-600/85 bg-orange-500/20 hover:bg-orange-500/30",
  },
  {
    zone: "bedroom",
    label: "Phòng ngủ",
    defaultRoomName: "Phòng ngủ",
    shortLabel: "Phòng ngủ",
    floorMaterial: "oak_herringbone",
    isWetZone: false,
    isExterior: false,
    note: "Phòng ngủ riêng tư sàn gỗ sồi, giường bọc nỉ & tủ áo kịch trần",
    dotClass: "bg-indigo-600 dark:bg-indigo-400",
    overlayClass: "border-indigo-600/85 bg-indigo-500/20 hover:bg-indigo-500/30",
  },
  {
    zone: "wet",
    label: "Phòng tắm / WC",
    defaultRoomName: "Phòng tắm & WC",
    shortLabel: "WC",
    floorMaterial: "porcelain_wet",
    isWetZone: true,
    isExterior: false,
    note: "Khu vệ sinh lát gạch Porcelain chống trượt, vách kính tắm đứng & lavabo đá",
    dotClass: "bg-sky-600 dark:bg-sky-400",
    overlayClass: "border-sky-600/85 bg-sky-500/22 hover:bg-sky-500/32",
  },
  {
    zone: "outdoor",
    label: "Ban công / Sân vườn",
    defaultRoomName: "Ban công thoáng",
    shortLabel: "Ban công",
    floorMaterial: "teak_deck",
    isWetZone: true,
    isExterior: true,
    note: "Không gian bán ngoài trời sàn gỗ Teak đón sáng & gió tự nhiên",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    overlayClass: "border-emerald-600/85 bg-emerald-500/20 hover:bg-emerald-500/30",
  },
  {
    zone: "workspace",
    label: "Phòng làm việc",
    defaultRoomName: "Phòng làm việc",
    shortLabel: "Làm việc",
    floorMaterial: "carpet_tile",
    isWetZone: false,
    isExterior: false,
    note: "Góc làm việc yên tĩnh với bàn công thái học & ánh sáng tự nhiên",
    dotClass: "bg-violet-600 dark:bg-violet-400",
    overlayClass: "border-violet-600/85 bg-violet-500/20 hover:bg-violet-500/30",
  },
  {
    zone: "entry",
    label: "Sảnh đón / Gara",
    defaultRoomName: "Sảnh đón",
    shortLabel: "Sảnh đón",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Sảnh đệm vào nhà kết hợp tủ giày âm tường & gương soi",
    dotClass: "bg-stone-500 dark:bg-stone-300",
    overlayClass: "border-stone-600/85 bg-stone-500/20 hover:bg-stone-500/30",
  },
  {
    zone: "circulation",
    label: "Hành lang / Cầu thang",
    defaultRoomName: "Cầu thang & Sảnh tầng",
    shortLabel: "Cầu thang",
    floorMaterial: "travertine_stone",
    isWetZone: false,
    isExterior: false,
    note: "Trục giao thông kết nối các phòng & liên tầng thông thoáng",
    dotClass: "bg-teal-600 dark:bg-teal-400",
    overlayClass: "border-teal-600/85 bg-teal-500/20 hover:bg-teal-500/30",
  },
];

const DEFAULT_ZONE_NAMES = new Set(
  CALIBRATION_ZONES.flatMap((z) => [
    z.label.toLowerCase(),
    z.defaultRoomName.toLowerCase(),
    z.shortLabel.toLowerCase(),
  ]),
);

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

function getZoneConfig(zone: BlueprintZone): ZoneMetaConfig {
  return CALIBRATION_ZONES.find((item) => item.zone === zone) ?? CALIBRATION_ZONES[0];
}

function deriveShortLabel(name: string, fallback: string): string {
  const clean = name.trim();
  if (!clean) return fallback;
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 14).trim()}…`;
}

function normalizeConfidencePct(raw: number | undefined): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 88;
  const pct = raw <= 1 ? raw * 100 : raw;
  return Math.max(10, Math.min(99, Math.round(pct)));
}

function isGenericRoomName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return (
    !lower ||
    DEFAULT_ZONE_NAMES.has(lower) ||
    /^phòng\s*\d+$/i.test(lower) ||
    /^room\s*\d+$/i.test(lower) ||
    /^không gian\s*\d+$/i.test(lower) ||
    /^phòng mới/i.test(lower)
  );
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatFloorLabel(levelNumber: number, totalFloors: number, existing?: string): string {
  const clean = existing?.trim();
  if (clean) return clean;
  if (totalFloors > 1 && levelNumber === 1) return "Tầng 1 (Tầng trệt)";
  if (totalFloors > 1 && levelNumber === 2) return "Tầng 2 (Tầng lầu)";
  return `Tầng ${levelNumber}`;
}

function normalizeBlueprintLevels(
  blueprint: ArchitecturalBlueprint,
  fallbackWallHeightM: number,
  fallbackImageUrl: string,
): BlueprintFloorLevel[] {
  if (blueprint.levels && blueprint.levels.length > 0) {
    return blueprint.levels.map((lvl, idx) => ({
      ...lvl,
      level: idx + 1,
      label: formatFloorLabel(idx + 1, blueprint.levels!.length, lvl.label),
      wallHeightM:
        typeof lvl.wallHeightM === "number" && Number.isFinite(lvl.wallHeightM)
          ? lvl.wallHeightM
          : blueprint.wallHeightM ?? fallbackWallHeightM,
      sourceImageUrl: lvl.sourceImageUrl ?? blueprint.sourceImageUrl ?? (fallbackImageUrl || undefined),
    }));
  }

  const areaSum = round1(blueprint.rooms.reduce((acc, r) => acc + (r.areaM2 || 0), 0));
  return [
    {
      level: 1,
      label: blueprint.floorLabel?.trim() || "Tầng 1",
      widthM: blueprint.widthM,
      depthM: blueprint.depthM,
      areaM2: areaSum > 0 ? areaSum : round1(blueprint.widthM * blueprint.depthM),
      wallHeightM: blueprint.wallHeightM ?? fallbackWallHeightM,
      rooms: blueprint.rooms,
      doors: blueprint.doors,
      windows: blueprint.windows,
      fixtures: blueprint.fixtures,
      customWalls: blueprint.customWalls ?? [],
      sourceImageUrl: blueprint.sourceImageUrl ?? (fallbackImageUrl || undefined),
      cropBox: blueprint.cropBox,
    },
  ];
}

function deriveAggregatedMeta(
  blueprint: ArchitecturalBlueprint,
  fallbackWallHeightM: number,
  fallbackImageUrl: string,
  baseMeta: BlueprintInferredMeta | null,
): BlueprintInferredMeta {
  const levels = normalizeBlueprintLevels(blueprint, fallbackWallHeightM, fallbackImageUrl);
  const allRooms = levels.flatMap((lvl) => lvl.rooms);
  const totalRoomArea = allRooms.reduce((acc, r) => acc + (r.areaM2 || 0), 0);
  const envelopeArea = levels.reduce((acc, lvl) => acc + lvl.widthM * lvl.depthM, 0);
  const area = Math.max(20, Math.round(totalRoomArea > 15 ? totalRoomArea : envelopeArea));
  const bedrooms = allRooms.filter((r) => r.zone === "bedroom").length;
  const wetRooms = allRooms.filter((r) => r.zone === "wet").length;
  const bathrooms = wetRooms > 0 ? wetRooms : baseMeta?.bathrooms ?? 1;
  const wallSegments = levels.reduce(
    (acc, lvl) => acc + (lvl.customWalls?.length ?? 0),
    0,
  );
  const primary = levels[0];

  return {
    area,
    bedrooms,
    bathrooms,
    floors: levels.length,
    lotWidthM: round1(primary?.widthM ?? blueprint.widthM),
    lotDepthM: round1(primary?.depthM ?? blueprint.depthM),
    detectedRooms: allRooms.length,
    wallSegments: wallSegments || blueprint.customWalls?.length || blueprint.wallSpans.length,
    confidence: normalizeConfidencePct(baseMeta?.confidence ?? blueprint.extractionConfidence),
    method: baseMeta?.method ?? "cv-sharp",
    sensitivity: blueprint.wallSensitivity ?? baseMeta?.sensitivity ?? "auto",
  };
}

/**
 * Mở hộp thoại chọn nhiều tệp ảnh (mỗi ảnh là 1 tầng) thông qua `<input>` detached trong bộ nhớ,
 * KHÔNG gắn vào DOM để giữ bộ chọn `input[type="file"][multiple]` duy nhất cho khu vực tải ảnh tin đăng.
 */
function triggerDetachedMultiFloorPicker(onFiles: (files: File[]) => void) {
  if (typeof document === "undefined") return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  input.multiple = true;
  input.onchange = () => {
    if (input.files && input.files.length > 0) {
      onFiles(Array.from(input.files));
    }
  };
  input.click();
}

function drawCadWall(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
) {
  ctx.strokeStyle = "#0F1419";
  ctx.lineWidth = thickness;
  ctx.lineCap = "square";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function punchCadDoorGap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, w, h);
}

function drawCadDoorArc(
  ctx: CanvasRenderingContext2D,
  hingeX: number,
  hingeY: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  anticlockwise: boolean,
  leafEndX: number,
  leafEndY: number,
) {
  ctx.save();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(hingeX, hingeY, radius, startAngle, endAngle, anticlockwise);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#B8C4D4";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(hingeX, hingeY);
  ctx.lineTo(leafEndX, leafEndY);
  ctx.stroke();
  ctx.restore();
}

function drawCadCaption(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  title: string,
  dim: string,
) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#B8C4D4";
  ctx.fillText(title, cx, cy - 9);
  ctx.font = "600 12px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#CBD5E1";
  ctx.fillText(dim, cx, cy + 11);
  ctx.restore();
}

/**
 * Mẫu 1: Bản vẽ mặt bằng 1 tầng hình chữ L (5 phòng chức năng + Sân vườn / Terrace mở góc dưới trái)
 * để kiểm thử nhận diện tường chữ L thật & đùn khối 3D không прямоугольник giả.
 */
async function generateSampleLShapeBlueprintFile(): Promise<File> {
  if (typeof document === "undefined") {
    throw new Error("Trình duyệt không hỗ trợ tạo bản vẽ mẫu.");
  }

  const width = 1040;
  const height = 760;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Không thể khởi tạo bộ vẽ Canvas 2D.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Khung chữ L: Cánh ngang trên (84..956 × 76..436) + Cánh dọc dưới phải (528..956 × 436..684)
  const left = 84;
  const right = 956;
  const top = 76;
  const midY = 436;
  const bottom = 684;
  const wingX = 528;
  const bedSplitX = 356;
  const leftSplitY = 264;

  const extW = 18;
  const intW = 12;

  // 1. Tường bao kết cấu hình chữ L khép kín
  drawCadWall(ctx, left, top, right, top, extW); // Bắc
  drawCadWall(ctx, right, top, right, bottom, extW); // Đông
  drawCadWall(ctx, right, bottom, wingX, bottom, extW); // Nam (cánh dưới)
  drawCadWall(ctx, wingX, bottom, wingX, midY, extW); // Tây cánh dưới
  drawCadWall(ctx, wingX, midY, left, midY, extW); // Nam cánh trên
  drawCadWall(ctx, left, midY, left, top, extW); // Tây cánh trên

  // 2. Vách ngăn nội thất tạo 6 không gian rõ ràng
  drawCadWall(ctx, wingX, top, wingX, midY, intW); // Trục ngăn khu phòng ngủ & Bếp
  drawCadWall(ctx, bedSplitX, top, bedSplitX, midY, intW); // Ngăn PN Master/PN2 với WC & Sảnh
  drawCadWall(ctx, left, leftSplitY, wingX, leftSplitY, intW); // Ngăn hàng trên & hàng dưới cánh trái
  drawCadWall(ctx, wingX, midY, right, midY, intW); // Ngăn Bếp & Phòng khách

  // 3. Đục khoảng mở cửa đi sắc nét
  // Cửa chính vào Sảnh/Phòng khách (cánh chữ L hướng Terrace)
  punchCadDoorGap(ctx, wingX - extW, 520, extW * 2, 54);
  drawCadDoorArc(ctx, wingX + 6, 520, 50, Math.PI / 2, 0, true, wingX + 56, 520);

  // Cửa thông Phòng khách ↔ Bếp
  punchCadDoorGap(ctx, 680, midY - intW, 78, intW * 2);

  // Cửa thông Bếp ↔ Sảnh hành lang
  punchCadDoorGap(ctx, wingX - intW, 330, intW * 2, 48);
  drawCadDoorArc(ctx, wingX - 4, 330, 44, Math.PI / 2, Math.PI, false, wingX - 48, 330);

  // Cửa Sảnh ↔ PN Master
  punchCadDoorGap(ctx, 290, leftSplitY - intW, 44, intW * 2);
  drawCadDoorArc(ctx, 290, leftSplitY - 4, 40, 0, -Math.PI / 2, true, 290, leftSplitY - 44);

  // Cửa Sảnh ↔ WC
  punchCadDoorGap(ctx, 418, leftSplitY - intW, 40, intW * 2);
  drawCadDoorArc(ctx, 418, leftSplitY - 4, 36, 0, -Math.PI / 2, true, 418, leftSplitY - 40);

  // Cửa Sảnh ↔ PN 2
  punchCadDoorGap(ctx, bedSplitX - intW, 332, intW * 2, 44);
  drawCadDoorArc(ctx, bedSplitX - 4, 332, 40, Math.PI / 2, Math.PI, false, bedSplitX - 44, 332);

  // 4. Vùng Sân vườn / Terrace mở (nét đứt rất sáng #CBD5E1 để CV giữ đúng biên tường chữ L)
  ctx.save();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(left + 12, midY + 18, wingX - left - 30, bottom - midY - 26);
  ctx.restore();

  drawCadCaption(ctx, 220, 170, "PN MASTER", "4.4m × 3.2m");
  drawCadCaption(ctx, 442, 170, "WC", "2.7m × 3.2m");
  drawCadCaption(ctx, 220, 352, "PN 2", "4.4m × 3.0m");
  drawCadCaption(ctx, 442, 352, "SẢNH ĐỆM", "2.7m × 3.0m");
  drawCadCaption(ctx, 742, 256, "BẾP & BÀN ĂN", "6.2m × 5.4m");
  drawCadCaption(ctx, 742, 560, "PHÒNG KHÁCH", "6.2m × 4.2m");
  drawCadCaption(ctx, 300, 565, "SÂN VƯỜN / TERRACE", "Không gian mở chữ L");

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#B8C4D4";
  ctx.fillText(
    "MẶT BẰNG KIẾN TRÚC 1 TẦNG CHỮ L MẪU · 2PN 1WC + TERRACE · TỶ LỆ 1:100",
    width / 2,
    36,
  );
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) {
    throw new Error("Không thể xuất tệp PNG từ bản vẽ 1 tầng chữ L mẫu.");
  }

  return new File([blob], "ban-ve-cad-1-tang-chu-l-mau.png", { type: "image/png" });
}

/**
 * Mẫu 2: Bản vẽ Nhà phố 2 tầng xếp chồng trên 1 ảnh (`MẶT BẰNG TẦNG TRỆT` + `MẶT BẰNG TẦNG LẦU`)
 * với khoảng trắng phân cách rõ nét để tự động tách tầng & dựng nhà phố 2 tầng 3D trong 1 cú bấm.
 */
async function generateSampleTwoFloorTownhouseFile(): Promise<File> {
  if (typeof document === "undefined") {
    throw new Error("Trình duyệt không hỗ trợ tạo bản vẽ mẫu.");
  }

  const width = 1020;
  const height = 940;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Không thể khởi tạo bộ vẽ Canvas 2D.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const left = 78;
  const right = 942;
  const extW = 18;
  const intW = 12;

  // ── KHỐI TRÊN: MẶT BẰNG TẦNG TRỆT (y: 64..352) ──
  const t1Top = 64;
  const t1Bot = 352;
  drawCadWall(ctx, left, t1Top, right, t1Top, extW);
  drawCadWall(ctx, right, t1Top, right, t1Bot, extW);
  drawCadWall(ctx, right, t1Bot, left, t1Bot, extW);
  drawCadWall(ctx, left, t1Bot, left, t1Top, extW);

  // Các vách ngăn Tầng trệt: Phòng khách | Bếp & Cầu thang | PN T1 | WC 1
  const t1x1 = 354;
  const t1x2 = 632;
  const t1x3 = 804;
  drawCadWall(ctx, t1x1, t1Top, t1x1, t1Bot, intW);
  drawCadWall(ctx, t1x2, t1Top, t1x2, t1Bot, intW);
  drawCadWall(ctx, t1x3, t1Top, t1x3, t1Bot, intW);

  // Cửa Tầng trệt
  punchCadDoorGap(ctx, left - extW, 172, extW * 2, 66); // Cửa mặt tiền vào Phòng khách
  punchCadDoorGap(ctx, t1x1 - intW, 212, intW * 2, 62); // Khách ↔ Bếp
  punchCadDoorGap(ctx, t1x2 - intW, 224, intW * 2, 46); // Bếp ↔ PN T1
  drawCadDoorArc(ctx, t1x2 + 4, 224, 42, Math.PI / 2, 0, true, t1x2 + 46, 224);
  punchCadDoorGap(ctx, t1x3 - intW, 232, intW * 2, 40); // PN T1 ↔ WC 1
  drawCadDoorArc(ctx, t1x3 + 4, 232, 36, Math.PI / 2, 0, true, t1x3 + 40, 232);

  drawCadCaption(ctx, 216, 208, "PHÒNG KHÁCH", "5.0m × 5.2m");
  drawCadCaption(ctx, 493, 208, "BẾP & CẦU THANG", "5.0m × 5.2m");
  drawCadCaption(ctx, 718, 208, "PHÒNG NGỦ T1", "3.2m × 5.2m");
  drawCadCaption(ctx, 873, 208, "WC 1", "2.4m × 5.2m");

  // Tiêu đề tầng 1 (nhạt màu trong khoảng trắng rộng y = 352..556)
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#B8C4D4";
  ctx.fillText("MẶT BẰNG TẦNG TRỆT", width / 2, 404);
  ctx.restore();

  // ── KHỐI DƯỚI: MẶT BẰNG TẦNG LẦU (y: 556..844) ──
  const t2Top = 556;
  const t2Bot = 844;
  drawCadWall(ctx, left, t2Top, right, t2Top, extW);
  drawCadWall(ctx, right, t2Top, right, t2Bot, extW);
  drawCadWall(ctx, right, t2Bot, left, t2Bot, extW);
  drawCadWall(ctx, left, t2Bot, left, t2Top, extW);

  // Các vách ngăn Tầng lầu: PN Master | WC Master | Sảnh & Cầu thang | PN 2 | WC 2
  const t2x1 = 366;
  const t2x2 = 486;
  const t2x3 = 656;
  const t2x4 = 816;
  drawCadWall(ctx, t2x1, t2Top, t2x1, t2Bot, intW);
  drawCadWall(ctx, t2x2, t2Top, t2x2, t2Bot, intW);
  drawCadWall(ctx, t2x3, t2Top, t2x3, t2Bot, intW);
  drawCadWall(ctx, t2x4, t2Top, t2x4, t2Bot, intW);

  // Cửa Tầng lầu
  punchCadDoorGap(ctx, t2x1 - intW, 718, intW * 2, 44); // PN Master ↔ WC Master
  drawCadDoorArc(ctx, t2x1 + 4, 718, 38, Math.PI / 2, 0, true, t2x1 + 42, 718);
  punchCadDoorGap(ctx, t2x2 - intW, 714, intW * 2, 46); // WC/Hành lang ↔ Sảnh thang
  punchCadDoorGap(ctx, t2x3 - intW, 714, intW * 2, 46); // Sảnh thang ↔ PN 2
  drawCadDoorArc(ctx, t2x3 + 4, 714, 42, Math.PI / 2, 0, true, t2x3 + 46, 714);
  punchCadDoorGap(ctx, t2x4 - intW, 720, intW * 2, 40); // PN 2 ↔ WC 2
  drawCadDoorArc(ctx, t2x4 + 4, 720, 36, Math.PI / 2, 0, true, t2x4 + 40, 720);

  drawCadCaption(ctx, 222, 700, "PN MASTER", "5.2m × 5.2m");
  drawCadCaption(ctx, 426, 700, "WC 2", "2.2m × 5.2m");
  drawCadCaption(ctx, 571, 700, "SẢNH & THANG", "3.1m × 5.2m");
  drawCadCaption(ctx, 736, 700, "PN 2", "3.0m × 5.2m");
  drawCadCaption(ctx, 879, 700, "WC 3", "2.3m × 5.2m");

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#B8C4D4";
  ctx.fillText("MẶT BẰNG TẦNG LẦU", width / 2, 892);
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) {
    throw new Error("Không thể xuất tệp PNG từ bản vẽ nhà phố 2 tầng mẫu.");
  }

  return new File([blob], "ban-ve-nha-pho-2-tang-mau.png", { type: "image/png" });
}

export function BlueprintUploader({
  propertyType,
  area,
  bedrooms,
  bathrooms,
  blueprintImageUrl,
  customBlueprint,
  wallHeightM,
  inferredMeta,
  onAnalyzed,
  onBlueprintChange,
  onWallHeightChange,
  onApplyInferredMeta,
  onClear,
  onJumpTo3DPreview,
}: BlueprintUploaderProps) {
  const hydrated = useHydrated();
  const fileInputId = useId();
  const addFloorInputId = useId();
  const ceilingSliderId = useId();
  const roomNameInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addFloorInputRef = useRef<HTMLInputElement>(null);
  const scanTimersRef = useRef<number[]>([]);
  const preRenameSnapshotRef = useRef<ArchitecturalBlueprint | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sensitivity, setSensitivity] = useState<BlueprintWallSensitivity>(
    customBlueprint?.wallSensitivity ?? inferredMeta?.sensitivity ?? "auto",
  );
  const [cachedFiles, setCachedFiles] = useState<File[]>([]);
  const [activeFloorIdx, setActiveFloorIdx] = useState(0);
  const [undoStack, setUndoStack] = useState<ArchitecturalBlueprint[]>([]);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomNameDraft, setRoomNameDraft] = useState<string>("");
  const [appliedMetaNotice, setAppliedMetaNotice] = useState(false);

  useEffect(() => {
    return () => {
      for (const t of scanTimersRef.current) {
        window.clearTimeout(t);
      }
      if (scanPreviewUrl) {
        URL.revokeObjectURL(scanPreviewUrl);
      }
    };
  }, [scanPreviewUrl]);

  const activeThumbnailUrl = blueprintImageUrl || customBlueprint?.sourceImageUrl || "";

  const levels = useMemo<BlueprintFloorLevel[]>(() => {
    if (!customBlueprint) return [];
    return normalizeBlueprintLevels(customBlueprint, wallHeightM, activeThumbnailUrl);
  }, [customBlueprint, wallHeightM, activeThumbnailUrl]);

  const safeFloorIdx = levels.length > 0 ? Math.min(activeFloorIdx, levels.length - 1) : 0;
  const activeLevel = levels[safeFloorIdx] ?? null;

  const effectiveMeta = useMemo<BlueprintInferredMeta | null>(() => {
    if (!customBlueprint) return inferredMeta;
    return deriveAggregatedMeta(customBlueprint, wallHeightM, activeThumbnailUrl, inferredMeta);
  }, [inferredMeta, customBlueprint, wallHeightM, activeThumbnailUrl]);

  const editingRoom = useMemo<BlueprintRoom | null>(() => {
    if (!activeLevel || !editingRoomId) return null;
    return activeLevel.rooms.find((r) => r.id === editingRoomId) ?? null;
  }, [activeLevel, editingRoomId]);

  const activeSensitivity: BlueprintWallSensitivity =
    customBlueprint?.wallSensitivity ?? sensitivity;

  function clearScanTimers() {
    for (const t of scanTimersRef.current) {
      window.clearTimeout(t);
    }
    scanTimersRef.current = [];
  }

  function validateFile(file: File): string | null {
    if (!file || file.size <= 0) {
      return "Tệp bản vẽ không hợp lệ hoặc bị rỗng. Vui lòng chọn ảnh PNG, JPG hoặc WebP.";
    }
    const validMime = file.type ? ALLOWED_MIME_TYPES.has(file.type) : ALLOWED_EXT_RE.test(file.name);
    if (!validMime) {
      return "Định dạng ảnh chưa hỗ trợ. Vui lòng tải bản vẽ mặt bằng định dạng PNG, JPG hoặc WebP.";
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return "Dung lượng tệp vượt quá giới hạn 8MB. Vui lòng nén nhẹ ảnh bản vẽ rồi thử lại.";
    }
    return null;
  }

  function startScanPreview(previewFile: File | null) {
    if (previewFile) {
      const objectUrl = URL.createObjectURL(previewFile);
      setScanPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
    } else if (activeThumbnailUrl) {
      setScanPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
    setScanning(true);
    setScanStepIndex(0);
    clearScanTimers();
    scanTimersRef.current = [
      window.setTimeout(() => setScanStepIndex(1), 480),
      window.setTimeout(() => setScanStepIndex(2), 1080),
    ];
  }

  async function submitAnalyzeRequest(
    fd: FormData,
    options: {
      nextSensitivity: BlueprintWallSensitivity;
      nextCachedFiles?: File[];
      appendToExisting?: boolean;
      focusLastFloor?: boolean;
      previewFile?: File | null;
    },
  ) {
    setError(null);
    setAppliedMetaNotice(false);
    setEditingRoomId(null);
    setRoomNameDraft("");
    startScanPreview(options.previewFile ?? null);

    try {
      const res = await fetch("/api/blueprint/analyze", {
        method: "POST",
        body: fd,
      });

      let payload: BlueprintAnalyzeResponse | null = null;
      try {
        payload = (await res.json()) as BlueprintAnalyzeResponse;
      } catch {
        payload = null;
      }

      if (!res.ok || !payload || !payload.ok) {
        const msg =
          payload && !payload.ok && payload.error
            ? payload.error
            : res.status === 429
              ? "Bạn đang quét bản vẽ quá nhanh. Vui lòng đợi ít giây rồi thử lại."
              : "Không thể phân tích bản vẽ mặt bằng. Vui lòng thử đổi chế độ tách nét tường hoặc dùng ảnh rõ nét hơn.";
        setError(msg);
        return;
      }

      setScanStepIndex(2);

      const resolvedWallHeight = payload.blueprint.wallHeightM ?? wallHeightM;

      if (options.appendToExisting && customBlueprint) {
        const existingLevels = normalizeBlueprintLevels(
          customBlueprint,
          wallHeightM,
          activeThumbnailUrl,
        );
        const addedLevels = normalizeBlueprintLevels(
          payload.blueprint,
          resolvedWallHeight,
          payload.blueprintImageUrl,
        );
        const combinedRaw = [...existingLevels, ...addedLevels].slice(0, MAX_FLOOR_COUNT);
        const renumberedLevels: BlueprintFloorLevel[] = combinedRaw.map((lvl, idx) =>
          rebuildFixturesForLevel({
            ...lvl,
            level: idx + 1,
            label:
              idx < existingLevels.length
                ? lvl.label
                : formatFloorLabel(idx + 1, combinedRaw.length),
            wallHeightM: resolvedWallHeight,
          }),
        );

        const resolvedAppendSensitivity: BlueprintWallSensitivity =
          payload.blueprint.wallSensitivity ??
          customBlueprint.wallSensitivity ??
          options.nextSensitivity;

        const mergedBlueprint = rebuildFixturesForCustomRooms({
          ...customBlueprint,
          wallHeightM: resolvedWallHeight,
          wallSensitivity: resolvedAppendSensitivity,
          isCustomUploaded: true,
          levels: renumberedLevels,
          floorCount: renumberedLevels.length,
          totalFloors: Math.max(customBlueprint.totalFloors, renumberedLevels.length),
        });

        const mergedMeta = deriveAggregatedMeta(
          mergedBlueprint,
          resolvedWallHeight,
          activeThumbnailUrl || payload.blueprintImageUrl,
          payload.inferredMeta,
        );

        setSensitivity(resolvedAppendSensitivity);
        setActiveFloorIdx(renumberedLevels.length - 1);
        setUndoStack([]);
        onAnalyzed({
          blueprintImageUrl: activeThumbnailUrl || payload.blueprintImageUrl,
          blueprint: mergedBlueprint,
          inferredMeta: mergedMeta,
        });
        return;
      }

      const analyzedLevels = normalizeBlueprintLevels(
        payload.blueprint,
        resolvedWallHeight,
        payload.blueprintImageUrl,
      );

      const resolvedSensitivity: BlueprintWallSensitivity =
        payload.blueprint.wallSensitivity ??
        payload.inferredMeta.sensitivity ??
        options.nextSensitivity;

      const syncedBlueprint: ArchitecturalBlueprint = {
        ...payload.blueprint,
        sourceImageUrl: payload.blueprint.sourceImageUrl ?? payload.blueprintImageUrl,
        wallHeightM: resolvedWallHeight,
        wallSensitivity: resolvedSensitivity,
        floorCount: payload.blueprint.floorCount ?? analyzedLevels.length,
        totalFloors: Math.max(payload.blueprint.totalFloors ?? 1, analyzedLevels.length),
        levels: analyzedLevels,
        isCustomUploaded: true,
      };

      const syncedMeta: BlueprintInferredMeta = {
        ...payload.inferredMeta,
        floors: payload.inferredMeta.floors ?? analyzedLevels.length,
        sensitivity: resolvedSensitivity,
      };

      if (options.nextCachedFiles) {
        setCachedFiles(options.nextCachedFiles);
      }
      setSensitivity(resolvedSensitivity);
      setActiveFloorIdx(options.focusLastFloor ? Math.max(0, analyzedLevels.length - 1) : 0);
      setUndoStack([]);

      onAnalyzed({
        blueprintImageUrl: payload.blueprintImageUrl,
        blueprint: syncedBlueprint,
        inferredMeta: syncedMeta,
      });
    } catch {
      setError("Lỗi kết nối khi phân tích bản vẽ 2D → 3D. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      clearScanTimers();
      setScanning(false);
    }
  }

  async function analyzeBlueprintFiles(
    rawFiles: File[],
    nextSensitivity: BlueprintWallSensitivity = "auto",
    opts?: { focusLastFloor?: boolean },
  ) {
    const trimmed = rawFiles.slice(0, MAX_FLOOR_COUNT);
    if (trimmed.length === 0) return;

    for (const f of trimmed) {
      const validationErr = validateFile(f);
      if (validationErr) {
        setError(validationErr);
        return;
      }
    }

    const fd = new FormData();
    if (trimmed.length === 1) {
      fd.set("file", trimmed[0]);
    } else {
      for (const f of trimmed) {
        fd.append("files", f);
      }
      fd.set("floorCountHint", String(trimmed.length));
    }
    fd.set("sensitivity", nextSensitivity);
    fd.set("propertyType", propertyType);
    fd.set("wallHeightM", String(wallHeightM));
    if (typeof area === "number" && Number.isFinite(area) && area > 0) {
      fd.set("area", String(area));
    }
    if (typeof bedrooms === "number" && Number.isFinite(bedrooms) && bedrooms >= 0) {
      fd.set("bedrooms", String(bedrooms));
    }
    if (typeof bathrooms === "number" && Number.isFinite(bathrooms) && bathrooms >= 0) {
      fd.set("bathrooms", String(bathrooms));
    }

    await submitAnalyzeRequest(fd, {
      nextSensitivity,
      nextCachedFiles: trimmed,
      focusLastFloor: opts?.focusLastFloor,
      previewFile: trimmed[trimmed.length - 1],
    });
  }

  async function handleAddNextFloorFile(nextFile: File) {
    const validationErr = validateFile(nextFile);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    if (levels.length >= MAX_FLOOR_COUNT) {
      setError(`Hỗ trợ tối đa ${MAX_FLOOR_COUNT} tầng bản vẽ cho một tin đăng.`);
      return;
    }

    // Nếu mỗi tầng hiện tại tương ứng đúng 1 tệp đã cache, gửi lại toàn bộ để căn tỷ lệ & thông số đồng nhất
    if (cachedFiles.length > 0 && cachedFiles.length === levels.length) {
      setSensitivity("auto");
      await analyzeBlueprintFiles([...cachedFiles, nextFile], "auto", {
        focusLastFloor: true,
      });
      return;
    }

    // Ngược lại (tin sửa từ DB chưa có File gốc, hoặc tầng trước là ảnh ghép 2 tầng): phân tích tầng mới rồi nối vào danh sách tầng
    const fd = new FormData();
    fd.set("file", nextFile);
    fd.set("sensitivity", "auto");
    fd.set("propertyType", propertyType);
    fd.set("wallHeightM", String(wallHeightM));

    await submitAnalyzeRequest(fd, {
      nextSensitivity: "auto",
      appendToExisting: true,
      previewFile: nextFile,
    });
  }

  async function handleSensitivitySwitch(nextMode: BlueprintWallSensitivity) {
    if (scanning) return;
    setSensitivity(nextMode);

    if (!customBlueprint) return;
    if (nextMode === activeSensitivity && !error) return;

    if (cachedFiles.length > 0) {
      await analyzeBlueprintFiles(cachedFiles, nextMode);
      return;
    }

    // Hỗ trợ phân tích lại bản vẽ đã lưu sẵn trên /dang-tin/[id]/sua khi không còn File gốc trong RAM
    const existingUrls = Array.from(
      new Set(
        levels
          .map((lvl) => lvl.sourceImageUrl)
          .filter((url): url is string => Boolean(url && url.trim())),
      ),
    );
    if (existingUrls.length === 0 && activeThumbnailUrl) {
      existingUrls.push(activeThumbnailUrl);
    }
    if (existingUrls.length === 0) return;

    const fd = new FormData();
    fd.set("existingSourceUrls", JSON.stringify(existingUrls));
    fd.set("sensitivity", nextMode);
    fd.set("propertyType", propertyType);
    fd.set("wallHeightM", String(wallHeightM));
    if (typeof area === "number" && Number.isFinite(area) && area > 0) {
      fd.set("area", String(area));
    }

    await submitAnalyzeRequest(fd, {
      nextSensitivity: nextMode,
      previewFile: null,
    });
  }

  async function handleRunSampleBlueprint(kind: "single-l-shape" | "two-floor-townhouse") {
    if (scanning) return;
    setError(null);
    try {
      const sampleFile =
        kind === "two-floor-townhouse"
          ? await generateSampleTwoFloorTownhouseFile()
          : await generateSampleLShapeBlueprintFile();
      setSensitivity("auto");
      await analyzeBlueprintFiles([sampleFile], "auto");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo bản vẽ CAD mẫu lúc này. Vui lòng thử lại.",
      );
    }
  }

  function pushUndoSnapshot(snapshot: ArchitecturalBlueprint) {
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
  }

  function commitLevelsUpdate(
    updater: (currentLevels: BlueprintFloorLevel[], floorIdx: number) => BlueprintFloorLevel[],
    nextWallHeight: number = wallHeightM,
    opts?: { skipUndo?: boolean; overrideSnapshot?: ArchitecturalBlueprint | null },
  ) {
    if (!customBlueprint) return;
    setAppliedMetaNotice(false);
    const currentLevels = normalizeBlueprintLevels(customBlueprint, wallHeightM, activeThumbnailUrl);
    const updatedLevels = updater(currentLevels, safeFloorIdx).map((lvl, idx, arr) => ({
      ...lvl,
      level: idx + 1,
      label: formatFloorLabel(idx + 1, arr.length, lvl.label),
      wallHeightM: nextWallHeight,
    }));

    if (updatedLevels.length === 0) return;

    if (!opts?.skipUndo) {
      pushUndoSnapshot(opts?.overrideSnapshot ?? customBlueprint);
    }

    const primary = updatedLevels[0];
    const rebuilt = rebuildFixturesForCustomRooms({
      ...customBlueprint,
      widthM: primary.widthM,
      depthM: primary.depthM,
      wallHeightM: nextWallHeight,
      rooms: primary.rooms,
      doors: primary.doors,
      windows: primary.windows,
      fixtures: primary.fixtures,
      customWalls: primary.customWalls,
      levels: updatedLevels,
      floorCount: updatedLevels.length,
      totalFloors: Math.max(1, updatedLevels.length),
    });

    onBlueprintChange(rebuilt);
  }

  function handleCadLevelUpdate(nextLevel: BlueprintFloorLevel) {
    commitLevelsUpdate((cur, idx) =>
      cur.map((lvl, i) => (i === idx ? nextLevel : lvl)),
    );
  }

  function handleUndoBlueprint() {
    if (undoStack.length === 0) return;
    preRenameSnapshotRef.current = null;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setAppliedMetaNotice(false);

    const prevLevels = normalizeBlueprintLevels(previous, wallHeightM, activeThumbnailUrl);
    const clampedIdx = Math.min(safeFloorIdx, Math.max(0, prevLevels.length - 1));
    setActiveFloorIdx(clampedIdx);

    if (editingRoomId) {
      const stillExists = prevLevels[clampedIdx]?.rooms.find((r) => r.id === editingRoomId);
      if (stillExists) {
        setRoomNameDraft(stillExists.name);
      } else {
        setEditingRoomId(null);
        setRoomNameDraft("");
      }
    }

    onBlueprintChange(previous);
  }

  function handleCeilingHeightSlider(nextVal: number) {
    const clamped = Math.max(2.6, Math.min(3.8, round1(nextVal)));
    onWallHeightChange(clamped);
    if (customBlueprint) {
      const currentLevels = normalizeBlueprintLevels(customBlueprint, clamped, activeThumbnailUrl);
      const nextLevels = currentLevels.map((lvl) => ({
        ...lvl,
        wallHeightM: clamped,
      }));
      onBlueprintChange({
        ...customBlueprint,
        wallHeightM: clamped,
        levels: nextLevels,
      });
    }
  }

  function handleSelectRoom(room: BlueprintRoom) {
    preRenameSnapshotRef.current = null;
    if (editingRoomId === room.id) {
      setEditingRoomId(null);
      setRoomNameDraft("");
    } else {
      setEditingRoomId(room.id);
      setRoomNameDraft(room.name);
    }
  }

  function handleCadSelectRoom(room: BlueprintRoom | null) {
    preRenameSnapshotRef.current = null;
    if (!room) {
      setEditingRoomId(null);
      setRoomNameDraft("");
      return;
    }
    setEditingRoomId(room.id);
    setRoomNameDraft(room.name);
  }

  function handleRoomRenameLive(roomId: string, nextName: string) {
    setRoomNameDraft(nextName);
    if (!customBlueprint) return;
    const trimmed = nextName.trim();
    if (!trimmed) return;
    if (!preRenameSnapshotRef.current) {
      preRenameSnapshotRef.current = customBlueprint;
    }

    const currentLevels = normalizeBlueprintLevels(customBlueprint, wallHeightM, activeThumbnailUrl);
    const nextLevels = currentLevels.map((lvl, idx) => {
      if (idx !== safeFloorIdx) return lvl;
      return {
        ...lvl,
        rooms: lvl.rooms.map((r) => {
          if (r.id !== roomId) return r;
          const cfg = getZoneConfig(r.zone);
          return {
            ...r,
            name: trimmed,
            shortLabel: deriveShortLabel(trimmed, cfg.shortLabel),
          };
        }),
      };
    });

    const primary = nextLevels[0];
    onBlueprintChange({
      ...customBlueprint,
      wallHeightM,
      rooms: primary.rooms,
      levels: nextLevels,
    });
  }

  function handleRoomRenameCommit(roomId: string, rawName: string) {
    if (!customBlueprint || !activeLevel) return;
    const targetRoom = activeLevel.rooms.find((r) => r.id === roomId);
    if (!targetRoom) return;
    const cfg = getZoneConfig(targetRoom.zone);
    const finalName = rawName.trim() || cfg.defaultRoomName;
    setRoomNameDraft(finalName);
    const snap = preRenameSnapshotRef.current;
    preRenameSnapshotRef.current = null;

    commitLevelsUpdate(
      (cur, idx) =>
        cur.map((lvl, i) => {
          if (i !== idx) return lvl;
          const nextRooms = lvl.rooms.map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  name: finalName,
                  shortLabel: deriveShortLabel(finalName, cfg.shortLabel),
                }
              : r,
          );
          return rebuildFixturesForLevel({ ...lvl, rooms: nextRooms });
        }),
      wallHeightM,
      { overrideSnapshot: snap },
    );
  }

  function handleRoomZoneSwitch(roomId: string, nextZone: BlueprintZone) {
    if (!customBlueprint || !activeLevel) return;
    const cfg = getZoneConfig(nextZone);
    let syncedDraft: string | null = null;

    commitLevelsUpdate((cur, idx) =>
      cur.map((lvl, i) => {
        if (i !== idx) return lvl;
        const nextRooms = lvl.rooms.map((r) => {
          if (r.id !== roomId) return r;
          const shouldSyncName = isGenericRoomName(r.name);
          const nextName = shouldSyncName ? cfg.defaultRoomName : r.name;
          syncedDraft = nextName;
          return {
            ...r,
            zone: nextZone,
            name: nextName,
            shortLabel: deriveShortLabel(nextName, cfg.shortLabel),
            floorMaterial: cfg.floorMaterial,
            isWetZone: cfg.isWetZone,
            isExterior: cfg.isExterior,
            note: cfg.note,
          };
        });
        return rebuildFixturesForLevel({ ...lvl, rooms: nextRooms });
      }),
    );

    if (syncedDraft !== null) {
      setRoomNameDraft(syncedDraft);
    }
  }

  function handleAddRoom() {
    if (!customBlueprint || !activeLevel) return;
    const floorW = Math.max(2.4, activeLevel.widthM);
    const floorD = Math.max(2.4, activeLevel.depthM);
    const newMw = round2(Math.min(3.2, Math.max(1.6, floorW * 0.28)));
    const newMd = round2(Math.min(2.8, Math.max(1.5, floorD * 0.28)));

    // Tìm vị trí ít chồng lấn nhất trên mặt bằng tầng hiện tại
    const minPad = 0.15;
    const maxX = Math.max(0, floorW - newMw - minPad);
    const maxY = Math.max(0, floorD - newMd - minPad);
    const startX = Math.min(minPad, maxX);
    const startY = Math.min(minPad, maxY);
    let bestMx = round2((startX + maxX) * 0.5);
    let bestMy = round2((startY + maxY) * 0.5);
    let lowestOverlap = Number.POSITIVE_INFINITY;

    for (let gy = 0; gy <= 3; gy++) {
      for (let gx = 0; gx <= 3; gx++) {
        const cx = round2(startX + (maxX - startX) * (gx / 3));
        const cy = round2(startY + (maxY - startY) * (gy / 3));
        let overlap = 0;
        for (const r of activeLevel.rooms) {
          const ox = Math.max(0, Math.min(cx + newMw, r.mx + r.mw) - Math.max(cx, r.mx));
          const oy = Math.max(0, Math.min(cy + newMd, r.my + r.md) - Math.max(cy, r.my));
          overlap += ox * oy;
        }
        if (overlap < lowestOverlap) {
          lowestOverlap = overlap;
          bestMx = cx;
          bestMy = cy;
        }
      }
    }

    bestMx = round2(Math.max(0, Math.min(floorW - newMw, bestMx)));
    bestMy = round2(Math.max(0, Math.min(floorD - newMd, bestMy)));

    const hasLiving = activeLevel.rooms.some((r) => r.zone === "living");
    const defaultZone: BlueprintZone = hasLiving ? "bedroom" : "living";
    const cfg = getZoneConfig(defaultZone);
    const newId = `room_f${activeLevel.level}_add_${Date.now().toString(36).slice(-5)}`;
    const nextRoomNum = activeLevel.rooms.length + 1;
    const newName =
      defaultZone === "living" ? "Phòng khách" : `Phòng mới ${nextRoomNum}`;

    const geom = computeSvgTransform(activeLevel.widthM, activeLevel.depthM);
    const newRoom: BlueprintRoom = {
      id: newId,
      name: newName,
      shortLabel: deriveShortLabel(newName, cfg.shortLabel),
      zone: defaultZone,
      floorMaterial: cfg.floorMaterial,
      isWetZone: cfg.isWetZone,
      isExterior: cfg.isExterior,
      note: cfg.note,
      mx: bestMx,
      my: bestMy,
      mw: newMw,
      md: newMd,
      polygon: [
        { x: bestMx, y: bestMy },
        { x: round2(bestMx + newMw), y: bestMy },
        { x: round2(bestMx + newMw), y: round2(bestMy + newMd) },
        { x: bestMx, y: round2(bestMy + newMd) },
      ],
      areaM2: Math.max(1.5, round1(newMw * newMd)),
      widthM: Math.max(0.8, round1(Math.min(newMw, newMd))),
      lengthM: Math.max(1.0, round1(Math.max(newMw, newMd))),
      x: round2(geom.originX + bestMx * geom.pxPerMeter),
      y: round2(geom.originY + bestMy * geom.pxPerMeter),
      w: Math.max(8, round2(newMw * geom.pxPerMeter)),
      h: Math.max(8, round2(newMd * geom.pxPerMeter)),
    };

    commitLevelsUpdate((cur, idx) =>
      cur.map((lvl, i) =>
        i === idx
          ? rebuildFixturesForLevel({
              ...lvl,
              rooms: [...lvl.rooms, newRoom],
            })
          : lvl,
      ),
    );

    setEditingRoomId(newId);
    setRoomNameDraft(newName);
  }

  function handleDeleteRoom(roomId: string) {
    if (!customBlueprint || !activeLevel) return;
    if (activeLevel.rooms.length <= 1) return;

    commitLevelsUpdate((cur, idx) =>
      cur.map((lvl, i) => {
        if (i !== idx) return lvl;
        const remainingRooms = lvl.rooms.filter((r) => r.id !== roomId);
        if (remainingRooms.length === 0) return lvl;
        const validIds = new Set(remainingRooms.map((r) => r.id));
        const nextWindows = lvl.windows.filter((w) => validIds.has(w.roomId));
        const nextDoors = lvl.doors.filter(
          (d) =>
            (d.connects[0] === "exterior" || validIds.has(d.connects[0])) &&
            (d.connects[1] === "exterior" || validIds.has(d.connects[1])),
        );
        return rebuildFixturesForLevel({
          ...lvl,
          rooms: remainingRooms,
          windows: nextWindows,
          doors: nextDoors,
        });
      }),
    );

    setEditingRoomId(null);
    setRoomNameDraft("");
  }

  function handleDeleteActiveFloor() {
    if (!customBlueprint || levels.length <= 1) return;
    const removeIdx = safeFloorIdx;

    if (cachedFiles.length === levels.length) {
      setCachedFiles((prev) => prev.filter((_, i) => i !== removeIdx));
    }

    commitLevelsUpdate((cur) => {
      const next = cur.filter((_, i) => i !== removeIdx);
      return next.map((lvl, idx) => ({
        ...lvl,
        level: idx + 1,
        label:
          next.length > 1 && idx === 0
            ? "Tầng 1 (Tầng trệt)"
            : next.length > 1 && idx === 1
              ? "Tầng 2 (Tầng lầu)"
              : `Tầng ${idx + 1}`,
      }));
    });

    setEditingRoomId(null);
    setRoomNameDraft("");
    setActiveFloorIdx(Math.max(0, removeIdx - 1));
  }

  function handleApplyInferredClick() {
    if (!effectiveMeta) return;
    onApplyInferredMeta(effectiveMeta);
    setAppliedMetaNotice(true);
  }

  function handleClearBlueprint() {
    preRenameSnapshotRef.current = null;
    setError(null);
    setSensitivity("auto");
    setCachedFiles([]);
    setActiveFloorIdx(0);
    setUndoStack([]);
    setEditingRoomId(null);
    setRoomNameDraft("");
    setAppliedMetaNotice(false);
    onClear();
  }

  function openSingleFilePicker() {
    if (scanning) return;
    fileInputRef.current?.click();
  }

  function openAddFloorPicker() {
    if (scanning) return;
    addFloorInputRef.current?.click();
  }

  function openMultiFloorPicker() {
    if (scanning) return;
    triggerDetachedMultiFloorPicker((files) => {
      setSensitivity("auto");
      void analyzeBlueprintFiles(files, "auto");
    });
  }

  const floorCount = Math.max(1, levels.length || effectiveMeta?.floors || 1);
  const confidencePct = normalizeConfidencePct(
    effectiveMeta?.confidence ?? customBlueprint?.extractionConfidence,
  );
  const detectedRoomsCount =
    effectiveMeta?.detectedRooms ??
    levels.reduce((sum, lvl) => sum + lvl.rooms.length, 0);
  const wallSegmentsCount =
    effectiveMeta?.wallSegments ??
    levels.reduce((sum, lvl) => sum + lvl.customWalls.length, 0);

  // Đường dẫn ảnh & vùng cắt `cropBox` của tầng đang chọn để truyền vào trình chỉnh sửa Mini-CAD 2D
  const activeFloorImageUrl = activeLevel?.sourceImageUrl || activeThumbnailUrl;
  const activeCrop =
    activeLevel?.cropBox ?? (safeFloorIdx === 0 ? customBlueprint?.cropBox : undefined);

  return (
    <div
      data-blueprint-studio="true"
      className="rounded-2xl border border-brand/35 bg-gradient-to-br from-brand-soft/65 via-surface to-surface p-4 shadow-xs sm:p-5"
    >
      {/* Header giới thiệu tính năng Multi-Floor Blueprint → 3D Studio */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-strong">
              <Sparkles className="size-3 shrink-0" aria-hidden />
              AI Blueprint → 3D Studio · Đa tầng
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              +10 điểm AI
            </span>
          </div>
          <h3 className="mt-1.5 text-sm font-bold text-foreground sm:text-base">
            Tải Bản vẽ Mặt bằng 1–6 Tầng → Tự động dựng Mô hình 3D
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Tải 1 ảnh (1 tầng hoặc ảnh ghép nhiều tầng — hệ thống tự tách tầng!) hoặc chọn nhiều ảnh rời (mỗi ảnh 1 tầng) để dựng nhà 1, 2, 3, 4+ tầng 3D WebGL.
          </p>
        </div>

        {!customBlueprint && !scanning && (
          <button
            type="button"
            onClick={() => {
              void handleRunSampleBlueprint("single-l-shape");
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-brand/45 bg-surface px-3.5 py-2 text-xs font-bold text-brand-strong shadow-xs transition hover:border-brand hover:bg-brand hover:text-white"
          >
            <Wand2 className="size-3.5 shrink-0" aria-hidden />
            Thử với bản vẽ CAD mẫu
          </button>
        )}
      </div>

      {/* Input file đơn tầng & thêm tầng tiếp theo (KHÔNG đặt `multiple` trong DOM để tránh xung đột với bộ tải ảnh tin đăng) */}
      {hydrated && (
        <>
          <input
            ref={fileInputRef}
            id={fileInputId}
            name="blueprintFile"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={scanning}
            aria-label="Chọn tệp ảnh bản vẽ mặt bằng 2D"
            className="sr-only"
            suppressHydrationWarning
            data-lpignore="true"
            data-1p-ignore="true"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length > 0) {
                setSensitivity("auto");
                void analyzeBlueprintFiles(files, "auto");
              }
              e.target.value = "";
            }}
          />
          <input
            ref={addFloorInputRef}
            id={addFloorInputId}
            name="addFloorBlueprintFile"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={scanning}
            aria-label="Chọn ảnh bản vẽ cho tầng tiếp theo"
            className="sr-only"
            suppressHydrationWarning
            data-lpignore="true"
            data-1p-ignore="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void handleAddNextFloorFile(file);
              }
              e.target.value = "";
            }}
          />
        </>
      )}

      {/* Banner lỗi chuẩn WCAG role="alert" */}
      {error && (
        <div
          role="alert"
          className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="flex-1 leading-relaxed">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Đóng thông báo lỗi bản vẽ"
            className="rounded-md p-0.5 text-danger/80 transition hover:bg-danger/15 hover:text-danger"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}

      {/* TRẠNG THÁI 1: ĐANG QUÉT PHÂN TÍCH (Animated Scanning State) */}
      {scanning && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 overflow-hidden rounded-2xl border border-brand/40 bg-[#10151F] p-4 text-white shadow-card"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-[#D4B06A]/45 bg-[#18202F] sm:h-24 sm:w-36">
              {scanPreviewUrl || activeThumbnailUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={scanPreviewUrl || activeThumbnailUrl}
                    alt="Bản vẽ mặt bằng đang được phân tích"
                    className="h-full w-full bg-white/95 object-contain p-1 opacity-90"
                  />
                </>
              ) : (
                <div className="grid h-full w-full place-items-center text-[#E6C783]">
                  <ScanLine className="size-8" aria-hidden />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 animate-pulse bg-gradient-to-r from-transparent via-[#E6C783] to-transparent shadow-[0_0_16px_4px_rgba(230,199,131,0.75)]"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#E6C783]/15 via-transparent to-[#0E131B]/40" />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <Loader2 className="size-4 shrink-0 animate-spin text-[#E6C783]" aria-hidden />
                <p className="text-xs font-bold tracking-wide text-[#F5DC9F]">
                  Đang nhận diện tường &amp; dựng mô hình kiến trúc 3D…
                </p>
              </div>
              <ol className="space-y-1.5 text-xs">
                {SCAN_STEPS.map((label, idx) => {
                  const done = idx < scanStepIndex;
                  const active = idx === scanStepIndex;
                  return (
                    <li
                      key={label}
                      className={cn(
                        "flex items-center gap-2 transition-colors",
                        done
                          ? "text-emerald-300"
                          : active
                            ? "font-semibold text-white"
                            : "text-slate-300",
                      )}
                    >
                      {done ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" aria-hidden />
                      ) : active ? (
                        <span className="size-2 shrink-0 animate-ping rounded-full bg-[#E6C783]" />
                      ) : (
                        <span className="size-2 shrink-0 rounded-full bg-slate-500" />
                      )}
                      <span>{label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* TRẠNG THÁI 2: CHƯA CÓ BẢN VẼ — DROPZONE KÉO THẢ ĐA TẦNG + 2 BẢN VẼ MẪU */}
      {!scanning && !customBlueprint && (
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.currentTarget === e.target) {
              setIsDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            const droppedFiles = Array.from(e.dataTransfer.files ?? []);
            if (droppedFiles.length > 0) {
              setSensitivity("auto");
              void analyzeBlueprintFiles(droppedFiles, "auto");
            }
          }}
          className={cn(
            "mt-3.5 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition",
            isDragging
              ? "border-brand bg-brand-soft/80 ring-4 ring-ring"
              : "border-border bg-surface/90 hover:border-brand/60",
          )}
        >
          <div className="grid size-11 place-items-center rounded-2xl border border-brand/30 bg-brand-soft text-brand-strong">
            <FileImage className="size-5" aria-hidden />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              Kéo thả 1 ảnh (1 tầng hoặc ảnh ghép nhiều tầng) hoặc thả nhiều ảnh từng tầng
            </p>
            <p className="text-xs text-muted">
              Hỗ trợ PNG, JPG, WebP (tối đa 8MB/ảnh · tối đa 6 tầng) · Tự tách tường, nhận diện phòng &amp; dựng nhà 3D
            </p>
          </div>

          {/* Nút chọn ảnh đơn / chọn nhiều tầng */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={openSingleFilePicker}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-strong"
            >
              <Upload className="size-3.5" aria-hidden />
              Chọn ảnh bản vẽ 2D
            </button>
            <button
              type="button"
              onClick={openMultiFloorPicker}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand/45 bg-brand-soft/60 px-4 py-2 text-xs font-semibold text-brand-strong transition hover:bg-brand hover:text-white"
            >
              <Images className="size-3.5" aria-hidden />
              Chọn nhiều ảnh (mỗi ảnh 1 tầng)
            </button>
          </div>

          {/* 2 Bản vẽ mẫu 1-click */}
          <div className="w-full border-t border-border/70 pt-3">
            <p className="text-[11px] font-semibold text-muted">
              Hoặc trải nghiệm nhanh với bản vẽ kiến trúc mẫu thực tế:
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleRunSampleBlueprint("single-l-shape");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
              >
                <Wand2 className="size-3.5 text-brand" aria-hidden />
                Thử bản vẽ 1 tầng (chữ L)
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleRunSampleBlueprint("two-floor-townhouse");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
              >
                <Building2 className="size-3.5 text-brand" aria-hidden />
                Thử bản vẽ nhà phố 2 tầng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRẠNG THÁI 3: ĐÃ QUÉT XONG — BẢNG KIỂM CHỨNG ĐA TẦNG & HIỆU CHỈNH PHÒNG */}
      {!scanning && customBlueprint && activeLevel && (
        <div className="mt-4 space-y-4">
          {/* Header tổng kết kết quả đa tầng + nút đổi ảnh / dùng mặc định */}
          <div className="rounded-2xl border border-brand/30 bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                <CheckCircle2
                  className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden
                />
                <span>Đã dựng Mô hình 3D từ bản vẽ của bạn</span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={openSingleFilePicker}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
                >
                  <Upload className="size-3" aria-hidden />
                  Đổi ảnh
                </button>
                <button
                  type="button"
                  onClick={openMultiFloorPicker}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
                >
                  <Images className="size-3" aria-hidden />
                  Tải bộ nhiều tầng
                </button>
                <button
                  type="button"
                  onClick={handleClearBlueprint}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-danger/50 hover:text-danger"
                >
                  <Trash2 className="size-3" aria-hidden />
                  Dùng mặc định
                </button>
              </div>
            </div>

            {/* Telemetry Pills */}
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft px-2.5 py-0.5 text-brand-strong">
                <Building2 className="size-3" aria-hidden />
                {floorCount} tầng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand-soft/60 px-2.5 py-0.5 text-brand-strong">
                <Layers className="size-3" aria-hidden />
                {detectedRoomsCount} phòng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-foreground">
                <Ruler className="size-3 text-brand" aria-hidden />
                {wallSegmentsCount} đoạn tường
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-800 dark:text-emerald-300">
                <Cpu className="size-3" aria-hidden />
                Độ tin cậy {confidencePct}%
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-foreground">
                Trần {wallHeightM.toFixed(1)}m
              </span>
            </div>

            {customBlueprint.extractionSummary && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {customBlueprint.extractionSummary}
              </p>
            )}
          </div>

          {/* Bộ chuyển Chế độ Tách nét tường (1-click Re-analyze) */}
          <div className="rounded-2xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                <SlidersHorizontal className="size-3.5 text-brand" aria-hidden />
                Chế độ tách nét tường (phân tích lại 1-click)
              </span>
              <span className="text-[11px] text-muted">
                {SENSITIVITY_OPTIONS.find((s) => s.value === activeSensitivity)?.hint}
              </span>
            </div>

            <div
              role="group"
              aria-label="Chế độ tách nét tường bản vẽ"
              className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-xl border border-border bg-surface-2 p-1.5 sm:grid-cols-2"
            >
              {SENSITIVITY_OPTIONS.map((opt) => {
                const isActive = activeSensitivity === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-sensitivity-mode={opt.value}
                    aria-pressed={isActive}
                    disabled={scanning}
                    onClick={() => {
                      void handleSensitivitySwitch(opt.value);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-center text-xs font-semibold leading-snug transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      isActive
                        ? "border-brand bg-brand text-white shadow-xs"
                        : "border-transparent bg-surface/65 text-foreground hover:border-brand/45 hover:bg-surface hover:text-brand-strong",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Thanh chọn Tầng + Kiểm chứng trực quan bản vẽ + Hiệu chỉnh phòng */}
          <div className="rounded-2xl border border-border bg-surface p-3.5 space-y-3.5">
            {/* Thanh tab từng tầng + nút thêm tầng tiếp theo */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Chọn tầng bản vẽ để kiểm chứng và hiệu chỉnh"
                className="flex flex-wrap items-center gap-1.5"
              >
                {levels.map((lvl, idx) => {
                  const isSelected = idx === safeFloorIdx;
                  return (
                    <button
                      key={`floor-tab-${lvl.level}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActiveFloorIdx(idx);
                        setEditingRoomId(null);
                        setRoomNameDraft("");
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition",
                        isSelected
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-border bg-surface-2 text-foreground hover:border-brand/60",
                      )}
                    >
                      <span>Tầng {idx + 1}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                          isSelected
                            ? "bg-[#FFF8E7] text-[#1E1910]"
                            : "bg-surface text-muted",
                        )}
                      >
                        {lvl.rooms.length} phòng
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {levels.length < MAX_FLOOR_COUNT && (
                  <button
                    type="button"
                    onClick={openAddFloorPicker}
                    className="inline-flex items-center gap-1 rounded-full border border-brand/45 bg-brand-soft/65 px-3 py-1.5 text-[11px] font-bold text-brand-strong transition hover:bg-brand hover:text-white"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Thêm bản vẽ tầng tiếp theo
                  </button>
                )}
                {levels.length > 1 && (() => {
                  const floorNum = safeFloorIdx + 1;
                  const cleanFloorLabel = activeLevel.label.trim();
                  const deleteFloorText = `Xoá tầng ${floorNum}`;
                  const deleteFloorAriaLabel =
                    !cleanFloorLabel ||
                    cleanFloorLabel.toLowerCase() === `tầng ${floorNum}`
                      ? deleteFloorText
                      : cleanFloorLabel.toLowerCase().startsWith(`tầng ${floorNum}`)
                        ? `Xoá ${cleanFloorLabel}`
                        : `${deleteFloorText} (${cleanFloorLabel})`;
                  return (
                    <button
                      type="button"
                      onClick={handleDeleteActiveFloor}
                      aria-label={deleteFloorAriaLabel}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted transition hover:border-danger/50 hover:text-danger"
                    >
                      <Trash2 className="size-3" aria-hidden />
                      {deleteFloorText}
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Trình chỉnh sửa Mini-CAD 2D trực tiếp trên ảnh bản vẽ tầng (tường, cửa đi, cửa sổ, đa giác phòng + Hoàn tác) */}
            <BlueprintCadCanvas
              key={`cad-floor-${safeFloorIdx}`}
              level={activeLevel}
              floorImageUrl={activeFloorImageUrl}
              cropBox={activeCrop}
              selectedRoomId={editingRoomId}
              canUndo={undoStack.length > 0}
              undoCount={undoStack.length}
              onSelectRoom={handleCadSelectRoom}
              onUpdateLevel={handleCadLevelUpdate}
              onUndo={handleUndoBlueprint}
            />

            {/* Danh sách Chip phòng + nút Thêm phòng */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <PencilLine className="size-3.5 text-brand" aria-hidden />
                  Phòng trên {activeLevel.label} ({activeLevel.rooms.length})
                </p>
                <button
                  type="button"
                  onClick={handleAddRoom}
                  className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft/60 px-2.5 py-1 text-[11px] font-bold text-brand-strong transition hover:bg-brand hover:text-white"
                >
                  <Plus className="size-3" aria-hidden />
                  Thêm phòng
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeLevel.rooms.map((room) => {
                  const isSelected = room.id === editingRoomId;
                  const zCfg = getZoneConfig(room.zone);
                  return (
                    <button
                      key={room.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectRoom(room)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                        isSelected
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-border bg-surface-2/70 text-foreground hover:border-brand/60",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          isSelected ? "bg-white" : zCfg.dotClass,
                        )}
                        aria-hidden
                      />
                      <span>{room.name || room.shortLabel}</span>
                      <span
                        className={cn(
                          "text-[10px] font-medium",
                          isSelected ? "text-[#FFF8E7]" : "text-muted",
                        )}
                      >
                        {room.areaM2}m²
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Khung hiệu chỉnh chi tiết phòng đang chọn */}
              {editingRoom && (
                <div className="mt-3 space-y-3 rounded-xl border border-brand/35 bg-brand-soft/35 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-brand-strong">
                      Đang hiệu chỉnh: {editingRoom.name} ({editingRoom.lengthM}m ×{" "}
                      {editingRoom.widthM}m · {editingRoom.areaM2} m²)
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeLevel.rooms.length <= 1}
                        onClick={() => handleDeleteRoom(editingRoom.id)}
                        title={
                          activeLevel.rooms.length <= 1
                            ? "Mỗi tầng cần giữ lại ít nhất 1 phòng"
                            : "Xoá phòng nhận diện nhầm này"
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-danger/35 bg-surface px-2 py-1 text-[11px] font-semibold text-danger transition hover:bg-danger hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="size-3" aria-hidden />
                        Xoá phòng
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoomId(null);
                          setRoomNameDraft("");
                        }}
                        aria-label="Đóng khung hiệu chỉnh phòng"
                        className="rounded-lg p-1 text-muted transition hover:bg-surface hover:text-foreground"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={roomNameInputId}
                      className="block text-[11px] font-semibold text-foreground"
                    >
                      Tên phòng hiển thị trên bản vẽ 2D &amp; 3D
                    </label>
                    {hydrated ? (
                      <input
                        id={roomNameInputId}
                        type="text"
                        value={roomNameDraft}
                        onChange={(e) => handleRoomRenameLive(editingRoom.id, e.target.value)}
                        onBlur={(e) => handleRoomRenameCommit(editingRoom.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleRoomRenameCommit(editingRoom.id, roomNameDraft);
                          }
                        }}
                        placeholder="VD: Phòng khách hướng sông, PN Master, Cầu thang..."
                        className="h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
                        suppressHydrationWarning
                        data-lpignore="true"
                        data-1p-ignore="true"
                      />
                    ) : (
                      <span className="flex h-9 w-full items-center rounded-xl border border-border bg-surface px-3 text-xs text-foreground">
                        {editingRoom.name}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-foreground">
                      Công năng phòng (tự động đổi nội thất &amp; vật liệu sàn 3D)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CALIBRATION_ZONES.map((z) => {
                        const active = editingRoom.zone === z.zone;
                        return (
                          <button
                            key={z.zone}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleRoomZoneSwitch(editingRoom.id, z.zone)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                              active
                                ? "border-brand bg-brand text-white shadow-xs"
                                : "border-border bg-surface text-foreground hover:border-brand/60",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                active ? "bg-white" : z.dotClass,
                              )}
                              aria-hidden
                            />
                            {z.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Thanh trượt Chiều cao trần (wallHeightM: 2.6m – 3.8m) */}
          <div className="rounded-2xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={ceilingSliderId}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground"
              >
                <Ruler className="size-3.5 text-brand" aria-hidden />
                Chiều cao trần đùn tường 3D mỗi tầng (m)
              </label>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-xs font-bold text-brand-strong">
                  {wallHeightM.toFixed(1)} m
                </span>
                {Math.abs(wallHeightM - 3.0) > 0.05 && (
                  <button
                    type="button"
                    onClick={() => handleCeilingHeightSlider(3.0)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-muted hover:text-foreground"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    3.0m
                  </button>
                )}
              </div>
            </div>

            {hydrated ? (
              <input
                id={ceilingSliderId}
                type="range"
                min={2.6}
                max={3.8}
                step={0.1}
                value={wallHeightM}
                onChange={(e) => handleCeilingHeightSlider(Number(e.target.value))}
                className="mt-2.5 h-2 w-full cursor-pointer accent-brand"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            ) : (
              <div className="mt-2.5 h-2 w-full rounded-full bg-surface-2" aria-hidden="true" />
            )}

            <div className="mt-1 flex justify-between text-[10px] font-medium text-muted">
              <span>2.6m (Căn hộ chuẩn)</span>
              <span>3.2m (Nhà phố thoáng)</span>
              <span>3.8m (Biệt thự / Penthouse)</span>
            </div>
          </div>

          {/* 1-Click Áp dụng thông số suy luận (gồm Số tầng, Diện tích, PN, WC, Khung lô đất) */}
          {effectiveMeta && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/35 bg-brand-soft/60 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-brand-strong">
                  Thông số suy luận từ bản vẽ {floorCount > 1 ? `${floorCount} tầng` : "2D"}
                </p>
                <p className="mt-0.5 text-[11px] text-foreground/90">
                  {floorCount} tầng · {effectiveMeta.area} m²
                  {effectiveMeta.bedrooms > 0 ? ` · ${effectiveMeta.bedrooms} PN` : ""}
                  {effectiveMeta.bathrooms > 0 ? ` · ${effectiveMeta.bathrooms} WC` : ""}
                  {effectiveMeta.lotWidthM > 0 && effectiveMeta.lotDepthM > 0
                    ? ` · Khung ${effectiveMeta.lotWidthM}m × ${effectiveMeta.lotDepthM}m`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyInferredClick}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold shadow-xs transition",
                    appliedMetaNotice
                      ? "bg-emerald-700 text-white hover:bg-emerald-800"
                      : "bg-brand text-white hover:bg-brand-strong",
                  )}
                >
                  {appliedMetaNotice ? (
                    <>
                      <Check className="size-3.5" aria-hidden />
                      Đã áp dụng vào tin đăng
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5" aria-hidden />
                      Áp dụng thông số suy luận vào tin đăng
                    </>
                  )}
                </button>
                {onJumpTo3DPreview && (
                  <button
                    type="button"
                    onClick={onJumpTo3DPreview}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong lg:hidden"
                  >
                    <Box className="size-3.5 text-brand" aria-hidden />
                    Xem 3D
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
