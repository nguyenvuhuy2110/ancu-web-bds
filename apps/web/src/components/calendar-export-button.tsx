"use client";

import { CalendarPlus } from "lucide-react";
import { buildIcsFilename, buildViewingIcs, type ViewingIcsInput } from "@/lib/ics";
import { cn } from "@/lib/utils";

export function downloadIcsFile(filename: string, content: string): void {
  const normalizedName = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = normalizedName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function CalendarExportButton({
  event,
  filename,
  label = "Thêm vào lịch (.ics)",
  ariaLabel,
  compact,
  className,
}: {
  event: ViewingIcsInput;
  filename?: string;
  label?: string;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  function handleDownload() {
    const ics = buildViewingIcs(event);
    const outName = filename ?? buildIcsFilename(event.uid, event.dateIso);
    downloadIcsFile(outName, ics);
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      aria-label={ariaLabel ?? label}
      title={ariaLabel ?? label}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full border border-brand/40 bg-surface font-semibold text-brand-strong transition hover:border-brand hover:bg-brand-soft",
        compact ? "h-7 px-2.5 text-[11px]" : "h-9 px-3.5 text-xs",
        className,
      )}
    >
      <CalendarPlus className={compact ? "size-3 shrink-0" : "size-3.5 shrink-0"} aria-hidden />
      <span>{label}</span>
    </button>
  );
}
