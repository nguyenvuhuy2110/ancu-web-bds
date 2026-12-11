"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { updateMyListingAction, type MyListingActionKind } from "@/lib/account-actions";
import type { UserListingItem, UserListingStatus } from "@/lib/account-queries";
import { formatDate, formatListingPrice, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type StatusTab = "all" | UserListingStatus;

const STATUS_TABS: { key: StatusTab; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "draft", label: "Nháp / Đang ẩn" },
  { key: "pending", label: "Chờ duyệt" },
  { key: "active", label: "Đang hiển thị" },
  { key: "rejected", label: "Bị từ chối" },
  { key: "expired", label: "Hết hạn" },
  { key: "sold", label: "Đã bán" },
];

const STATUS_META: Record<UserListingStatus, { label: string; className: string }> = {
  draft: { label: "Nháp / Đang ẩn", className: "bg-surface-2 text-muted" },
  pending: {
    label: "Chờ kiểm duyệt",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  active: { label: "Đang hiển thị", className: "bg-brand-soft text-brand-strong" },
  rejected: { label: "Bị từ chối", className: "bg-danger/15 text-danger" },
  expired: { label: "Hết hạn", className: "bg-surface-2 text-muted" },
  sold: { label: "Đã bán / Giao dịch", className: "bg-foreground/10 text-foreground" },
};

export function MyListingsClient({ listings }: { listings: UserListingItem[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<StatusTab>("all");
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<StatusTab, number> = {
      all: listings.length,
      draft: 0,
      pending: 0,
      active: 0,
      rejected: 0,
      expired: 0,
      sold: 0,
    };
    for (const item of listings) {
      map[item.effectiveStatus] += 1;
    }
    return map;
  }, [listings]);

  const filtered = useMemo(
    () => (tab === "all" ? listings : listings.filter((l) => l.effectiveStatus === tab)),
    [listings, tab],
  );

  const analytics = useMemo(() => {
    let totalViews = 0;
    let totalRealViews = 0;
    let totalLeads = 0;
    for (const item of listings) {
      totalViews += item.views;
      totalRealViews += item.realViews;
      totalLeads += item.leadCount;
    }
    const avgConversionPct = totalViews > 0 ? (totalLeads / totalViews) * 100 : 0;
    return { totalViews, totalRealViews, totalLeads, avgConversionPct };
  }, [listings]);

  function formatPercent(value: number): string {
    if (value <= 0) return "0%";
    const digits = value < 1 ? 2 : 1;
    return `${value.toFixed(digits).replace(".", ",")}%`;
  }

  function runAction(id: string, action: MyListingActionKind, successMsg: string) {
    setBusyId(id);
    setFeedback(null);
    startTransition(async () => {
      const res = await updateMyListingAction(id, { action });
      setBusyId(null);
      setConfirmDeleteId(null);
      if (res.ok) {
        setFeedback(successMsg);
        router.refresh();
      } else {
        setFeedback(res.error ?? "Không thể thực hiện thao tác.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tin của tôi</h1>
          <p className="mt-1 text-sm text-muted">
            Theo dõi trạng thái duyệt tin, lượt xem, khách quan tâm và thao tác nhanh trên từng tin đăng.
          </p>
        </div>
        <Link
          href="/dang-tin"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
        >
          <Plus className="size-4" /> Đăng tin mới
        </Link>
      </div>

      {/* Hiệu suất tin đăng */}
      <section
        aria-labelledby="listing-performance-heading"
        className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card sm:p-5"
      >
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 id="listing-performance-heading" className="inline-flex items-center gap-2 text-sm font-bold">
            <BarChart3 className="size-4 text-brand" aria-hidden />
            Hiệu suất tin đăng
          </h2>
          <span className="text-xs text-muted">
            Cập nhật trực tiếp theo lượt xem thực &amp; lịch hẹn khách hàng
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-surface-2/60 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Eye className="size-3.5 text-brand" aria-hidden /> Tổng lượt xem thực
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">
              {formatNumber(analytics.totalViews)}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {analytics.totalRealViews > 0
                ? `+${formatNumber(analytics.totalRealViews)} lượt ghi nhận mới trong phiên`
                : `Tổng hợp trên ${listings.length} tin đăng`}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface-2/60 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Users className="size-3.5 text-brand" aria-hidden /> Tổng khách quan tâm (Lead)
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">
              {formatNumber(analytics.totalLeads)}
            </p>
            <p className="mt-0.5 text-xs text-muted">{counts.active} tin đang hiển thị công khai</p>
          </div>
          <div className="rounded-2xl border border-brand/30 bg-brand-soft/45 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-brand-strong">
              <TrendingUp className="size-3.5" aria-hidden /> Tỷ lệ chuyển đổi TB
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-brand-strong">
              {formatPercent(analytics.avgConversionPct)}
            </p>
            <p className="mt-0.5 text-xs text-muted">Lead / Lượt xem toàn bộ giỏ tin</p>
          </div>
        </div>
      </section>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
              tab === t.key
                ? "bg-foreground text-background"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <span>{t.label}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px]",
                tab === t.key ? "bg-background/20 text-background" : "bg-surface-2 text-muted",
              )}
            >
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      {feedback && (
        <p className="flex items-center gap-2 rounded-2xl border border-brand/25 bg-brand-soft/50 px-4 py-3 text-sm font-medium text-brand-strong">
          <CheckCircle2 className="size-4 shrink-0" /> {feedback}
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-16 text-center">
          <p className="text-base font-semibold">Chưa có tin đăng nào trong mục này</p>
          <p className="mt-1 text-sm text-muted">
            Đăng tin mới trong 2 phút với AI viết mô tả, gợi ý tiêu đề và kiểm duyệt tự động.
          </p>
          <Link
            href="/dang-tin"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Đăng tin ngay
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const statusMeta = STATUS_META[item.effectiveStatus];
            const isBusy = pending && busyId === item.id;
            const isHiddenOrDraft = item.hidden || item.effectiveStatus === "draft";

            return (
              <article
                key={item.id}
                className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  <Link
                    href={`/bat-dong-san/${item.slug}`}
                    className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-surface-2 sm:w-44"
                  >
                    <Image
                      src={item.images[0] || "/images/listings/apt-living.jpg"}
                      alt={item.title}
                      fill
                      priority={idx === 0}
                      sizes="(max-width: 640px) 100vw, 176px"
                      className="object-cover"
                    />
                    {item.tier === "vip" && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold uppercase text-black">
                        <Crown className="size-3" /> VIP
                      </span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={cn("rounded-full px-2.5 py-0.5 font-semibold", statusMeta.className)}>
                        {statusMeta.label}
                      </span>
                      <span className="font-mono text-muted">#{item.id}</span>
                      <span className="text-muted">· Đăng ngày {formatDate(item.postedAt)}</span>
                      {item.expiresAt && (
                        <span className="inline-flex items-center gap-1 text-muted">
                          <CalendarClock className="size-3.5" /> Hết hạn {formatDate(item.expiresAt)}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/bat-dong-san/${item.slug}`}
                      className="block text-base font-bold leading-snug hover:text-brand-strong hover:underline"
                    >
                      {item.title}
                    </Link>

                    <p className="text-sm text-muted">
                      <strong className="text-brand-strong">{formatListingPrice(item)}</strong> · {item.area} m² ·{" "}
                      {item.district}, {item.city}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3.5" /> {formatNumber(item.views)} lượt xem
                        {item.realViews > 0 && (
                          <span className="font-semibold text-brand-strong">
                            (+{formatNumber(item.realViews)})
                          </span>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" /> {item.leadCount} khách quan tâm
                      </span>
                      {(() => {
                        const convRate = item.views > 0 ? (item.leadCount / item.views) * 100 : 0;
                        return (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              convRate > 0 ? "bg-brand-soft text-brand-strong" : "bg-surface-2 text-muted",
                            )}
                          >
                            <TrendingUp className="size-3" aria-hidden />
                            Chuyển đổi {formatPercent(convRate)}
                          </span>
                        );
                      })()}
                    </div>

                    {(() => {
                      const convRate = item.views > 0 ? (item.leadCount / item.views) * 100 : 0;
                      const barPct =
                        convRate > 0 ? Math.min(100, Math.max(8, Math.round(convRate * 10))) : 0;
                      return (
                        <div className="max-w-xs space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-muted">
                            <span>Mức độ quan tâm (Lead / Lượt xem)</span>
                            <span className="font-semibold text-foreground">{formatPercent(convRate)}</span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`Tỷ lệ chuyển đổi của tin ${item.title}`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={barPct}
                            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
                          >
                            <div
                              className="h-full rounded-full bg-brand transition-all"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {item.effectiveStatus === "rejected" && (
                      <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                        <p className="flex items-start gap-1.5 font-semibold">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                          <span>
                            Lý do từ chối:{" "}
                            {item.rejectionReason ||
                              "Nội dung chưa đạt chuẩn kiểm duyệt. Vui lòng cập nhật lại thông tin và gửi duyệt lại."}
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Thanh thao tác */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link
                    href={`/dang-tin/${item.id}/sua`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong"
                  >
                    <Pencil className="size-3.5" /> Sửa tin
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(item.id, "renew", `Đã gia hạn tin #${item.id} thêm 30 ngày.`)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
                  >
                    {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                    Gia hạn +30 ngày
                  </button>

                  <Link
                    href={`/bang-gia?listing=${item.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent/25 px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-accent/40"
                  >
                    <Crown className="size-3.5 text-amber-600 dark:text-amber-300" /> Đẩy tin VIP
                  </Link>

                  {!item.sold && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          item.id,
                          isHiddenOrDraft ? "unhide" : "hide",
                          isHiddenOrDraft
                            ? `Đã yêu cầu hiển thị lại tin #${item.id}.`
                            : `Đã ẩn tin #${item.id} khỏi kết quả tìm kiếm.`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-60"
                    >
                      {isHiddenOrDraft ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                      {isHiddenOrDraft ? "Hiện lại" : "Ẩn tin"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      runAction(
                        item.id,
                        item.sold ? "reopen" : "mark_sold",
                        item.sold
                          ? `Đã mở bán lại tin #${item.id}.`
                          : `Đã đánh dấu tin #${item.id} là Đã bán / Đã giao dịch.`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
                  >
                    <CheckCircle2 className="size-3.5" />
                    {item.sold ? "Mở bán lại" : "Đánh dấu đã bán"}
                  </button>

                  <div className="ml-auto">
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runAction(item.id, "delete", `Đã xoá tin #${item.id}.`)}
                          className="rounded-full bg-danger px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                        >
                          Xác nhận xoá
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted hover:text-foreground"
                        >
                          Huỷ
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-60"
                      >
                        <Trash2 className="size-3.5" /> Xoá
                      </button>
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
