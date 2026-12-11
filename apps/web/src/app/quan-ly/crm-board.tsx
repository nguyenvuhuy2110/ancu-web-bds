"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Kanban,
  Loader2,
  NotebookPen,
  Phone,
  Search,
  Shield,
  Sparkles,
} from "lucide-react";
import { CalendarExportButton } from "@/components/calendar-export-button";
import { updateLeadStatusAction } from "@/lib/actions";
import type { SessionUser } from "@/lib/auth";
import { buildSafeCsv } from "@/lib/csv";
import { formatDate } from "@/lib/format";
import type { LeadRecord, LeadStatus } from "@/lib/store";
import { cn } from "@/lib/utils";

const STAGES: {
  key: LeadStatus;
  label: string;
  accent: string;
  badgeClass: string;
}[] = [
  {
    key: "new",
    label: "Mới tiếp nhận",
    accent: "border-t-sky-500",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  {
    key: "contacted",
    label: "Đã liên hệ",
    accent: "border-t-amber-500",
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  {
    key: "viewing",
    label: "Hẹn xem nhà",
    accent: "border-t-brand",
    badgeClass: "bg-brand-soft text-brand-strong",
  },
  {
    key: "won",
    label: "Chốt giao dịch",
    accent: "border-t-emerald-600",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
];

const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDayShort(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${day}/${month}`;
}

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function CrmBoard({
  user,
  leads,
  myListingsCount,
  activeListingsCount,
  initialWeekStart,
}: {
  user: SessionUser;
  leads: LeadRecord[];
  myListingsCount: number;
  activeListingsCount: number;
  initialWeekStart: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [view, setView] = useState<"kanban" | "calendar">("kanban");
  const [query, setQuery] = useState("");
  const [weekStart, setWeekStart] = useState(initialWeekStart);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<LeadStatus | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [pending, startTransition] = useTransition();

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.listingTitle.toLowerCase().includes(q) ||
        (l.agentNotes?.toLowerCase().includes(q) ?? false),
    );
  }, [leads, query]);

  const hotLeads = leads.filter((l) => l.aiScore >= 85).length;
  const viewingLeads = leads.filter((l) => l.status === "viewing").length;
  const wonLeads = leads.filter((l) => l.status === "won").length;
  const conversionRate = leads.length > 0 ? Math.round((wonLeads / leads.length) * 100) : 0;

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysIso(weekStart, i);
        return {
          iso,
          weekday: WEEKDAY_LABELS[i],
          dayLabel: formatDayShort(iso),
          items: filteredLeads.filter((l) => l.viewingDate === iso),
        };
      }),
    [weekStart, filteredLeads],
  );

  function moveStage(lead: LeadRecord, nextStatus: LeadStatus) {
    if (lead.status === nextStatus) return;
    startTransition(async () => {
      await updateLeadStatusAction(lead.id, nextStatus);
      router.refresh();
    });
  }

  function saveAgentNote(lead: LeadRecord) {
    startTransition(async () => {
      await updateLeadStatusAction(lead.id, lead.status, noteDraft);
      setEditingNoteId(null);
      router.refresh();
    });
  }

  function buildLeadIcsEvent(lead: LeadRecord) {
    return {
      uid: `ancu-lead-${lead.id}`,
      title: `Xem nhà: ${lead.listingTitle} (${lead.name})`,
      location: lead.listingTitle,
      dateIso: lead.viewingDate,
      description: [
        `Khách hàng: ${lead.name} · SĐT: ${lead.phone}`,
        lead.note ? `Yêu cầu khách: ${lead.note}` : "",
        lead.agentNotes ? `Ghi chú CRM: ${lead.agentNotes}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      organizerName: user.name,
    };
  }

  function exportLeadsCsv() {
    const csv = buildSafeCsv(
      [
        "Mã Lead",
        "Họ tên",
        "Số điện thoại",
        "Tin quan tâm",
        "Ngày hẹn xem",
        "Điểm AI",
        "Trạng thái",
        "Ghi chú của khách",
        "Ghi chú chăm sóc CRM",
      ],
      filteredLeads.map((l) => [
        l.id,
        l.name,
        l.phone,
        l.listingTitle,
        l.viewingDate,
        l.aiScore,
        STAGES.find((s) => s.key === l.status)?.label ?? l.status,
        l.note ?? "",
        l.agentNotes ?? "",
      ]),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ancu-crm-leads-${user.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mt-8 space-y-6">
      {/* Banner dành cho Quản trị viên */}
      {user.role === "admin" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft/50 px-5 py-3.5 text-sm">
          <div className="flex items-center gap-2.5 text-brand-strong">
            <Shield className="size-5 shrink-0" />
            <span>
              Bạn đang đăng nhập với vai trò <strong>Quản trị viên</strong> và đang xem toàn bộ khách hàng của tất cả môi giới trên sàn.
            </span>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background transition hover:opacity-90"
          >
            Đi tới Cổng Quản trị /admin <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      )}

      {/* KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tổng khách tiềm năng (Lead)"
          value={String(leads.length)}
          sub={`${hotLeads} khách điểm AI ≥ 85`}
          highlight
        />
        <KpiCard
          label="Đang hẹn xem nhà"
          value={String(viewingLeads)}
          sub="Cần xác nhận lịch trước 2 giờ"
        />
        <KpiCard
          label="Đã chốt giao dịch"
          value={String(wonLeads)}
          sub={`Tỷ lệ chuyển đổi ${conversionRate}%`}
        />
        <KpiCard
          label="Giỏ tin cá nhân"
          value={String(myListingsCount)}
          sub={`${activeListingsCount} tin đang hiển thị`}
          href="/tai-khoan/tin-cua-toi"
        />
      </div>

      {/* Thanh công cụ chế độ xem + tìm kiếm + CSV */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView("kanban")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
              view === "kanban"
                ? "bg-foreground text-background"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Kanban className="size-4" /> Phễu Kanban ({filteredLeads.length})
          </button>
          <button
            type="button"
            onClick={() => setView("calendar")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
              view === "calendar"
                ? "bg-foreground text-background"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <CalendarDays className="size-4" /> Lịch hẹn xem nhà (Tuần)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div suppressHydrationWarning className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <label htmlFor="crm-lead-search" className="sr-only">
              Tìm kiếm khách hàng
            </label>
            {hydrated ? (
              <input
                suppressHydrationWarning
                id="crm-lead-search"
                name="leadSearch"
                type="search"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên, SĐT, tin đăng…"
                aria-label="Tìm kiếm khách hàng"
                className="h-9 w-56 rounded-full border border-border bg-surface pl-9 pr-3 text-xs outline-none transition focus:border-brand"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-9 w-56 items-center truncate rounded-full border border-border bg-surface pl-9 pr-3 text-xs text-muted/70"
              >
                Tìm tên, SĐT, tin đăng…
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={exportLeadsCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong"
          >
            <Download className="size-3.5" /> Xuất CSV
          </button>
          {pending && (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <Loader2 className="size-3.5 animate-spin" /> Đang lưu…
            </span>
          )}
        </div>
      </div>

      {/* Chế độ 1: Kanban Pipeline */}
      {view === "kanban" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((stage, stageIdx) => {
            const colLeads = filteredLeads.filter((l) => l.status === stage.key);
            const prevStage = stageIdx > 0 ? STAGES[stageIdx - 1] : null;
            const nextStage = stageIdx < STAGES.length - 1 ? STAGES[stageIdx + 1] : null;

            return (
              <section
                key={stage.key}
                aria-label={stage.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTarget(stage.key);
                }}
                onDragLeave={() => {
                  if (dropTarget === stage.key) setDropTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTarget(null);
                  const id = e.dataTransfer.getData("text/plain") || draggingId;
                  setDraggingId(null);
                  const targetLead = leads.find((l) => l.id === id);
                  if (targetLead) moveStage(targetLead, stage.key);
                }}
                className={cn(
                  "flex min-h-[340px] flex-col rounded-[var(--radius-card)] border border-t-4 border-border bg-surface-2/40 p-3.5 transition",
                  stage.accent,
                  dropTarget === stage.key && "ring-2 ring-brand bg-brand-soft/20",
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <h2 className="text-sm font-bold">{stage.label}</h2>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", stage.badgeClass)}>
                    {colLeads.length}
                  </span>
                </div>

                {colLeads.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
                    Kéo thẻ khách hàng vào đây hoặc chuyển trạng thái từ cột khác.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colLeads.map((lead) => {
                      const isEditingNote = editingNoteId === lead.id;
                      return (
                        <article
                          key={lead.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(lead.id);
                            e.dataTransfer.setData("text/plain", lead.id);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDropTarget(null);
                          }}
                          className={cn(
                            "rounded-2xl border border-border bg-surface p-4 shadow-card transition",
                            draggingId === lead.id && "opacity-60",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-bold">{lead.name}</h3>
                              <a
                                href={`tel:${lead.phone.replace(/\s/g, "")}`}
                                className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                              >
                                <Phone className="size-3" /> {lead.phone}
                              </a>
                            </div>
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                                lead.aiScore >= 85
                                  ? "bg-brand text-white"
                                  : "bg-brand-soft text-brand-strong",
                              )}
                            >
                              <Sparkles className="size-3" /> {lead.aiScore}
                            </span>
                          </div>

                          <p className="mt-2 text-[11px] leading-relaxed text-muted">{lead.aiSummary}</p>

                          <div className="mt-2.5 rounded-xl bg-surface-2/80 p-2.5 text-xs">
                            <p className="line-clamp-2 font-medium text-foreground">{lead.listingTitle}</p>
                            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                              <Calendar className="size-3" />
                              Hẹn xem: <strong className="text-foreground">{formatDate(lead.viewingDate)}</strong>
                            </p>
                            {lead.note && (
                              <p className="mt-1 text-[11px] italic text-muted">“{lead.note}”</p>
                            )}
                            <div className="mt-2">
                              <CalendarExportButton
                                compact
                                label="Thêm vào lịch (.ics)"
                                ariaLabel={`Thêm vào lịch (.ics) – ${lead.name}`}
                                event={buildLeadIcsEvent(lead)}
                              />
                            </div>
                          </div>

                          {/* Ghi chú chăm sóc khách hàng của môi giới */}
                          <div className="mt-3">
                            {isEditingNote ? (
                              <div className="space-y-2">
                                <textarea
                                  suppressHydrationWarning
                                  id={`crm-note-${lead.id}`}
                                  name="agentNotes"
                                  aria-label={`Ghi chú chăm sóc ${lead.name}`}
                                  rows={2}
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  placeholder="Ghi chú nhu cầu, ngân sách, phản hồi sau cuộc gọi…"
                                  className="w-full rounded-xl border border-border bg-background p-2 text-xs outline-none focus:border-brand"
                                />
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={pending}
                                    onClick={() => saveAgentNote(lead)}
                                    className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-[11px] font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
                                  >
                                    <Check className="size-3" /> Lưu ghi chú
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingNoteId(null)}
                                    className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted hover:text-foreground"
                                  >
                                    Huỷ
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(lead.id);
                                  setNoteDraft(lead.agentNotes ?? "");
                                }}
                                className="flex w-full items-start gap-1.5 rounded-xl border border-dashed border-border px-2.5 py-2 text-left text-[11px] text-muted transition hover:border-brand hover:text-foreground"
                              >
                                <NotebookPen className="mt-0.5 size-3.5 shrink-0 text-brand" />
                                <span className="line-clamp-2">
                                  {lead.agentNotes ? lead.agentNotes : "Thêm ghi chú chăm sóc khách…"}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Nút chuyển bước 1 chạm + mở tin */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-border pt-2.5">
                            <div className="flex items-center gap-1">
                              {prevStage && (
                                <button
                                  type="button"
                                  disabled={pending}
                                  title={`Chuyển về ${prevStage.label}`}
                                  aria-label={`Lùi ${lead.name} về ${prevStage.label}`}
                                  onClick={() => moveStage(lead, prevStage.key)}
                                  className="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2 text-[11px] font-semibold text-muted transition hover:border-brand hover:text-foreground disabled:opacity-50"
                                >
                                  <ArrowLeft className="size-3" /> Lùi
                                </button>
                              )}
                              {nextStage && (
                                <button
                                  type="button"
                                  disabled={pending}
                                  title={`Chuyển sang ${nextStage.label}`}
                                  aria-label={`Chuyển ${lead.name} sang ${nextStage.label}`}
                                  onClick={() => moveStage(lead, nextStage.key)}
                                  className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-soft px-2.5 text-[11px] font-semibold text-brand-strong transition hover:bg-brand hover:text-white disabled:opacity-50"
                                >
                                  {nextStage.label} <ArrowRight className="size-3" />
                                </button>
                              )}
                            </div>

                            {lead.listingSlug && (
                              <Link
                                href={`/bat-dong-san/${lead.listingSlug}`}
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand hover:underline"
                              >
                                Tin <ArrowUpRight className="size-3" />
                              </Link>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Chế độ 2: Lịch hẹn xem nhà theo tuần */}
      {view === "calendar" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
            <div>
              <h2 className="text-base font-bold">
                Tuần {formatDayShort(weekStart)} – {formatDayShort(addDaysIso(weekStart, 6))}
              </h2>
              <p className="text-xs text-muted">
                Hiển thị toàn bộ lịch hẹn xem nhà đã đăng ký trong 7 ngày của tuần đang chọn.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-border px-3 text-xs font-semibold hover:border-brand"
              >
                <ChevronLeft className="size-4" /> Tuần trước
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(initialWeekStart)}
                className="inline-flex h-9 items-center rounded-full bg-surface-2 px-3 text-xs font-semibold hover:text-brand-strong"
              >
                Tuần mặc định
              </button>
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-border px-3 text-xs font-semibold hover:border-brand"
              >
                Tuần sau <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {weekDays.map((day) => (
              <div
                key={day.iso}
                className={cn(
                  "flex min-h-[210px] flex-col rounded-2xl border p-3",
                  day.items.length > 0
                    ? "border-brand/40 bg-brand-soft/20"
                    : "border-border bg-surface",
                )}
              >
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-xs font-bold uppercase text-muted">{day.weekday}</span>
                  <span className="font-mono text-xs font-semibold">{day.dayLabel}</span>
                </div>

                <div className="mt-2.5 flex-1 space-y-2">
                  {day.items.length === 0 ? (
                    <p className="pt-4 text-center text-[11px] text-muted">Trống lịch</p>
                  ) : (
                    day.items.map((lead) => {
                      const stage = STAGES.find((s) => s.key === lead.status);
                      return (
                        <div
                          key={lead.id}
                          className="rounded-xl border border-border bg-surface p-2.5 text-xs shadow-card"
                        >
                          <p className="font-bold leading-snug">{lead.name}</p>
                          <p className="mt-0.5 text-[11px] font-medium text-brand">{lead.phone}</p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-muted">
                            {lead.listingTitle}
                          </p>
                          {stage && (
                            <span
                              className={cn(
                                "mt-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                stage.badgeClass,
                              )}
                            >
                              {stage.label}
                            </span>
                          )}
                          <div className="mt-2">
                            <CalendarExportButton
                              compact
                              className="w-full px-2 text-[10px]"
                              label="Thêm vào lịch (.ics)"
                              ariaLabel={`Thêm vào lịch (.ics) – ${lead.name}`}
                              event={buildLeadIcsEvent(lead)}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Danh sách tổng hợp tất cả lịch hẹn */}
          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
            <h3 className="text-sm font-bold">Toàn bộ lịch hẹn ({filteredLeads.length})</h3>
            {filteredLeads.length === 0 ? (
              <p className="mt-3 text-xs text-muted">Chưa có lịch hẹn nào phù hợp.</p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {[...filteredLeads]
                  .sort((a, b) => a.viewingDate.localeCompare(b.viewingDate))
                  .map((lead) => (
                    <div
                      key={lead.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground">
                          {formatDate(lead.viewingDate)} · {lead.name} ({lead.phone})
                        </p>
                        <p className="truncate text-muted">{lead.listingTitle}</p>
                        {lead.agentNotes && (
                          <p className="mt-0.5 text-brand-strong">Ghi chú: {lead.agentNotes}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CalendarExportButton
                          compact
                          label="Thêm vào lịch (.ics)"
                          ariaLabel={`Thêm vào lịch (.ics) – ${lead.name}`}
                          event={buildLeadIcsEvent(lead)}
                        />
                        <select
                          suppressHydrationWarning
                          id={`crm-stage-${lead.id}`}
                          name={`leadStatus-${lead.id}`}
                          aria-label={`Trạng thái của ${lead.name}`}
                          value={lead.status}
                          onChange={(e) => moveStage(lead, e.target.value as LeadStatus)}
                          className="h-8 rounded-full border border-border bg-background px-3 text-xs font-semibold outline-none focus:border-brand"
                        >
                          {STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  highlight,
  href,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
  href?: string;
}) {
  const inner = (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border p-5 shadow-card transition",
        highlight ? "border-brand bg-brand-soft/45" : "border-border bg-surface",
        href && "hover:border-brand",
      )}
    >
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1.5 text-3xl font-bold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted">{sub}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
