import type { Metadata } from "next";
import { Suspense } from "react";
import { Crown, QrCode, ShieldCheck } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { getUserListings, resolveEffectiveStatus } from "@/lib/account-queries";
import { mergeAllAdminListings } from "@/lib/admin-queries";
import { getCurrentUser } from "@/lib/auth";
import { getPaymentGatewayStatus } from "@/lib/integrations/payment-gateway";
import { getActivePromoCodes, getPublicServicePlans } from "@/lib/queries";
import { readStore } from "@/lib/store";
import { PricingCheckout } from "./pricing-checkout";

export const metadata: Metadata = {
  title: "Bảng giá gói VIP & Thuê bao môi giới",
  description:
    "Nâng cấp tin VIP, tạo Video Tour bằng AI và sử dụng gói Môi giới Pro kèm CRM. Thanh toán nhanh VietQR, VNPay, MoMo, ZaloPay.",
  alternates: { canonical: "/bang-gia" },
};

export default function PricingPage({
  searchParams,
}: {
  searchParams?: Promise<{ listing?: string }>;
}) {
  return (
    <div className="pb-6">
      {/* Modern Daylight & Dark-Adaptive Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 size-96 -translate-x-1/2 rounded-full bg-brand/8 blur-3xl"
        />
        <div className="container-page relative text-center">
          <div className="mx-auto max-w-3xl">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <Crown className="size-3.5" aria-hidden />
              Bảng giá Dịch vụ &amp; Thuê bao Môi giới
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-balance text-foreground sm:text-5xl">
              Đẩy tin nhanh – Chốt khách sớm hơn{" "}
              <span className="whitespace-nowrap">gấp 4×</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Từ đăng tin miễn phí cho chủ nhà đến gói Kim Cương tích hợp Video Tour &amp; gói Môi giới Pro kèm phễu CRM chấm điểm Lead AI và hoá đơn VAT điện tử.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-foreground">
                <Crown className="size-3.5 text-brand" aria-hidden /> Ưu tiên đầu trang &amp; Nhãn VIP
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-foreground">
                <QrCode className="size-3.5 text-brand" aria-hidden /> VietQR · VNPay · MoMo · ZaloPay
              </span>
              <span className="verified-pill px-3 py-1">
                <ShieldCheck className="size-3.5" aria-hidden /> Xác thực IPN HMAC-SHA512
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page pt-8">
        <Suspense
          fallback={
            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div
                  key={i}
                  className="h-[460px] animate-pulse rounded-[var(--radius-card)] bg-surface-2"
                />
              ))}
            </div>
          }
        >
          <PricingCheckoutSection searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function PricingCheckoutSection({
  searchParams,
}: {
  searchParams?: Promise<{ listing?: string }>;
}) {
  const [user, plans, promoCodes, resolvedSearch] = await Promise.all([
    getCurrentUser(),
    getPublicServicePlans(),
    getActivePromoCodes(),
    searchParams ? searchParams : Promise.resolve({}),
  ]);

  let options: { id: string; title: string; tier: "vip" | "standard"; district: string }[] = [];
  if (user) {
    const store = readStore();
    if (user.role === "admin") {
      const allListings = mergeAllAdminListings(store);
      options = allListings
        .filter((l) => {
          const ov = store.listingOverrides[l.id];
          const sold = Boolean(l.sold || ov?.sold);
          const effectiveStatus = resolveEffectiveStatus({
            moderationStatus: l.moderationStatus,
            sold,
            hidden: Boolean(l.hidden || ov?.hidden),
            archived: Boolean(l.archived),
            expiresAt: l.expiresAt,
          });
          return !sold && effectiveStatus === "active";
        })
        .map((l) => ({
          id: l.id,
          title: l.title,
          tier: l.tier,
          district: l.district,
        }));
    } else {
      const myListings = await getUserListings(user.id);
      options = myListings
        .filter((l) => !l.sold && !store.listingOverrides[l.id]?.hidden && l.effectiveStatus === "active")
        .map((l) => ({
          id: l.id,
          title: l.title,
          tier: l.tier,
          district: l.district,
        }));
    }
  }

  const gatewayStatus = getPaymentGatewayStatus();
  const initialListingId =
    "listing" in resolvedSearch && typeof resolvedSearch.listing === "string"
      ? resolvedSearch.listing
      : undefined;

  return (
    <ScrollReveal>
      <PricingCheckout
        listings={options}
        plans={plans}
        promoCodes={promoCodes}
        gatewayStatus={gatewayStatus}
        isSignedIn={Boolean(user)}
        isAdmin={user?.role === "admin"}
        initialListingId={initialListingId}
      />
    </ScrollReveal>
  );
}
