"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail, Phone, Settings, ShieldCheck, Wrench } from "lucide-react";

interface MaintenanceOverlayProps {
  isAdmin: boolean;
  hotline: string;
  supportEmail: string;
}

function isBypassPath(pathname: string): boolean {
  return (
    pathname === "/dang-nhap" ||
    pathname.startsWith("/dang-nhap/") ||
    pathname === "/bao-tri" ||
    pathname.startsWith("/bao-tri/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  );
}

export function MaintenanceOverlay({
  isAdmin,
  hotline,
  supportEmail,
}: MaintenanceOverlayProps) {
  const pathname = usePathname() ?? "/";

  if (isAdmin) {
    return (
      <div
        role="status"
        className="border-b border-amber-500/35 bg-amber-500/15 px-4 py-2 text-xs font-medium text-amber-950 dark:text-amber-100"
      >
        <div className="container-page flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <Wrench className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            Chế độ bảo trì đang BẬT — khách vãng lai đang thấy màn hình bảo trì
          </span>
          <Link
            href="/admin/cai-dat"
            className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700"
          >
            <Settings className="size-3" /> Cấu hình bảo trì
          </Link>
        </div>
      </div>
    );
  }

  if (isBypassPath(pathname)) {
    return null;
  }

  const telHref = `tel:${hotline.replace(/\s+/g, "")}`;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="maintenance-overlay-heading"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-background/98 p-6 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <Wrench className="size-7" />
        </div>
        <span className="mt-4 inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
          Đang bảo trì hệ thống
        </span>
        <h2
          id="maintenance-overlay-heading"
          className="mt-3 text-2xl font-bold tracking-tight text-foreground"
        >
          Sàn AnCư đang nâng cấp định kỳ
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">
          Chúng tôi đang bảo trì hạ tầng dữ liệu và công cụ định giá AI để phục vụ bạn tốt hơn.
          Hệ thống sẽ hoạt động trở lại trong ít phút nữa.
        </p>

        <div className="mt-6 grid gap-2.5 rounded-2xl border border-border bg-surface-2/60 p-4 text-left text-sm sm:grid-cols-2">
          <a
            href={telHref}
            className="flex items-center gap-2.5 rounded-xl bg-surface p-3 transition hover:border-brand"
          >
            <Phone className="size-4 shrink-0 text-brand" />
            <div>
              <p className="text-[11px] text-muted">Hotline hỗ trợ 24/7</p>
              <p className="font-semibold text-foreground">{hotline}</p>
            </div>
          </a>
          <a
            href={`mailto:${supportEmail}`}
            className="flex items-center gap-2.5 rounded-xl bg-surface p-3 transition hover:border-brand"
          >
            <Mail className="size-4 shrink-0 text-brand" />
            <div>
              <p className="text-[11px] text-muted">Email hỗ trợ</p>
              <p className="font-semibold text-foreground">{supportEmail}</p>
            </div>
          </a>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dang-nhap?next=/admin"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <ShieldCheck className="size-4" /> Đăng nhập Quản trị viên
          </Link>
          <Link
            href="/bao-tri"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-surface-2"
          >
            Chi tiết bảo trì
          </Link>
        </div>
      </div>
    </div>
  );
}
