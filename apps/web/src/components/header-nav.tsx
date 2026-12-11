"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { NAV_LABELS, useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LINKS = [
  { key: "buy", href: "/tim-kiem?transaction=ban", matchPath: "/tim-kiem", tx: "ban" },
  { key: "rent", href: "/tim-kiem?transaction=thue", matchPath: "/tim-kiem", tx: "thue" },
  { key: "projects", href: "/du-an", matchPath: "/du-an", tx: null },
  { key: "valuation", href: "/dinh-gia", matchPath: "/dinh-gia", tx: null },
  { key: "market", href: "/thi-truong", matchPath: "/thi-truong", tx: null },
  { key: "tools", href: "/cong-cu", matchPath: "/cong-cu", tx: null },
  { key: "pricing", href: "/bang-gia", matchPath: "/bang-gia", tx: null },
] as const;

export function HeaderNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} activeTx={null} />}>
      <HeaderNavActive />
    </Suspense>
  );
}

function HeaderNavActive() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTx = searchParams.get("transaction");
  return <NavLinks pathname={pathname} activeTx={activeTx} />;
}

function NavLinks({
  pathname,
  activeTx,
}: {
  pathname: string | null;
  activeTx: string | null;
}) {
  const { locale } = useLocale();
  const t = NAV_LABELS[locale];

  return (
    <nav
      className="hidden items-center gap-0.5 lg:flex"
      aria-label={locale === "vi" ? "Điều hướng chính" : "Main navigation"}
    >
      {LINKS.map((item) => {
        const isPathMatch =
          pathname !== null &&
          (pathname === item.matchPath || pathname.startsWith(`${item.matchPath}/`));
        const active = item.tx
          ? isPathMatch && activeTx === item.tx
          : isPathMatch;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative whitespace-nowrap rounded-full px-1.5 py-1.5 text-[12.5px] font-medium transition duration-200 xl:px-2 xl:text-[13px] 2xl:px-2.5",
              active
                ? "bg-brand-soft font-semibold text-brand-strong"
                : "text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            {t[item.key]}
          </Link>
        );
      })}
    </nav>
  );
}

export function HeaderPostListingLabel() {
  const { locale } = useLocale();
  return <>{locale === "vi" ? "Đăng tin" : "Post listing"}</>;
}

export function HeaderLoginLabel() {
  const { locale } = useLocale();
  return <>{locale === "vi" ? "Đăng nhập" : "Sign in"}</>;
}
