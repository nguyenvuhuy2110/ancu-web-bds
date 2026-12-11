"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, Unlock } from "lucide-react";
import { ADMIN_ROLE_LABEL } from "@/components/admin/admin-nav";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { adminToggleUserLockAction, adminUpdateUserRoleAction } from "@/lib/admin-actions";
import type { AdminUserWithStats } from "@/lib/admin-queries";
import type { UserRole } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import type { KycStatus } from "@/lib/store";

const KYC_META: Record<KycStatus, { label: string; tone: "neutral" | "warn" | "success" | "danger" }> = {
  none: { label: "Chưa xác thực", tone: "neutral" },
  pending: { label: "Chờ duyệt KYC", tone: "warn" },
  verified: { label: "Đã xác thực", tone: "success" },
  rejected: { label: "KYC từ chối", tone: "danger" },
};

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function NguoiDungClient({
  users,
  currentUserId,
}: {
  users: AdminUserWithStats[];
  currentUserId: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleRoleChange(user: AdminUserWithStats, nextRole: UserRole) {
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminUpdateUserRoleAction(user.id, nextRole);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể cập nhật vai trò." });
          return;
        }
        setNotice({
          tone: "success",
          message: `Đã chuyển vai trò của ${user.name} sang ${ADMIN_ROLE_LABEL[nextRole]}.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Bạn không có quyền đổi vai trò tài khoản." });
      }
    });
  }

  function handleToggleLock(user: AdminUserWithStats) {
    const actionText = user.locked ? "mở khoá" : "khoá";
    if (!window.confirm(`Xác nhận ${actionText} tài khoản ${user.name} (${user.phone})?`)) return;
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminToggleUserLockAction(user.id);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể thay đổi trạng thái khoá." });
          return;
        }
        setNotice({
          tone: "success",
          message: res.data?.locked
            ? `Đã khoá tài khoản ${user.name} và thu hồi mọi phiên đăng nhập.`
            : `Đã mở khoá tài khoản ${user.name}.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Thao tác thất bại." });
      }
    });
  }

  const columns: DataTableColumn<AdminUserWithStats>[] = [
    {
      key: "user",
      header: "Thành viên",
      sortValue: (u) => u.name,
      csvHeader: "Họ tên",
      csvValue: (u) => u.name,
      render: (u) => (
        <div className="min-w-[200px]">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{u.name}</span>
            {u.id === currentUserId && <StatusBadge tone="brand">Bạn</StatusBadge>}
          </div>
          <p className="text-xs text-muted">
            {u.phone} {u.email ? `· ${u.email}` : ""}
          </p>
          {(u.company || u.licenseNo) && (
            <p className="mt-0.5 text-[11px] text-muted">
              {u.company} {u.licenseNo ? `· ${u.licenseNo}` : ""}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "phone",
      header: "SĐT",
      sortValue: (u) => u.phone,
      csvHeader: "Số điện thoại",
      csvValue: (u) => u.phone,
      className: "hidden xl:table-cell whitespace-nowrap",
      render: (u) => <span className="whitespace-nowrap font-mono text-xs">{u.phone}</span>,
    },
    {
      key: "role",
      header: "Vai trò",
      sortValue: (u) => u.role,
      csvHeader: "Vai trò",
      csvValue: (u) => ADMIN_ROLE_LABEL[u.role],
      render: (u) => (
        <div suppressHydrationWarning className="relative inline-flex">
          {hydrated ? (
            <select
              id={`user-role-${u.id}`}
              name={`userRole-${u.id}`}
              value={u.role}
              disabled={isPending || u.id === currentUserId}
              aria-label={`Đổi vai trò của ${u.name}`}
              onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              suppressHydrationWarning
              className="h-8 min-w-[144px] rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold outline-none focus:border-brand disabled:opacity-60"
            >
              <option value="user">Khách hàng</option>
              <option value="agent">Môi giới</option>
              <option value="moderator">Kiểm duyệt viên</option>
              <option value="admin">Quản trị viên</option>
            </select>
          ) : (
            <div
              aria-hidden="true"
              className="flex h-8 min-w-[144px] items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-foreground"
            >
              {ADMIN_ROLE_LABEL[u.role]}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "kyc",
      header: "Xác thực & Trạng thái",
      sortValue: (u) => `${u.locked ? "1" : "0"}-${u.kycStatus}`,
      csvHeader: "KYC",
      csvValue: (u) => `${KYC_META[u.kycStatus].label} / ${u.locked ? "Đang khoá" : "Hoạt động"}`,
      render: (u) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={KYC_META[u.kycStatus].tone}>
            {u.kycStatus === "verified" && <ShieldCheck className="size-3" />}
            {KYC_META[u.kycStatus].label}
          </StatusBadge>
          {u.locked && <StatusBadge tone="danger">Đang khoá</StatusBadge>}
        </div>
      ),
    },
    {
      key: "activity",
      header: "Hoạt động",
      sortValue: (u) => u.listingsCount + u.ordersCount,
      csvHeader: "Tin / Lead / Đơn",
      csvValue: (u) => `${u.listingsCount} tin, ${u.leadsCount} lead, ${u.ordersCount} đơn`,
      render: (u) => (
        <div className="whitespace-nowrap text-xs text-muted">
          <p>
            <strong className="text-foreground">{u.listingsCount}</strong> tin ·{" "}
            <strong className="text-foreground">{u.leadsCount}</strong> lead ·{" "}
            <strong className="text-foreground">{u.ordersCount}</strong> đơn
          </p>
          <p className="text-[11px]">Tham gia: {formatDate(u.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (u) => (
        <button
          type="button"
          disabled={isPending || u.id === currentUserId}
          onClick={() => handleToggleLock(u)}
          className={
            u.locked
              ? "inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-45"
              : "inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger/35 bg-danger/8 px-3 text-xs font-semibold text-danger hover:bg-danger/15 disabled:opacity-45"
          }
        >
          {u.locked ? <Unlock className="size-3.5" /> : <Lock className="size-3.5" />}
          <span>{u.locked ? "Mở khoá" : "Khoá"}</span>
        </button>
      ),
    },
  ];

  const filters: DataTableFilter<AdminUserWithStats>[] = [
    {
      key: "role",
      label: "Vai trò",
      getValue: (u) => u.role,
      options: [
        { value: "user", label: "Khách hàng" },
        { value: "agent", label: "Môi giới" },
        { value: "moderator", label: "Kiểm duyệt" },
        { value: "admin", label: "Quản trị" },
      ],
    },
    {
      key: "locked",
      label: "Tình trạng",
      getValue: (u) => (u.locked ? "locked" : "active"),
      options: [
        { value: "active", label: "Đang hoạt động" },
        { value: "locked", label: "Đang bị khoá" },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      <DataTable
        data={users}
        getRowId={(u) => u.id}
        columns={columns}
        filters={filters}
        searchPlaceholder="Tìm theo tên, số điện thoại, email, công ty hoặc số CCHN…"
        searchValue={(u) => `${u.name} ${u.phone} ${u.email ?? ""} ${u.company ?? ""} ${u.licenseNo ?? ""}`}
        csvFilename="nguoi-dung-ancu.csv"
      />
    </div>
  );
}
