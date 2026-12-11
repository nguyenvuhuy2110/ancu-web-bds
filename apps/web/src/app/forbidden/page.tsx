import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Home, LogIn, ShieldAlert } from "lucide-react";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Không có quyền truy cập (403)",
  description: "Tài khoản hiện tại không đủ quyền để truy cập trang hoặc chức năng này trên AnCư.",
  robots: { index: false },
};

export default function ForbiddenPage() {
  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-12">
      <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-danger/10 text-danger">
          <ShieldAlert className="size-7" aria-hidden />
        </span>

        <p className="mt-5 text-xs font-bold uppercase tracking-wider text-danger">Lỗi 403 · Không đủ quyền truy cập</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Bạn không có quyền xem trang này</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Khu vực này chỉ dành cho vai trò được phân quyền (Môi giới xác thực, Kiểm duyệt viên hoặc Quản trị viên sàn).
          Nếu bạn cần thao tác với tài khoản khác, hãy đăng xuất và đăng nhập lại bằng đúng vai trò.
        </p>

        <Suspense fallback={<div className="mx-auto mt-4 h-7 w-48 animate-pulse rounded-full bg-surface-2" />}>
          <CurrentRoleBadge />
        </Suspense>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dang-nhap"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <LogIn className="size-4" /> Đổi tài khoản / Đăng nhập
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-semibold transition hover:bg-surface-2"
          >
            <Home className="size-4" /> Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}

async function CurrentRoleBadge() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface-2/80 px-4 py-1.5 text-xs text-muted">
      Đang đăng nhập: <strong className="text-foreground">{user.name}</strong> ({ROLE_LABEL[user.role]})
    </p>
  );
}
