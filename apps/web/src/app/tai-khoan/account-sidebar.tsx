"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Building2,
  CreditCard,
  LayoutDashboard,
  Plus,
  Settings,
  Shield,
  User,
} from "lucide-react";
import type { SessionUser, UserRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<UserRole, string> = {
  user: "Khách hàng",
  agent: "Môi giới xác thực",
  moderator: "Kiểm duyệt viên",
  admin: "Quản trị viên",
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const NAV_ITEMS = [
  { href: "/tai-khoan", label: "Hồ sơ", icon: User, exact: true },
  { href: "/tai-khoan/tin-cua-toi", label: "Tin của tôi", icon: Building2, exact: false },
  { href: "/tai-khoan/thong-bao", label: "Thông báo", icon: Bell, exact: false, showBadge: true },
  { href: "/tai-khoan/thanh-toan", label: "Lịch sử thanh toán", icon: CreditCard, exact: false },
  { href: "/tai-khoan/cai-dat", label: "Cài đặt & Dữ liệu", icon: Settings, exact: false },
] as const;

export function AccountSidebar({ user, unreadCount }: { user: SessionUser; unreadCount: number }) {
  const pathname = usePathname();
  const canAccessCrm = user.role === "agent" || user.role === "admin";
  const canAccessAdmin = user.role === "moderator" || user.role === "admin";

  return (
    <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-sm font-bold text-brand-strong">
            {getInitials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-sm font-bold">
              <span className="truncate">{user.name}</span>
              {user.verified && <BadgeCheck className="size-4 shrink-0 text-brand" />}
            </p>
            <p className="truncate text-xs text-muted">{ROLE_LABEL[user.role]}</p>
            <p className="truncate text-xs text-muted">{user.phone}</p>
          </div>
        </div>

        <nav
          aria-label="Điều hướng khu vực tài khoản"
          className="mt-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-brand-soft font-semibold text-brand-strong"
                    : "text-muted hover:bg-surface-2 hover:text-foreground",
                )}
              >
                <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className="size-4 shrink-0" />
                  {item.label}
                </span>
                {"showBadge" in item && item.showBadge && unreadCount > 0 && (
                  <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 space-y-1.5 border-t border-border pt-4">
          <Link
            href="/dang-tin"
            className="flex items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-strong"
          >
            <Plus className="size-3.5" /> Đăng tin mới
          </Link>
          {canAccessCrm && (
            <Link
              href="/quan-ly"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-foreground/90 transition hover:bg-surface-2"
            >
              <LayoutDashboard className="size-4 text-brand" /> Mở CRM Môi giới
            </Link>
          )}
          {canAccessAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-foreground/90 transition hover:bg-surface-2"
            >
              <Shield className="size-4 text-brand" /> Mở Cổng Quản trị
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
