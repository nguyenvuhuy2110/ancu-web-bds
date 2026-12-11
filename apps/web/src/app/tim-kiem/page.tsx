import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Box, ChevronLeft, ChevronRight, SearchX, Sparkles, X } from "lucide-react";
import { AiSearchBox } from "@/components/ai-search-box";
import { ListingCard } from "@/components/listing-card";
import { FilterBar, type FilterState } from "@/components/search/filter-bar";
import { ResultsView } from "@/components/search/results-view";
import { SaveSearchButton } from "@/components/search/save-search-button";
import { getCity, getDistrict } from "@/lib/data/locations";
import { formatPrice, PROPERTY_TYPE_LABEL, TRANSACTION_LABEL } from "@/lib/format";
import { searchListings } from "@/lib/queries";
import type { PropertyType, SearchFilters, SortOption, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;

export const metadata: Metadata = {
  title: "Tìm kiếm bất động sản & Sa bàn ảo 3D",
  description:
    "Khám phá căn hộ, nhà phố, biệt thự bằng AI ngôn ngữ tự nhiên và Sa bàn ảo Map 3D độc quyền bất động sản dịch vụ.",
  alternates: { canonical: "/tim-kiem" },
};

type RawParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function parseParams(sp: RawParams): { state: FilterState; filters: SearchFilters; page: number } {
  const state: FilterState = {
    q: one(sp.q),
    transaction: one(sp.transaction),
    propertyType: one(sp.propertyType),
    city: one(sp.city),
    district: one(sp.district),
    price: one(sp.price),
    area: one(sp.area),
    bedrooms: one(sp.bedrooms),
    kw: one(sp.kw),
    sort: one(sp.sort),
    view: one(sp.view),
  };
  const [minP, maxP] = (state.price ?? "").split("-");
  const [minA, maxA] = (state.area ?? "").split("-");
  const num = (v?: string) => (v ? Number(v) || undefined : undefined);
  const rawPage = Number(one(sp.trang));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const filters: SearchFilters = {
    q: state.q,
    transaction: state.transaction as TransactionType | undefined,
    propertyType: state.propertyType as PropertyType | undefined,
    city: state.city ?? getDistrict(state.district)?.city.slug,
    district: state.district,
    minPrice: num(minP),
    maxPrice: num(maxP),
    minArea: num(minA),
    maxArea: num(maxA),
    bedrooms: num(state.bedrooms),
    keywords: state.kw ? state.kw.split(",").filter(Boolean) : undefined,
    sort: state.sort as SortOption | undefined,
  };
  return { state, filters, page };
}

function stripEmpty(f: SearchFilters): SearchFilters {
  return Object.fromEntries(
    Object.entries(f).filter(([, v]) => v !== undefined && v !== ""),
  ) as SearchFilters;
}

const range = (min?: number, max?: number) => (min || max ? `${min ?? 0}-${max ?? ""}` : undefined);

/** Chuyển bộ lọc hiệu lực (kể cả phần AI suy luận) thành tham số URL tường minh */
function toFilterState(f: SearchFilters, view?: string, q?: string): FilterState {
  return {
    q,
    transaction: f.transaction,
    propertyType: f.propertyType,
    city: f.city,
    district: f.district,
    price: range(f.minPrice, f.maxPrice),
    area: range(f.minArea, f.maxArea),
    bedrooms: f.bedrooms ? String(f.bedrooms) : undefined,
    kw: f.keywords?.length ? f.keywords.join(",") : undefined,
    sort: f.sort,
    view,
  };
}

function hrefOf(state: FilterState, page?: number): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v) params.set(k, v);
  if (page && page > 1) params.set("trang", String(page));
  return `/tim-kiem${params.size ? `?${params}` : ""}`;
}

export default function SearchPage({ searchParams }: PageProps<"/tim-kiem">) {
  return (
    <div className="container-page overflow-x-clip py-5 pb-24 sm:py-7 lg:pb-7">
      <Suspense fallback={<SearchSkeleton />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchContent({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { state, filters, page } = parseParams(await searchParams);
  const { items, total, interpreted } = await searchListings(filters);

  // Bộ lọc hiệu lực = phần AI hiểu + phần người dùng chọn tay (ưu tiên chọn tay)
  const { q: _q, ...explicit } = filters;
  void _q;
  const effective = interpreted ? { ...interpreted, ...stripEmpty(explicit) } : explicit;
  // Giữ lại q tự do (không có cấu trúc AI) để đổi Sắp xếp / Bộ lọc / Lưu tìm kiếm không bị mất từ khoá
  const preservedQ = !interpreted && state.q?.trim() ? state.q.trim() : undefined;
  // Bất kỳ thay đổi nào trên thanh lọc sẽ "cố định" phần AI hiểu thành tham số URL rõ ràng
  const filterState = toFilterState(effective, state.view, preservedQ);
  const initialView: "split" | "map" | "grid" =
    state.view === "map" ? "map" : state.view === "grid" ? "grid" : "split";

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pagedItems = items.slice(startIdx, startIdx + PAGE_SIZE);
  const rangeSummary =
    total > 0
      ? `Hiển thị ${startIdx + 1}–${startIdx + pagedItems.length} / ${total} kết quả`
      : "0 kết quả";

  return (
    <div className="space-y-5">
      {/* Khung tìm kiếm thông minh & khám phá Sa bàn vệ tinh 3D */}
      <section className="relative z-20 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">
            Khám phá bất động sản · Bản đồ vệ tinh &amp; Sa bàn 3D
          </p>
          <span className="gold-pill px-3 py-1 text-xs">
            <Box className="size-3.5" aria-hidden="true" />
            Vệ tinh &amp; Mô hình 3D thực tế
          </span>
        </div>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {headline(effective)}
            </h1>
            <p className="text-sm text-muted">
              Mô tả nhu cầu tự nhiên bằng tiếng Việt hoặc khám phá trực quan trên Sa bàn 3D độc quyền của AnCư.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SaveSearchButton
              label={state.q ? `${headline(effective)} (“${state.q}”)` : headline(effective)}
              href={hrefOf(filterState)}
            />
            <p className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-muted sm:text-sm">
              {rangeSummary}
            </p>
          </div>
        </div>

        <div className="mt-4 max-w-3xl">
          <AiSearchBox key={state.q ?? ""} defaultValue={state.q ?? ""} size="md" />
        </div>
      </section>

      <FilterBar state={filterState} />
      <ActiveChips state={filterState} filters={effective} fromAi={Boolean(interpreted)} />

      {pagedItems.length ? (
        <>
          <ResultsView
            items={pagedItems}
            mapItems={items}
            initialView={initialView}
            cards={pagedItems.map((l, i) => (
              <ListingCard key={l.id} listing={l} priority={i < 2} compact />
            ))}
          />
          {totalPages > 1 && (
            <Pagination currentPage={currentPage} totalPages={totalPages} state={state} />
          )}
        </>
      ) : (
        <EmptyState />
      )}
    </div>
  );
}

function buildPageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "ellipsis")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push("ellipsis");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

function Pagination({
  currentPage,
  totalPages,
  state,
}: {
  currentPage: number;
  totalPages: number;
  state: FilterState;
}) {
  const pages = buildPageNumbers(currentPage, totalPages);

  return (
    <nav
      aria-label="Phân trang"
      className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6"
    >
      <p className="text-sm text-muted">
        Trang <strong className="text-foreground">{currentPage}</strong> / {totalPages}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        {currentPage > 1 ? (
          <Link
            href={hrefOf(state, currentPage - 1)}
            aria-label="Trang trước"
            className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-surface px-3.5 text-sm font-medium transition hover:border-brand hover:bg-surface-2"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Trang trước</span>
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-10 cursor-not-allowed items-center gap-1 rounded-full border border-border bg-surface-2/60 px-3.5 text-sm font-medium text-muted opacity-60"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Trang trước</span>
          </span>
        )}

        {pages.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span key={`e-${idx}`} aria-hidden="true" className="px-2 text-sm text-muted">
              …
            </span>
          ) : (
            <Link
              key={entry}
              href={hrefOf(state, entry)}
              aria-current={entry === currentPage ? "page" : undefined}
              aria-label={`Trang ${entry}`}
              className={cn(
                "grid h-10 min-w-10 place-items-center rounded-full border px-3 text-sm font-semibold transition",
                entry === currentPage
                  ? "border-brand bg-brand text-white shadow-card"
                  : "border-border bg-surface text-foreground hover:border-brand hover:bg-surface-2",
              )}
            >
              {entry}
            </Link>
          ),
        )}

        {currentPage < totalPages ? (
          <Link
            href={hrefOf(state, currentPage + 1)}
            aria-label="Trang sau"
            className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-surface px-3.5 text-sm font-medium transition hover:border-brand hover:bg-surface-2"
          >
            <span className="hidden sm:inline">Trang sau</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-10 cursor-not-allowed items-center gap-1 rounded-full border border-border bg-surface-2/60 px-3.5 text-sm font-medium text-muted opacity-60"
          >
            <span className="hidden sm:inline">Trang sau</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}

function headline(f: SearchFilters): string {
  const type = f.propertyType ? PROPERTY_TYPE_LABEL[f.propertyType] : "Bất động sản";
  const tx = f.transaction ? ` ${TRANSACTION_LABEL[f.transaction].toLowerCase()}` : "";
  const place = getDistrict(f.district)?.name ?? getCity(f.city)?.name;
  return `${type}${tx}${place ? ` tại ${place}` : ""}`;
}

function ActiveChips({
  state,
  filters,
  fromAi,
}: {
  state: FilterState;
  filters: SearchFilters;
  fromAi: boolean;
}) {
  const chips: { label: string; href: string }[] = [];
  const without = (patch: Partial<FilterState>) => hrefOf({ ...state, ...patch });

  if (filters.transaction)
    chips.push({
      label: TRANSACTION_LABEL[filters.transaction],
      href: without({ transaction: undefined, price: undefined }),
    });
  if (filters.propertyType)
    chips.push({
      label: PROPERTY_TYPE_LABEL[filters.propertyType],
      href: without({ propertyType: undefined }),
    });
  if (filters.bedrooms)
    chips.push({ label: `${filters.bedrooms}+ phòng ngủ`, href: without({ bedrooms: undefined }) });
  const district = getDistrict(filters.district);
  if (district) chips.push({ label: district.name, href: without({ district: undefined }) });
  else if (getCity(filters.city))
    chips.push({ label: getCity(filters.city)!.name, href: without({ city: undefined }) });
  const { minPrice, maxPrice } = filters;
  if (minPrice || maxPrice) {
    const isRentPrice =
      filters.transaction === "thue" ||
      (!filters.transaction && Math.max(minPrice ?? 0, maxPrice ?? 0) < 300_000_000);
    const suffix = isRentPrice ? "/tháng" : "";
    const label =
      minPrice && maxPrice
        ? `${formatPrice(minPrice)} – ${formatPrice(maxPrice)}${suffix}`
        : maxPrice
          ? `≤ ${formatPrice(maxPrice)}${suffix}`
          : `≥ ${formatPrice(minPrice!)}${suffix}`;
    chips.push({ label, href: without({ price: undefined }) });
  }
  if (filters.minArea || filters.maxArea) {
    const label =
      filters.minArea && filters.maxArea
        ? `${filters.minArea} – ${filters.maxArea} m²`
        : filters.maxArea
          ? `≤ ${filters.maxArea} m²`
          : `≥ ${filters.minArea} m²`;
    chips.push({ label, href: without({ area: undefined }) });
  }
  if (!fromAi && state.q) {
    chips.push({ label: `Từ khoá: “${state.q}”`, href: without({ q: undefined }) });
  }
  filters.keywords?.forEach((k) =>
    chips.push({
      label: `“${k}”`,
      href: without({ kw: filters.keywords!.filter((x) => x !== k).join(",") || undefined }),
    }),
  );

  // Chỉ hiển thị khi có phần AI hiểu, hoặc có từ khoá/diện tích không nằm trên thanh lọc
  if (
    !chips.length ||
    (!fromAi && !state.q && !filters.keywords?.length && !filters.minArea && !filters.maxArea)
  )
    return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-brand/35 bg-brand-soft px-4 py-3 text-sm">
      <span className="inline-flex items-center gap-1.5 font-semibold text-brand-strong">
        <Sparkles className="size-4" aria-hidden="true" /> {fromAi ? "AI hiểu bạn cần:" : "Đang lọc theo:"}
      </span>
      {chips.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          scroll={false}
          aria-label={`Bỏ lọc ${c.label}`}
          className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-3 pr-2 font-medium text-foreground shadow-card transition hover:border-brand hover:bg-surface-2"
        >
          {c.label}
          <X className="size-3.5 text-muted group-hover:text-foreground" aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-20 text-center">
      <SearchX className="size-10 text-muted" aria-hidden="true" />
      <h2 className="mt-4 font-display text-2xl font-semibold">Chưa có tin phù hợp</h2>
      <p className="mt-1 max-w-md text-sm text-muted">
        Thử nới rộng khu vực, mức giá, bỏ bớt bộ lọc hoặc mô tả nhu cầu theo cách khác.
      </p>
      <Link
        href="/tim-kiem"
        className="mt-6 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
      >
        Xem tất cả tin
      </Link>
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Đang tải kết quả">
      <div className="h-44 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-10 w-28 animate-pulse rounded-full bg-surface-2" />
        ))}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-6">
        <div className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
          ))}
        </div>
        <div className="hidden h-[70vh] animate-pulse rounded-[var(--radius-card)] bg-surface-2 lg:block" />
      </div>
    </div>
  );
}
