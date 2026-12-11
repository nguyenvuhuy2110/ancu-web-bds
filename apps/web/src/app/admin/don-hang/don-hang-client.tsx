"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { adminConfirmOrderAction, adminRefundOrderAction } from "@/lib/admin-actions";
import { formatDate, formatVnd } from "@/lib/format";
import type { OrderRecord, PaymentProvider } from "@/lib/store";

const PROVIDER_LABEL: Record<PaymentProvider, string> = {
  vietqr: "VietQR",
  vnpay: "VNPay",
  momo: "MoMo",
  zalopay: "ZaloPay",
};

const STATUS_META: Record<
  OrderRecord["status"],
  { label: string; tone: "success" | "warn" | "danger" }
> = {
  paid: { label: "Đã thanh toán", tone: "success" },
  pending: { label: "Chờ thanh toán", tone: "warn" },
  refunded: { label: "Đã hoàn tiền", tone: "danger" },
};

export interface OrderBuyerMeta {
  phone?: string;
  email?: string;
  roleLabel?: string;
}

export function DonHangClient({
  orders,
  buyerMeta,
}: {
  orders: OrderRecord[];
  buyerMeta?: Record<string, OrderBuyerMeta>;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirm(order: OrderRecord) {
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminConfirmOrderAction(order.id);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Xác nhận thanh toán thất bại." });
          return;
        }
        setNotice({
          tone: "success",
          message: `Đã xác nhận nhận tiền cho đơn ${order.id} (${formatVnd(order.amount)})${order.listingId ? ` và nâng cấp VIP tin #${order.listingId}` : ""}.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không có quyền xác nhận đơn hàng." });
      }
    });
  }

  function handleRefund(order: OrderRecord) {
    const reason = window.prompt(
      `Nhập lý do hoàn tiền cho đơn ${order.id} (${formatVnd(order.amount)}):`,
      "Khách hàng yêu cầu huỷ gói / đối soát giao dịch",
    );
    if (reason === null) return;

    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminRefundOrderAction(order.id, reason);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Hoàn tiền thất bại." });
          return;
        }
        setNotice({
          tone: "success",
          message: `Đã hoàn tiền đơn hàng ${order.id} (${formatVnd(order.amount)}) và ghi nhật ký kiểm toán.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không có quyền hoàn tiền đơn hàng." });
      }
    });
  }

  const columns: DataTableColumn<OrderRecord>[] = [
    {
      key: "id",
      header: "Mã đơn hàng",
      sortValue: (o) => o.id,
      csvHeader: "Mã đơn",
      csvValue: (o) => o.id,
      render: (o) => (
        <div className="whitespace-nowrap">
          <p className="font-mono text-xs font-bold">{o.id}</p>
          <p className="text-[11px] text-muted">{formatDate(o.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Gói dịch vụ & Tin áp dụng",
      sortValue: (o) => o.planName,
      csvHeader: "Gói dịch vụ",
      csvValue: (o) => o.planName,
      render: (o) => (
        <div className="min-w-[150px] max-w-[185px] xl:max-w-[230px]">
          <p className="truncate font-semibold" title={o.planName}>
            {o.planName}
          </p>
          {o.listingTitle && (
            <p className="truncate text-xs text-muted" title={`Tin #${o.listingId}: ${o.listingTitle}`}>
              Tin #{o.listingId}: {o.listingTitle}
            </p>
          )}
          {o.promoCode && (
            <span className="mt-1 inline-block rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-strong">
              Mã KM: {o.promoCode}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "buyer",
      header: "Khách hàng",
      sortValue: (o) => o.buyerName,
      csvHeader: "Khách hàng",
      csvValue: (o) => o.buyerName,
      render: (o) => {
        const meta = o.buyerId ? buyerMeta?.[o.buyerId] : undefined;
        const subtitle = meta?.phone
          ? meta.roleLabel
            ? `${meta.roleLabel} · ${meta.phone}`
            : meta.phone
          : (meta?.email ??
            meta?.roleLabel ??
            (o.buyerId?.startsWith("ag-") ? "Môi giới" : o.buyerId ? "Khách hàng" : undefined));
        const tooltip = [meta?.roleLabel, meta?.phone, meta?.email].filter(Boolean).join(" · ");
        return (
          <div className="max-w-[160px]">
            <p className="truncate font-semibold" title={o.buyerName}>
              {o.buyerName}
            </p>
            {subtitle && (
              <p className="truncate text-[11px] text-muted" title={tooltip || subtitle}>
                {subtitle}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "provider",
      header: "Cổng TT",
      sortValue: (o) => o.provider,
      csvHeader: "Cổng thanh toán",
      csvValue: (o) => PROVIDER_LABEL[o.provider],
      render: (o) => <StatusBadge tone="info">{PROVIDER_LABEL[o.provider]}</StatusBadge>,
    },
    {
      key: "amount",
      header: "Số tiền",
      align: "right",
      sortValue: (o) => o.amount,
      csvHeader: "Số tiền (VND)",
      csvValue: (o) => o.amount,
      render: (o) => (
        <span className="font-bold whitespace-nowrap tabular-nums">{formatVnd(o.amount)}</span>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (o) => o.status,
      csvHeader: "Trạng thái",
      csvValue: (o) => STATUS_META[o.status].label,
      render: (o) => {
        const meta = STATUS_META[o.status];
        return (
          <div className="space-y-0.5">
            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
            {o.providerRef && (
              <p className="max-w-[130px] truncate font-mono text-[10px] text-muted" title={o.providerRef}>
                Ref: {o.providerRef}
              </p>
            )}
            {o.paidAt && o.status === "paid" && (
              <p className="text-[11px] text-muted">Thu: {formatDate(o.paidAt)}</p>
            )}
            {o.refundedAt && (
              <p className="text-[11px] text-muted">Hoàn: {formatDate(o.refundedAt)}</p>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (o) =>
        o.status === "pending" ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleConfirm(o)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-brand/35 bg-brand-soft/60 px-2.5 text-xs font-semibold text-brand-strong hover:bg-brand hover:text-white disabled:opacity-50"
          >
            <CheckCircle2 className="size-3.5 shrink-0" /> Xác nhận đã nhận tiền
          </button>
        ) : o.status === "paid" ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleRefund(o)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-danger/35 bg-danger/8 px-2.5 text-xs font-semibold text-danger hover:bg-danger/15 disabled:opacity-50"
          >
            <RotateCcw className="size-3.5 shrink-0" /> Hoàn tiền
          </button>
        ) : (
          <span className="whitespace-nowrap text-xs text-muted">Đã hoàn</span>
        ),
    },
  ];

  const filters: DataTableFilter<OrderRecord>[] = [
    {
      key: "provider",
      label: "Cổng TT",
      getValue: (o) => o.provider,
      options: [
        { value: "vietqr", label: "VietQR" },
        { value: "vnpay", label: "VNPay" },
        { value: "momo", label: "MoMo" },
        { value: "zalopay", label: "ZaloPay" },
      ],
    },
    {
      key: "status",
      label: "Trạng thái",
      getValue: (o) => o.status,
      options: [
        { value: "pending", label: "Chờ thanh toán" },
        { value: "paid", label: "Đã thanh toán" },
        { value: "refunded", label: "Đã hoàn tiền" },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      <DataTable
        data={orders}
        getRowId={(o) => o.id}
        columns={columns}
        filters={filters}
        searchPlaceholder="Tìm mã đơn, khách hàng, gói dịch vụ, mã KM…"
        searchValue={(o) => {
          const meta = o.buyerId ? buyerMeta?.[o.buyerId] : undefined;
          return `${o.id} ${o.buyerName} ${meta?.phone ?? ""} ${meta?.email ?? ""} ${o.planName} ${o.listingTitle ?? ""} ${o.promoCode ?? ""}`;
        }}
        csvFilename="don-hang-ancu.csv"
      />
    </div>
  );
}
