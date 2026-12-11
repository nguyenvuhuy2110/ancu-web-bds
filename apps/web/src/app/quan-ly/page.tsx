import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { getAgentScopedLeads, getUserListings } from "@/lib/account-queries";
import { requireRole } from "@/lib/authz";
import { CrmBoard } from "./crm-board";

export const metadata: Metadata = {
  title: "CRM Môi giới — Quản lý khách hàng",
  description:
    "Phễu khách hàng tiềm năng (Kanban), lịch hẹn xem nhà theo tuần và ghi chú chăm sóc khách hàng dành riêng cho môi giới.",
  robots: { index: false },
};

function getMondayIso(dateStr?: string): string {
  const base = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  const utcDay = base.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = utcDay === 0 ? -6 : 1 - utcDay;
  const mon = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + diffToMon));
  return mon.toISOString().slice(0, 10);
}

export default function ManagementPage() {
  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand">CRM cá nhân môi giới</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Quản lý khách hàng &amp; Lịch xem nhà
          </h1>
          <p className="mt-1 text-sm text-muted">
            Theo dõi khách tiềm năng theo quy trình Kanban, lịch hẹn xem nhà theo tuần và ghi chú chăm sóc riêng của bạn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tai-khoan/tin-cua-toi"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold transition hover:border-brand hover:text-brand-strong"
          >
            <Building2 className="size-4" /> Tin của tôi
          </Link>
          <Link
            href="/dang-tin"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Đăng tin mới
          </Link>
        </div>
      </div>

      <Suspense
        fallback={<div className="mt-8 h-96 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}
      >
        <CrmBoardData />
      </Suspense>
    </div>
  );
}

async function CrmBoardData() {
  const user = await requireRole(["agent", "admin"], "/quan-ly");
  const [leads, myListings] = await Promise.all([
    getAgentScopedLeads(user),
    getUserListings(user.id),
  ]);

  const sortedDates = leads
    .map((l) => l.viewingDate)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const initialWeekStart = getMondayIso(sortedDates[0]);

  return (
    <CrmBoard
      user={user}
      leads={leads}
      myListingsCount={myListings.length}
      activeListingsCount={myListings.filter((l) => l.effectiveStatus === "active").length}
      initialWeekStart={initialWeekStart}
    />
  );
}
