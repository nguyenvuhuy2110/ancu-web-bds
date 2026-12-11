import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ShieldOff } from "lucide-react";
import { requireUser } from "@/lib/authz";
import { isPaymentSandboxSimulatorEnabled } from "@/lib/integrations/payment-gateway";
import { readStore } from "@/lib/store";
import { SandboxClient } from "./sandbox-client";

export const metadata: Metadata = {
  title: "Cổng thanh toán Sandbox",
  description: "Mô phỏng cổng thanh toán VNPay / MoMo / ZaloPay Sandbox xác thực chữ ký IPN HMAC.",
  robots: { index: false, follow: false },
};

export default function SandboxPaymentPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  return (
    <div className="min-h-dvh bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <Suspense
          fallback={
            <div className="h-[520px] animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-2" />
          }
        >
          <SandboxGatewayContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function SandboxGatewayContent({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;

  if (!isPaymentSandboxSimulatorEnabled()) {
    return (
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <ShieldOff className="mx-auto size-12 text-danger" />
        <h1 className="mt-4 text-xl font-bold">Cổng mô phỏng Sandbox đã tắt</h1>
        <p className="mt-2 text-sm text-muted">
          Môi trường hiện tại không bật mô phỏng thanh toán cục bộ. Vui lòng sử dụng cổng thanh toán chính thức hoặc Chuyển khoản VietQR.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/bang-gia"
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            Quay lại Bảng giá
          </Link>
          <Link
            href="/tai-khoan/thanh-toan"
            className="rounded-full border border-border bg-surface-2 px-5 py-2.5 text-sm font-semibold hover:bg-background"
          >
            Lịch sử thanh toán
          </Link>
        </div>
      </div>
    );
  }

  const user = await requireUser(`/thanh-toan/sandbox/${encodeURIComponent(orderId)}`);
  const store = readStore();
  const order = store.orders.find((o) => o.id === orderId);

  if (!order) {
    return (
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <AlertTriangle className="mx-auto size-12 text-amber-600 dark:text-amber-400" />
        <h1 className="mt-4 text-xl font-bold">Không tìm thấy đơn hàng</h1>
        <p className="mt-2 text-sm text-muted">
          Mã đơn <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono">{orderId}</code> không tồn tại hoặc đã hết hạn.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/bang-gia"
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            Tạo đơn hàng mới
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = Boolean(order.buyerId && order.buyerId === user.id);
  if (!isOwner && user.role !== "admin") {
    redirect("/forbidden");
  }

  if (order.provider === "vietqr") {
    redirect(`/thanh-toan/ket-qua?orderId=${encodeURIComponent(order.id)}&status=pending&provider=vietqr`);
  }

  if (order.status === "paid") {
    redirect(
      `/thanh-toan/ket-qua?orderId=${encodeURIComponent(order.id)}&status=paid&provider=${encodeURIComponent(order.provider)}&sim=1`,
    );
  }

  return (
    <SandboxClient
      order={{
        id: order.id,
        planName: order.planName,
        buyerName: order.buyerName,
        listingId: order.listingId,
        listingTitle: order.listingTitle,
        provider: order.provider,
        amount: order.amount,
        promoCode: order.promoCode,
      }}
    />
  );
}
