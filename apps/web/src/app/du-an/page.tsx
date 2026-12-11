import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Box, Building2, CheckCircle2, Map, MapPin, Play } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { CURRENT_YEAR } from "@/lib/current-time";
import { PROJECT_STATUS_LABEL } from "@/lib/data/projects";
import { formatPrice } from "@/lib/format";
import { getAllProjects } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Dự án bất động sản nổi bật",
  description:
    "Khám phá các khu đô thị, căn hộ hạng sang và biệt thự từ chủ đầu tư uy tín tại TP.HCM, Hà Nội, Đà Nẵng.",
  alternates: { canonical: "/du-an" },
};

export default async function ProjectsPage() {
  const projects = await getAllProjects();

  return (
    <div className="pb-6">
      {/* Modern Daylight & Dark-Adaptive Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 size-96 rounded-full bg-brand/8 blur-3xl"
        />
        <div className="container-page relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <Building2 className="size-3.5" aria-hidden />
              Quy hoạch &amp; Pháp lý minh bạch
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-foreground sm:text-5xl">
              Dự án bất động sản tâm điểm
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              Thông tin quy hoạch 1/500, mô hình kiến trúc 3D tương tác thời gian thực, tiến độ bàn giao và giỏ hàng chuyển nhượng, cho thuê đã xác thực.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/tim-kiem?view=map"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-xs font-semibold text-white shadow-card transition duration-200 hover:bg-brand-strong sm:text-sm"
            >
              <Map className="size-4" aria-hidden />
              Mở Sa bàn Bản đồ 3D
            </Link>
            <Link
              href="/thi-truong"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-foreground transition duration-200 hover:border-brand hover:text-brand-strong sm:text-sm"
            >
              Thị trường BĐS {CURRENT_YEAR}
            </Link>
          </div>
        </div>
      </section>

      <div className="container-page pt-10">
        {projects.length === 0 ? (
          <section className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-14 text-center shadow-card">
            <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
              <Building2 className="size-7" aria-hidden />
            </span>
            <h2 className="font-display mt-5 text-2xl font-semibold">
              Chưa có dự án bất động sản nào được công bố
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
              Hệ thống đang khởi tạo sạch dữ liệu. Quản trị viên có thể thêm dự án mới kèm bảng hàng và tiến độ pháp lý,
              hoặc bạn có thể khám phá giỏ hàng tin đăng hiện có.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/admin/du-an"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
              >
                Quản lý &amp; Thêm dự án <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                href="/tim-kiem"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
              >
                Tìm bất động sản
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid gap-7 lg:grid-cols-2">
            {projects.map((p, idx) => (
              <ScrollReveal key={p.id} delay={idx * 65} className="h-full">
                <article className="editorial-card group flex h-full flex-col overflow-hidden">
                  <div className="relative aspect-[16/9] overflow-hidden bg-surface-2">
                    <Image
                      src={p.coverImage}
                      alt={p.name}
                      fill
                      priority={idx < 2}
                      sizes="(min-width: 1024px) 50vw, 100vw"
                      className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
                    />
                    <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                      <span className="glass rounded-full px-3 py-1 text-xs font-semibold text-foreground shadow-sm">
                        {PROJECT_STATUS_LABEL[p.status]}
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-4 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                        <Box className="size-3.5 text-[#F2D18C]" aria-hidden /> Sa bàn 3D
                      </span>
                      {p.videoUrl && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                          <Play className="size-3 fill-current text-[#F2D18C]" aria-hidden /> Video
                        </span>
                      )}
                    </div>
                    <span className="absolute right-4 bottom-3 rounded-full bg-black/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-md tabular-nums">
                      {p.listingCount} tin đang rao
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-6 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-brand-strong">
                        <Building2 className="size-3.5 text-brand" aria-hidden /> {p.developer}
                      </span>
                      <span className="font-medium">{p.handover}</span>
                    </div>

                    <h2 className="font-display mt-2.5 text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
                      <Link href={`/du-an/${p.slug}`} className="transition-colors hover:text-brand-strong">
                        {p.name}
                      </Link>
                    </h2>

                    <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                      <span>
                        {p.address}, {p.ward}, {p.city}
                      </span>
                    </p>

                    <p className="mt-3 text-sm text-muted">{p.scale}</p>

                    <ul className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
                      {p.highlights.slice(0, 2).map((h) => (
                        <li key={h} className="flex items-start gap-2 text-foreground/90">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-auto pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                        <div className="min-w-0">
                          <p className="text-xs text-muted">Đơn giá tham khảo</p>
                          <p className="whitespace-nowrap text-lg font-bold text-brand-strong tabular-nums">
                            Từ {formatPrice(p.priceFromPerM2)}/m²
                          </p>
                        </div>
                        <Link
                          href={`/du-an/${p.slug}`}
                          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white transition duration-200 hover:bg-brand-strong"
                        >
                          Xem dự án <ArrowRight className="size-4 shrink-0" aria-hidden />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
