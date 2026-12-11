"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Building2,
  CreditCard,
  Heart,
  LayoutDashboard,
  LogOut,
  Shield,
  User,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { useChromeCopy } from "@/lib/i18n";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function AccountMenuClient({ user }: { user: SessionUser }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const copy = useChromeCopy().account;

  const canAccessCrm = user.role === "agent" || user.role === "admin";
  const canAccessAdmin = user.role === "moderator" || user.role === "admin";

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
        aria-haspopup="menu"
        title={copy.accountOf(user.name)}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-1 pr-2.5 text-sm font-semibold transition hover:border-brand"
      >
        <span className="sr-only">{copy.accountOf(user.name)}</span>
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-strong"
        >
          {initials(user.name)}
        </span>
        <span aria-hidden="true" className="hidden max-w-28 truncate xl:inline">
          {user.name}
        </span>
        {user.verified && <BadgeCheck aria-hidden className="hidden size-3.5 text-brand xl:inline" />}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-surface p-2 shadow-float"
        >
          <div className="border-b border-border px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <span className="truncate">{user.name}</span>
              {user.verified && <BadgeCheck className="size-4 shrink-0 text-brand" />}
            </p>
            <p className="text-xs text-muted">
              {copy.roles[user.role]} · {user.phone}
            </p>
          </div>

          <div className="py-1 text-sm">
            <MenuLink href="/tai-khoan" icon={User} onClick={() => setOpen(false)}>
              {copy.profile}
            </MenuLink>
            <MenuLink href="/tai-khoan/tin-cua-toi" icon={Building2} onClick={() => setOpen(false)}>
              {copy.myListings}
            </MenuLink>
            <MenuLink href="/tai-khoan/thong-bao" icon={Bell} onClick={() => setOpen(false)}>
              {copy.notifications}
            </MenuLink>
            <MenuLink href="/tai-khoan/thanh-toan" icon={CreditCard} onClick={() => setOpen(false)}>
              {copy.payments}
            </MenuLink>
            {canAccessCrm && (
              <MenuLink href="/quan-ly" icon={LayoutDashboard} onClick={() => setOpen(false)}>
                {copy.crm}
              </MenuLink>
            )}
            {canAccessAdmin && (
              <MenuLink href="/admin" icon={Shield} onClick={() => setOpen(false)}>
                {copy.admin}
              </MenuLink>
            )}
            <MenuLink href="/da-luu" icon={Heart} onClick={() => setOpen(false)}>
              {copy.saved}
            </MenuLink>
          </div>

          <div className="border-t border-border pt-1">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                startTransition(async () => {
                  await logoutAction();
                  router.refresh();
                });
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-danger hover:bg-surface-2 disabled:opacity-50"
            >
              <LogOut className="size-4" /> {copy.logout}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  href,
  icon: Icon,
  onClick,
  children,
}: {
  href: string;
  icon: typeof User;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-foreground/90 transition hover:bg-surface-2"
    >
      <Icon className="size-4 text-muted" />
      {children}
    </Link>
  );
}
