"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, CheckCheck } from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/account-actions";
import { formatDate } from "@/lib/format";
import { useChromeCopy } from "@/lib/i18n";
import type { NotificationKind, NotificationRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const KIND_DOT: Record<NotificationKind, string> = {
  lead: "bg-brand",
  moderation: "bg-amber-500",
  price: "bg-emerald-500",
  system: "bg-muted",
};

export function NotificationBellClient({
  notifications,
  unreadCount,
}: {
  notifications: NotificationRecord[];
  unreadCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const copy = useChromeCopy().notifications;

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={unreadCount > 0 ? copy.unreadTitle(unreadCount) : copy.label}
        className="relative grid size-9 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground"
      >
        <span className="sr-only">{copy.label}</span>
        <Bell className="size-4" aria-hidden />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
            <span className="sr-only">{copy.unreadSr}</span>
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={copy.recent}
          className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-border bg-surface shadow-float sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <p className="text-sm font-bold">
              {copy.label}{" "}
              {unreadCount > 0 && (
                <span className="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">
                  {copy.newBadge(unreadCount)}
                </span>
              )}
            </p>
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-50"
              >
                <CheckCheck className="size-3.5" /> {copy.markAll}
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted">
                {copy.empty}
              </p>
            ) : (
              notifications.map((item) => {
                const body = (
                  <div
                    className={cn(
                      "flex items-start gap-2.5 px-4 py-3 text-left transition hover:bg-surface-2/60",
                      !item.read && "bg-brand-soft/20",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        item.read ? "bg-border" : KIND_DOT[item.kind],
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted">{item.body}</p>
                      <p className="mt-1 text-[11px] text-muted/80">{formatDate(item.createdAt)}</p>
                    </div>
                  </div>
                );

                return item.href ? (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      setOpen(false);
                      if (!item.read) {
                        startTransition(async () => {
                          await markNotificationReadAction(item.id);
                          router.refresh();
                        });
                      }
                    }}
                    className="block"
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.read) {
                        startTransition(async () => {
                          await markNotificationReadAction(item.id);
                          router.refresh();
                        });
                      }
                    }}
                    className="block w-full"
                  >
                    {body}
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-border bg-surface-2/50 px-4 py-2.5">
            <Link
              href="/tai-khoan/thong-bao"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              {copy.viewAll} <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
