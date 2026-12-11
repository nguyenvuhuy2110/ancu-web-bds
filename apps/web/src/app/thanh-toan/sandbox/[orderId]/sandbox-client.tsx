"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { formatVnd } from "@/lib/format";
import type { PaymentProvider } from "@/lib/store";
import { cn } from "@/lib/utils";

interface SandboxOrderSummary {
  id: string;
  planName: string;
  buyerName: string;
  listingId?: string;
  listingTitle?: string;
  provider: PaymentProvider;
  amount: number;
  promoCode?: string;
}

const PROVIDER_BRANDING: Record<
  Exclude<PaymentProvider, "vietqr">,
  {
    title: string;
    subtitle: string;
    algorithm: string;
    headerClass: string;
    badgeClass: string;
  }
> = {
  vnpay: {
    title: "VNPay Sandbox",
    subtitle: "Cổng thanh toán thử nghiệm VNPay v2.1.0 · Thẻ thử nghiệm NCB",
    algorithm: "HMAC-SHA512",
    headerClass: "bg-[#005BAA] text-white",
    badgeClass: "bg-white/15 text-white border-white/25",
  },
  momo: {
    title: "MoMo Sandbox",
    subtitle: "Cổng thanh toán ví điện tử MoMo v2 (Môi trường thử nghiệm)",
    algorithm: "HMAC-SHA256",
    headerClass: "bg-[#A50064] text-white",
    badgeClass: "bg-white/15 text-white border-white/25",
  },
  zalopay: {
    title: "ZaloPay Sandbox",
    subtitle: "Cổng thanh toán thử nghiệm ZaloPay",
    algorithm: "HMAC-SHA512",
    headerClass: "bg-[#0068FF] text-white",
    badgeClass: "bg-white/15 text-white border-white/25",
  },
};

export function SandboxClient({ order }: { order: SandboxOrderSummary }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<"success" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const brand =
    order.provider === "momo"
      ? PROVIDER_BRANDING.momo
      : order.provider === "zalopay"
        ? PROVIDER_BRANDING.zalopay
        : PROVIDER_BRANDING.vnpay;

  async function handleComplete(outcome: "success" | "cancel") {
    setError(null);
    setSubmitting(outcome);
    try {
      const response = await fetch("/api/payments/sandbox/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, outcome }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.ok || !data.redirectUrl) {
        setError(data.error ?? "Không thể hoàn tất giao dịch Sandbox. Vui lòng thử lại.");
        setSubmitting(null);
        return;
      }

      router.push(data.redirectUrl);
    } catch {
      setError("Lỗi kết nối máy chủ Sandbox. Vui lòng thử lại.");
      setSubmitting(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float">
      {/* Header thương hiệu cổng thanh toán */}
      <div className={cn("p-6", brand.headerClass)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold", brand.badgeClass)}>
            <ShieldCheck className="size-3.5" /> Xác thực chữ ký IPN · {brand.algorithm}
          </span>
          <span className="rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
            Mô phỏng thanh toán
          </span>
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{brand.title}</h1>
        <p className="mt-1 text-sm text-white/85">{brand.subtitle}</p>
      </div>

      <div className="space-y-6 p-6">
        {/* Chi tiết đơn hàng */}
        <section aria-label="Thông tin đơn hàng" className="rounded-2xl border border-border bg-surface-2/60 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="text-xs font-medium text-muted">Mã đơn hàng</p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground">{order.id}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-muted">Số tiền thanh toán</p>
              <p className="mt-0.5 text-2xl font-bold text-brand-strong tabular-nums">
                {formatVnd(order.amount)}
              </p>
            </div>
          </div>

          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Gói dịch vụ</dt>
              <dd className="text-right font-semibold text-foreground">{order.planName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Khách hàng</dt>
              <dd className="text-right font-medium text-foreground">{order.buyerName}</dd>
            </div>
            {order.listingTitle && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Tin đăng nâng cấp VIP</dt>
                <dd className="max-w-xs truncate text-right font-medium text-foreground">
                  #{order.listingId} – {order.listingTitle}
                </dd>
              </div>
            )}
            {order.promoCode && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Mã ưu đãi đã áp dụng</dt>
                <dd className="rounded bg-brand-soft px-2 py-0.5 font-mono text-xs font-bold text-brand-strong">
                  {order.promoCode}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Trạng thái hiện tại</dt>
              <dd className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                Chờ thanh toán
              </dd>
            </div>
          </dl>
        </section>

        {/* Thông tin thẻ thử nghiệm NCB VNPay Sandbox */}
        <section
          aria-label="Thông tin thẻ thử nghiệm Sandbox"
          className="rounded-2xl border border-brand/25 bg-brand-soft/35 p-4 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <CreditCard className="size-4 text-brand" />
            <span>Thông tin thẻ thử nghiệm (VNPay Sandbox · Ngân hàng NCB)</span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface px-3 py-2">
              <p className="text-[11px] text-muted">Số thẻ nội địa (NCB)</p>
              <p className="mt-0.5 font-mono text-sm font-bold tracking-wider text-foreground">
                9704198526191432198
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface px-3 py-2">
              <p className="text-[11px] text-muted">Chủ thẻ · Phát hành · OTP</p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                NGUYEN VAN A · 07/15 · OTP: 123456
              </p>
            </div>
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 text-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-brand" />
            <span>
              Khi bấm xác nhận thành công, hệ thống sẽ ký gói tin IPN bằng khóa bí mật {brand.algorithm}, xác minh bằng <code className="font-mono">timingSafeEqual</code> và chỉ nâng cấp tin VIP sau khi chữ ký hợp lệ.
            </span>
          </p>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger"
          >
            {error}
          </div>
        )}

        {/* 2 nút hành động chính */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleComplete("success")}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
          >
            {submitting === "success" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Thanh toán thành công (Gửi IPN xác thực HMAC)
          </button>

          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleComplete("cancel")}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface-2 px-5 text-sm font-semibold text-foreground transition hover:border-danger/40 hover:text-danger disabled:opacity-60"
          >
            {submitting === "cancel" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <XCircle className="size-4" />
            )}
            Huỷ giao dịch
          </button>
        </div>

        <div className="border-t border-border pt-4 text-center">
          <Link
            href="/bang-gia"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Quay lại Bảng giá AnCư
          </Link>
        </div>
      </div>
    </div>
  );
}
