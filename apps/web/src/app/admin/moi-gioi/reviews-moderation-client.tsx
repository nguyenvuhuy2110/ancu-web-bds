"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  ExternalLink,
  Eye,
  EyeOff,
  MessageSquareQuote,
  Star,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { adminToggleReviewVisibilityAction } from "@/lib/admin-actions";
import type { AdminAgentReviewItem } from "@/lib/admin-queries";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type ReviewFilter = "all" | "published" | "hidden";

export function ReviewsModerationClient({ reviews }: { reviews: AdminAgentReviewItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const publishedCount = useMemo(
    () => reviews.filter((r) => r.status === "published").length,
    [reviews],
  );
  const hiddenCount = reviews.length - publishedCount;

  const filtered = useMemo(
    () => reviews.filter((r) => (filter === "all" ? true : r.status === filter)),
    [reviews, filter],
  );

  function handleToggle(item: AdminAgentReviewItem) {
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminToggleReviewVisibilityAction(item.id);
        if (!res.ok || !res.data) {
          setNotice({
            tone: "error",
            message: res.error ?? "Không thể cập nhật trạng thái đánh giá.",
          });
          return;
        }
        setNotice({
          tone: "success",
          message:
            res.data.status === "hidden"
              ? `Đã ẩn đánh giá ${item.id} của ${item.authorName} khỏi hồ sơ công khai.`
              : `Đã hiển thị lại đánh giá ${item.id} trên hồ sơ môi giới ${item.agentName}.`,
        });
        router.refresh();
      } catch {
        setNotice({
          tone: "error",
          message: "Không có quyền kiểm duyệt đánh giá môi giới.",
        });
      }
    });
  }

  return (
    <section aria-labelledby="admin-reviews-heading" className="space-y-5 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">
            Phản hồi khách hàng · Kiểm duyệt nội dung
          </p>
          <h2 id="admin-reviews-heading" className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
            Kiểm duyệt đánh giá môi giới
          </h2>
          <p className="mt-1 text-sm text-muted">
            Rà soát nhận xét của khách hàng, ẩn các đánh giá vi phạm quy chuẩn cộng đồng hoặc khôi phục hiển thị.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full border border-border bg-surface px-3 py-1.5 text-foreground">
            Tổng: {reviews.length}
          </span>
          <span className="rounded-full border border-emerald-600/30 bg-emerald-600/10 px-3 py-1.5 text-emerald-800 dark:text-emerald-300">
            Hiển thị: {publishedCount}
          </span>
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-amber-800 dark:text-amber-300">
            Đã ẩn: {hiddenCount}
          </span>
        </div>
      </div>

      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-card)] border border-border bg-surface p-3.5 shadow-card">
        {(
          [
            { key: "all", label: "Tất cả đánh giá", count: reviews.length },
            { key: "published", label: "Đang hiển thị", count: publishedCount },
            { key: "hidden", label: "Đã ẩn", count: hiddenCount },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
              filter === tab.key
                ? "bg-brand text-white"
                : "bg-surface-2 text-muted hover:text-foreground",
            )}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-10 text-center shadow-card">
          <MessageSquareQuote className="mx-auto size-10 text-muted" aria-hidden />
          <p className="mt-3 text-base font-bold text-foreground">
            Không có đánh giá môi giới nào trong mục này
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const isHidden = item.status === "hidden";
            return (
              <article
                key={item.id}
                className={cn(
                  "flex flex-col justify-between rounded-[var(--radius-card)] border bg-surface p-5 shadow-card transition",
                  isHidden ? "border-amber-500/40 bg-surface-2/40" : "border-border",
                )}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-muted">{item.id}</span>
                        <StatusBadge tone={isHidden ? "warn" : "success"}>
                          {isHidden ? "Đã ẩn" : "Đang hiển thị"}
                        </StatusBadge>
                        {item.verifiedVisit && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <BadgeCheck className="size-3" aria-hidden /> Đã xác thực xem nhà
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-foreground">{item.authorName}</h3>
                      <p className="text-xs text-muted">
                        Đánh giá môi giới{" "}
                        <Link
                          href={`/moi-gioi/${encodeURIComponent(item.agentId)}`}
                          className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline"
                        >
                          {item.agentName}
                          <ExternalLink className="size-3" aria-hidden />
                        </Link>{" "}
                        · {formatDate(item.createdAt)}
                      </p>
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-foreground tabular-nums">
                      <Star aria-hidden className="size-3.5 fill-amber-400 text-amber-500" />
                      <span className="sr-only">Điểm {item.rating} trên 5 sao</span>
                      <span aria-hidden>{item.rating} / 5</span>
                    </div>
                  </div>

                  <p className="rounded-xl bg-surface-2/60 px-3.5 py-3 text-sm leading-relaxed text-foreground/90">
                    “{item.comment}”
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                  <span className="text-xs text-muted">
                    Mã tác giả: <code className="font-mono text-foreground">{item.authorId}</code>
                  </span>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggle(item)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition disabled:opacity-45",
                      isHidden
                        ? "bg-brand text-white hover:bg-brand-strong"
                        : "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/15",
                    )}
                  >
                    {isHidden ? (
                      <>
                        <Eye className="size-4" aria-hidden /> Hiển thị lại
                      </>
                    ) : (
                      <>
                        <EyeOff className="size-4" aria-hidden /> Ẩn đánh giá
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
