"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, HelpCircle, Search, X } from "lucide-react";
import { cn, normalizeText } from "@/lib/utils";

export type FaqCategory = "buyer" | "seller" | "legal";

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
  tags: string[];
  link?: { href: string; label: string };
}

const CATEGORY_META: { id: "all" | FaqCategory; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "buyer", label: "Người mua & Thuê" },
  { id: "seller", label: "Người bán & Môi giới" },
  { id: "legal", label: "Pháp lý & Thanh toán" },
];

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function FaqBrowser({ items }: { items: FaqItem[] }) {
  const hydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | FaqCategory>("all");
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  const counts = useMemo(() => {
    const map: Record<"all" | FaqCategory, number> = {
      all: items.length,
      buyer: 0,
      seller: 0,
      legal: 0,
    };
    for (const item of items) map[item.category] += 1;
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const norm = normalizeText(query);
    return items.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!norm) return true;
      const haystack = normalizeText(`${item.question} ${item.answer} ${item.tags.join(" ")}`);
      return norm.split(" ").every((token) => haystack.includes(token));
    });
  }, [items, category, query]);

  return (
    <div className="mt-8 space-y-6">
      {/* Ô tìm kiếm tức thì */}
      <div suppressHydrationWarning className="relative max-w-2xl">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <label htmlFor="faq-search" className="sr-only">
          Tìm kiếm câu hỏi thường gặp
        </label>
        {hydrated ? (
          <input
            suppressHydrationWarning
            id="faq-search"
            name="faqSearch"
            type="search"
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo từ khóa: định giá AI, sổ hồng, CCHN, hoàn tiền, xóa tài khoản..."
            className="h-12 w-full rounded-full border border-border bg-surface pl-12 pr-11 text-sm shadow-card outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-12 w-full items-center truncate rounded-full border border-border bg-surface pl-12 pr-11 text-sm text-muted/70 shadow-card"
          >
            Tìm theo từ khóa: định giá AI, sổ hồng, CCHN, hoàn tiền, xóa tài khoản...
          </div>
        )}
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Xóa từ khóa tìm kiếm"
            className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Bộ lọc nhóm câu hỏi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Nhóm câu hỏi trợ giúp">
          {CATEGORY_META.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition",
                  active
                    ? "border-brand bg-brand text-white shadow-card"
                    : "border-border bg-surface text-muted hover:border-foreground/30 hover:text-foreground",
                )}
              >
                <span>{cat.label}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                    active ? "bg-white/20 text-white" : "bg-surface-2 text-muted",
                  )}
                >
                  {counts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-sm text-muted">
          Hiển thị <strong className="text-foreground">{filtered.length}</strong> câu hỏi
        </p>
      </div>

      {/* Danh sách câu hỏi */}
      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-14 text-center">
          <HelpCircle className="mx-auto size-10 text-muted" />
          <h2 className="mt-4 text-lg font-semibold">Không tìm thấy câu hỏi phù hợp</h2>
          <p className="mt-1.5 text-sm text-muted">
            Thử từ khóa ngắn gọn hơn hoặc gửi trực tiếp câu hỏi cho đội ngũ hỗ trợ AnCư.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
              className="rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold hover:bg-surface-2"
            >
              Xem toàn bộ FAQ
            </button>
            <Link
              href="/lien-he"
              className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-strong"
            >
              Gửi yêu cầu hỗ trợ
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const expanded = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const catLabel = CATEGORY_META.find((c) => c.id === item.category)?.label ?? "";
            return (
              <div
                key={item.id}
                className={cn(
                  "overflow-hidden rounded-[var(--radius-card)] border bg-surface transition",
                  expanded ? "border-brand/40 shadow-card" : "border-border",
                )}
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpenId(expanded ? null : item.id)}
                    className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
                  >
                    <span className="space-y-1">
                      <span className="inline-block rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                        {catLabel}
                      </span>
                      <span className="block text-base font-semibold text-foreground">{item.question}</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "mt-1 size-5 shrink-0 text-muted transition-transform duration-200",
                        expanded && "rotate-180 text-brand",
                      )}
                    />
                  </button>
                </h3>
                {expanded && (
                  <div
                    id={panelId}
                    className="border-t border-border/70 px-5 pb-5 pt-4 text-sm leading-relaxed text-foreground/85 sm:px-6"
                  >
                    <p>{item.answer}</p>
                    {item.link && (
                      <div className="mt-3">
                        <Link
                          href={item.link.href}
                          className="inline-flex items-center text-sm font-semibold text-brand hover:text-brand-strong hover:underline"
                        >
                          {item.link.label} →
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
