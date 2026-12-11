"use client";

import { Bell, BellRing } from "lucide-react";
import { useSavedSearches } from "@/lib/saved-searches";
import { cn } from "@/lib/utils";

export function SaveSearchButton({ label, href }: { label: string; href: string }) {
  const { isSaved, toggleSave } = useSavedSearches();
  const saved = isSaved(href);

  return (
    <button
      type="button"
      onClick={() => toggleSave(label, href)}
      aria-pressed={saved}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm",
        saved
          ? "border-brand bg-brand-soft text-brand-strong"
          : "border-border bg-surface text-foreground hover:border-brand hover:text-brand-strong",
      )}
    >
      {saved ? <BellRing className="size-4 text-brand" /> : <Bell className="size-4" />}
      {saved ? "Đang nhận thông báo" : "Lưu tìm kiếm"}
    </button>
  );
}
