"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  LogIn,
  MessageSquareQuote,
  Send,
  Star,
} from "lucide-react";
import { submitAgentReviewAction } from "@/lib/actions";
import { formatDate } from "@/lib/format";
import type { AgentReviewRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

interface AgentReviewsProps {
  agentId: string;
  agentName: string;
  initialReviews: AgentReviewRecord[];
  currentUser: { id: string; name: string } | null;
}

const RATING_LABELS: Record<number, string> = {
  1: "Rất chưa hài lòng",
  2: "Cần cải thiện",
  3: "Ổn, đáp ứng cơ bản",
  4: "Tốt, đáng tin cậy",
  5: "Xuất sắc, rất chuyên nghiệp",
};

function authorInitials(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "KH"
  );
}

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function AgentReviews({
  agentId,
  agentName,
  initialReviews,
  currentUser,
}: AgentReviewsProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [addedReviews, setAddedReviews] = useState<AgentReviewRecord[]>([]);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const reviews = useMemo(() => {
    const map = new Map<string, AgentReviewRecord>();
    for (const r of addedReviews) {
      map.set(r.id, r);
    }
    for (const r of initialReviews) {
      if (!map.has(r.id)) {
        map.set(r.id, r);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [addedReviews, initialReviews]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const average = total > 0 ? sum / total : 0;
    const verifiedCount = reviews.filter((r) => r.verifiedVisit).length;
    const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviews) {
      counts[r.rating] = (counts[r.rating] ?? 0) + 1;
    }
    return { total, average, verifiedCount, counts };
  }, [reviews]);

  const activeStar = hoverRating || rating;
  const trimmedLength = comment.trim().length;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (trimmedLength < 10) {
      setError("Vui lòng nhập nhận xét ít nhất 10 ký tự.");
      return;
    }
    if (trimmedLength > 500) {
      setError("Nhận xét tối đa 500 ký tự.");
      return;
    }

    startTransition(async () => {
      try {
        const res = await submitAgentReviewAction({
          agentId,
          rating,
          comment: comment.trim(),
        });
        if (!res.ok || !res.review) {
          setError(res.error ?? "Không thể gửi đánh giá lúc này. Vui lòng thử lại.");
          return;
        }
        setAddedReviews((prev) => [res.review!, ...prev]);
        setComment("");
        setRating(5);
        setSuccess(
          res.review.verifiedVisit
            ? "Đã đăng đánh giá kèm huy hiệu Đã xác thực xem nhà / trao đổi!"
            : "Cảm ơn bạn đã chia sẻ đánh giá về môi giới!",
        );
        router.refresh();
      } catch {
        setError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để gửi đánh giá.");
      }
    });
  }

  return (
    <section
      id="danh-gia"
      aria-labelledby="agent-reviews-heading"
      className="mt-12 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">
            Đánh giá xác thực từ khách hàng
          </p>
          <h2 id="agent-reviews-heading" className="mt-1 text-2xl font-bold tracking-tight">
            Đánh giá &amp; Chấm sao ({stats.total})
          </h2>
        </div>
        {stats.verifiedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <BadgeCheck className="size-3.5" aria-hidden />
            {stats.verifiedCount} đánh giá đã xác thực tương tác
          </span>
        )}
      </div>

      {/* Tổng quan điểm số + Biểu mẫu viết đánh giá */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {/* Card điểm trung bình & phân bố sao */}
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex flex-wrap items-center gap-5">
            <div className="rounded-2xl border border-border bg-surface-2/60 px-5 py-4 text-center">
              <p className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                <span aria-hidden className="mr-1 text-amber-500">
                  ★
                </span>
                {stats.total > 0 ? stats.average.toFixed(1) : "0.0"}{" "}
                <span className="text-base font-semibold text-muted">/ 5</span>
              </p>
              <div
                role="img"
                className="mt-1.5 flex items-center justify-center gap-0.5"
                aria-label={
                  stats.total > 0
                    ? `Điểm trung bình ${stats.average.toFixed(1)} trên 5 sao từ ${stats.total} đánh giá`
                    : "Chưa có đánh giá"
                }
              >
                {([1, 2, 3, 4, 5] as const).map((star) => (
                  <Star
                    key={star}
                    aria-hidden
                    className={cn(
                      "size-4",
                      star <= Math.round(stats.average)
                        ? "fill-amber-400 text-amber-500"
                        : "text-border",
                    )}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs font-medium text-muted">
                {stats.total} đánh giá công khai
              </p>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = stats.counts[star];
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-8 shrink-0 font-semibold text-foreground tabular-nums">
                      {star} ★
                    </span>
                    <div
                      className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
                      aria-hidden
                    >
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 shrink-0 text-right font-medium text-muted tabular-nums">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-5 rounded-xl bg-surface-2/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
            {"Khách hàng từng đặt lịch xem nhà hoặc nhắn tin trực tiếp với "}
            <strong className="text-foreground">{agentName}</strong>
            {" trên AnCư sẽ tự động được gắn nhãn "}
            <strong className="text-foreground">Đã xác thực xem nhà</strong>.
          </p>
        </div>

        {/* Form viết đánh giá hoặc CTA đăng nhập */}
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <h3 className="text-base font-bold text-foreground">
            Viết đánh giá cho {agentName}
          </h3>

          {!currentUser ? (
            <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-border bg-surface-2/40 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Bạn từng làm việc với {agentName}?
                </p>
                <p className="text-xs text-muted">
                  Đăng nhập tài khoản AnCư để chấm sao và chia sẻ nhận xét minh bạch cho cộng đồng.
                </p>
              </div>
              <Link
                href={`/dang-nhap?next=${encodeURIComponent(`/moi-gioi/${agentId}#danh-gia`)}`}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong"
              >
                <LogIn className="size-4" aria-hidden /> Đăng nhập để viết đánh giá
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Chọn mức độ hài lòng của bạn ({currentUser.name})
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <div
                    role="radiogroup"
                    aria-label="Chọn số sao đánh giá"
                    className="inline-flex items-center gap-1"
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {([1, 2, 3, 4, 5] as const).map((star) => {
                      const active = star <= activeStar;
                      return (
                        <button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={star === rating}
                          aria-label={`${star} sao – ${RATING_LABELS[star]}`}
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          className="rounded-lg p-1 transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <Star
                            aria-hidden
                            className={cn(
                              "size-7 transition-colors",
                              active
                                ? "fill-amber-400 text-amber-500"
                                : "text-muted/40 hover:text-amber-500",
                            )}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-foreground">
                    {activeStar} sao · {RATING_LABELS[activeStar]}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="agent-review-comment"
                    className="text-xs font-semibold text-foreground"
                  >
                    Nhận xét chi tiết
                  </label>
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      trimmedLength > 500 ? "font-semibold text-danger" : "text-muted",
                    )}
                  >
                    {trimmedLength}/500 ký tự
                  </span>
                </div>
                <div suppressHydrationWarning className="relative mt-1.5">
                  {hydrated ? (
                    <textarea
                      suppressHydrationWarning
                      id="agent-review-comment"
                      name="comment"
                      rows={3}
                      minLength={10}
                      maxLength={500}
                      required
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Chia sẻ thái độ tư vấn, độ chính xác thông tin pháp lý, đúng giờ khi dẫn xem nhà…"
                      className="min-h-[82px] w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm leading-5 text-foreground outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/20"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="min-h-[82px] w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm leading-5 text-muted"
                    >
                      Chia sẻ thái độ tư vấn, độ chính xác thông tin pháp lý, đúng giờ khi dẫn xem nhà…
                    </div>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">
                  Tối thiểu 10 ký tự. Đánh giá công khai sẽ chịu kiểm duyệt nếu có dấu hiệu spam.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{success}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <Send className="size-4" aria-hidden />
                  {isPending ? "Đang gửi đánh giá…" : "Gửi đánh giá"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Danh sách đánh giá công khai */}
      {reviews.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface p-8 text-center">
          <MessageSquareQuote className="mx-auto size-9 text-muted" aria-hidden />
          <p className="mt-3 text-base font-bold text-foreground">
            Chưa có đánh giá nào cho {agentName}
          </p>
          <p className="mt-1 text-sm text-muted">
            Hãy là người đầu tiên chia sẻ trải nghiệm làm việc thực tế với chuyên viên này.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="Danh sách đánh giá khách hàng">
          {reviews.map((review) => (
            <li
              key={review.id}
              className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-xs font-bold text-brand-strong"
                  >
                    {authorInitials(review.authorName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {review.authorName}
                    </p>
                    <p className="text-xs text-muted">{formatDate(review.createdAt)}</p>
                  </div>
                </div>

                <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-bold text-foreground tabular-nums">
                  <Star aria-hidden className="size-3.5 fill-amber-400 text-amber-500" />
                  <span className="sr-only">Đánh giá {review.rating} trên 5 sao</span>
                  <span aria-hidden>{review.rating}.0</span>
                </div>
              </div>

              {review.verifiedVisit && (
                <div className="mt-3">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    <BadgeCheck className="size-3.5" aria-hidden /> Đã xác thực xem nhà
                  </span>
                </div>
              )}

              <p className="mt-3 text-sm leading-relaxed text-foreground/90">{review.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
