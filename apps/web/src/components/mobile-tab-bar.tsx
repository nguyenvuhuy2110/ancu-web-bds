"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Heart, Home, Map, Plus, Search } from "lucide-react";
import { useChromeCopy, type ChromeCopyDictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type TabKey = keyof Omit<ChromeCopyDictionary["mobileTabs"], "nav">;

const TABS: { key: TabKey; href: string; icon: typeof Home; primary?: boolean }[] = [
  { key: "home", href: "/", icon: Home },
  { key: "search", href: "/tim-kiem", icon: Search },
  { key: "post", href: "/dang-tin", icon: Plus, primary: true },
  { key: "map", href: "/tim-kiem?view=map", icon: Map },
  { key: "saved", href: "/da-luu", icon: Heart },
];

/** Thanh điều hướng kiến trúc cho mobile */
export function MobileTabBar() {
  return (
    <Suspense fallback={<TabBar view={null} />}>
      <TabBarWithParams />
    </Suspense>
  );
}

function TabBarWithParams() {
  const view = useSearchParams().get("view");
  return <TabBar view={view} />;
}

function TabBar({ view }: { view: string | null }) {
  const pathname = usePathname();
  const labels = useChromeCopy().mobileTabs;
  const activeKey =
    pathname === "/"
      ? "home"
      : pathname.startsWith("/tim-kiem")
        ? view === "map"
          ? "map"
          : "search"
        : pathname.startsWith("/dang-tin")
          ? "post"
          : pathname.startsWith("/da-luu")
            ? "saved"
            : null;

  return (
    <nav
      data-print-hide
      className="glass fixed inset-x-0 bottom-0 z-40 border-t border-border pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_28px_-14px_rgba(7,9,13,0.28)] lg:hidden"
      aria-label={labels.nav}
    >
      <ul className="mx-auto grid max-w-2xl grid-cols-5">
        {TABS.map(({ key, href, icon: Icon, primary }) => {
          const active = key === activeKey;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-1 py-2 text-[11px] font-semibold transition-colors",
                  active ? "text-brand-strong" : "text-muted hover:text-foreground",
                )}
              >
                {active && !primary && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 h-0.5 w-7 rounded-full bg-brand"
                  />
                )}
                {primary ? (
                  <span className="-mt-5 grid size-11 place-items-center rounded-2xl border border-white/20 bg-brand text-white shadow-float">
                    <Icon className="size-5" aria-hidden />
                  </span>
                ) : (
                  <Icon className="size-5" aria-hidden />
                )}
                <span>{labels[key]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
