"use client";

import { Heart } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";

export function FavoriteButton({ id, className, withLabel }: { id: string; className?: string; withLabel?: boolean }) {
  const { has, toggle } = useFavorites();
  const active = has(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(id);
      }}
      aria-pressed={active}
      aria-label={active ? "Bỏ lưu tin" : "Lưu tin"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition active:scale-90",
        withLabel
          ? "border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-2"
          : "glass size-9 shadow-card hover:scale-105",
        className,
      )}
    >
      <Heart className={cn("size-[18px] transition", active ? "fill-danger text-danger" : "text-foreground")} />
      {withLabel && (active ? "Đã lưu" : "Lưu tin")}
    </button>
  );
}
