"use client";

import { useState } from "react";
import Link from "next/link";
import { CreditCard, FileText, Printer, Sparkles, X } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { formatDate, formatVnd } from "@/lib/format";
import type { OrderRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const PROVIDER_LABEL: Record<OrderRecord["provider"], string> = {
  vietqr: "VietQR (Chuyển khoản nhanh)",
  vnpay: "VNPay QR / Thẻ nội địa",
  momo: "Ví MoMo",
  zalopay: "Ví ZaloPay",
};

export function BillingClient({
  orders,
  user,
}: {
  orders: OrderRecord[];
  user: SessionUser;
}) {
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  const paidOrders = orders.filter((o) => o.status === "paid");
  const pendingOrders = orders.filter((o) => o.status === "pending");
  const refundedOrders = orders.filter((o) => o.status === "refunded");
  const totalSpent = paidOrders.reduce((sum, o) => sum + o.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lịch sử thanh toán &amp; Hoá đơn</h1>
          <p className="mt-1 text-sm text-muted">
            Theo dõi các gói VIP, Kim Cương và Môi giới Pro đã mua cùng hoá đơn VAT điện tử.
          </p>
        </div>
        <Link
          href="/bang-gia"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
        >
          <Sparkles className="size-4" /> Nâng cấp gói dịch vụ
        </Link>
      </div>

      {/* Tổng quan chi tiêu */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Tổng chi tiêu đã thanh toán</p>
          <p className="mt-1.5 text-2xl font-bold text-brand-strong">{formatVnd(totalSpent)}</p>
          <p className="mt-1 text-xs text-muted">{paidOrders.length} giao dịch thành công</p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Tổng số đơn hàng</p>
          <p className="mt-1.5 text-2xl font-bold">{orders.length}</p>
          <p className="mt-1 text-xs text-muted">
            {pendingOrders.length > 0
              ? `${pendingOrders.length} đơn đang chờ thanh toán`
              : "Lưu trữ đối soát vĩnh viễn"}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Hoàn tiền</p>
          <p className="mt-1.5 text-2xl font-bold">{refundedOrders.length}</p>
          <p className="mt-1 text-xs text-muted">Theo quy định hỗ trợ hoàn huỷ</p>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-16 text-center">
          <CreditCard className="mx-auto size-8 text-muted" />
          <p className="mt-3 font-semibold">Bạn chưa có giao dịch thanh toán nào</p>
          <p className="mt-1 text-sm text-muted">
            Khám phá các gói VIP Nổi bật, Kim Cương + AI Video hoặc Môi giới Pro để tăng tốc độ chốt giao dịch.
          </p>
          <Link
            href="/bang-gia"
            className="mt-5 inline-flex rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            Xem bảng giá dịch vụ
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-surface-2/60 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="p-4">Mã đơn</th>
                  <th className="p-4">Gói dịch vụ</th>
                  <th className="p-4">Cổng TT</th>
                  <th className="p-4">Trạng thái</th>
                  <th className="p-4">Số tiền</th>
                  <th className="p-4">Ngày GD</th>
                  <th className="p-4 text-right">Hoá đơn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-surface-2/40">
                    <td className="p-4 font-mono text-xs font-semibold">{order.id}</td>
                    <td className="p-4">
                      <p className="font-semibold">{order.planName}</p>
                      {order.listingTitle && (
                        <p className="line-clamp-1 text-xs text-muted">Tin: {order.listingTitle}</p>
                      )}
                      {order.promoCode && (
                        <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 font-mono text-[10px] font-bold text-brand-strong">
                          Mã: {order.promoCode}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-xs font-semibold uppercase text-muted">
                      {order.provider}
                    </td>
                    <td className="p-4">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          order.status === "paid"
                            ? "bg-brand-soft text-brand-strong"
                            : order.status === "pending"
                              ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : "bg-danger/15 text-danger",
                        )}
                      >
                        {order.status === "paid"
                          ? "Đã thanh toán"
                          : order.status === "pending"
                            ? "Chờ thanh toán"
                            : "Đã hoàn tiền"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-4 font-bold text-brand-strong">
                      {formatVnd(order.amount)}
                    </td>
                    <td className="whitespace-nowrap p-4 text-xs text-muted">
                      {formatDate(order.createdAt)}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:border-brand hover:text-brand-strong"
                      >
                        <FileText className="size-3.5" /> Hoá đơn
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal xem trước & in hoá đơn VAT điện tử */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Hoá đơn điện tử ${selectedOrder.id}`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-float">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  Hoá đơn điện tử (e-Invoice)
                </p>
                <h2 className="mt-1 text-xl font-bold">Mã đơn {selectedOrder.id}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Đóng hoá đơn"
                data-print-hide
                className="grid size-8 place-items-center rounded-full border border-border text-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 rounded-2xl bg-surface-2/70 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted">Đơn vị cung cấp dịch vụ</p>
                  <p className="mt-0.5 font-semibold">Công ty CP Công nghệ BĐS AnCư</p>
                  <p className="text-xs text-muted">
                    MST: 0318 686 826 · 68 Nguyễn Huệ, P. Bến Nghé, Quận 1, TP.HCM
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Khách hàng</p>
                  <p className="mt-0.5 font-semibold">{selectedOrder.buyerName}</p>
                  <p className="text-xs text-muted">
                    {user.phone}
                    {user.company ? ` · ${user.company}` : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-y border-border py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Dịch vụ</span>
                  <span className="text-right font-semibold">{selectedOrder.planName}</span>
                </div>
                {selectedOrder.listingTitle && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Tin áp dụng</span>
                    <span className="max-w-xs truncate text-right font-medium">
                      {selectedOrder.listingTitle}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Phương thức thanh toán</span>
                  <span className="font-medium">{PROVIDER_LABEL[selectedOrder.provider]}</span>
                </div>
                {selectedOrder.promoCode && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Mã ưu đãi</span>
                    <span className="font-mono font-semibold text-brand-strong">
                      {selectedOrder.promoCode}
                    </span>
                  </div>
                )}
                {selectedOrder.providerRef && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Mã đối soát</span>
                    <span className="font-mono text-xs font-semibold">{selectedOrder.providerRef}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Ngày phát hành</span>
                  <span>{formatDate(selectedOrder.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Trạng thái</span>
                  <span className="font-semibold">
                    {selectedOrder.status === "paid"
                      ? "Đã thanh toán (Bao gồm VAT)"
                      : selectedOrder.status === "pending"
                        ? "Chờ thanh toán (Chưa kích hoạt)"
                        : `Đã hoàn tiền${selectedOrder.refundedAt ? ` (${formatDate(selectedOrder.refundedAt)})` : ""}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-base font-bold">
                <span>Tổng cộng thanh toán</span>
                <span className="text-xl text-brand-strong">{formatVnd(selectedOrder.amount)}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2" data-print-hide>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-surface-2"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
              >
                <Printer className="size-4" /> In / Lưu PDF hoá đơn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
