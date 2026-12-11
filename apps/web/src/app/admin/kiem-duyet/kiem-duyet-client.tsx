"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { moderateListingAction } from "@/lib/actions";
import { adminBulkListingAction } from "@/lib/admin-actions";
import type { ModerationQueueItem } from "@/lib/admin-queries";
import { formatDate, formatListingPrice, formatPrice, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRESET_REJECTION_REASONS = [
  "Nội dung chứa từ khoá phóng đại / cam kết lợi nhuận vi phạm Luật KD BĐS 2023",
  "Giá rao chênh lệch bất thường so với mặt bằng AVM khu vực",
  "Chèn số điện thoại hoặc đường dẫn quảng cáo trái phép trong tiêu đề / mô tả",
  "Thiếu thông tin pháp lý sổ hồng / địa chỉ cụ thể không xác minh được",
  "Hình ảnh mờ, không đúng thực tế hoặc dính watermark sàn khác",
];

type TabKey = "pending" | "rejected" | "recent";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function KiemDuyetClient({
  pending,
  rejected,
  recentActive,
  autoApproveMinScore,
}: {
  pending: ModerationQueueItem[];
  rejected: ModerationQueueItem[];
  recentActive: ModerationQueueItem[];
  autoApproveMinScore: number;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [tab, setTab] = useState<TabKey>("pending");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [openRejectId, setOpenRejectId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const items = tab === "pending" ? pending : tab === "rejected" ? rejected : recentActive;

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleApprove(id: string) {
    setNotice(null);
    startTransition(async () => {
      try {
        await moderateListingAction(id, "active");
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        setNotice({ tone: "success", message: `Đã duyệt hiển thị công khai tin #${id} và gửi thông báo tới người đăng.` });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không thể duyệt tin. Vui lòng kiểm tra quyền truy cập." });
      }
    });
  }

  function handleReject(id: string) {
    const reason = (rejectDrafts[id] ?? "").trim() || PRESET_REJECTION_REASONS[0];
    setNotice(null);
    startTransition(async () => {
      try {
        await moderateListingAction(id, "rejected", reason);
        setOpenRejectId(null);
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        setNotice({ tone: "success", message: `Đã từ chối tin #${id} kèm lý do gửi tới người đăng.` });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không thể từ chối tin. Vui lòng thử lại." });
      }
    });
  }

  function handleBulkApprove() {
    if (selectedIds.length === 0) return;
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminBulkListingAction(selectedIds, "approve");
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Duyệt hàng loạt thất bại." });
          return;
        }
        setSelectedIds([]);
        setNotice({
          tone: "success",
          message: `Đã duyệt hàng loạt ${res.data?.count ?? selectedIds.length} tin đăng.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không đủ quyền thực hiện duyệt hàng loạt." });
      }
    });
  }

  return (
    <div className="space-y-5">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Tabs & bulk bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-3.5 shadow-card">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {[
            { key: "pending" as const, label: `Chờ duyệt (${pending.length})` },
            { key: "rejected" as const, label: `Đã từ chối (${rejected.length})` },
            { key: "recent" as const, label: `Đang hiển thị (${recentActive.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key);
                setSelectedIds([]);
                setOpenRejectId(null);
              }}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                tab === t.key
                  ? "bg-brand text-white"
                  : "bg-surface-2 text-muted hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "pending" && pending.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === pending.length ? [] : pending.map((i) => i.listing.id),
                )
              }
              className="rounded-xl border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-2"
            >
              {selectedIds.length === pending.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
            <button
              type="button"
              disabled={isPending || selectedIds.length === 0}
              onClick={handleBulkApprove}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-45"
            >
              <CheckCircle2 className="size-3.5" />
              Duyệt hàng loạt ({selectedIds.length})
            </button>
          </div>
        )}
      </div>

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-10 text-center shadow-card">
          <ShieldCheck className="mx-auto size-10 text-brand" />
          <h2 className="mt-3 text-base font-bold">
            {tab === "pending"
              ? "Hàng đợi kiểm duyệt trống"
              : tab === "rejected"
                ? "Chưa có tin đăng nào bị từ chối"
                : "Chưa có tin hiển thị gần đây"}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Khi người dùng gửi tin mới từ{" "}
            <Link href="/dang-tin" className="font-semibold text-brand hover:underline">
              /dang-tin
            </Link>
            , tin sẽ xuất hiện tại đây kèm chấm điểm AI Compliance &amp; đối chiếu AVM.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map(({ listing, compliance, bannedHits }) => {
            const isRejectOpen = openRejectId === listing.id;
            const scoreTone =
              compliance.score >= autoApproveMinScore
                ? "success"
                : compliance.score >= 70
                  ? "warn"
                  : "danger";
            const isSelected = selectedIds.includes(listing.id);

            return (
              <article
                key={listing.id}
                className={cn(
                  "rounded-[var(--radius-card)] border bg-surface p-5 shadow-card transition",
                  isSelected ? "border-brand ring-1 ring-brand/30" : "border-border",
                )}
              >
                <div className="flex flex-col gap-4 lg:flex-row">
                  {/* Thumbnail + checkbox */}
                  <div className="flex shrink-0 items-start gap-3">
                    {tab === "pending" && (
                      <span suppressHydrationWarning className="mt-1 inline-flex items-center">
                        {hydrated ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(listing.id)}
                            aria-label={`Chọn tin #${listing.id}`}
                            autoComplete="off"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            suppressHydrationWarning
                            className="size-4 cursor-pointer accent-[var(--brand)]"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="inline-block size-4 rounded border border-border bg-surface"
                          />
                        )}
                      </span>
                    )}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={listing.images[0]}
                      alt={listing.title}
                      className="h-28 w-40 rounded-2xl border border-border object-cover"
                    />
                  </div>

                  {/* Listing info & AI signals */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-muted">#{listing.id}</span>
                          <StatusBadge tone="neutral">{PROPERTY_TYPE_LABEL[listing.propertyType]}</StatusBadge>
                          <StatusBadge tone={scoreTone}>
                            <Sparkles className="size-3" />
                            AI Compliance: {compliance.score}/100
                          </StatusBadge>
                          {compliance.score >= autoApproveMinScore && bannedHits.length === 0 && (
                            <StatusBadge tone="brand">Đạt chuẩn tự duyệt</StatusBadge>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold">{listing.title}</h3>
                        <p className="mt-0.5 text-xs text-muted">
                          {listing.address}, {listing.ward}, {listing.district}, {listing.city} · Đăng bởi{" "}
                          <strong className="text-foreground">{listing.agent.name}</strong> ({listing.agent.phone}) ·{" "}
                          {formatDate(listing.postedAt)}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-lg font-bold text-brand-strong tabular-nums">
                          {formatListingPrice(listing)}
                        </p>
                        <p className="text-xs text-muted tabular-nums">
                          {listing.area} m² · {listing.images.length} ảnh
                        </p>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                      {listing.description || "Không có mô tả chi tiết."}
                    </p>

                    {/* Price vs AVM verdict */}
                    <div className="grid gap-2.5 md:grid-cols-2">
                      {compliance.priceVerdict && (
                        <div
                          className={cn(
                            "flex items-start gap-2 rounded-xl border p-3 text-xs",
                            compliance.priceVerdict.level === "ok"
                              ? "border-emerald-500/25 bg-emerald-500/8 text-emerald-800 dark:text-emerald-200"
                              : compliance.priceVerdict.level === "high"
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                                : "border-sky-500/25 bg-sky-500/8 text-sky-800 dark:text-sky-200",
                          )}
                        >
                          {compliance.priceVerdict.level === "high" ? (
                            <TrendingUp className="mt-0.5 size-4 shrink-0" />
                          ) : (
                            <TrendingDown className="mt-0.5 size-4 shrink-0" />
                          )}
                          <div>
                            <p className="font-bold">
                              AVM khu vực: ~{formatPrice(compliance.priceVerdict.suggestedPriceVnd)}
                            </p>
                            <p className="mt-0.5 opacity-90">{compliance.priceVerdict.message}</p>
                          </div>
                        </div>
                      )}

                      {/* Compliance warnings & banned keyword hits */}
                      <div className="rounded-xl border border-border bg-surface-2/50 p-3 text-xs">
                        <p className="font-bold text-foreground">Kiểm tra chính sách nội dung</p>
                        {compliance.warnings.length === 0 && bannedHits.length === 0 ? (
                          <p className="mt-1 text-emerald-700 dark:text-emerald-300">
                            Không phát hiện vi phạm từ khoá cấm hay nhồi số điện thoại.
                          </p>
                        ) : (
                          <ul className="mt-1 space-y-1 text-danger">
                            {bannedHits.map((kw) => (
                              <li key={kw} className="flex items-start gap-1.5">
                                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                <span>Chứa từ khoá cấm: &ldquo;{kw}&rdquo;</span>
                              </li>
                            ))}
                            {compliance.warnings.map((w) => (
                              <li key={w} className="flex items-start gap-1.5">
                                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                <span>{w}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {listing.rejectionReason && (
                      <div className="rounded-xl border border-danger/30 bg-danger/8 px-3.5 py-2 text-xs text-danger">
                        <strong>Lý do từ chối gần nhất:</strong> {listing.rejectionReason}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Link
                        href={`/bat-dong-san/${listing.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
                      >
                        <ExternalLink className="size-3.5" /> Xem trước trang chi tiết
                      </Link>

                      {listing.source === "custom" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleApprove(listing.id)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
                          >
                            <CheckCircle2 className="size-4" /> Duyệt hiển thị
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              setOpenRejectId(isRejectOpen ? null : listing.id)
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 px-4 text-xs font-semibold text-danger transition hover:bg-danger/15 disabled:opacity-50"
                          >
                            <XCircle className="size-4" /> Từ chối kèm lý do
                          </button>
                        </div>
                      ) : (
                        <StatusBadge tone="neutral">Tin dữ liệu mẫu đã xác thực</StatusBadge>
                      )}
                    </div>

                    {/* Preset rejection drawer */}
                    {isRejectOpen && (
                      <div className="mt-3 space-y-3 rounded-2xl border border-danger/30 bg-danger/5 p-4">
                        <p className="text-xs font-bold text-danger">Chọn nhanh lý do mẫu hoặc nhập chi tiết:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {PRESET_REJECTION_REASONS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setRejectDrafts((prev) => ({ ...prev, [listing.id]: preset }))
                              }
                              className={cn(
                                "rounded-full border px-2.5 py-1 text-[11px] font-medium transition text-left",
                                rejectDrafts[listing.id] === preset
                                  ? "border-danger bg-danger text-white"
                                  : "border-border bg-surface text-foreground hover:border-danger/50",
                              )}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={rejectDrafts[listing.id] ?? ""}
                          onChange={(e) =>
                            setRejectDrafts((prev) => ({ ...prev, [listing.id]: e.target.value }))
                          }
                          placeholder="Nhập lý do từ chối sẽ gửi trong thông báo cho người đăng…"
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          suppressHydrationWarning
                          className="w-full rounded-xl border border-border bg-surface p-3 text-xs outline-none focus:border-danger"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenRejectId(null)}
                            className="h-8 rounded-lg border border-border bg-surface px-3 text-xs font-semibold"
                          >
                            Huỷ
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleReject(listing.id)}
                            className="h-8 rounded-lg bg-danger px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            Xác nhận từ chối
                          </button>
                        </div>
                      </div>
                    )}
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
