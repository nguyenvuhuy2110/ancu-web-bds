import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  FileSearch,
  Flag,
  Home,
  Inbox,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import {
  AdminPageHeader,
  AdminPageSkeleton,
  AdminStatCard,
  StatusBadge,
} from "@/components/admin/admin-ui";
import { getAdminDashboardData } from "@/lib/admin-queries";
import { ROLE_LABEL } from "@/lib/auth";
import { requireRole } from "@/lib/authz";
import { formatDate, formatListingPrice, formatVnd } from "@/lib/format";
import { ActivityChart30d } from "./activity-chart";

export const metadata: Metadata = {
  title: "Tổng quan hệ thống",
};

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}

async function AdminDashboardContent() {
  const user = await requireRole(["moderator", "admin"], "/admin");
  const data = await getAdminDashboardData();
  const isAdmin = user.role === "admin";
  const { kpis, systemHealth } = data;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Cổng vận hành AnCư"
        title={`Xin chào, ${user.name}`}
        description={`Vai trò ${ROLE_LABEL[user.role]} · Theo dõi chỉ số sàn, hàng đợi kiểm duyệt và tình trạng hệ thống theo thời gian thực.`}
        actions={
          <>
            <Link
              href="/admin/kiem-duyet"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand-strong"
            >
              <FileSearch className="size-3.5" />
              Kiểm duyệt tin ({kpis.pendingModeration})
            </Link>
            <Link
              href="/admin/bao-cao"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-semibold transition hover:bg-surface-2"
            >
              <Flag className="size-3.5 text-danger" />
              Báo cáo mở ({kpis.openReports})
            </Link>
          </>
        }
      />

      {/* 6 KPI Cards */}
      <section aria-label="Chỉ số chính" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard
          label="Tin đang hiển thị"
          value={kpis.activeListings}
          sublabel={`Tổng ${kpis.totalListings} tin toàn hệ thống`}
          icon={<Home className="size-5" />}
          tone="brand"
          href="/admin/tin-dang"
        />
        <AdminStatCard
          label="Hàng đợi kiểm duyệt"
          value={kpis.pendingModeration}
          sublabel={`Ngưỡng AI tự duyệt ≥ ${systemHealth.autoApproveMinScore}/100`}
          icon={<FileSearch className="size-5" />}
          tone={kpis.pendingModeration > 0 ? "warn" : "brand"}
          href="/admin/kiem-duyet"
        />
        <AdminStatCard
          label="Báo cáo vi phạm mở"
          value={kpis.openReports}
          sublabel="Cần rà soát gỡ tin / cảnh cáo"
          icon={<Flag className="size-5" />}
          tone={kpis.openReports > 0 ? "danger" : "default"}
          href="/admin/bao-cao"
        />
        <AdminStatCard
          label="Khách hẹn xem (Leads)"
          value={kpis.totalLeads}
          sublabel={`${kpis.highQualityLeads} khách chất lượng cao (AI ≥ 80)`}
          icon={<Sparkles className="size-5" />}
          tone="brand"
        />
        <AdminStatCard
          label="Doanh thu đã thanh toán"
          value={formatVnd(kpis.paidRevenueVnd)}
          sublabel={`${kpis.paidOrdersCount} đơn hoàn tất · ${kpis.totalUsers} tài khoản`}
          icon={<CreditCard className="size-5" />}
          tone="default"
          href={isAdmin ? "/admin/don-hang" : undefined}
        />
        <AdminStatCard
          label="KYC & Hỗ trợ chờ xử lý"
          value={isAdmin ? kpis.pendingKyc + kpis.openContacts : kpis.openContacts}
          sublabel={
            isAdmin
              ? `${kpis.pendingKyc} hồ sơ CCHN/eKYC · ${kpis.openContacts} liên hệ mở`
              : `${kpis.openContacts} yêu cầu liên hệ đang mở`
          }
          icon={isAdmin ? <BadgeCheck className="size-5" /> : <Inbox className="size-5" />}
          tone={kpis.pendingKyc + kpis.openContacts > 0 ? "warn" : "default"}
          href={isAdmin ? "/admin/moi-gioi" : "/admin/lien-he"}
        />
      </section>

      {/* 30-day SVG Activity Chart + System Health */}
      <section className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ActivityChart30d data={data.activity30d} />
        </div>

        <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Activity className="size-4 text-brand" /> Trạng thái hệ thống
            </h2>
            <StatusBadge tone={systemHealth.maintenanceMode ? "danger" : "success"}>
              {systemHealth.maintenanceMode ? "Đang bảo trì" : "Hoạt động ổn định"}
            </StatusBadge>
          </div>

          <dl className="mt-4 divide-y divide-border/70 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Kho dữ liệu (Store JSON)</dt>
              <dd className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" /> Sẵn sàng
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Dự án đang quản lý</dt>
              <dd className="font-semibold tabular-nums">{systemHealth.totalProjects} dự án</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Cẩm nang xuất bản</dt>
              <dd className="font-semibold tabular-nums">
                {systemHealth.publishedArticles} / {systemHealth.totalArticles} bài
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Gói dịch vụ &amp; Mã KM</dt>
              <dd className="font-semibold tabular-nums">
                {systemHealth.activePlans} gói · {systemHealth.activePromos} mã
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Bộ lọc từ khoá cấm AI</dt>
              <dd className="font-semibold tabular-nums">{systemHealth.bannedKeywordsCount} từ khoá</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-muted">Ngưỡng AI tự duyệt</dt>
              <dd className="font-semibold tabular-nums">{systemHealth.autoApproveMinScore}/100</dd>
            </div>
          </dl>

          {isAdmin && (
            <Link
              href="/admin/cai-dat"
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-2/60 py-2 text-xs font-semibold transition hover:bg-surface-2"
            >
              Mở Cài đặt sàn <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
      </section>

      {/* Pending Work Queues */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Pending Moderation Queue */}
        <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <FileSearch className="size-4 text-brand" /> Tin đăng chờ kiểm duyệt
            </h2>
            <Link href="/admin/kiem-duyet" className="text-xs font-semibold text-brand hover:underline">
              Xử lý tất cả →
            </Link>
          </div>
          {data.pendingListings.length === 0 ? (
            <p className="mt-4 rounded-xl bg-surface-2/60 p-4 text-xs text-muted">
              Tuyệt vời! Hiện không có tin đăng nào tồn đọng trong hàng đợi kiểm duyệt.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border/70">
              {data.pendingListings.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.title}</p>
                    <p className="text-xs text-muted">
                      #{item.id} · {item.district}, {item.city} · {formatListingPrice(item)}
                    </p>
                  </div>
                  <StatusBadge tone="warn">Chờ duyệt</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Open Reports Queue */}
        <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <ShieldAlert className="size-4 text-danger" /> Báo cáo vi phạm cần xử lý
            </h2>
            <Link href="/admin/bao-cao" className="text-xs font-semibold text-brand hover:underline">
              Mở danh sách →
            </Link>
          </div>
          {data.openReports.length === 0 ? (
            <p className="mt-4 rounded-xl bg-surface-2/60 p-4 text-xs text-muted">
              Không có báo cáo vi phạm nào đang mở.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border/70">
              {data.openReports.map((rpt) => (
                <li key={rpt.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{rpt.listingTitle}</p>
                    <p className="text-xs text-danger">{rpt.reason}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {rpt.id} · {formatDate(rpt.createdAt)}
                    </p>
                  </div>
                  <StatusBadge tone="danger">Đang mở</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Pending KYC (Admin) */}
        {isAdmin && (
          <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Users className="size-4 text-brand" /> Hồ sơ CCHN / eKYC chờ duyệt
              </h2>
              <Link href="/admin/moi-gioi" className="text-xs font-semibold text-brand hover:underline">
                Duyệt môi giới →
              </Link>
            </div>
            {data.pendingKycs.length === 0 ? (
              <p className="mt-4 rounded-xl bg-surface-2/60 p-4 text-xs text-muted">
                Tất cả hồ sơ CCHN/eKYC đã được xét duyệt.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border/70">
                {data.pendingKycs.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{k.userName}</p>
                      <p className="text-xs text-muted">
                        CCCD {k.cccdMasked} · {k.licenseNo ?? "Chưa có CCHN"} · {k.company ?? "Độc lập"}
                      </p>
                    </div>
                    <StatusBadge tone="warn">Chờ duyệt</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Open Contacts */}
        <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Inbox className="size-4 text-brand" /> Hộp thư liên hệ chưa phản hồi
            </h2>
            <Link href="/admin/lien-he" className="text-xs font-semibold text-brand hover:underline">
              Mở hộp thư →
            </Link>
          </div>
          {data.openContacts.length === 0 ? (
            <p className="mt-4 rounded-xl bg-surface-2/60 p-4 text-xs text-muted">
              Không còn tin nhắn liên hệ nào chưa phản hồi.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border/70">
              {data.openContacts.map((ct) => (
                <li key={ct.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{ct.topic}</p>
                    <p className="truncate text-xs text-muted">
                      {ct.name} ({ct.phone}) · {ct.message}
                    </p>
                  </div>
                  <StatusBadge tone="info">Mới</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Recent Audit Logs */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Hoạt động quản trị gần đây</h2>
          {isAdmin && (
            <Link href="/admin/nhat-ky" className="text-xs font-semibold text-brand hover:underline">
              Xem toàn bộ nhật ký →
            </Link>
          )}
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng hoạt động quản trị gần đây"
          className="mt-4 overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="pb-2 pr-4 font-semibold">Thời gian</th>
                <th className="pb-2 pr-4 font-semibold">Người thực hiện</th>
                <th className="pb-2 pr-4 font-semibold">Hành động</th>
                <th className="pb-2 font-semibold">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.recentLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 whitespace-nowrap text-muted">
                    {formatDate(log.createdAt)}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap font-semibold">
                    {log.actorName}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">
                      {log.action}
                    </code>
                  </td>
                  <td className="py-2.5 text-muted">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
