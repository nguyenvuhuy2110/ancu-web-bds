"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CreditCard,
  Crown,
  Loader2,
  LogIn,
  QrCode,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { createOrderAction } from "@/lib/actions";
import { formatVnd } from "@/lib/format";
import type { PaymentGatewayStatus } from "@/lib/integrations/payment-gateway";
import type { PaymentProvider, PromoCodeRecord, ServicePlanRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const PROVIDERS: {
  id: PaymentProvider;
  name: string;
  desc: string;
  protocol: string;
}[] = [
  { id: "vietqr", name: "VietQR 24/7", desc: "Chuyển khoản nhanh · Admin xác nhận", protocol: "Chuyển khoản ngân hàng theo mã đơn" },
  { id: "vnpay", name: "VNPay QR", desc: "Thẻ nội địa / Visa / Mastercard", protocol: "VNPay v2.1.0 · HMAC-SHA512 IPN" },
  { id: "momo", name: "Ví MoMo", desc: "Thanh toán 1 chạm qua app MoMo", protocol: "MoMo v2 · HMAC-SHA256 IPN" },
  { id: "zalopay", name: "ZaloPay", desc: "Thanh toán qua cổng ZaloPay", protocol: "Sandbox · HMAC-SHA512 IPN" },
];

const DEFAULT_GATEWAY_STATUS: PaymentGatewayStatus = {
  vietqr: { configured: true, mode: "ready" },
  vnpay: { configured: false, mode: "sandbox" },
  momo: { configured: false, mode: "sandbox" },
  zalopay: { configured: false, mode: "demo" },
};

function getGatewayBadge(provider: PaymentProvider, status: PaymentGatewayStatus): {
  label: string;
  tone: "live" | "sandbox" | "demo";
} {
  if (provider === "vietqr") {
    return { label: "Sẵn sàng 24/7", tone: "live" };
  }
  if (provider === "vnpay") {
    if (status.vnpay.configured && status.vnpay.mode === "live") return { label: "VNPay Live", tone: "live" };
    if (status.vnpay.configured) return { label: "VNPay Sandbox", tone: "sandbox" };
    return { label: "Sandbox IPN", tone: "sandbox" };
  }
  if (provider === "momo") {
    if (status.momo.configured && status.momo.mode === "live") return { label: "MoMo Live", tone: "live" };
    if (status.momo.configured) return { label: "MoMo Sandbox", tone: "sandbox" };
    return { label: "Sandbox IPN", tone: "sandbox" };
  }
  return { label: "Demo", tone: "demo" };
}

const noopSubscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

function useIsMounted(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientMounted, getServerMounted);
}

export function PricingCheckout({
  listings,
  plans,
  promoCodes,
  gatewayStatus = DEFAULT_GATEWAY_STATUS,
  isSignedIn = false,
  isAdmin = false,
  initialListingId,
}: {
  listings: { id: string; title: string; tier: "vip" | "standard"; district: string }[];
  plans: ServicePlanRecord[];
  promoCodes: PromoCodeRecord[];
  gatewayStatus?: PaymentGatewayStatus;
  isSignedIn?: boolean;
  isAdmin?: boolean;
  initialListingId?: string;
}) {
  const router = useRouter();
  const mounted = useIsMounted();
  const [selectedPlan, setSelectedPlan] = useState<ServicePlanRecord | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>("vietqr");
  const [listingId, setListingId] = useState<string>(
    (initialListingId && listings.some((l) => l.id === initialListingId) ? initialListingId : undefined) ??
      listings.find((l) => l.tier === "standard")?.id ??
      listings[0]?.id ??
      "",
  );
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<PromoCodeRecord | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!selectedPlan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedPlan(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedPlan]);

  function openCheckout(plan: ServicePlanRecord) {
    setPromoInput("");
    setAppliedPromo(null);
    setPromoError(null);
    setCheckoutError(null);
    setRequiresAuth(false);
    setSelectedPlan(plan);
  }

  function applyPromo(rawCode?: string) {
    const code = (rawCode ?? promoInput).trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      setPromoError(null);
      return;
    }
    const found = promoCodes.find((p) => p.code.toUpperCase() === code && p.active && p.uses < p.maxUses);
    if (!found) {
      setAppliedPromo(null);
      setPromoError("Mã khuyến mãi không hợp lệ hoặc đã hết lượt sử dụng.");
      return;
    }
    setPromoInput(found.code);
    setAppliedPromo(found);
    setPromoError(null);
  }

  const discountAmount =
    selectedPlan && appliedPromo ? Math.round((selectedPlan.price * appliedPromo.discountPercent) / 100) : 0;
  const finalPrice = selectedPlan ? Math.max(0, selectedPlan.price - discountAmount) : 0;
  const selectedProviderMeta = PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0];
  const selectedBadge = getGatewayBadge(provider, gatewayStatus);

  return (
    <>
      {promoCodes.length > 0 && (
        <div className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-muted">
            <Tag className="size-3.5 text-brand" /> Mã ưu đãi đang mở:
          </span>
          {promoCodes.map((c) => (
            <span
              key={c.code}
              className="rounded-full border border-brand/30 bg-brand-soft/50 px-3 py-1 font-mono font-semibold text-brand-strong"
            >
              {c.code} (-{c.discountPercent}%)
            </span>
          ))}
        </div>
      )}

      <div className="mt-10 grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const featured = p.id === "vip-7d";
          return (
            <article
              key={p.id}
              className={cn(
                "relative flex h-full flex-col rounded-[var(--radius-card)] border p-6 shadow-card",
                featured ? "border-brand bg-brand-soft/35 ring-1 ring-brand/40" : "border-border bg-surface",
              )}
            >
              <div className="mb-3 flex min-h-[28px] items-center">
                {p.badge && (
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-brand px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                    <Crown className="size-3" /> {p.badge}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold">{p.name}</h2>
              <p className="mt-1 min-h-[2.25rem] text-xs leading-relaxed text-muted">{p.tagline}</p>

              <div className="mt-5 border-y border-border py-4">
                <p className="text-3xl font-bold tracking-tight">
                  {p.price === 0 ? "Miễn phí" : formatVnd(p.price)}
                </p>
                <p className="mt-0.5 text-xs text-muted">Chu kỳ {p.period} · Đã gồm VAT</p>
              </div>

              <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand" />
                    <span className="text-foreground/90">{f}</span>
                  </li>
                ))}
              </ul>

              {p.price === 0 ? (
                <Link
                  href="/dang-tin"
                  className="mt-6 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full border border-border bg-surface text-sm font-semibold transition hover:bg-surface-2"
                >
                  Đăng tin ngay <ArrowRight className="size-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openCheckout(p)}
                  className={cn(
                    "mt-6 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition",
                    featured
                      ? "bg-brand text-white hover:bg-brand-strong"
                      : "bg-foreground text-background hover:opacity-90",
                  )}
                >
                  <CreditCard className="size-4" /> Chọn gói này
                </button>
              )}
            </article>
          );
        })}
      </div>

      {/* Hộp thoại Thanh toán — portal ra document.body để tránh bị kẹt trong ancestor transform (ScrollReveal) */}
      {mounted &&
        selectedPlan &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Thanh toán ${selectedPlan.name}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
            onClick={() => setSelectedPlan(null)}
          >
            <div
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">Khởi tạo đơn hàng &amp; Thanh toán an toàn</p>
                <h2 className="mt-1 text-xl font-bold">{selectedPlan.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                aria-label="Đóng"
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {selectedPlan.appliesToListing && (
                <div className="space-y-1.5">
                  <span className="block text-sm font-semibold">Áp dụng nâng cấp VIP cho tin:</span>
                  {!isSignedIn ? (
                    <div className="space-y-2.5 rounded-xl border border-border bg-surface-2/60 p-3.5 text-xs">
                      <p className="text-muted">
                        Vui lòng đăng nhập để chọn tin đăng thuộc tài khoản của bạn cần nâng cấp VIP.
                      </p>
                      <Link
                        href="/dang-nhap?next=/bang-gia"
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
                      >
                        <LogIn className="size-3.5" /> Đăng nhập ngay
                      </Link>
                    </div>
                  ) : listings.length === 0 ? (
                    <div className="space-y-2.5 rounded-xl border border-border bg-surface-2/60 p-3.5 text-xs">
                      <p className="text-muted">
                        Tài khoản của bạn hiện chưa có tin đăng nào để áp dụng gói VIP. Hãy đăng tin bất động sản trước khi nâng cấp.
                      </p>
                      <Link
                        href="/dang-tin"
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
                      >
                        Đăng tin ngay <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                  ) : (
                    <>
                      <select
                        id="pricing-target-listing"
                        name="targetListing"
                        aria-label="Áp dụng nâng cấp VIP cho tin"
                        value={listingId}
                        onChange={(e) => setListingId(e.target.value)}
                        className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-brand"
                      >
                        {listings.map((l) => (
                          <option key={l.id} value={l.id}>
                            #{l.id} ({l.tier === "vip" ? "VIP" : "Thường"}) – {l.title}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted">
                        {isAdmin
                          ? "Chế độ Quản trị viên: có thể chọn mọi tin đang hoạt động trên sàn."
                          : "Chỉ hiển thị các tin đăng thuộc tài khoản của bạn."}
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* Mã khuyến mãi */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold" htmlFor="promo-code-input">
                  Mã khuyến mãi (tuỳ chọn)
                </label>
                <div className="flex gap-2">
                  <input
                    id="promo-code-input"
                    name="promoCode"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="VD: ANCU2026"
                    className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm font-mono uppercase outline-none focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => applyPromo()}
                    className="rounded-xl border border-border bg-surface-2 px-4 text-xs font-semibold hover:border-brand hover:text-brand-strong"
                  >
                    Áp dụng
                  </button>
                </div>
                {promoCodes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {promoCodes.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => applyPromo(c.code)}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold transition",
                          appliedPromo?.code === c.code
                            ? "border-brand bg-brand text-white"
                            : "border-border bg-background text-muted hover:border-brand hover:text-foreground",
                        )}
                      >
                        {c.code} (-{c.discountPercent}%)
                      </button>
                    ))}
                  </div>
                )}
                {promoError && <p className="text-xs text-danger">{promoError}</p>}
                {appliedPromo && (
                  <p className="text-xs font-medium text-brand-strong">
                    Đã áp dụng mã <strong>{appliedPromo.code}</strong>: giảm {appliedPromo.discountPercent}% (-{formatVnd(discountAmount)}).
                  </p>
                )}
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Chọn phương thức thanh toán</p>
                <div className="grid grid-cols-2 gap-2">
                  {PROVIDERS.map((m) => {
                    const badge = getGatewayBadge(m.id, gatewayStatus);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={provider === m.id}
                        onClick={() => {
                          setProvider(m.id);
                          setCheckoutError(null);
                        }}
                        className={cn(
                          "rounded-xl border p-3 text-left transition",
                          provider === m.id
                            ? "border-brand bg-brand-soft/60"
                            : "border-border bg-background hover:border-foreground/30",
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-sm font-bold">{m.name}</p>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                              badge.tone === "live"
                                ? "bg-brand-soft text-brand-strong"
                                : badge.tone === "sandbox"
                                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                                  : "bg-surface-2 text-muted",
                            )}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Trạng thái cổng thanh toán & xác minh chữ ký IPN */}
              <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-2/50 px-3.5 py-2.5 text-xs">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">
                    {selectedProviderMeta.name} · {selectedBadge.label}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {provider === "vietqr"
                      ? "Đơn hàng được tạo ở trạng thái Chờ thanh toán. Sau khi chuyển khoản đúng mã nội dung, Quản trị viên đối soát và kích hoạt VIP kèm biên lai email."
                      : `Chuẩn bảo mật: ${selectedProviderMeta.protocol}. Đơn ở trạng thái Chờ thanh toán và chỉ kích hoạt VIP sau khi IPN xác thực chữ ký HMAC thành công.`}
                  </p>
                </div>
              </div>

              {/* Tổng tiền tạm tính theo giá máy chủ */}
              <div className="flex flex-col items-center gap-4 rounded-2xl bg-surface-2/80 p-4 sm:flex-row">
                <div className="grid size-24 shrink-0 place-items-center rounded-xl bg-white p-2 text-black shadow-card">
                  {provider === "vietqr" ? (
                    <QrCode className="size-20 stroke-[1.4]" aria-hidden />
                  ) : (
                    <CreditCard className="size-12 text-brand" aria-hidden />
                  )}
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className="text-xs text-muted">Số tiền thanh toán (tính trên máy chủ)</p>
                  <div className="flex flex-wrap items-baseline justify-center gap-2 sm:justify-start">
                    <p className="text-2xl font-bold text-brand-strong">{formatVnd(finalPrice)}</p>
                    {discountAmount > 0 && (
                      <p className="text-sm text-muted line-through">{formatVnd(selectedPlan.price)}</p>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {provider === "vietqr"
                      ? "Mã đơn hàng & nội dung chuyển khoản sẽ được cấp ở bước tiếp theo."
                      : `Chuyển hướng sang cổng ${selectedProviderMeta.name} để hoàn tất giao dịch.`}
                  </p>
                </div>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="space-y-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-3 text-xs text-danger"
                >
                  <p className="font-medium">{checkoutError}</p>
                  {requiresAuth && (
                    <Link
                      href="/dang-nhap?next=/bang-gia"
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
                    >
                      <LogIn className="size-3.5" /> Đăng nhập ngay để tiếp tục
                    </Link>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={
                  pending ||
                  (Boolean(selectedPlan.appliesToListing) && isSignedIn && listings.length === 0)
                }
                onClick={() => {
                  setCheckoutError(null);
                  setRequiresAuth(false);
                  startTransition(async () => {
                    const res = await createOrderAction({
                      planId: selectedPlan.id,
                      provider,
                      listingId: selectedPlan.appliesToListing ? listingId : undefined,
                      promoCode: appliedPromo?.code,
                    });
                    if (res.ok && res.checkoutUrl) {
                      setSelectedPlan(null);
                      if (res.checkoutUrl.startsWith("/")) {
                        router.push(res.checkoutUrl);
                      } else {
                        window.location.assign(res.checkoutUrl);
                      }
                    } else if (res.ok) {
                      setSelectedPlan(null);
                      router.push(`/thanh-toan/ket-qua?orderId=${encodeURIComponent(res.orderId)}`);
                    } else {
                      setRequiresAuth(Boolean(res.requiresAuth));
                      setCheckoutError(res.error ?? "Không thể khởi tạo đơn hàng. Vui lòng thử lại.");
                    }
                  });
                }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {provider === "vietqr"
                  ? "Tạo đơn & Lấy mã chuyển khoản VietQR"
                  : `Tiếp tục thanh toán qua ${selectedProviderMeta.name}`}
              </button>
            </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
