import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminNavBadges } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";

export const metadata: Metadata = {
  title: {
    default: "Cổng Quản trị AnCư",
    template: "%s | Quản trị AnCư",
  },
  description: "Hệ thống quản trị, kiểm duyệt tin đăng, quản lý người dùng và vận hành sàn AnCư.",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminGuardShell>{children}</AdminGuardShell>
    </Suspense>
  );
}

async function AdminGuardShell({ children }: { children: ReactNode }) {
  const user = await requireRole(["moderator", "admin"], "/admin");
  const badges = await getAdminNavBadges();

  return (
    <AdminShell user={user} badges={badges}>
      {children}
    </AdminShell>
  );
}

function AdminShellSkeleton() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] bg-background">
      <div className="hidden w-64 shrink-0 border-r border-border bg-surface p-4 lg:block">
        <div className="h-9 w-36 animate-pulse rounded-xl bg-surface-2" />
        <div className="mt-6 space-y-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      </div>
      <div className="flex-1 p-6">
        <AdminPageSkeleton />
      </div>
    </div>
  );
}
