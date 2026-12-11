import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AccountMenu } from "./account-menu";
import { CommandPaletteTrigger } from "./command-palette";
import { HeaderNav, HeaderPostListingLabel } from "./header-nav";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";
import { HeaderIconLinks } from "./site-header-links";
import { ThemeAndLocaleControls } from "./theme-locale-controls";

export function SiteHeader() {
  return (
    <header className="glass sticky top-0 z-50 border-b border-border/85">
      <div className="container-page flex h-16 items-center gap-1.5 xl:gap-2 2xl:max-w-[90rem] 2xl:gap-2.5">
        <Logo compact className="shrink-0" />
        <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-border lg:block" />
        <HeaderNav />

        <div className="ml-auto flex shrink-0 items-center gap-1 xl:gap-1.5">
          <CommandPaletteTrigger />
          <ThemeAndLocaleControls />
          <HeaderIconLinks />
          <Suspense fallback={null}>
            <NotificationBell />
          </Suspense>
          <Suspense fallback={<div className="h-9 w-20 animate-pulse rounded-full bg-surface-2" />}>
            <AccountMenu />
          </Suspense>
          <Link
            href="/dang-tin"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-card transition duration-200 hover:bg-brand-strong xl:gap-1.5 xl:px-3.5 xl:text-[13px] 2xl:px-4 2xl:py-2"
          >
            <Plus className="size-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">
              <HeaderPostListingLabel />
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
