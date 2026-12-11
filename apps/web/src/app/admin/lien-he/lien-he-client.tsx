"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Inbox, Mail, Phone, Send } from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { adminReplyContactAction } from "@/lib/admin-actions";
import { formatDate } from "@/lib/format";
import type { ContactMessageRecord } from "@/lib/store";
import { cn, normalizeText } from "@/lib/utils";

const STATUS_META: Record<
  ContactMessageRecord["status"],
  { label: string; tone: "info" | "success" | "neutral" }
> = {
  open: { label: "Chờ phản hồi", tone: "info" },
  replied: { label: "Đã phản hồi", tone: "success" },
  closed: { label: "Đã đóng", tone: "neutral" },
};

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function LienHeClient({ contacts }: { contacts: ContactMessageRecord[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [statusFilter, setStatusFilter] = useState<"all" | ContactMessageRecord["status"]>("all");
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(contacts.map((c) => [c.id, c.replyNote ?? ""])),
  );
  const [nextStatuses, setNextStatuses] = useState<Record<string, ContactMessageRecord["status"]>>(
    () => Object.fromEntries(contacts.map((c) => [c.id, c.status === "open" ? "replied" : c.status])),
  );
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim());
    return contacts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q && !normalizeText(`${c.name} ${c.phone} ${c.email} ${c.topic} ${c.message}`).includes(q)) {
        return false;
      }
      return true;
    });
  }, [contacts, statusFilter, query]);

  function handleSaveReply(contact: ContactMessageRecord) {
    const status = nextStatuses[contact.id] ?? "replied";
    const note = notes[contact.id] ?? "";
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminReplyContactAction(contact.id, status, note);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể cập nhật liên hệ." });
          return;
        }
        setNotice({
          tone: "success",
          message: `Đã cập nhật yêu cầu ${contact.id} sang "${STATUS_META[status].label}".`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Cập nhật thất bại. Vui lòng thử lại." });
      }
    });
  }

  return (
    <div className="space-y-5">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card">
        <div className="flex flex-wrap gap-1.5">
          {(["all", "open", "replied", "closed"] as const).map((st) => {
            const count =
              st === "all" ? contacts.length : contacts.filter((c) => c.status === st).length;
            const label =
              st === "all" ? "Tất cả" : STATUS_META[st].label;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                  statusFilter === st
                    ? "bg-brand text-white"
                    : "bg-surface-2 text-muted hover:text-foreground",
                )}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>

        <div suppressHydrationWarning className="relative w-full max-w-xs">
          {hydrated ? (
            <input
              id="admin-contact-search"
              name="contactSearch"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên, SĐT, email hoặc chủ đề…"
              aria-label="Tìm theo tên, SĐT, email hoặc chủ đề"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              suppressHydrationWarning
              className="h-9 w-full rounded-xl border border-border bg-surface-2/50 px-3 text-xs outline-none focus:border-brand focus:bg-surface"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-9 w-full items-center truncate rounded-xl border border-border bg-surface-2/50 px-3 text-xs text-muted/70"
            >
              Tìm theo tên, SĐT, email hoặc chủ đề…
            </div>
          )}
        </div>
      </div>

      {/* Contact tickets */}
      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-10 text-center shadow-card">
          <Inbox className="mx-auto size-10 text-brand" />
          <p className="mt-3 text-base font-bold">Không có thư liên hệ phù hợp</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((c) => {
            const meta = STATUS_META[c.status];
            return (
              <article
                key={c.id}
                className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-muted">{c.id}</span>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      <span className="text-xs text-muted">{formatDate(c.createdAt)}</span>
                    </div>
                    <h2 className="mt-1.5 text-base font-bold">{c.topic}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="font-semibold text-foreground">{c.name}</span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5 text-brand" /> {c.phone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="size-3.5 text-brand" /> {c.email}
                    </span>
                  </div>
                </div>

                <p className="mt-3 rounded-xl bg-surface-2/60 p-3.5 text-sm leading-relaxed">
                  {c.message}
                </p>

                {c.replyNote && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      <strong>Ghi chú đã lưu:</strong> {c.replyNote}
                    </span>
                  </p>
                )}

                <div className="mt-4 flex flex-col gap-2.5 border-t border-border/70 pt-4 sm:flex-row sm:items-center">
                  <div suppressHydrationWarning className="relative shrink-0">
                    {hydrated ? (
                      <select
                        id={`contact-status-${c.id}`}
                        name={`contactStatus-${c.id}`}
                        value={nextStatuses[c.id] ?? "replied"}
                        onChange={(e) =>
                          setNextStatuses((prev) => ({
                            ...prev,
                            [c.id]: e.target.value as ContactMessageRecord["status"],
                          }))
                        }
                        aria-label="Trạng thái xử lý"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        suppressHydrationWarning
                        className="h-9 min-w-[144px] rounded-xl border border-border bg-surface px-3 text-xs font-semibold outline-none focus:border-brand"
                      >
                        <option value="open">Chờ phản hồi</option>
                        <option value="replied">Đã phản hồi</option>
                        <option value="closed">Đóng yêu cầu</option>
                      </select>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-9 min-w-[144px] items-center rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground"
                      >
                        {STATUS_META[nextStatuses[c.id] ?? "replied"].label}
                      </div>
                    )}
                  </div>

                  <div suppressHydrationWarning className="relative min-w-0 flex-1">
                    {hydrated ? (
                      <input
                        id={`contact-note-${c.id}`}
                        name={`contactNote-${c.id}`}
                        type="text"
                        value={notes[c.id] ?? ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Ghi chú nội dung đã phản hồi cho khách hàng…"
                        aria-label="Ghi chú nội dung đã phản hồi cho khách hàng"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        suppressHydrationWarning
                        className="h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className={cn(
                          "flex h-9 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-xs",
                          notes[c.id] ? "text-foreground" : "text-muted/70",
                        )}
                      >
                        {notes[c.id] || "Ghi chú nội dung đã phản hồi cho khách hàng…"}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleSaveReply(c)}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
                  >
                    <Send className="size-3.5" /> Lưu xử lý
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
