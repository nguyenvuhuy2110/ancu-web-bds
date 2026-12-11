"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  CreditCard,
  FileBadge2,
  Phone,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { adminReviewKycAction } from "@/lib/admin-actions";
import { formatDate } from "@/lib/format";
import type { KycSubmissionRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  KycSubmissionRecord["status"],
  { label: string; tone: "warn" | "success" | "danger" }
> = {
  pending: { label: "Chờ xét duyệt", tone: "warn" },
  approved: { label: "Đã phê duyệt", tone: "success" },
  rejected: { label: "Đã từ chối", tone: "danger" },
};

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function MoiGioiClient({ submissions }: { submissions: KycSubmissionRecord[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [filter, setFilter] = useState<"all" | KycSubmissionRecord["status"]>("all");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(
    () => submissions.filter((s) => (filter === "all" ? true : s.status === filter)),
    [submissions, filter],
  );

  function handleReview(item: KycSubmissionRecord, decision: "approved" | "rejected") {
    setNotice(null);
    const reviewNote = notes[item.id]?.trim() || undefined;
    startTransition(async () => {
      try {
        const res = await adminReviewKycAction(item.id, decision, reviewNote);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể xử lý hồ sơ." });
          return;
        }
        setNotice({
          tone: "success",
          message:
            decision === "approved"
              ? `Đã phê duyệt hồ sơ ${item.userName} và kích hoạt huy hiệu Môi giới xác thực.`
              : `Đã từ chối hồ sơ ${item.userName} và gửi thông báo yêu cầu bổ sung.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không có quyền xét duyệt hồ sơ KYC." });
      }
    });
  }

  return (
    <div className="space-y-5">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-card)] border border-border bg-surface p-3.5 shadow-card">
        {(["all", "pending", "approved", "rejected"] as const).map((st) => {
          const count =
            st === "all" ? submissions.length : submissions.filter((s) => s.status === st).length;
          const label = st === "all" ? "Tất cả hồ sơ" : STATUS_META[st].label;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                filter === st ? "bg-brand text-white" : "bg-surface-2 text-muted hover:text-foreground",
              )}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-10 text-center shadow-card">
          <BadgeCheck className="mx-auto size-10 text-brand" />
          <p className="mt-3 text-base font-bold">Không có hồ sơ xác thực nào trong mục này</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map((item) => {
            const meta = STATUS_META[item.status];
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-muted">{item.id}</span>
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      </div>
                      <h2 className="mt-1.5 text-lg font-bold">{item.userName}</h2>
                      <p className="text-xs text-muted">
                        Nộp ngày {formatDate(item.submittedAt)}
                        {item.reviewedAt ? ` · Xét duyệt ${formatDate(item.reviewedAt)}` : ""}
                      </p>
                    </div>
                    <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
                      <ShieldCheck className="size-6" />
                    </span>
                  </div>

                  {/* Masked CCCD & CCHN details */}
                  <div className="grid gap-2.5 rounded-2xl border border-border bg-surface-2/50 p-4 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="size-4 shrink-0 text-brand" />
                      <div>
                        <p className="text-[11px] text-muted">CCCD (đã che bảo mật)</p>
                        <p className="font-mono font-bold text-foreground">{item.cccdMasked}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileBadge2 className="size-4 shrink-0 text-brand" />
                      <div>
                        <p className="text-[11px] text-muted">Số chứng chỉ (CCHN)</p>
                        <p className="font-mono font-bold text-foreground">
                          {item.licenseNo ?? "Chưa cung cấp"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building2 className="size-4 shrink-0 text-muted" />
                      <div>
                        <p className="text-[11px] text-muted">Sàn / Doanh nghiệp</p>
                        <p className="font-semibold text-foreground">{item.company ?? "Độc lập"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="size-4 shrink-0 text-muted" />
                      <div>
                        <p className="text-[11px] text-muted">Điện thoại liên hệ</p>
                        <p className="font-semibold text-foreground">{item.phone}</p>
                      </div>
                    </div>
                  </div>

                  {item.note && (
                    <p className="rounded-xl bg-surface-2/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                      <strong className="text-foreground">Ghi chú hồ sơ:</strong> {item.note}
                    </p>
                  )}
                </div>

                {/* Review controls */}
                <div className="mt-5 space-y-3 border-t border-border pt-4">
                  <div suppressHydrationWarning className="relative">
                    {hydrated ? (
                      <input
                        id={`kyc-note-${item.id}`}
                        name={`kycNote-${item.id}`}
                        type="text"
                        value={notes[item.id] ?? ""}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Ghi chú thẩm định (bắt buộc khi từ chối hoặc lưu lịch sử)…"
                        aria-label={`Ghi chú thẩm định cho ${item.userName}`}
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
                        Ghi chú thẩm định (bắt buộc khi từ chối hoặc lưu lịch sử)…
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isPending || item.status === "approved"}
                      onClick={() => handleReview(item, "approved")}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-45"
                    >
                      <CheckCircle2 className="size-4" /> Phê duyệt &amp; Cấp huy hiệu
                    </button>
                    <button
                      type="button"
                      disabled={isPending || item.status === "rejected"}
                      onClick={() => handleReview(item, "rejected")}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 px-4 text-xs font-semibold text-danger hover:bg-danger/15 disabled:opacity-45"
                    >
                      <XCircle className="size-4" /> Từ chối hồ sơ
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
