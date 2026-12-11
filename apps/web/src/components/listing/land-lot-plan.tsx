"use client";

import { useMemo, useState } from "react";
import { Compass, FileCheck2, Layers, MapPin, Ruler } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LandLotPlanProps {
  area: number;
  address?: string;
  direction?: string;
  priceLabel?: string;
  legalLabel?: string;
  title?: string;
}

type SurveyLayerFilter = "all" | "cadastral" | "setback";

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

function computeLotGeometry(rawArea: number) {
  const area = Math.max(40, rawArea || 100);

  let frontageM = 5.0;
  if (area <= 75) {
    frontageM = 4.5;
  } else if (area <= 115) {
    frontageM = area % 5 === 0 ? 5.0 : 5.0;
  } else if (area <= 165) {
    frontageM = area % 6 === 0 ? 6.0 : 6.5;
  } else if (area <= 260) {
    frontageM = area % 10 === 0 ? 10.0 : 8.0;
  } else {
    frontageM = area % 15 === 0 ? 15.0 : 12.0;
  }

  const depthM = Math.round((area / frontageM) * 100) / 100;
  const frontSetbackM = depthM >= 16 ? 3.0 : 2.4;
  const rearSetbackM = depthM >= 16 ? 2.0 : 1.2;
  const sideSetbackM = frontageM >= 12 ? 1.5 : 0;

  const buildWidthM = Math.max(3.2, Math.round((frontageM - sideSetbackM * 2) * 100) / 100);
  const buildDepthM = Math.max(6.0, Math.round((depthM - frontSetbackM - rearSetbackM) * 100) / 100);
  const buildableAreaM2 = Math.round(buildWidthM * buildDepthM * 10) / 10;
  const densityPct = Math.min(85, Math.round((buildableAreaM2 / area) * 100));

  return {
    area,
    frontageM,
    depthM,
    frontSetbackM,
    rearSetbackM,
    sideSetbackM,
    buildWidthM,
    buildDepthM,
    buildableAreaM2,
    densityPct,
    roadWidthM: 10.5,
    sidewalkWidthM: 3.0,
  };
}

export function LandLotPlan({
  area,
  address,
  direction,
  priceLabel,
  legalLabel = "Sổ hồng riêng từng nền · Đất ở đô thị (ODT)",
}: LandLotPlanProps) {
  const [layerMode, setLayerMode] = useState<SurveyLayerFilter>("all");
  const [selectedCorner, setSelectedCorner] = useState<"M1" | "M2" | "M3" | "M4">("M1");
  const [unit, setUnit] = useState<"m2" | "ft2">("m2");

  const geo = useMemo(() => computeLotGeometry(area), [area]);
  const compassDeg = directionToCompassDeg(direction);

  const formatArea = (m2: number) =>
    unit === "m2"
      ? `${m2.toLocaleString("vi-VN")} m²`
      : `${Math.round(m2 * 10.764).toLocaleString("en-US")} ft²`;

  const fmtM = (m: number) => `${m.toLocaleString("vi-VN", { minimumFractionDigits: m % 1 === 0 ? 1 : 1, maximumFractionDigits: 2 })}m`;

  // Hệ toạ độ bố cục SVG (0..640 × 0..380): Đường quy hoạch bên trái -> Vỉa hè -> Thửa đất trung tâm (M1..M4)
  const roadX = 18;
  const roadW = 78;
  const sidewalkX = roadX + roadW; // 96
  const sidewalkW = 38;
  const lotX1 = sidewalkX + sidewalkW; // 134 (Chỉ giới đường đỏ M1-M4)
  const lotW = 298;
  const lotX2 = lotX1 + lotW; // 432 (Ranh sau M2-M3)
  const lotY1 = 104;
  const lotH = 172;
  const lotY2 = lotY1 + lotH; // 276

  const pxPerDepthM = lotW / geo.depthM;
  const pxPerWidthM = lotH / geo.frontageM;
  const buildX1 = lotX1 + geo.frontSetbackM * pxPerDepthM;
  const buildX2 = lotX2 - geo.rearSetbackM * pxPerDepthM;
  const buildY1 = lotY1 + geo.sideSetbackM * pxPerWidthM;
  const buildY2 = lotY2 - geo.sideSetbackM * pxPerWidthM;

  const corners = [
    {
      id: "M1" as const,
      x: lotX1,
      y: lotY1,
      vnX: "1.774.218,40",
      vnY: "548.912,15",
      desc: "Mốc mặt tiền giáp Chỉ giới đường đỏ (Góc Tây-Bắc thửa)",
      edgeLen: `${fmtM(geo.depthM)} (M1 → M2)`,
    },
    {
      id: "M2" as const,
      x: lotX2,
      y: lotY1,
      vnX: "1.774.218,40",
      vnY: (548912.15 + geo.depthM).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      desc: "Mốc ranh giới phía sau giáp hành lang kỹ thuật (M2)",
      edgeLen: `${fmtM(geo.frontageM)} (M2 → M3)`,
    },
    {
      id: "M3" as const,
      x: lotX2,
      y: lotY2,
      vnX: (1774218.4 - geo.frontageM).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      vnY: (548912.15 + geo.depthM).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      desc: "Mốc ranh giới phía sau giáp lô liền kề (M3)",
      edgeLen: `${fmtM(geo.depthM)} (M3 → M4)`,
    },
    {
      id: "M4" as const,
      x: lotX1,
      y: lotY2,
      vnX: (1774218.4 - geo.frontageM).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      vnY: "548.912,15",
      desc: "Mốc mặt tiền giáp Vỉa hè Granite & Chỉ giới đường đỏ (M4)",
      edgeLen: `${fmtM(geo.frontageM)} (M4 → M1)`,
    },
  ];

  const activeCorner = corners.find((c) => c.id === selectedCorner) ?? corners[0];
  const showSetback = layerMode === "all" || layerMode === "setback";
  const showCadastral = layerMode === "all" || layerMode === "cadastral";

  return (
    <section
      data-testid="land-lot-plan"
      className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <Ruler className="size-5 shrink-0 text-brand" aria-hidden />
              <span>Sơ đồ Trích lục &amp; Quy hoạch Thửa đất</span>
            </h2>
            <span className="rounded-full border border-[#D4B06A]/60 bg-[#FAF3E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E4F19]">
              Bản vẽ CAD 1/500 · Hệ VN-2000
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Thể hiện kích thước mặt tiền × chiều sâu, mốc giới tọa độ M1–M4, lộ giới đường trước đất &amp; khoảng lùi xây dựng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Lớp thông tin quy hoạch thửa đất"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface-2 p-1 text-xs font-semibold"
          >
            {(
              [
                ["all", "Đầy đủ 1/500"],
                ["cadastral", "Mốc ranh giới"],
                ["setback", "Chỉ giới xây dựng"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={layerMode === key}
                onClick={() => setLayerMode(key)}
                className={cn(
                  "rounded-full px-3 py-1 transition",
                  layerMode === key
                    ? "bg-foreground text-background shadow-xs"
                    : "text-foreground hover:bg-surface",
                )}
              >
                {label}
              </button>
            ))}
          </div>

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

      {/* Bản vẽ CAD Trích lục Địa chính & Quy hoạch 1/500 */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-[#FAF7F0] p-3 text-[#18202B]">
        <svg
          viewBox="0 0 640 380"
          className="w-full select-none"
          role="group"
          aria-label={`Bản vẽ quy hoạch thửa đất ${geo.area} m² tỷ lệ 1/500`}
        >
          <defs>
            <pattern id="lot-cad-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1F2937" strokeOpacity="0.055" strokeWidth="0.8" />
            </pattern>
            <pattern id="lot-build-hatch" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="10" stroke="#8A6320" strokeOpacity="0.24" strokeWidth="1.2" />
            </pattern>
            <pattern id="lot-setback-dots" width="8" height="8" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.8" fill="#5D7458" fillOpacity="0.38" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="640" height="380" fill="#FAF7F0" />
          <rect x="6" y="6" width="628" height="368" fill="url(#lot-cad-grid)" stroke="#CFC6B4" strokeWidth="1" />

          {/* Lòng đường quy hoạch nhựa nóng 10,5m */}
          <rect x={roadX} y="24" width={roadW} height="332" fill="#DFE4EA" stroke="#9AA5B4" strokeWidth="0.9" />
          <line
            x1={roadX + roadW / 2}
            y1="34"
            x2={roadX + roadW / 2}
            y2="346"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray="10 8"
          />
          <g transform={`translate(${roadX + roadW / 2}, 190) rotate(-90)`}>
            <rect x="-86" y="-9" width="172" height="16" rx="3" fill="#DFE4EA" />
            <text x="0" y="3" textAnchor="middle" fill="#2A3442" className="text-[10px] font-bold">
              ĐƯỜNG QUY HOẠCH {geo.roadWidthM.toLocaleString("vi-VN")}m
            </text>
          </g>

          {/* Vỉa hè lát đá Granite + Cây xanh đô thị */}
          <rect x={sidewalkX} y="24" width={sidewalkW} height="332" fill="#EFEBE1" stroke="#B8B0A0" strokeWidth="0.8" />
          {[54, 118, 262, 326].map((cyPos) => (
            <g key={cyPos} aria-hidden="true">
              <circle cx={sidewalkX + 13} cy={cyPos} r="8" fill="#DCEBD9" stroke="#537A5A" strokeWidth="0.9" />
              <circle cx={sidewalkX + 13} cy={cyPos} r="1.8" fill="#537A5A" />
            </g>
          ))}
          <g transform={`translate(${sidewalkX + sidewalkW / 2}, 190) rotate(-90)`}>
            <rect x="-52" y="-6.5" width="104" height="13" rx="2" fill="#EFEBE1" />
            <text x="0" y="2.8" textAnchor="middle" fill="#4B5563" className="text-[8px] font-semibold">
              VỈA HÈ GRANITE {geo.sidewalkWidthM.toLocaleString("vi-VN")}m
            </text>
          </g>

          {/* Chỉ giới đường đỏ (Red Road Boundary Line) */}
          <line
            x1={lotX1}
            y1="24"
            x2={lotX1}
            y2="356"
            stroke="#B91C1C"
            strokeWidth="1.5"
            strokeDasharray="7 3"
          />

          {/* Hai lô đất liền kề tham chiếu quy hoạch phân lô 1/500 */}
          <rect
            x={lotX1}
            y="34"
            width={lotW}
            height={lotY1 - 34}
            fill="#F4F1E8"
            fillOpacity="0.65"
            stroke="#9CA3AF"
            strokeWidth="0.9"
            strokeDasharray="4 3"
          />
          <text x={(lotX1 + lotX2) / 2} y="66" textAnchor="middle" fill="#6B7280" className="text-[9.5px] font-medium">
            Thửa đất liền kề (Phân lô đồng bộ 1/500)
          </text>

          <rect
            x={lotX1}
            y={lotY2}
            width={lotW}
            height={346 - lotY2}
            fill="#F4F1E8"
            fillOpacity="0.65"
            stroke="#9CA3AF"
            strokeWidth="0.9"
            strokeDasharray="4 3"
          />
          <text x={(lotX1 + lotX2) / 2} y="315" textAnchor="middle" fill="#6B7280" className="text-[9.5px] font-medium">
            Thửa đất liền kề (Phân lô đồng bộ 1/500)
          </text>

          {/* Hành lang kỹ thuật thoát nước & thông gió sau lô đất */}
          <rect x={lotX2} y="34" width="26" height="312" fill="#E8EEF2" stroke="#9AA5B4" strokeWidth="0.8" />
          <g transform={`translate(${lotX2 + 13}, 190) rotate(-90)`}>
            <text x="0" y="3" textAnchor="middle" fill="#475569" className="text-[8px] font-semibold">
              KHE KỸ THUẬT THOÁT NƯỚC 2,0m
            </text>
          </g>

          {/* Nền toàn bộ Thửa đất M1-M2-M3-M4 */}
          <rect
            x={lotX1}
            y={lotY1}
            width={lotW}
            height={lotH}
            fill="#FFFDF7"
            stroke="#1C2430"
            strokeWidth="2.4"
          />

          {/* Khoảng lùi sân trước & sân sau + Chỉ giới xây dựng */}
          {showSetback && (
            <g>
              <rect
                x={lotX1 + 1.5}
                y={lotY1 + 1.5}
                width={Math.max(0, buildX1 - lotX1 - 1.5)}
                height={lotH - 3}
                fill="url(#lot-setback-dots)"
              />
              <rect
                x={buildX2}
                y={lotY1 + 1.5}
                width={Math.max(0, lotX2 - buildX2 - 1.5)}
                height={lotH - 3}
                fill="url(#lot-setback-dots)"
              />
              <rect
                x={buildX1}
                y={buildY1}
                width={Math.max(12, buildX2 - buildX1)}
                height={Math.max(12, buildY2 - buildY1)}
                fill="url(#lot-build-hatch)"
                stroke="#8A6320"
                strokeWidth="1.6"
                strokeDasharray="6 3"
              />
              <g
                transform={`translate(${lotX1 + (buildX1 - lotX1) / 2}, ${lotY1 + lotH / 2}) rotate(-90)`}
              >
                <rect x="-38" y="-7" width="76" height="13" rx="2.5" fill="rgba(255, 253, 249, 0.9)" />
                <text x="0" y="2.5" textAnchor="middle" fill="#3F593B" className="text-[8px] font-bold">
                  Lùi trước {fmtM(geo.frontSetbackM)}
                </text>
              </g>
              <g
                transform={`translate(${buildX2 + (lotX2 - buildX2) / 2}, ${lotY1 + lotH / 2}) rotate(-90)`}
              >
                <rect x="-34" y="-6.5" width="68" height="12" rx="2.5" fill="rgba(255, 253, 249, 0.9)" />
                <text x="0" y="2.5" textAnchor="middle" fill="#3F593B" className="text-[7.5px] font-bold">
                  Lùi sau {fmtM(geo.rearSetbackM)}
                </text>
              </g>
            </g>
          )}

          {/* Nhãn trung tâm Vùng kiến trúc xây dựng */}
          <g>
            <rect
              x={(buildX1 + buildX2) / 2 - 96}
              y={(lotY1 + lotY2) / 2 - 31}
              width="192"
              height="62"
              rx="8"
              fill="rgba(255, 253, 249, 0.94)"
              stroke="#C9B382"
              strokeWidth="1.1"
            />
            <text
              x={(buildX1 + buildX2) / 2}
              y={(lotY1 + lotY2) / 2 - 12}
              textAnchor="middle"
              fill="#6E4D12"
              className="text-[10.5px] font-bold"
            >
              CHỈ GIỚI XÂY DỰNG ({geo.densityPct}%)
            </text>
            <text
              x={(buildX1 + buildX2) / 2}
              y={(lotY1 + lotY2) / 2 + 4}
              textAnchor="middle"
              fill="#171E28"
              className="text-[12px] font-bold"
            >
              {fmtM(geo.frontageM)} × {fmtM(geo.depthM)} = {formatArea(geo.area)}
            </text>
            <text
              x={(buildX1 + buildX2) / 2}
              y={(lotY1 + lotY2) / 2 + 20}
              textAnchor="middle"
              fill="#4B5563"
              className="text-[9.5px] font-semibold"
            >
              Đất xây dựng: {fmtM(geo.buildWidthM)} × {fmtM(geo.buildDepthM)} ({formatArea(geo.buildableAreaM2)})
            </text>
          </g>

          {/* Đường gióng kích thước chuẩn CAD (Chiều sâu & Mặt tiền) */}
          <g aria-hidden="true" stroke="#374151" fill="#1F2937" className="text-[9.5px] font-bold">
            {/* Kích thước chiều sâu thửa đất */}
            <line x1={lotX1} y1={lotY1 - 6} x2={lotX1} y2={lotY1 - 24} strokeWidth="0.8" />
            <line x1={lotX2} y1={lotY1 - 6} x2={lotX2} y2={lotY1 - 24} strokeWidth="0.8" />
            <line x1={lotX1 - 3} y1={lotY1 - 18} x2={lotX2 + 3} y2={lotY1 - 18} strokeWidth="1" />
            <line x1={lotX1 - 3} y1={lotY1 - 15} x2={lotX1 + 3} y2={lotY1 - 21} strokeWidth="1.2" />
            <line x1={lotX2 - 3} y1={lotY1 - 15} x2={lotX2 + 3} y2={lotY1 - 21} strokeWidth="1.2" />
            <rect x={(lotX1 + lotX2) / 2 - 48} y={lotY1 - 26} width="96" height="14" rx="3" fill="#FAF7F0" stroke="none" />
            <text x={(lotX1 + lotX2) / 2} y={lotY1 - 15.5} textAnchor="middle" stroke="none">
              Chiều sâu {fmtM(geo.depthM)}
            </text>

            {/* Kích thước mặt tiền thửa đất */}
            <line x1={lotX2 + 32} y1={lotY1} x2={lotX2 + 48} y2={lotY1} strokeWidth="0.8" />
            <line x1={lotX2 + 32} y1={lotY2} x2={lotX2 + 48} y2={lotY2} strokeWidth="0.8" />
            <line x1={lotX2 + 42} y1={lotY1 - 3} x2={lotX2 + 42} y2={lotY2 + 3} strokeWidth="1" />
            <line x1={lotX2 + 39} y1={lotY1 + 3} x2={lotX2 + 45} y2={lotY1 - 3} strokeWidth="1.2" />
            <line x1={lotX2 + 39} y1={lotY2 + 3} x2={lotX2 + 45} y2={lotY2 - 3} strokeWidth="1.2" />
            <g transform={`translate(${lotX2 + 54}, ${(lotY1 + lotY2) / 2}) rotate(90)`}>
              <rect x="-44" y="-9" width="88" height="14" rx="3" fill="#FAF7F0" stroke="none" />
              <text x="0" y="1" textAnchor="middle" stroke="none">
                Mặt tiền {fmtM(geo.frontageM)}
              </text>
            </g>
          </g>

          {/* 4 Mốc toạ độ Địa chính M1 – M4 (Interactive Survey Monuments) */}
          {showCadastral &&
            corners.map((c) => {
              const active = c.id === selectedCorner;
              const labelOffsetY = c.y === lotY1 ? -10 : 16;
              const labelOffsetX = c.x === lotX1 ? -12 : 12;
              return (
                <g
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedCorner(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedCorner(c.id);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={active ? 8.5 : 6.5}
                    fill={active ? "#B91C1C" : "#FFFDF9"}
                    stroke="#B91C1C"
                    strokeWidth="1.8"
                  />
                  <circle cx={c.x} cy={c.y} r="2.2" fill={active ? "#FFFFFF" : "#B91C1C"} />
                  <rect
                    x={c.x + labelOffsetX - 13}
                    y={c.y + labelOffsetY - 8}
                    width="26"
                    height="14"
                    rx="3"
                    fill={active ? "#18202B" : "#FFFDF9"}
                    stroke="#B91C1C"
                    strokeWidth="0.9"
                  />
                  <text
                    x={c.x + labelOffsetX}
                    y={c.y + labelOffsetY + 2}
                    textAnchor="middle"
                    fill={active ? "#FFFFFF" : "#991B1B"}
                    className="text-[8.5px] font-bold"
                  >
                    {c.id}
                  </text>
                </g>
              );
            })}

          {/* Khung tên Bản vẽ & Hoa gió La bàn bên phải */}
          <g transform="translate(500, 24)">
            <rect x="0" y="0" width="124" height="332" rx="6" fill="#FFFDF9" stroke="#C9B998" strokeWidth="1" />

            {/* La bàn định hướng */}
            <g transform="translate(62, 42)" aria-hidden="true">
              <circle cx="0" cy="0" r="19" fill="#FAF7F0" stroke="#C9B998" strokeWidth="1" />
              <g transform={`rotate(${compassDeg})`}>
                <polygon points="0,-14 4.2,2 0,-1 -4.2,2" fill="#8A6320" />
                <polygon points="0,13 3.4,2 0,4.5 -3.4,2" fill="#9AA5B4" />
              </g>
              <text x="0" y="30" textAnchor="middle" fill="#1F2937" className="text-[8.5px] font-bold">
                HƯỚNG {direction ? direction.toUpperCase() : "ĐÔNG NAM"}
              </text>
            </g>

            <line x1="10" y1="86" x2="114" y2="86" stroke="#E5DEC9" strokeWidth="1" />

            {/* Thông số quy hoạch 1/500 */}
            <g className="text-[8.5px]" fill="#374151">
              <text x="10" y="104" className="font-bold" fill="#6E4D12">
                CHỈ TIÊU QUY HOẠCH
              </text>
              <text x="10" y="122" fill="#6B7280">
                Loại đất:
              </text>
              <text x="10" y="134" className="font-bold" fill="#111827">
                Đất ở đô thị (ODT)
              </text>

              <text x="10" y="154" fill="#6B7280">
                Mật độ XD tối đa:
              </text>
              <text x="10" y="166" className="font-bold" fill="#111827">
                {geo.densityPct}% ({formatArea(geo.buildableAreaM2)})
              </text>

              <text x="10" y="186" fill="#6B7280">
                Tầng cao cho phép:
              </text>
              <text x="10" y="198" className="font-bold" fill="#111827">
                3 – 5 tầng + 1 tum
              </text>

              <text x="10" y="218" fill="#6B7280">
                Hệ số sử dụng đất:
              </text>
              <text x="10" y="230" className="font-bold" fill="#111827">
                3,5 – 4,2 lần
              </text>

              <line x1="10" y1="244" x2="114" y2="244" stroke="#E5DEC9" strokeWidth="1" />
              <text x="10" y="260" className="font-bold" fill="#B91C1C">
                CHÚ GIẢI KÝ HIỆU
              </text>
              <line x1="10" y1="273" x2="26" y2="273" stroke="#B91C1C" strokeWidth="1.5" strokeDasharray="4 2" />
              <text x="30" y="276">
                Chỉ giới đường đỏ
              </text>
              <line x1="10" y1="290" x2="26" y2="290" stroke="#8A6320" strokeWidth="1.5" strokeDasharray="4 2" />
              <text x="30" y="293">
                Chỉ giới xây dựng
              </text>
              <line x1="10" y1="307" x2="26" y2="307" stroke="#1C2430" strokeWidth="2.2" />
              <text x="30" y="310">
                Ranh giới thửa đất
              </text>
            </g>
          </g>
        </svg>
      </div>

      {/* Bảng toạ độ mốc giới VN-2000 & Tóm tắt pháp lý quy hoạch */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface-2/60 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
              <Layers className="size-3.5 text-brand" aria-hidden />
              Bảng tọa độ mốc ranh giới (VN-2000)
            </span>
            <div className="inline-flex gap-1">
              {corners.map((c) => (
                <button
                  key={`btn-${c.id}`}
                  type="button"
                  aria-pressed={selectedCorner === c.id}
                  onClick={() => setSelectedCorner(c.id)}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-bold transition",
                    selectedCorner === c.id
                      ? "bg-[#991B1B] text-white"
                      : "border border-border bg-surface text-foreground hover:border-[#991B1B]/50",
                  )}
                >
                  {c.id}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 font-semibold text-foreground">
            Đỉnh mốc {activeCorner.id}: X = {activeCorner.vnX} · Y = {activeCorner.vnY}
          </p>
          <p className="mt-0.5 text-muted">
            Cạnh tiếp theo: {activeCorner.edgeLen} · {activeCorner.desc}
          </p>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-2xl bg-brand-soft/50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
              <FileCheck2 className="size-3.5" aria-hidden />
              {legalLabel}
            </span>
            {priceLabel && (
              <span className="rounded-full bg-surface px-2.5 py-0.5 font-bold text-brand-strong shadow-xs">
                {priceLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
            {address ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 shrink-0 text-brand" aria-hidden />
                {address}
              </span>
            ) : (
              <span>Hạ tầng điện âm, nước máy &amp; vỉa hè hoàn chỉnh</span>
            )}
            {direction && (
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <Compass className="size-3.5 text-brand" aria-hidden />
                Hướng {direction}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
