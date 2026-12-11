"use client";

import { useMemo } from "react";
import { ADMIN_ROLE_LABEL } from "@/components/admin/admin-nav";
import { StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { formatDate } from "@/lib/format";
import type { AuditLogRecord } from "@/lib/store";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
  return `${formatDate(iso)} ${time}`;
}

export function NhatKyClient({ logs }: { logs: AuditLogRecord[] }) {
  const actionGroups = useMemo(() => {
    const prefixes = Array.from(new Set(logs.map((l) => l.action.split(".")[0]))).sort();
    return prefixes;
  }, [logs]);

  const actorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      map.set(l.actorId, l.actorName);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [logs]);

  const columns: DataTableColumn<AuditLogRecord>[] = [
    {
      key: "time",
      header: "Thời gian",
      sortValue: (l) => l.createdAt,
      csvHeader: "Thời gian",
      csvValue: (l) => l.createdAt,
      render: (l) => (
        <div className="whitespace-nowrap">
          <p className="font-mono text-xs font-semibold">{formatDateTime(l.createdAt)}</p>
          <p className="font-mono text-[10px] text-muted">{l.id}</p>
        </div>
      ),
    },
    {
      key: "actor",
      header: "Người thực hiện",
      sortValue: (l) => l.actorName,
      csvHeader: "Người thực hiện",
      csvValue: (l) => `${l.actorName} (${l.actorRole})`,
      render: (l) => (
        <div className="whitespace-nowrap">
          <p className="text-xs font-semibold">{l.actorName}</p>
          <StatusBadge
            tone={
              l.actorRole === "admin"
                ? "brand"
                : l.actorRole === "moderator"
                  ? "info"
                  : "neutral"
            }
            className="mt-1"
          >
            {ADMIN_ROLE_LABEL[l.actorRole]}
          </StatusBadge>
        </div>
      ),
    },
    {
      key: "action",
      header: "Hành động",
      sortValue: (l) => l.action,
      csvHeader: "Hành động",
      csvValue: (l) => l.action,
      render: (l) => (
        <div className="whitespace-nowrap">
          <code className="rounded-lg bg-surface-2 px-2 py-1 font-mono text-xs font-semibold text-foreground">
            {l.action}
          </code>
          <p className="mt-1 text-[11px] text-muted">
            {l.targetType} · <span className="font-mono">{l.targetId}</span>
          </p>
        </div>
      ),
    },
    {
      key: "detail",
      header: "Chi tiết thay đổi",
      sortValue: (l) => l.detail,
      csvHeader: "Chi tiết",
      csvValue: (l) => l.detail,
      render: (l) => <p className="max-w-md text-xs leading-relaxed text-foreground/90">{l.detail}</p>,
    },
  ];

  const filters: DataTableFilter<AuditLogRecord>[] = [
    {
      key: "actorRole",
      label: "Vai trò",
      getValue: (l) => l.actorRole,
      options: [
        { value: "admin", label: "Admin" },
        { value: "moderator", label: "Moderator" },
        { value: "agent", label: "Môi giới" },
        { value: "user", label: "Khách hàng" },
      ],
    },
    {
      key: "actorId",
      label: "Tài khoản",
      getValue: (l) => l.actorId,
      options: actorOptions.slice(0, 8),
    },
    {
      key: "actionGroup",
      label: "Nhóm thao tác",
      getValue: (l) => l.action.split(".")[0],
      options: actionGroups.map((g) => ({ value: g, label: g })),
    },
  ];

  return (
    <DataTable
      data={logs}
      getRowId={(l) => l.id}
      columns={columns}
      filters={filters}
      searchPlaceholder="Tìm theo người thực hiện, mã hành động, đối tượng hoặc nội dung chi tiết…"
      searchValue={(l) =>
        `${l.id} ${l.actorName} ${l.actorId} ${l.action} ${l.targetType} ${l.targetId} ${l.detail}`
      }
      csvFilename="nhat-ky-kiem-toan.csv"
      defaultPageSize={25}
    />
  );
}
