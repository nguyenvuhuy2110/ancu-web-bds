import type { Metadata } from "next";
import { Suspense } from "react";
import { getUserNotifications } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { AccountSidebar } from "./account-sidebar";
import { LocalDataSync } from "./local-data-sync";

export const metadata: Metadata = {
  title: {
    default: "Tài khoản cá nhân",
    template: "%s | Tài khoản AnCư",
  },
  description: "Quản lý hồ sơ cá nhân, tin đăng, thông báo, lịch sử thanh toán và quyền riêng tư theo NĐ 13/2023.",
  robots: { index: false },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-page py-8 lg:py-10">
      <Suspense fallback={<AccountShellFallback />}>
        <AccountShell>{children}</AccountShell>
      </Suspense>
    </div>
  );
}

async function AccountShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/tai-khoan");
  const notifications = await getUserNotifications(user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      <LocalDataSync userId={user.id} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
        <AccountSidebar user={user} unreadCount={unreadCount} />
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}

function AccountShellFallback() {
  return (
    <div className="grid gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
      <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
      <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
    </div>
  );
}
