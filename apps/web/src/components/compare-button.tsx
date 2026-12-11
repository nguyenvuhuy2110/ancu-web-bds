"use client";

import { ArrowLeftRight, Check } from "lucide-react";
import { useCompare } from "@/lib/compare";
import { cn } from "@/lib/utils";

export function CompareButton({ id, className, withLabel }: { id: string; className?: string; withLabel?: boolean }) {
  const { has, toggle } = useCompare();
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
      aria-label={active ? "Bỏ khỏi danh sách so sánh" : "Thêm vào so sánh"}
      title={active ? "Đã thêm vào so sánh" : "So sánh bất động sản"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition active:scale-90",
        withLabel
          ? cn(
              "border px-4 py-2.5 text-sm font-semibold",
              active
                ? "border-brand bg-brand-soft text-brand-strong"
                : "border-border bg-surface hover:bg-surface-2",
            )
          : cn(
              "size-9 shadow-card hover:scale-105",
              active ? "bg-brand text-white" : "glass text-foreground",
            ),
        className,
      )}
    >
      {active && !withLabel ? <Check className="size-4" /> : <ArrowLeftRight className="size-4" />}
      {withLabel && (active ? "Đang so sánh" : "So sánh")}
    </button>
  );
}
