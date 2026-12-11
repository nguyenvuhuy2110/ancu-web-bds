"use client";

import { Printer } from "lucide-react";

export function PrintBrochureButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      data-print-hide
      className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-2"
    >
      <Printer className="size-[18px]" />
      In PDF
    </button>
  );
}
