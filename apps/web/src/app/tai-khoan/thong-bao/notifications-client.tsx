"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Info,
  Loader2,
  ShieldCheck,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/account-actions";
import { formatDate } from "@/lib/format";
import type { NotificationKind, NotificationRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const KIND_META: Record<
  NotificationKind,
  { label: string; icon: typeof Bell; badgeClass: string }
> = {
  lead: {
    label: "Khách tiềm năng",
    icon: Users,
    badgeClass: "bg-brand-soft text-brand-strong",
  },
  moderation: {
    label: "Kiểm duyệt tin",
    icon: ShieldCheck,
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  price: {
    label: "Biến động giá",
    icon: TrendingDown,
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  system: {
    label: "Hệ thống",
    icon: Info,
    badgeClass: "bg-surface-2 text-muted",
  },
};

export function NotificationsClient({ notifications }: { notifications: NotificationRecord[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | NotificationKind>("all");
  const [pending, startTransition] = useTransition();

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const visible = useMemo(
    () => (filter === "all" ? notifications : notifications.filter((n) => n.kind === filter)),
    [notifications, filter],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Trung tâm thông báo</h1>
          <p className="mt-1 text-sm text-muted">
            {unreadCount > 0
              ? `Bạn có ${unreadCount} thông báo chưa đọc về lịch xem nhà, kiểm duyệt tin và cập nhật hệ thống.`
              : "Tất cả thông báo của bạn đã được đọc."}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                await markAllNotificationsReadAction();
                router.refresh();
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
          >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCheck className="size-3.5" />}
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>

      {/* Bộ lọc danh mục */}
      <div className="flex flex-wrap gap-2">
        {(["all", "lead", "moderation", "price", "system"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
              filter === key
                ? "bg-foreground text-background"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            {key === "all" ? `Tất cả (${notifications.length})` : KIND_META[key].label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-16 text-center">
          <Bell className="mx-auto size-8 text-muted" />
          <p className="mt-3 font-semibold">Không có thông báo nào</p>
          <p className="mt-1 text-sm text-muted">
            Thông báo mới về lead, duyệt tin và biến động giá sẽ xuất hiện ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const meta = KIND_META[item.kind];
            const Icon = meta.icon;
            return (
              <article
                key={item.id}
                className={cn(
                  "rounded-[var(--radius-card)] border p-4 transition sm:p-5",
                  item.read
                    ? "border-border bg-surface"
                    : "border-brand/35 bg-brand-soft/25 shadow-card",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {!item.read && (
                        <span
                          aria-label="Chưa đọc"
                          className="size-2 rounded-full bg-brand"
                        />
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold",
                          meta.badgeClass,
                        )}
                      >
                        <Icon className="size-3" /> {meta.label}
                      </span>
                      <span className="text-muted">{formatDate(item.createdAt)}</span>
                    </div>

                    <h2 className="text-sm font-bold sm:text-base">{item.title}</h2>
                    <p className="text-sm leading-relaxed text-muted">{item.body}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.href && (
                      <Link
                        href={item.href}
                        onClick={() => {
                          if (!item.read) {
                            void markNotificationReadAction(item.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-surface px-3.5 py-1.5 text-xs font-semibold text-brand ring-1 ring-border transition hover:ring-brand"
                      >
                        Xem chi tiết <ArrowUpRight className="size-3.5" />
                      </Link>
                    )}
                    {!item.read && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await markNotificationReadAction(item.id);
                            router.refresh();
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground disabled:opacity-60"
                      >
                        <Check className="size-3.5" /> Đã đọc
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
