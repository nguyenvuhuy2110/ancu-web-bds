import Link from "next/link";
import { User } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { AccountMenuClient } from "./account-menu-client";
import { HeaderLoginLabel } from "./header-nav";

export async function AccountMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <Link
        href="/dang-nhap"
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong xl:text-[13px] 2xl:px-3.5 2xl:py-2"
      >
        <User className="size-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">
          <HeaderLoginLabel />
        </span>
      </Link>
    );
  }

  return (
    <div className="shrink-0 [&_button>span.truncate]:max-w-[88px] 2xl:[&_button>span.truncate]:max-w-[140px]">
      <AccountMenuClient user={user} />
    </div>
  );
}
