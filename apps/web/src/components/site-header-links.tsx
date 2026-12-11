"use client";

import Link from "next/link";
import { ArrowLeftRight, Heart, Home, LayoutDashboard, MessageSquare, Search } from "lucide-react";
import { useChromeCopy } from "@/lib/i18n";

/** Liên kết "bỏ qua tới nội dung chính" cho bàn phím / trình đọc màn hình (song ngữ) */
export function SkipToContentLink() {
  const copy = useChromeCopy();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
    >
      {copy.skipToContent}
    </a>
  );
}

/** Cụm biểu tượng nhanh trên header (CRM, hộp thư, so sánh, đã lưu) — nhãn theo ngôn ngữ hiện tại */
export function HeaderIconLinks() {
  const { header } = useChromeCopy();
  return (
    <>
      <Link
        href="/quan-ly"
        className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition duration-200 hover:border-brand/50 hover:text-foreground 2xl:inline-flex"
        aria-label={header.crm}
        title={header.crm}
      >
        <LayoutDashboard className="size-3.5 text-brand" aria-hidden />
        <span>CRM</span>
      </Link>
      <Link
        href="/tin-nhan"
        className="hidden size-8 place-items-center rounded-full text-muted transition duration-200 hover:bg-surface-2 hover:text-foreground 2xl:grid"
        aria-label={header.inbox}
        title={header.inboxTitle}
      >
        <MessageSquare className="size-4" aria-hidden />
      </Link>
      <Link
        href="/so-sanh"
        className="hidden size-8 place-items-center rounded-full text-muted transition duration-200 hover:bg-surface-2 hover:text-foreground 2xl:grid"
        aria-label={header.compare}
        title={header.compare}
      >
        <ArrowLeftRight className="size-4" aria-hidden />
      </Link>
      <Link
        href="/da-luu"
        className="hidden size-8 place-items-center rounded-full text-muted transition duration-200 hover:bg-surface-2 hover:text-foreground 2xl:grid"
        aria-label={header.saved}
        title={header.savedTitle}
      >
        <Heart className="size-4" aria-hidden />
      </Link>
    </>
  );
}

/** Nội dung trang 404 song ngữ (tách client để app/not-found.tsx giữ metadata SSR) */
export function NotFoundContent() {
  const copy = useChromeCopy().notFound;

  return (
    <div className="container-page flex flex-col items-center py-32 text-center">
      <p className="font-display text-7xl font-bold text-brand">404</p>
      <h1 className="mt-4 text-2xl font-bold">{copy.title}</h1>
      <p className="mt-2 max-w-md text-muted">{copy.body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-semibold text-white transition hover:bg-brand-strong"
        >
          <Home className="size-4" aria-hidden /> {copy.home}
        </Link>
        <Link
          href="/tim-kiem"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-6 py-3 font-semibold transition hover:bg-surface-2"
        >
          <Search className="size-4" aria-hidden /> {copy.search}
        </Link>
      </div>
    </div>
  );
}
