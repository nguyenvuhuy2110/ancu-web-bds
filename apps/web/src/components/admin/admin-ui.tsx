import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-bold uppercase tracking-wider text-brand">{eyebrow}</p>
        )}
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "default",
  href,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: ReactNode;
  tone?: "default" | "brand" | "warn" | "danger";
  href?: string;
}) {
  const toneClasses = {
    default: "bg-surface-2 text-foreground",
    brand: "bg-brand-soft text-brand-strong",
    warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    danger: "bg-danger/12 text-danger",
  }[tone];

  const inner = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        {sublabel && <p className="mt-1 text-xs text-muted">{sublabel}</p>}
      </div>
      {icon && (
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", toneClasses)}>
          {icon}
        </span>
      )}
    </div>
  );

  const cardClass =
    "block rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card transition";

  if (href) {
    return (
      <Link href={href} className={cn(cardClass, "hover:border-brand/50 hover:shadow-md")}>
        {inner}
      </Link>
    );
  }
  return <div className={cardClass}>{inner}</div>;
}

export type BadgeTone = "neutral" | "brand" | "success" | "warn" | "danger" | "info";

const BADGE_STYLES: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-muted border-border",
  brand: "bg-brand-soft text-brand-strong border-brand/20",
  success: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  warn: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  danger: "bg-danger/12 text-danger border-danger/25",
  info: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
};

export function StatusBadge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        BADGE_STYLES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function AdminNotice({
  tone = "success",
  message,
  onClose,
}: {
  tone?: "success" | "error" | "info";
  message: string;
  onClose?: () => void;
}) {
  const styles = {
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
    error: "border-danger/30 bg-danger/10 text-danger",
    info: "border-brand/30 bg-brand-soft/80 text-brand-strong",
  }[tone];

  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-medium",
        styles,
      )}
    >
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-bold opacity-75 hover:opacity-100"
        >
          Đóng
        </button>
      )}
    </div>
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-3.5 w-32 animate-pulse rounded bg-surface-2" />
        <div className="h-8 w-64 animate-pulse rounded bg-surface-2" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-surface-2" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface"
          />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface" />
    </div>
  );
}
