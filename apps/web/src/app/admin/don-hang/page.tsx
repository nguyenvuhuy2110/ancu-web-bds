import type { Metadata } from "next";
import { Suspense } from "react";
import { Clock, CreditCard, RotateCcw, Wallet } from "lucide-react";
import { ADMIN_ROLE_LABEL } from "@/components/admin/admin-nav";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminOrders, getAdminUsers } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { formatVnd } from "@/lib/format";
import type { PaymentProvider } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DonHangClient, type OrderBuyerMeta } from "./don-hang-client";

export const metadata: Metadata = {
  title: "Đơn hàng & Hoàn tiền",
};

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminOrdersContent />
    </Suspense>
  );
}

async function AdminOrdersContent() {
  await requireRole(["admin"], "/admin/don-hang");
  const [{ orders }, users] = await Promise.all([getAdminOrders(), getAdminUsers()]);

  const buyerMeta: Record<string, OrderBuyerMeta> = {};
  for (const u of users) {
    buyerMeta[u.id] = {
      phone: u.phone,
      email: u.email,
      roleLabel: ADMIN_ROLE_LABEL[u.role],
    };
  }

  const byProvider: Record<PaymentProvider, { count: number; amount: number }> = {
    vietqr: { count: 0, amount: 0 },
    vnpay: { count: 0, amount: 0 },
    momo: { count: 0, amount: 0 },
    zalopay: { count: 0, amount: 0 },
  };

  let totalPaidVnd = 0;
  let paidCount = 0;
  let totalPendingVnd = 0;
  let pendingCount = 0;
  let totalRefundedVnd = 0;
  let refundedCount = 0;

  for (const order of orders) {
    if (order.status === "paid") {
      totalPaidVnd += order.amount;
      paidCount += 1;
      byProvider[order.provider].count += 1;
      byProvider[order.provider].amount += order.amount;
    } else if (order.status === "pending") {
      totalPendingVnd += order.amount;
      pendingCount += 1;
    } else if (order.status === "refunded") {
      totalRefundedVnd += order.amount;
      refundedCount += 1;
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Kinh doanh · Đối soát doanh thu (Chỉ Admin)"
        title="Đơn hàng & Hoàn tiền"
        description="Theo dõi giao dịch theo từng cổng thanh toán (VietQR, VNPay, MoMo, ZaloPay), xác nhận chuyển khoản VietQR, xử lý hoàn tiền có audit log và xuất báo cáo CSV."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Doanh thu thực thu",
            value: formatVnd(totalPaidVnd),
            sublabel: `${paidCount} đơn đã thanh toán`,
            icon: <Wallet className="size-5" />,
            toneClass: "bg-brand-soft text-brand-strong",
          },
          {
            label: "Chờ thanh toán",
            value: formatVnd(totalPendingVnd),
            sublabel: `${pendingCount} đơn chờ đối soát`,
            icon: <Clock className="size-5" />,
            toneClass:
              pendingCount > 0
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-surface-2 text-foreground",
          },
          {
            label: "Tổng đã hoàn tiền",
            value: formatVnd(totalRefundedVnd),
            sublabel: `${refundedCount} đơn hoàn tiền`,
            icon: <RotateCcw className="size-5" />,
            toneClass:
              refundedCount > 0 ? "bg-danger/12 text-danger" : "bg-surface-2 text-foreground",
          },
          {
            label: "Thực thu theo cổng",
            value: formatVnd(
              byProvider.vietqr.amount +
                byProvider.vnpay.amount +
                byProvider.momo.amount +
                byProvider.zalopay.amount,
            ),
            sublabel: `VietQR: ${byProvider.vietqr.count} · VNPay: ${byProvider.vnpay.count} · MoMo: ${byProvider.momo.count}`,
            icon: <CreditCard className="size-5" />,
            toneClass: "bg-surface-2 text-foreground",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="flex h-full flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
          >
            <div className="flex min-h-10 items-start justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {card.label}
              </p>
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl",
                  card.toneClass,
                )}
              >
                {card.icon}
              </span>
            </div>
            <div className="flex flex-1 flex-col justify-between">
              <p className="text-2xl font-bold tracking-tight tabular-nums">{card.value}</p>
              <p className="mt-1.5 text-xs text-muted">{card.sublabel}</p>
            </div>
          </div>
        ))}
      </div>

      <DonHangClient orders={orders} buyerMeta={buyerMeta} />
    </div>
  );
}
