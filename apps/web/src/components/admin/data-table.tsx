"use client";

import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from "lucide-react";
import { buildSafeCsv } from "@/lib/csv";
import { cn, normalizeText } from "@/lib/utils";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  align?: "left" | "center" | "right";
  className?: string;
  /** Ghim cố định cột ở mép phải khi bảng cuộn ngang (mặc định tự bật cho cột cuối có key="actions") */
  stickyRight?: boolean;
  /** Giá trị thuần xuất ra CSV; nếu bỏ trống và csvHeader không đặt thì cột không xuất CSV */
  csvValue?: (row: T) => string | number | boolean | null | undefined;
  csvHeader?: string;
}

export interface DataTableFilter<T> {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  getValue: (row: T) => string | string[];
}

export interface DataTableProps<T> {
  data: T[];
  getRowId: (row: T) => string;
  columns: DataTableColumn<T>[];
  searchPlaceholder?: string;
  searchValue?: (row: T) => string;
  filters?: DataTableFilter<T>[];
  selectable?: boolean;
  bulkActions?: (selectedIds: string[], clearSelection: () => void) => ReactNode;
  toolbarExtra?: ReactNode;
  csvFilename?: string;
  defaultPageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function DataTable<T>({
  data,
  getRowId,
  columns,
  searchPlaceholder = "Tìm kiếm trong bảng…",
  searchValue,
  filters,
  selectable = false,
  bulkActions,
  toolbarExtra,
  csvFilename,
  defaultPageSize = 10,
  emptyTitle = "Không có dữ liệu phù hợp",
  emptyDescription = "Thử thay đổi bộ lọc hoặc từ khoá tìm kiếm.",
}: DataTableProps<T>) {
  const hydrated = useHydrated();
  const searchInputId = useId();
  const pageSizeId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasRightShadow, setHasRightShadow] = useState(false);

  const [query, setQuery] = useState("");
  const [filterState, setFilterState] = useState<Record<string, string>>({});
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [selectedSet, setSelectedSet] = useState<Set<string>>(() => new Set());

  const filteredData = useMemo(() => {
    const q = normalizeText(query.trim());
    return data.filter((row) => {
      if (q && searchValue) {
        if (!normalizeText(searchValue(row)).includes(q)) return false;
      }
      if (filters) {
        for (const f of filters) {
          const activeVal = filterState[f.key];
          if (!activeVal || activeVal === "all") continue;
          const rowVal = f.getValue(row);
          if (Array.isArray(rowVal)) {
            if (!rowVal.includes(activeVal)) return false;
          } else if (rowVal !== activeVal) {
            return false;
          }
        }
      }
      return true;
    });
  }, [data, query, searchValue, filters, filterState]);

  const sortedData = useMemo(() => {
    if (!sortCol) return filteredData;
    const col = columns.find((c) => c.key === sortCol);
    if (!col?.sortValue) return filteredData;
    const getVal = col.sortValue;
    return [...filteredData].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), "vi");
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filteredData, sortCol, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize]);

  // Lọc các id vẫn còn tồn tại trong tập dữ liệu hiện tại
  const validIds = useMemo(() => new Set(data.map(getRowId)), [data, getRowId]);
  const activeSelectedIds = useMemo(
    () => Array.from(selectedSet).filter((id) => validIds.has(id)),
    [selectedSet, validIds],
  );

  const pageIds = useMemo(() => paginatedData.map(getRowId), [paginatedData, getRowId]);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  function toggleSort(colKey: string) {
    if (sortCol !== colKey) {
      setSortCol(colKey);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortCol(null);
    }
    setPage(1);
  }

  function toggleRow(id: string) {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllOnPage() {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedSet(new Set());
  }

  function handleExportCsv() {
    const csvCols = columns.filter((c) => c.csvValue);
    if (csvCols.length === 0) return;

    const targetRows =
      activeSelectedIds.length > 0
        ? sortedData.filter((row) => selectedSet.has(getRowId(row)))
        : sortedData;

    const headers = csvCols.map((c) => c.csvHeader ?? c.header);
    const rows = targetRows.map((row) => csvCols.map((c) => c.csvValue?.(row) ?? ""));
    const content = buildSafeCsv(headers, rows);

    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename?.endsWith(".csv") ? csvFilename : `${csvFilename ?? "export"}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const hasCsvColumns = columns.some((c) => Boolean(c.csvValue));
  const hasActiveFilters =
    query.trim().length > 0 ||
    Object.values(filterState).some((v) => v && v !== "all");

  const lastColumn = columns[columns.length - 1];
  const stickyRightKey =
    columns.find((c) => c.stickyRight === true)?.key ??
    (lastColumn && lastColumn.key === "actions" && lastColumn.stickyRight !== false
      ? lastColumn.key
      : null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const syncShadow = () => {
      const remaining = el.scrollWidth - el.clientWidth - el.scrollLeft;
      setHasRightShadow(remaining > 2);
    };
    const frame = requestAnimationFrame(syncShadow);
    el.addEventListener("scroll", syncShadow, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncShadow) : null;
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", syncShadow);
      ro?.disconnect();
    };
  }, [paginatedData.length, columns.length]);

  return (
    <div className="min-w-0 space-y-4">
      {/* Toolbar */}
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {searchValue && (
            <div suppressHydrationWarning className="relative min-w-[240px] flex-1 max-w-xl">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              {hydrated ? (
                <input
                  id={searchInputId}
                  name="tableSearch"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="h-10 w-full rounded-xl border border-border bg-surface-2/50 pl-10 pr-9 text-sm outline-none transition focus:border-brand focus:bg-surface"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-10 w-full items-center truncate rounded-xl border border-border bg-surface-2/50 pl-10 pr-9 text-sm text-muted/70"
                >
                  {searchPlaceholder}
                </div>
              )}
              {hydrated && query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  aria-label="Xoá từ khoá tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {toolbarExtra}
            {csvFilename && hasCsvColumns && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-xs font-semibold text-foreground transition hover:bg-surface-2"
              >
                <Download className="size-3.5 text-brand" />
                <span>
                  Xuất CSV
                  {activeSelectedIds.length > 0 ? ` (${activeSelectedIds.length})` : ""}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Filter pills */}
        {filters && filters.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-border/70 pt-3.5">
            {filters.map((filter) => {
              const current = filterState[filter.key] ?? "all";
              return (
                <div key={filter.key} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-muted">{filter.label}:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterState((prev) => ({ ...prev, [filter.key]: "all" }));
                      setPage(1);
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-semibold transition",
                      current === "all"
                        ? "bg-brand text-white"
                        : "bg-surface-2 text-muted hover:text-foreground",
                    )}
                  >
                    Tất cả
                  </button>
                  {filter.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setFilterState((prev) => ({ ...prev, [filter.key]: opt.value }));
                        setPage(1);
                      }}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold transition",
                        current === opt.value
                          ? "bg-brand text-white"
                          : "bg-surface-2 text-muted hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setFilterState({});
                  setPage(1);
                }}
                className="ml-auto text-xs font-semibold text-danger hover:underline"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bulk action bar */}
      {selectable && activeSelectedIds.length > 0 && bulkActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/35 bg-brand-soft/80 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-brand-strong">
            <span>Đã chọn {activeSelectedIds.length} mục</span>
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs underline opacity-80 hover:opacity-100"
            >
              Bỏ chọn
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bulkActions(activeSelectedIds, clearSelection)}
          </div>
        </div>
      )}

      {/* Table container */}
      <div className="min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
        <div
          ref={scrollRef}
          tabIndex={0}
          role="region"
          aria-label="Bảng dữ liệu quản trị"
          className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-xs font-bold uppercase tracking-wide text-muted">
                {selectable && (
                  <th className="w-10 py-2.5 pl-3.5 pr-2">
                    <span suppressHydrationWarning className="inline-flex items-center">
                      {hydrated ? (
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleAllOnPage}
                          aria-label="Chọn tất cả dòng trên trang này"
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          suppressHydrationWarning
                          className="size-4 cursor-pointer rounded border-border accent-[var(--brand)]"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="inline-block size-4 rounded border border-border bg-surface"
                        />
                      )}
                    </span>
                  </th>
                )}
                {columns.map((col) => {
                  const sortable = Boolean(col.sortValue);
                  const isSorted = sortCol === col.key;
                  const isStickyRight = stickyRightKey === col.key;
                  const alignClass =
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left";
                  return (
                    <th
                      key={col.key}
                      aria-sort={
                        isSorted ? (sortDir === "asc" ? "ascending" : "descending") : undefined
                      }
                      className={cn(
                        "px-2.5 py-2.5 first:pl-3.5 last:pr-3.5 whitespace-nowrap",
                        alignClass,
                        isStickyRight && "sticky right-0 z-10 bg-surface-2",
                        isStickyRight &&
                          hasRightShadow &&
                          "border-l border-border/80 shadow-[-8px_0_14px_-8px_rgba(15,23,42,0.18)]",
                        col.className,
                      )}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className={cn(
                            "inline-flex items-center gap-1 font-bold uppercase tracking-wide transition hover:text-foreground",
                            col.align === "right" && "flex-row-reverse",
                          )}
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === "asc" ? (
                              <ArrowUp className="size-3.5 text-brand" />
                            ) : (
                              <ArrowDown className="size-3.5 text-brand" />
                            )
                          ) : (
                            <ArrowUpDown className="size-3 opacity-50" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {paginatedData.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (selectable ? 1 : 0)}
                    className="px-6 py-12 text-center"
                  >
                    <p className="text-sm font-semibold">{emptyTitle}</p>
                    <p className="mt-1 text-xs text-muted">{emptyDescription}</p>
                  </td>
                </tr>
              ) : (
                paginatedData.map((row) => {
                  const id = getRowId(row);
                  const selected = selectedSet.has(id);
                  return (
                    <tr
                      key={id}
                      className={cn(
                        "group/row transition hover:bg-surface-2/40",
                        selected && "bg-brand-soft/35",
                      )}
                    >
                      {selectable && (
                        <td className="w-10 py-2.5 pl-3.5 pr-2 align-middle">
                          <span suppressHydrationWarning className="inline-flex items-center">
                            {hydrated ? (
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleRow(id)}
                                aria-label={`Chọn mục ${id}`}
                                autoComplete="off"
                                data-lpignore="true"
                                data-1p-ignore="true"
                                suppressHydrationWarning
                                className="size-4 cursor-pointer rounded border-border accent-[var(--brand)]"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="inline-block size-4 rounded border border-border bg-surface"
                              />
                            )}
                          </span>
                        </td>
                      )}
                      {columns.map((col) => {
                        const isStickyRight = stickyRightKey === col.key;
                        const alignClass =
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left";
                        return (
                          <td
                            key={col.key}
                            className={cn(
                              "px-2.5 py-2.5 first:pl-3.5 last:pr-3.5 align-middle",
                              alignClass,
                              isStickyRight &&
                                cn(
                                  "sticky right-0 z-10 transition-colors",
                                  selected
                                    ? "bg-brand-soft"
                                    : "bg-surface group-hover/row:bg-surface-2",
                                  hasRightShadow &&
                                    "border-l border-border/70 shadow-[-8px_0_14px_-8px_rgba(15,23,42,0.18)]",
                                ),
                              col.className,
                            )}
                          >
                            {col.render(row)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-2/40 px-4 py-3 text-xs text-muted">
          <div className="flex items-center gap-2">
            <span>
              Hiển thị{" "}
              <strong className="text-foreground">
                {sortedData.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, sortedData.length)}
              </strong>{" "}
              trong <strong className="text-foreground">{sortedData.length}</strong> bản ghi
            </span>
            <label htmlFor={pageSizeId} className="ml-2 inline-flex items-center gap-1.5">
              <span>Mỗi trang:</span>
              <span suppressHydrationWarning className="inline-flex">
                {hydrated ? (
                  <select
                    id={pageSizeId}
                    name="pageSize"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    suppressHydrationWarning
                    className="h-7 min-w-[52px] rounded-lg border border-border bg-surface px-2 text-xs font-semibold text-foreground outline-none focus:border-brand"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 min-w-[52px] items-center rounded-lg border border-border bg-surface px-2 text-xs font-semibold text-foreground"
                  >
                    {pageSize}
                  </span>
                )}
              </span>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-semibold text-foreground transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="size-3.5" /> Trước
            </button>
            <span className="px-2 font-semibold text-foreground tabular-nums">
              Trang {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-semibold text-foreground transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Sau <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
