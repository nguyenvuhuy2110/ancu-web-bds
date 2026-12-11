import type { Metadata } from "next";
import { LineChart, ShieldCheck, Sparkles } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { CURRENT_YEAR } from "@/lib/current-time";
import { getAllListings } from "@/lib/queries";
import { getCachedRealtimePlatformMetrics } from "@/lib/realtime-metrics";
import { AvmCalculator } from "./avm-calculator";

export const metadata: Metadata = {
  title: `AI Định giá nhà đất trực tuyến ${CURRENT_YEAR}`,
  description: `Ước tính tức thì giá bán, giá cho thuê hàng tháng và xu hướng 6 quý gần nhất năm ${CURRENT_YEAR} bằng mô hình AI AVM thời gian thực của AnCư.`,
  alternates: { canonical: "/dinh-gia" },
};

export default async function ValuationPage() {
  const [listings, initialMetrics] = await Promise.all([
    getAllListings(),
    getCachedRealtimePlatformMetrics(),
  ]);

  return (
    <div className="pb-6">
      {/* Modern Daylight & Dark-Adaptive Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 size-96 rounded-full bg-brand/8 blur-3xl"
        />
        <div className="container-page relative">
          <div className="max-w-3xl">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <Sparkles className="size-3.5" aria-hidden />
              Định giá &amp; Phân tích thị trường bằng AI
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-foreground sm:text-5xl">
              AI Định giá nhà đất {initialMetrics.currentYear}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Nhập thông số căn nhà của bạn để nhận ngay ước tính giá thị trường, dòng tiền cho thuê kỳ vọng, lịch sử đơn giá 6 quý gần nhất ({initialMetrics.currentQuarterLabel}) và đối chiếu trực tiếp với các tin đang giao dịch.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-foreground">
                <Sparkles className="size-3.5 text-brand" aria-hidden /> Quy đổi song song VND · USD
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-foreground">
                <LineChart className="size-3.5 text-brand" aria-hidden /> Lịch sử 6 quý · {initialMetrics.currentQuarterLabel}
              </span>
              <span className="verified-pill px-3 py-1 tabular-nums">
                <ShieldCheck className="size-3.5" aria-hidden /> Đối chiếu {initialMetrics.saleCount} tin mua bán trực tiếp
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page pt-8">
        <ScrollReveal>
          <AvmCalculator listings={listings} initialMetrics={initialMetrics} />
        </ScrollReveal>
      </div>
    </div>
  );
}
