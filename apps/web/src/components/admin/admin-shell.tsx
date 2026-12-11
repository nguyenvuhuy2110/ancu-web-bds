"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Building2,
  ChevronRight,
  CreditCard,
  FileSearch,
  Flag,
  Home,
  Inbox,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { ArchitecturalCrestSvg } from "@/components/logo";
import { setTheme, useTheme } from "@/components/theme-locale-controls";
import type { SessionUser } from "@/lib/auth";
import type { AdminNavBadges } from "@/lib/admin-queries";
import { cn, normalizeText } from "@/lib/utils";
import {
  ADMIN_ROLE_LABEL,
  findNavContext,
  getVisibleNavGroups,
  type AdminIconName,
  type AdminNavItem,
} from "./admin-nav";

const ICON_MAP: Record<AdminIconName, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  listings: Home,
  moderation: FileSearch,
  reports: Flag,
  projects: Building2,
  guides: BookOpen,
  users: Users,
  kyc: BadgeCheck,
  orders: CreditCard,
  plans: Package,
  contacts: Inbox,
  audit: ScrollText,
  settings: Settings,
};

interface AdminShellProps {
  user: SessionUser;
  badges: AdminNavBadges;
  children: ReactNode;
}

export function AdminShell({ user, badges, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dark = useTheme() === "dark";
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const visibleGroups = useMemo(() => getVisibleNavGroups(user.role), [user.role]);
  const allAccessibleItems = useMemo(
    () => visibleGroups.flatMap((g) => g.items.map((item) => ({ groupLabel: g.label, item }))),
    [visibleGroups],
  );
  const currentCtx = useMemo(() => findNavContext(pathname), [pathname]);

  useEffect(() => {
    const savedSidebar = localStorage.getItem("ancu:admin-sidebar-collapsed") === "1";

    const frame = requestAnimationFrame(() => {
      setCollapsed(savedSidebar);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Chặn Ctrl+K ở pha capture để mở bảng tìm nhanh dành riêng cho Cổng Quản trị
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSearchOpen((prev) => {
          const next = !prev;
          if (next) {
            setSearchQuery("");
            setActiveIdx(0);
          }
          return next;
        });
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [searchOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("ancu:admin-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  function toggleTheme() {
    setTheme(dark ? "light" : "dark");
  }

  const filteredSearch = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    if (!q) return allAccessibleItems;
    return allAccessibleItems.filter(({ groupLabel, item }) =>
      normalizeText(`${groupLabel} ${item.label} ${item.description} ${item.keywords}`).includes(q),
    );
  }, [allAccessibleItems, searchQuery]);

  const clampedIdx = Math.min(activeIdx, Math.max(0, filteredSearch.length - 1));

  function openSearchItem(item: AdminNavItem) {
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(item.href);
  }

  function isActive(href: string) {
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavList(isCompact: boolean, closeMobile?: () => void) {
    return (
      <nav aria-label="Điều hướng cổng quản trị" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.id}>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isActive(item.href);
                const badgeCount = item.badgeKey ? badges[item.badgeKey] : 0;

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={closeMobile}
                      title={isCompact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition",
                        active
                          ? "bg-brand text-white shadow-sm"
                          : "text-foreground/85 hover:bg-surface-2 hover:text-foreground",
                        isCompact && "justify-center px-2",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {!isCompact && <span className="min-w-0 flex-1 truncate">{item.shortLabel}</span>}
                      {badgeCount > 0 && !isCompact && (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                            active
                              ? "bg-white/20 text-white"
                              : "bg-danger/12 text-danger",
                          )}
                        >
                          {badgeCount}
                        </span>
                      )}
                      {badgeCount > 0 && isCompact && (
                        <span
                          aria-label={`${badgeCount} mục chờ xử lý`}
                          className="absolute right-1.5 top-1.5 size-2 rounded-full bg-danger"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-14 items-center border-b border-border px-3",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          {!collapsed && (
            <Link href="/admin" className="flex items-center gap-2.5 font-bold tracking-tight">
              <ArchitecturalCrestSvg className="size-8" />
              <div className="leading-tight">
                <span className="font-display block text-base font-bold tracking-[0.06em] uppercase">
                  AN <span className="text-brand">CƯ</span>{" "}
                  <span className="font-sans text-[11px] font-semibold tracking-normal text-muted normal-case">
                    Admin
                  </span>
                </span>
                <span className="block text-[10px] font-semibold text-muted">
                  {ADMIN_ROLE_LABEL[user.role]}
                </span>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        </div>

        {renderNavList(collapsed)}

        <div className="space-y-2.5 border-t border-border p-3">
          <Link
            href="/"
            title="Quay lại trang sàn AnCư"
            className={cn(
              "flex items-center gap-2.5 rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground",
              collapsed && "justify-center px-2",
            )}
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            {!collapsed && <span>Về sàn giao dịch</span>}
          </Link>
          {!collapsed && (
            <p className="px-1 text-center text-[11px] font-medium text-muted">
              AnCư Admin ·{" "}
              <Link
                href="/gioi-thieu#tac-gia"
                className="font-semibold text-brand-strong transition hover:underline"
              >
                by NguyenVuHuy
              </Link>
            </p>
          )}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-float"
          >
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5 font-bold">
                <ArchitecturalCrestSvg className="size-8" />
                <div>
                  <span className="font-display block text-base font-bold tracking-[0.06em] uppercase">
                    AN <span className="text-brand">CƯ</span> Admin
                  </span>
                  <span className="block text-[10px] font-semibold text-muted">
                    {ADMIN_ROLE_LABEL[user.role]}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng menu quản trị"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            {renderNavList(false, () => setMobileOpen(false))}

            <div className="space-y-2.5 border-t border-border p-3">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs font-semibold text-muted hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                <span>Về sàn giao dịch</span>
              </Link>
              <p className="px-1 text-center text-[11px] font-medium text-muted">
                AnCư Admin ·{" "}
                <Link
                  href="/gioi-thieu#tac-gia"
                  onClick={() => setMobileOpen(false)}
                  className="font-semibold text-brand-strong transition hover:underline"
                >
                  by NguyenVuHuy
                </Link>
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Admin Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu quản trị"
              className="grid size-9 place-items-center rounded-xl border border-border text-muted hover:bg-surface-2 hover:text-foreground lg:hidden"
            >
              <Menu className="size-4" />
            </button>

            <nav aria-label="Breadcrumb quản trị" className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
              <Link href="/admin" className="font-semibold text-muted hover:text-foreground">
                Quản trị
              </Link>
              <ChevronRight className="size-3.5 shrink-0 text-muted/70" aria-hidden />
              {currentCtx.groupLabel !== currentCtx.item.shortLabel && (
                <>
                  <span className="hidden text-muted sm:inline">{currentCtx.groupLabel}</span>
                  <ChevronRight className="hidden size-3.5 shrink-0 text-muted/70 sm:inline" aria-hidden />
                </>
              )}
              <span className="truncate font-semibold text-foreground">
                {currentCtx.item.shortLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Admin Quick Search Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveIdx(0);
                setSearchOpen(true);
              }}
              title="Tìm nhanh mục quản trị (Ctrl+K)"
              className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface-2/70 px-3 text-xs text-muted transition hover:border-brand/40 hover:text-foreground"
            >
              <Search className="size-3.5 text-brand" aria-hidden />
              <span className="sr-only sm:not-sr-only">Tìm nhanh mục quản trị…</span>
              <kbd aria-hidden className="hidden rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted ring-1 ring-border md:inline">
                Ctrl+K
              </kbd>
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
              title={dark ? "Giao diện Sáng" : "Giao diện Tối"}
              className="grid size-9 place-items-center rounded-full border border-border text-muted transition hover:bg-surface-2 hover:text-foreground"
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>

            {/* User badge */}
            <div className="hidden items-center gap-2 rounded-full border border-border bg-surface-2/60 py-1 pl-2 pr-3 xl:flex">
              <span className="grid size-6 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[10rem] truncate text-xs font-semibold">{user.name}</span>
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand-strong">
                {user.role === "admin" ? "Admin" : "Mod"}
              </span>
            </div>

            <Link
              href="/"
              title="Về trang chủ"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="sr-only md:not-sr-only">Trang chủ</span>
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <div className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </div>

      {/* Admin Ctrl+K Quick Search Dialog */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
          onClick={() => setSearchOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm nhanh Cổng Quản trị"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
              <Search className="size-5 shrink-0 text-brand" />
              <input
                ref={searchInputRef}
                suppressHydrationWarning
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.min(filteredSearch.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && filteredSearch[clampedIdx]) {
                    e.preventDefault();
                    openSearchItem(filteredSearch[clampedIdx].item);
                  }
                }}
                placeholder="Đi tới trang quản trị: kiểm duyệt, người dùng, đơn hàng, cài đặt…"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Đóng hộp tìm kiếm"
                className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <ul className="max-h-[55vh] divide-y divide-border/50 overflow-y-auto p-2">
              {filteredSearch.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-muted">
                  Không tìm thấy mục quản trị phù hợp với &ldquo;{searchQuery}&rdquo;.
                </li>
              ) : (
                filteredSearch.map(({ groupLabel, item }, idx) => {
                  const Icon = ICON_MAP[item.icon];
                  const active = idx === clampedIdx;
                  const badgeCount = item.badgeKey ? badges[item.badgeKey] : 0;
                  return (
                    <li key={item.href}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => openSearchItem(item)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition",
                          active ? "bg-brand-soft/80 text-foreground" : "hover:bg-surface-2/60",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-lg",
                            active ? "bg-brand text-white" : "bg-surface-2 text-muted",
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{item.label}</p>
                          <p className="truncate text-xs text-muted">{item.description}</p>
                        </div>
                        {badgeCount > 0 && (
                          <span className="rounded-full bg-danger/12 px-2 py-0.5 text-[11px] font-bold text-danger">
                            {badgeCount}
                          </span>
                        )}
                        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                          {groupLabel}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>

            <div className="flex items-center justify-between border-t border-border bg-surface-2/40 px-4 py-2 text-[11px] text-muted">
              <span>↑↓ chọn mục · Enter mở trang · Esc đóng</span>
              <span className="font-mono font-semibold">Admin Ctrl+K</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
