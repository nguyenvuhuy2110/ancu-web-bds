"use client";

import Link from "next/link";
import { LayoutDashboard, RotateCcw, ShieldAlert } from "lucide-react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface px-6 py-16 text-center shadow-card">
      <span className="grid size-14 place-items-center rounded-2xl bg-danger/15 text-danger">
        <ShieldAlert className="size-7" aria-hidden />
      </span>
      <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
        Cổng Quản trị AnCư
      </p>
      <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground">
        Đã xảy ra sự cố khi tải dữ liệu quản trị
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        Phiên thao tác gặp lỗi tạm thời trong quá trình đồng bộ dữ liệu. Bạn có thể thử tải lại phân
        mục này hoặc quay về bảng tổng quan quản trị.
      </p>
      {error?.digest && (
        <p className="mt-3 rounded-full border border-border bg-surface-2 px-3 py-1 font-mono text-xs text-muted">
          Mã tham chiếu: {error.digest}
        </p>
      )}
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
        >
          <RotateCcw className="size-4" aria-hidden /> Thử lại
        </button>
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
        >
          <LayoutDashboard className="size-4" aria-hidden /> Về Tổng quan Quản trị
        </Link>
      </div>
    </div>
  );
}
