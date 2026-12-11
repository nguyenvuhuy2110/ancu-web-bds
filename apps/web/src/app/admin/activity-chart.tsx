"use client";

import { useState } from "react";
import type { ActivityDayPoint } from "@/lib/admin-queries";
import { cn } from "@/lib/utils";

type MetricKey = "leads" | "listings" | "revenueK";

const METRICS: { key: MetricKey; label: string; unit: string; colorClass: string; stroke: string }[] = [
  {
    key: "leads",
    label: "Khách hẹn xem (Lead)",
    unit: "lead",
    colorClass: "text-brand",
    stroke: "var(--brand)",
  },
  {
    key: "listings",
    label: "Tin đăng mới",
    unit: "tin",
    colorClass: "text-sky-600 dark:text-sky-400",
    stroke: "#0284c7",
  },
  {
    key: "revenueK",
    label: "Doanh thu (nghìn đ)",
    unit: "nghìn đ",
    colorClass: "text-amber-600 dark:text-amber-400",
    stroke: "#d97706",
  },
];

export function ActivityChart30d({ data }: { data: ActivityDayPoint[] }) {
  const [metric, setMetric] = useState<MetricKey>("leads");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMeta = METRICS.find((m) => m.key === metric) ?? METRICS[0];
  const values = data.map((d) => d[metric]);
  const maxVal = Math.max(1, ...values);
  const totalVal = values.reduce((sum, v) => sum + v, 0);

  const width = 760;
  const height = 220;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = data.map((pt, idx) => {
    const x = padLeft + (data.length <= 1 ? 0 : (idx / (data.length - 1)) * plotW);
    const y = padTop + plotH - (pt[metric] / maxVal) * plotH;
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const hovered = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Hoạt động sàn 30 ngày gần nhất</h2>
          <p className="mt-0.5 text-xs text-muted">
            Tổng 30 ngày:{" "}
            <strong className="text-foreground">
              {totalVal.toLocaleString("vi-VN")} {activeMeta.unit}
            </strong>
            {hovered && (
              <span className="ml-2">
                · Ngày <strong className="text-foreground">{hovered.pt.label}</strong>:{" "}
                <strong className={activeMeta.colorClass}>
                  {hovered.pt[metric].toLocaleString("vi-VN")} {activeMeta.unit}
                </strong>
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chọn chỉ số biểu đồ">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={metric === m.key}
              onClick={() => setMetric(m.key)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                metric === m.key
                  ? "bg-brand text-white"
                  : "bg-surface-2 text-muted hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label={`Vùng cuộn biểu đồ ${activeMeta.label} 30 ngày`}
        className="mt-4 overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full min-w-[520px]"
          role="img"
          aria-label={`Biểu đồ ${activeMeta.label} trong 30 ngày`}
        >
          <defs>
            <linearGradient id="adminChartGrad" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={activeMeta.stroke} stopOpacity="0.28" />
              <stop offset="100%" stopColor={activeMeta.stroke} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((step) => {
            const y = padTop + plotH - step * plotH;
            const tickVal = Math.round(maxVal * step);
            return (
              <g key={step}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={step === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[var(--muted)] text-[10px]"
                >
                  {tickVal}
                </text>
              </g>
            );
          })}

          {/* Area + Line */}
          {areaPath && <path d={areaPath} fill="url(#adminChartGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={activeMeta.stroke}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Bars / hover columns & dots */}
          {coords.map((c, idx) => {
            const isHovered = hoveredIdx === idx;
            const showLabel = idx === 0 || idx === 7 || idx === 14 || idx === 21 || idx === data.length - 1;
            const colWidth = plotW / Math.max(1, data.length);
            return (
              <g
                key={c.pt.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={c.x - colWidth / 2}
                  y={padTop}
                  width={colWidth}
                  height={plotH}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={c.x}
                    x2={c.x}
                    y1={padTop}
                    y2={padTop + plotH}
                    stroke={activeMeta.stroke}
                    strokeOpacity={0.35}
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 5 : 2.8}
                  fill="var(--surface)"
                  stroke={activeMeta.stroke}
                  strokeWidth={isHovered ? 2.5 : 2}
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-[var(--muted)] text-[10px]"
                  >
                    {c.pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
