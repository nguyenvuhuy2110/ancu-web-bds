"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  List,
  ShieldOff,
  Trash2,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { resolveReportAction } from "@/lib/actions";
import { formatDate } from "@/lib/format";
import type { ListingReportRecord, ModerationStatus, ReportActionTaken } from "@/lib/store";
import { cn } from "@/lib/utils";

const ACTION_LABEL: Record<ReportActionTaken, { label: string; tone: "danger" | "warn" | "neutral" }> = {
  removed: { label: "Đã gỡ / ẩn tin", tone: "danger" },
  warned: { label: "Đã cảnh cáo", tone: "warn" },
  dismissed: { label: "Bỏ qua", tone: "neutral" },
};

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function BaoCaoClient({
  reports,
  listingMeta,
}: {
  reports: ListingReportRecord[];
  listingMeta: Record<
    string,
    { id: string; title: string; slug: string; hidden: boolean; moderationStatus: ModerationStatus }
  >;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [viewMode, setViewMode] = useState<"grouped" | "table">("grouped");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actionsMap, setActionsMap] = useState<Record<string, ReportActionTaken>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredReports = useMemo(
    () => reports.filter((r) => (statusFilter === "all" ? true : r.status === statusFilter)),
    [reports, statusFilter],
  );

  const groupedByListing = useMemo(() => {
    const map = new Map<
      string,
      { listingId: string; listingTitle: string; listingSlug: string; items: ListingReportRecord[] }
    >();
    for (const rpt of filteredReports) {
      const existing = map.get(rpt.listingId);
      if (existing) {
        existing.items.push(rpt);
      } else {
        map.set(rpt.listingId, {
          listingId: rpt.listingId,
          listingTitle: rpt.listingTitle,
          listingSlug: rpt.listingSlug,
          items: [rpt],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aOpen = a.items.filter((x) => x.status === "open").length;
      const bOpen = b.items.filter((x) => x.status === "open").length;
      return bOpen - aOpen || b.items.length - a.items.length;
    });
  }, [filteredReports]);

  function handleResolve(reportId: string, actionOverride?: ReportActionTaken) {
    const actionTaken = actionOverride ?? actionsMap[reportId] ?? "warned";
    const note = notes[reportId]?.trim() || undefined;
    setNotice(null);
    startTransition(async () => {
      try {
        await resolveReportAction(reportId, actionTaken, note);
        setNotice({
          tone: "success",
          message: `Đã xử lý báo cáo ${reportId} (${ACTION_LABEL[actionTaken].label}).`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không thể xử lý báo cáo. Vui lòng thử lại." });
      }
    });
  }

  const columns: DataTableColumn<ListingReportRecord>[] = [
    {
      key: "id",
      header: "Mã báo cáo",
      sortValue: (r) => r.id,
      csvValue: (r) => r.id,
      render: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-mono text-xs font-bold">{r.id}</p>
          <p className="text-[11px] text-muted">{formatDate(r.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "listing",
      header: "Tin bị báo cáo",
      sortValue: (r) => r.listingTitle,
      csvValue: (r) => `#${r.listingId} - ${r.listingTitle}`,
      render: (r) => (
        <div className="max-w-xs">
          <Link
            href={`/bat-dong-san/${r.listingSlug}`}
            target="_blank"
            className="line-clamp-1 font-semibold hover:text-brand"
          >
            #{r.listingId} · {r.listingTitle}
          </Link>
          <p className="mt-0.5 text-xs text-danger">{r.reason}</p>
          {r.detail && <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{r.detail}</p>}
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (r) => r.status,
      csvValue: (r) => (r.status === "open" ? "Đang mở" : "Đã xử lý"),
      render: (r) =>
        r.status === "open" ? (
          <StatusBadge tone="danger">Đang mở</StatusBadge>
        ) : (
          <div className="space-y-1">
            <StatusBadge tone={r.actionTaken ? ACTION_LABEL[r.actionTaken].tone : "success"}>
              {r.actionTaken ? ACTION_LABEL[r.actionTaken].label : "Đã xử lý"}
            </StatusBadge>
            {r.resolutionNote && <p className="max-w-[200px] text-[11px] text-muted">{r.resolutionNote}</p>}
          </div>
        ),
    },
    {
      key: "actions",
      header: "Xử lý nhanh",
      align: "right",
      render: (r) =>
        r.status === "open" ? (
          <div className="flex justify-end gap-1.5 whitespace-nowrap">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleResolve(r.id, "removed")}
              className="rounded-lg bg-danger px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              Gỡ tin
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleResolve(r.id, "warned")}
              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              Cảnh cáo
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleResolve(r.id, "dismissed")}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50"
            >
              Bỏ qua
            </button>
          </div>
        ) : (
          <span className="text-xs text-muted">Hoàn tất</span>
        ),
    },
  ];

  const tableFilters: DataTableFilter<ListingReportRecord>[] = [
    {
      key: "status",
      label: "Trạng thái",
      getValue: (r) => r.status,
      options: [
        { value: "open", label: "Đang mở" },
        { value: "resolved", label: "Đã xử lý" },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-3.5 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "all" as const, label: `Tất cả (${reports.length})` },
            { key: "open" as const, label: `Đang mở (${reports.filter((r) => r.status === "open").length})` },
            {
              key: "resolved" as const,
              label: `Đã xử lý (${reports.filter((r) => r.status === "resolved").length})`,
            },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                statusFilter === f.key
                  ? "bg-brand text-white"
                  : "bg-surface-2 text-muted hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-2/60 p-1">
          <button
            type="button"
            onClick={() => setViewMode("grouped")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              viewMode === "grouped" ? "bg-surface text-foreground shadow-xs" : "text-muted",
            )}
          >
            <Layers className="size-3.5" /> Gộp theo tin
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              viewMode === "table" ? "bg-surface text-foreground shadow-xs" : "text-muted",
            )}
          >
            <List className="size-3.5" /> Dạng bảng &amp; CSV
          </button>
        </div>
      </div>

      {viewMode === "table" ? (
        <DataTable
          data={reports}
          getRowId={(r) => r.id}
          columns={columns}
          filters={tableFilters}
          searchPlaceholder="Tìm theo mã báo cáo, tên tin hoặc lý do…"
          searchValue={(r) => `${r.id} ${r.listingId} ${r.listingTitle} ${r.reason} ${r.detail ?? ""}`}
          csvFilename="bao-cao-vi-pham.csv"
        />
      ) : groupedByListing.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-10 text-center shadow-card">
          <CheckCircle2 className="mx-auto size-10 text-brand" />
          <p className="mt-3 text-base font-bold">Không có báo cáo nào phù hợp</p>
          <p className="mt-1 text-xs text-muted">Toàn bộ phản ánh tin đăng đã được rà soát.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByListing.map((group) => {
            const meta = listingMeta[group.listingId];
            const openCount = group.items.filter((i) => i.status === "open").length;
            return (
              <section
                key={group.listingId}
                className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-muted">
                        Tin #{group.listingId}
                      </span>
                      <StatusBadge tone={openCount > 0 ? "danger" : "success"}>
                        {group.items.length} báo cáo ({openCount} đang mở)
                      </StatusBadge>
                      {meta?.hidden && <StatusBadge tone="neutral">Tin đang bị ẩn</StatusBadge>}
                    </div>
                    <h2 className="mt-1.5 text-base font-bold">{group.listingTitle}</h2>
                  </div>
                  <Link
                    href={`/bat-dong-san/${group.listingSlug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-2"
                  >
                    <ExternalLink className="size-3.5" /> Mở tin đăng
                  </Link>
                </div>

                <div className="mt-4 space-y-4">
                  {group.items.map((rpt) => {
                    const selectedAction = actionsMap[rpt.id] ?? "warned";
                    return (
                      <div
                        key={rpt.id}
                        className="rounded-2xl border border-border/80 bg-surface-2/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold">{rpt.id}</span>
                            <span className="text-xs text-muted">{formatDate(rpt.createdAt)}</span>
                          </div>
                          {rpt.status === "open" ? (
                            <StatusBadge tone="danger">Chưa xử lý</StatusBadge>
                          ) : (
                            <StatusBadge
                              tone={rpt.actionTaken ? ACTION_LABEL[rpt.actionTaken].tone : "success"}
                            >
                              {rpt.actionTaken ? ACTION_LABEL[rpt.actionTaken].label : "Đã xử lý"}
                            </StatusBadge>
                          )}
                        </div>

                        <p className="mt-2 text-sm font-semibold text-danger">{rpt.reason}</p>
                        {rpt.detail && <p className="mt-1 text-xs text-muted">{rpt.detail}</p>}

                        {rpt.status === "open" ? (
                          <div className="mt-4 space-y-3 border-t border-border/70 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-muted">Hướng xử lý:</span>
                              {(
                                [
                                  {
                                    val: "removed" as const,
                                    label: "Gỡ / Ẩn tin",
                                    icon: Trash2,
                                  },
                                  {
                                    val: "warned" as const,
                                    label: "Cảnh cáo",
                                    icon: AlertTriangle,
                                  },
                                  {
                                    val: "dismissed" as const,
                                    label: "Bỏ qua",
                                    icon: ShieldOff,
                                  },
                                ] as const
                              ).map((opt) => {
                                const Icon = opt.icon;
                                return (
                                  <button
                                    key={opt.val}
                                    type="button"
                                    onClick={() =>
                                      setActionsMap((prev) => ({ ...prev, [rpt.id]: opt.val }))
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
                                      selectedAction === opt.val
                                        ? opt.val === "removed"
                                          ? "border-danger bg-danger text-white"
                                          : opt.val === "warned"
                                            ? "border-amber-600 bg-amber-600 text-white"
                                            : "border-brand bg-brand text-white"
                                        : "border-border bg-surface text-foreground hover:bg-surface-2",
                                    )}
                                  >
                                    <Icon className="size-3.5" /> {opt.label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-col gap-2 sm:flex-row">
                              <div suppressHydrationWarning className="relative min-w-0 flex-1">
                                {hydrated ? (
                                  <input
                                    id={`report-note-${rpt.id}`}
                                    name={`reportNote-${rpt.id}`}
                                    type="text"
                                    value={notes[rpt.id] ?? ""}
                                    onChange={(e) =>
                                      setNotes((prev) => ({ ...prev, [rpt.id]: e.target.value }))
                                    }
                                    placeholder="Ghi chú nội bộ về kết quả xác minh (lưu vào nhật ký kiểm toán)…"
                                    aria-label="Ghi chú nội bộ về kết quả xác minh"
                                    autoComplete="off"
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    suppressHydrationWarning
                                    className="h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                                  />
                                ) : (
                                  <div
                                    aria-hidden="true"
                                    className="flex h-9 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-xs text-muted/70"
                                  >
                                    Ghi chú nội bộ về kết quả xác minh (lưu vào nhật ký kiểm toán)…
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleResolve(rpt.id)}
                                className="h-9 shrink-0 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
                              >
                                Hoàn tất xử lý
                              </button>
                            </div>
                          </div>
                        ) : (
                          rpt.resolutionNote && (
                            <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
                              <strong className="text-foreground">Ghi chú xử lý:</strong>{" "}
                              {rpt.resolutionNote}
                            </p>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
