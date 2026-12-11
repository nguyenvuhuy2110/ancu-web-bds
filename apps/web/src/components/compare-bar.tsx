"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Trash2, X } from "lucide-react";
import { MAX_COMPARE, useCompare } from "@/lib/compare";
import { useChromeCopy } from "@/lib/i18n";

export interface ComparePreviewItem {
  id: string;
  title: string;
  image: string;
  priceLabel: string;
}

/** Thanh nổi phía dưới khi người dùng chọn từ 1 bất động sản trở lên để so sánh */
export function CompareBar({ catalog }: { catalog: ComparePreviewItem[] }) {
  const pathname = usePathname();
  const { ids, remove, clear } = useCompare();
  const copy = useChromeCopy().compare;

  if (!ids.length || pathname.startsWith("/so-sanh")) return null;

  const selected = ids
    .map((id) => catalog.find((item) => item.id === id))
    .filter((item): item is ComparePreviewItem => Boolean(item));

  if (!selected.length) return null;

  return (
    <aside
      data-print-hide
      aria-label={copy.aria}
      className="glass fixed bottom-20 left-1/2 z-30 flex w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 items-center gap-3 rounded-2xl border border-border p-2.5 shadow-float md:bottom-5"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scrollbar-none">
        {selected.map((item) => (
          <div
            key={item.id}
            className="relative flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface py-1 pl-1.5 pr-7"
          >
            <div className="relative size-9 shrink-0 overflow-hidden rounded-lg">
              <Image src={item.image} alt="" fill sizes="36px" className="object-cover" />
            </div>
            <div className="hidden max-w-28 sm:block">
              <p className="truncate text-xs font-semibold">{item.priceLabel}</p>
              <p className="truncate text-[11px] text-muted">{item.title}</p>
            </div>
            <button
              type="button"
              onClick={() => remove(item.id)}
              aria-label={copy.remove(item.title)}
              className="absolute right-1 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <span className="shrink-0 px-1 text-xs text-muted">
          {selected.length}/{MAX_COMPARE}
        </span>
      </div>

      <button
        type="button"
        onClick={clear}
        aria-label={copy.clear}
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
      >
        <Trash2 className="size-4" />
      </button>

      <Link
        href="/so-sanh"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-strong sm:text-sm"
      >
        <ArrowLeftRight className="size-4" />
        {copy.action} ({selected.length})
      </Link>
    </aside>
  );
}
