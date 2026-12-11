import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  LogIn,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { isDemoSeedEnabled } from "@/lib/config-diagnostics";
import { LISTINGS } from "@/lib/data/listings";
import { formatDate, formatVnd } from "@/lib/format";
import { isPaymentSandboxSimulatorEnabled } from "@/lib/integrations/payment-gateway";
import { readStore, type PaymentProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Kết quả thanh toán",
  description: "Tra cứu trạng thái thanh toán đơn hàng gói VIP, Kim Cương và Môi giới Pro trên AnCư.",
  robots: { index: false, follow: false },
};

const PROVIDER_LABEL: Record<PaymentProvider, string> = {
  vietqr: "Chuyển khoản VietQR 24/7",
  vnpay: "VNPay QR / Thẻ nội địa",
  momo: "Ví điện tử MoMo",
  zalopay: "Ví điện tử ZaloPay",
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export default function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="container-page max-w-3xl py-10">
      <Suspense
        fallback={
          <div className="h-[460px] animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-2" />
        }
      >
        <PaymentResultContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PaymentResultContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await getCurrentUser();

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item) qs.append(k, item);
      }
    } else if (v) {
      qs.set(k, v);
    }
  }
  const currentUrl = qs.size > 0 ? `/thanh-toan/ket-qua?${qs.toString()}` : "/thanh-toan/ket-qua";

  if (!user) {
    return (
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
          <Lock className="size-7" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">
          Đăng nhập để xem kết quả thanh toán
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Vì lý do bảo mật, thông tin chi tiết đơn hàng chỉ hiển thị cho chủ sở hữu đơn hàng hoặc Quản trị viên AnCư.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={`/dang-nhap?next=${encodeURIComponent(currentUrl)}`}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <LogIn className="size-4" /> Đăng nhập để tiếp tục
          </Link>
          <Link
            href="/bang-gia"
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface-2 px-5 text-sm font-semibold text-foreground transition hover:bg-background"
          >
            Quay lại Bảng giá
          </Link>
        </div>
      </div>
    );
  }

  const orderId = firstParam(sp.orderId) || firstParam(sp.vnp_TxnRef);
  const vnpResponseCode = firstParam(sp.vnp_ResponseCode);
  const momoResultCode = firstParam(sp.resultCode);
  const queryStatus = firstParam(sp.status).toLowerCase();
  const queryProvider = firstParam(sp.provider).toLowerCase();
  const isSim = firstParam(sp.sim) === "1";

  const store = readStore();
  const order = orderId ? store.orders.find((o) => o.id === orderId) : undefined;

  if (!order) {
    return (
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
        <AlertTriangle className="mx-auto size-12 text-amber-600 dark:text-amber-400" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Không tìm thấy thông tin đơn hàng</h1>
        <p className="mt-2 text-sm text-muted">
          {orderId ? (
            <>
              Mã đơn hàng <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-foreground">{orderId}</code>{" "}
              không tồn tại trong hệ thống.
            </>
          ) : (
            "Đường dẫn kết quả thiếu mã đơn hàng. Vui lòng kiểm tra trong mục Lịch sử thanh toán."
          )}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/tai-khoan/thanh-toan"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            <Receipt className="size-4" /> Lịch sử thanh toán
          </Link>
          <Link
            href="/bang-gia"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-5 py-2.5 text-sm font-semibold hover:bg-background"
          >
            Quay lại Bảng giá
          </Link>
        </div>
      </div>
    );
  }

  const canViewOrder = order.buyerId === user.id || user.role === "admin";
  if (!canViewOrder) {
    return (
      <div className="rounded-[var(--radius-card)] border border-danger/30 bg-surface p-8 text-center shadow-card">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-danger/10 text-danger">
          <ShieldAlert className="size-7" aria-hidden />
        </span>
        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-danger">
          403 · Truy cập bị từ chối
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight">
          Bạn không có quyền xem đơn hàng này
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Đơn hàng này thuộc về tài khoản khác. Vui lòng kiểm tra các đơn hàng của bạn trong mục Lịch sử thanh toán.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/tai-khoan/thanh-toan"
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <Receipt className="size-4" /> Lịch sử thanh toán của tôi
          </Link>
          <Link
            href="/bang-gia"
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface-2 px-5 text-sm font-semibold text-foreground transition hover:bg-background"
          >
            Quay lại Bảng giá
          </Link>
        </div>
      </div>
    );
  }

  const targetListing = order.listingId
    ? store.customListings.find((l) => l.id === order.listingId) ??
      (isDemoSeedEnabled() ? LISTINGS.find((l) => l.id === order.listingId) : undefined)
    : undefined;

  const isCancelledOrFailed =
    order.status === "pending" &&
    (queryStatus === "cancelled" ||
      queryStatus === "failed" ||
      (Boolean(vnpResponseCode) && vnpResponseCode !== "00") ||
      (Boolean(momoResultCode) && momoResultCode !== "0"));

  const isVietQrPending =
    order.status === "pending" && !isCancelledOrFailed && (order.provider === "vietqr" || queryProvider === "vietqr");

  const simulatorEnabled = isPaymentSandboxSimulatorEnabled();
  const transferMemo = `ANCU ${order.id}`;

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
      {/* Banner trạng thái thực tế từ Store */}
      {order.status === "paid" ? (
        <div className="border-b border-emerald-500/20 bg-emerald-500/10 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
              <CheckCircle2 className="size-3.5" /> Đã thanh toán
            </span>
            {isSim && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                <ShieldCheck className="size-3.5" /> Xác thực IPN Sandbox (HMAC)
              </span>
            )}
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
            Đã thanh toán &amp; kích hoạt VIP
          </h1>
          <p className="mt-2 text-sm text-muted">
            Đơn hàng <strong className="font-mono text-foreground">{order.id}</strong> đã được xác nhận thanh toán thành công qua{" "}
            <strong className="text-foreground">{PROVIDER_LABEL[order.provider]}</strong>.
            {order.listingTitle
              ? ` Tin đăng "${order.listingTitle}" đã được nâng cấp lên gói VIP và hiển thị ưu tiên.`
              : " Quyền lợi gói dịch vụ của bạn đã được kích hoạt trên tài khoản."}
          </p>
        </div>
      ) : order.status === "refunded" ? (
        <div className="border-b border-border bg-surface-2/80 p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-danger">
            <RotateCcw className="size-3.5" /> Đã hoàn tiền
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
            Đơn hàng đã được hoàn tiền
          </h1>
          <p className="mt-2 text-sm text-muted">
            Đơn hàng <strong className="font-mono text-foreground">{order.id}</strong> đã được Quản trị viên xử lý hoàn tiền
            {order.refundedAt ? ` vào ngày ${formatDate(order.refundedAt)}` : ""}.
          </p>
        </div>
      ) : isVietQrPending ? (
        <div className="border-b border-amber-500/25 bg-amber-500/10 p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3 py-1 text-xs font-semibold text-white">
            <Clock className="size-3.5" /> Chờ xác nhận chuyển khoản
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
            Đang chờ xác nhận chuyển khoản VietQR
          </h1>
          <p className="mt-2 text-sm text-muted">
            Đơn hàng <strong className="font-mono text-foreground">{order.id}</strong> đã được khởi tạo ở trạng thái{" "}
            <strong className="text-foreground">Chờ thanh toán</strong>. Vui lòng chuyển khoản đúng số tiền và nội dung bên dưới để Quản trị viên AnCư đối soát và kích hoạt VIP.
          </p>
        </div>
      ) : (
        <div className="border-b border-danger/25 bg-danger/10 p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-danger px-3 py-1 text-xs font-semibold text-white">
            <XCircle className="size-3.5" /> Chưa thanh toán
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
            Giao dịch chưa hoàn tất
          </h1>
          <p className="mt-2 text-sm text-muted">
            Đơn hàng <strong className="font-mono text-foreground">{order.id}</strong> vẫn đang ở trạng thái{" "}
            <strong className="text-foreground">Chờ thanh toán</strong> và gói VIP chưa được kích hoạt.
            {vnpResponseCode && vnpResponseCode !== "00" && ` (Mã phản hồi VNPay: ${vnpResponseCode})`}
            {momoResultCode && momoResultCode !== "0" && ` (Mã phản hồi MoMo: ${momoResultCode})`}
          </p>
        </div>
      )}

      <div className="space-y-6 p-6 sm:p-8">
        {/* Hướng dẫn chuyển khoản VietQR khi đơn VietQR đang pending */}
        {isVietQrPending && (
          <section
            aria-label="Thông tin chuyển khoản VietQR"
            className="flex flex-col items-center gap-5 rounded-2xl border border-brand/30 bg-brand-soft/30 p-5 sm:flex-row"
          >
            <div className="grid size-32 shrink-0 place-items-center rounded-2xl border border-border bg-white p-3 text-black shadow-card">
              <QrCode className="size-24 stroke-[1.35]" aria-hidden />
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">
                Thông tin chuyển khoản VietQR 24/7
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                <p>
                  <span className="text-muted">Ngân hàng:</span> <strong>Techcombank</strong>
                </p>
                <p>
                  <span className="text-muted">Số tài khoản:</span>{" "}
                  <strong className="font-mono">1903 6868 2688 88</strong>
                </p>
                <p className="sm:col-span-2">
                  <span className="text-muted">Chủ tài khoản:</span>{" "}
                  <strong>CONG TY CP CONG NGHE BDS ANCU</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-muted">Nội dung chuyển khoản bắt buộc:</span>
                <code className="rounded-lg border border-brand/30 bg-surface px-2.5 py-1 font-mono text-sm font-bold text-brand-strong">
                  {transferMemo}
                </code>
              </div>
              <p className="text-xs text-muted">
                Sau khi chuyển khoản đúng nội dung <strong className="font-mono text-foreground">{transferMemo}</strong>, Quản trị viên sẽ xác nhận tại hệ thống đối soát và tự động gửi email biên lai.
              </p>
            </div>
          </section>
        )}

        {/* Chi tiết đơn hàng */}
        <section aria-label="Chi tiết đơn hàng" className="rounded-2xl border border-border bg-surface-2/50 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Chi tiết giao dịch</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
              <dt className="text-muted">Mã đơn hàng</dt>
              <dd className="font-mono font-bold text-foreground">{order.id}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
              <dt className="text-muted">Gói dịch vụ</dt>
              <dd className="text-right font-semibold text-foreground">{order.planName}</dd>
            </div>
            {order.listingTitle && (
              <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
                <dt className="text-muted">Tin đăng áp dụng</dt>
                <dd className="max-w-md truncate text-right font-medium text-foreground">
                  #{order.listingId} – {order.listingTitle}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
              <dt className="text-muted">Phương thức thanh toán</dt>
              <dd className="text-right font-medium text-foreground">{PROVIDER_LABEL[order.provider]}</dd>
            </div>
            {order.promoCode && (
              <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
                <dt className="text-muted">Mã khuyến mãi</dt>
                <dd className="rounded bg-brand-soft px-2 py-0.5 font-mono text-xs font-bold text-brand-strong">
                  {order.promoCode}
                </dd>
              </div>
            )}
            {order.providerRef && (
              <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
                <dt className="text-muted">Mã đối soát / giao dịch</dt>
                <dd className="font-mono text-xs font-semibold text-foreground">{order.providerRef}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
              <dt className="text-muted">Thời điểm tạo đơn</dt>
              <dd className="text-foreground">{formatDate(order.createdAt)}</dd>
            </div>
            {order.paidAt && (
              <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-2.5">
                <dt className="text-muted">Thời điểm xác nhận thanh toán</dt>
                <dd className="text-foreground">{formatDate(order.paidAt)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 pt-1 text-base font-bold">
              <dt className="text-foreground">Số tiền thanh toán</dt>
              <dd className="text-xl text-brand-strong tabular-nums">{formatVnd(order.amount)}</dd>
            </div>
          </dl>
        </section>

        {/* Điều hướng tiếp theo */}
        <div className="flex flex-wrap items-center gap-3">
          {order.status === "paid" && targetListing && (
            <Link
              href={`/bat-dong-san/${targetListing.slug}`}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              <Crown className="size-4" /> Xem tin đã nâng cấp VIP
            </Link>
          )}

          {order.status === "pending" && order.provider !== "vietqr" && simulatorEnabled && (
            <Link
              href={`/thanh-toan/sandbox/${encodeURIComponent(order.id)}`}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              <RefreshCw className="size-4" /> Thử thanh toán lại (Sandbox)
            </Link>
          )}

          <Link
            href="/tai-khoan/thanh-toan"
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface-2 px-5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
          >
            <Receipt className="size-4" /> Lịch sử thanh toán
          </Link>

          <Link
            href="/bang-gia"
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground"
          >
            Về bảng giá <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
