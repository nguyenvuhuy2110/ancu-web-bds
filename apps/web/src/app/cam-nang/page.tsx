import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { CURRENT_YEAR } from "@/lib/current-time";
import { formatDate } from "@/lib/format";
import { getPublishedArticles } from "@/lib/queries";

export const metadata: Metadata = {
  title: `Cẩm nang bất động sản & Pháp lý ${CURRENT_YEAR}`,
  description:
    "Kiến thức pháp lý Luật KD BĐS 2023, kinh nghiệm kiểm tra sổ hồng và phân tích dòng tiền đầu tư bất động sản.",
  alternates: { canonical: "/cam-nang" },
};

const FALLBACK_COVER = "/images/listings/apt-tower.jpg";

export default async function GuidesPage() {
  const guides = await getPublishedArticles();

  return (
    <div className="pb-6">
      {/* Modern Daylight & Dark-Adaptive Header */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 size-96 rounded-full bg-brand/8 blur-3xl"
        />
        <div className="container-page relative">
          <div className="max-w-3xl">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <BookOpen className="size-3.5" aria-hidden />
              Kiến thức &amp; Phân tích Pháp lý
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-foreground sm:text-5xl">
              Cẩm nang mua bán &amp; Pháp lý BĐS {CURRENT_YEAR}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Chuyên khảo chính sách Luật Kinh doanh BĐS &amp; Luật Đất đai mới, checklist thẩm định Sổ hồng thực tế và phân tích vĩ mô giúp bạn giao dịch an toàn.
            </p>
          </div>
        </div>
      </section>

      <div className="container-page pt-10">
        {guides.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface p-12 text-center text-sm text-muted">
            Hiện chưa có bài viết nào được xuất bản. Vui lòng quay lại sau.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {guides.map((g, i) => {
              const cover = g.coverImage || FALLBACK_COVER;
              return (
                <ScrollReveal key={g.slug} delay={i * 60} className="h-full">
                  <article className="editorial-card group flex h-full flex-col overflow-hidden">
                    <div className="relative aspect-[16/10] overflow-hidden bg-surface-2">
                      <Image
                        src={cover}
                        alt={g.title}
                        fill
                        priority={i < 3}
                        unoptimized={cover.startsWith("http")}
                        sizes="(min-width: 768px) 33vw, 100vw"
                        className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent"
                      />
                      <span className="gold-pill absolute top-3 left-3 px-3 py-1 text-xs shadow-sm">
                        {g.category}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center gap-3 text-xs text-muted">
                        <span>{formatDate(g.publishedAt)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5 text-brand" aria-hidden /> {g.readMinutes} phút đọc
                        </span>
                      </div>
                      <h2 className="font-display mt-2.5 text-2xl font-semibold leading-snug text-foreground">
                        <Link href={`/cam-nang/${g.slug}`} className="transition-colors hover:text-brand-strong">
                          {g.title}
                        </Link>
                      </h2>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{g.excerpt}</p>
                      <div className="mt-auto pt-5">
                        <Link
                          href={`/cam-nang/${g.slug}`}
                          className="flex w-full items-center gap-1.5 border-t border-border/80 pt-4 text-sm font-semibold text-brand-strong hover:underline"
                        >
                          <BookOpen className="size-4" aria-hidden /> Đọc bài viết{" "}
                          <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                        </Link>
                      </div>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
