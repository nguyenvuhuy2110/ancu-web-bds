import type { Metadata } from "next";
import { Suspense } from "react";
import { Compass, FileSignature, Scale, ScanLine } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { getAllListings } from "@/lib/queries";
import { SmartTools } from "./smart-tools";

export const metadata: Metadata = {
  title: "Công cụ BĐS thông minh: Pháp lý OCR, Thuế phí, Đầu tư & Phong thủy",
  description:
    "Bộ công cụ PropTech 4 trong 1: Đối chiếu Sổ hồng OCR, Hợp đồng đặt cọc ký số SHA-256, Tính thuế phí sang tên & Dòng tiền đầu tư 5 năm, Tra cứu Phong thủy Bát Trạch.",
  alternates: { canonical: "/cong-cu" },
};

export default async function ToolsPage() {
  const listings = await getAllListings();
  const saleListings = listings.filter((l) => l.transaction === "ban");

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
              <Scale className="size-3.5" aria-hidden />
              Tiện ích Thẩm định &amp; Tài chính BĐS
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-foreground sm:text-5xl">
              Bộ Công cụ Pháp lý, Thuế phí, Đầu tư &amp; Phong thủy
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Tất cả tiện ích thẩm định trước khi xuống tiền: Soi Sổ hồng OCR, Hợp đồng đặt cọc ký số SHA-256, tính thuế phí sang tên chuẩn pháp luật, mô phỏng dòng tiền 5 năm và chọn hướng nhà hợp mệnh Bát Trạch.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <ScanLine className="size-3.5 text-brand" aria-hidden /> Soi Sổ hồng OCR
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <FileSignature className="size-3.5 text-brand" aria-hidden /> Đặt cọc SHA-256
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <Scale className="size-3.5 text-brand" aria-hidden /> Thuế phí &amp; ROI 5 năm
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <Compass className="size-3.5 text-brand" aria-hidden /> Phong thủy Bát Trạch
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page pt-8">
        <ScrollReveal>
          <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
            <SmartTools listings={saleListings} />
          </Suspense>
        </ScrollReveal>
      </div>
    </div>
  );
}
