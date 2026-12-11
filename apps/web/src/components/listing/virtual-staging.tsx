"use client";

import { useState } from "react";
import Image from "next/image";
import { MoveHorizontal, Sparkles } from "lucide-react";
import { IMAGES } from "@/lib/data/images";
import { cn } from "@/lib/utils";

const STYLES = [
  { id: "luxury", label: "Hiện đại Luxury", src: IMAGES.aptLiving, note: "Gỗ sồi ấm, sofa vải trung tính, đèn hắt trần" },
  { id: "panoramic", label: "Không gian mở", src: IMAGES.panoramaLiving, note: "Liên thông khách – bếp đảo đá cẩm thạch" },
  { id: "indochine", label: "Đông Dương Indochine", src: IMAGES.hanoiIndochine, note: "Gỗ tối màu, đèn lụa ấm, gạch bông nghệ thuật" },
] as const;

/** Trình kéo so sánh Trước (phòng trống) / Sau (AI dàn dựng nội thất theo phong cách) */
export function VirtualStaging() {
  const [styleId, setStyleId] = useState<(typeof STYLES)[number]["id"]>("luxury");
  const [split, setSplit] = useState(55);

  const active = STYLES.find((s) => s.id === styleId) ?? STYLES[0];

  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="size-5 text-brand" /> AI Virtual Staging – Xem trước nội thất
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Kéo thanh trượt giữa để hình dung không gian từ nguyên bản trống sang hoàn thiện nội thất
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={styleId === s.id}
              onClick={() => setStyleId(s.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                styleId === s.id
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-background text-muted hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Khung so sánh Trước / Sau */}
      <div className="relative mt-4 aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border bg-surface-2 select-none">
        {/* Lớp Sau (AI đã dàn dựng nội thất) */}
        <Image
          src={active.src}
          alt={`Phối cảnh AI phong cách ${active.label}`}
          fill
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="object-cover"
        />

        {/* Lớp Trước (Phòng trống nguyên bản), cắt theo tỷ lệ split% */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          <Image
            src={IMAGES.emptyRoom}
            alt="Không gian nguyên bản chưa nội thất"
            fill
            sizes="(min-width: 1024px) 60vw, 100vw"
            className="object-cover"
          />
        </div>

        {/* Đường chia & tay nắm */}
        <div
          className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.6)]"
          style={{ left: `${split}%` }}
          aria-hidden
        >
          <span className="absolute left-1/2 top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-brand text-white shadow-float">
            <MoveHorizontal className="size-5" />
          </span>
        </div>

        {/* Nhãn góc */}
        <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
          Nguyên bản (Trống)
        </span>
        <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-brand/90 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
          AI · {active.label}
        </span>

        {/* Thanh trượt tương tác phủ kín khung (hỗ trợ cả kéo chuột, cảm ứng & bàn phím) */}
        <input
          suppressHydrationWarning
          type="range"
          name="virtualStagingSplit"
          min={5}
          max={95}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          aria-label="Kéo để so sánh phòng trống và phối cảnh nội thất AI"
          className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>

      <p className="mt-3 text-xs text-muted">
        Phong cách <strong className="text-foreground">{active.label}</strong>: {active.note}.
      </p>
    </section>
  );
}
