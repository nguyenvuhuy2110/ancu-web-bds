"use client";

import { useState } from "react";
import { GraduationCap, Hospital, MapPinned, ShoppingBag, TrainFront } from "lucide-react";
import { POI_CATEGORY_LABEL, type NearbyPoi, type PoiCategory } from "@/lib/geo";
import { cn } from "@/lib/utils";

const ICONS: Record<PoiCategory, typeof GraduationCap> = {
  education: GraduationCap,
  health: Hospital,
  transit: TrainFront,
  lifestyle: ShoppingBag,
};

export function NearbyPois({ pois }: { pois: NearbyPoi[] }) {
  const [cat, setCat] = useState<PoiCategory | "all">("all");
  if (!pois.length) return null;

  const visible = cat === "all" ? pois : pois.filter((p) => p.category === cat);
  const categories = Array.from(new Set(pois.map((p) => p.category)));

  return (
    <div className="mt-5 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <MapPinned className="size-4 text-brand" /> Tiện ích &amp; Khoảng cách xung quanh
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCat("all")}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold transition",
              cat === "all" ? "bg-foreground text-background" : "bg-surface-2 text-muted hover:text-foreground",
            )}
          >
            Tất cả ({pois.length})
          </button>
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                cat === c ? "bg-foreground text-background" : "bg-surface-2 text-muted hover:text-foreground",
              )}
            >
              {POI_CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {visible.map((p) => {
          const Icon = ICONS[p.category];
          return (
            <li key={p.id} className="flex items-center gap-3 rounded-xl bg-surface-2/60 p-3 text-sm">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-xs text-muted">
                  {p.distanceKm.toLocaleString("vi-VN")} km · ~{p.driveMinutes} phút di chuyển
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
