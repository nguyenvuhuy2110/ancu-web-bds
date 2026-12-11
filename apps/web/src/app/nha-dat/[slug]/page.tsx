import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, HelpCircle, Sparkles, TrendingUp } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { CURRENT_QUARTER_LABEL } from "@/lib/current-time";
import { getAreaMarketStat } from "@/lib/data/market";
import { searchListings } from "@/lib/queries";
import {
  estimateRentalMarketMetrics,
  FEATURED_SEO_SLUGS,
  getRelatedSeoLinks,
  parseSeoSlug,
  type SeoLandingSpec,
} from "@/lib/seo-pages";
import { SITE } from "@/lib/site";

export async function generateStaticParams() {
  return FEATURED_SEO_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/nha-dat/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const spec = parseSeoSlug(slug);
  if (!spec) notFound();
  return {
    title: spec.title,
    description: spec.description,
    alternates: { canonical: `/nha-dat/${spec.slug}` },
    openGraph: { title: spec.title, description: spec.description },
  };
}

export default async function SeoLandingPage({ params }: PageProps<"/nha-dat/[slug]">) {
  const { slug } = await params;
  const spec = parseSeoSlug(slug);
  if (!spec) notFound();

  return (
    <Suspense fallback={<div className="container-page py-10 h-96 animate-pulse rounded-3xl bg-surface-2" />}>
      <SeoLandingContent spec={spec} />
    </Suspense>
  );
}

async function SeoLandingContent({ spec }: { spec: SeoLandingSpec }) {
  const { items, total } = await searchListings(spec.filters);
  const areaStat = getAreaMarketStat(spec.districtSlug ?? "", spec.citySlug ?? "");
  const isRent = spec.filters.transaction === "thue";
  const related = getRelatedSeoLinks(spec.citySlug, spec.filters.transaction);

  const searchUrl = new URLSearchParams();
  if (spec.filters.transaction) searchUrl.set("transaction", spec.filters.transaction);
  if (spec.filters.propertyType) searchUrl.set("propertyType", spec.filters.propertyType);
  if (spec.filters.city) searchUrl.set("city", spec.filters.city);
  if (spec.filters.district) searchUrl.set("district", spec.filters.district);

  const mapUrl = new URLSearchParams(searchUrl);
  mapUrl.set("view", "map");

  const rentEst = isRent && areaStat ? estimateRentalMarketMetrics(areaStat, spec.filters.propertyType) : null;
  const liveRentPricesM = isRent
    ? items.filter((l) => l.price > 0).map((l) => l.price / 1_000_000)
    : [];
  const avgRentMillion =
    liveRentPricesM.length > 0
      ? Math.round((liveRentPricesM.reduce((sum, p) => sum + p, 0) / liveRentPricesM.length) * 10) / 10
      : rentEst?.avgMonthlyRentMillion ?? null;
  const minRentMillion =
    liveRentPricesM.length >= 2
      ? Math.round(Math.min(...liveRentPricesM) * 10) / 10
      : rentEst?.lowMonthlyRentMillion ?? null;
  const maxRentMillion =
    liveRentPricesM.length >= 2
      ? Math.round(Math.max(...liveRentPricesM) * 10) / 10
      : rentEst?.highMonthlyRentMillion ?? null;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: spec.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const listJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: spec.h1,
    numberOfItems: total,
    itemListElement: items.slice(0, 10).map((l, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      url: `${SITE.url}/bat-dong-san/${l.slug}`,
      name: l.title,
    })),
  };

  return (
    <div className="container-page py-8 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([faqJsonLd, listJsonLd]).replace(/</g, "\\u003c") }}
      />

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/tim-kiem" className="hover:text-foreground">Nhà đất</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">{spec.placeName}</span>
      </nav>

      <header className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              Dữ liệu thị trường cập nhật {CURRENT_QUARTER_LABEL}
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {spec.h1}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">{spec.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/tim-kiem?${mapUrl.toString()}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
            >
              Mở trên bản đồ 3D <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/dinh-gia"
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-2"
            >
              <Sparkles className="size-4 text-brand" /> Định giá AI
            </Link>
          </div>
        </div>

        {areaStat && (
          <dl className="mt-6 grid gap-3 border-t border-border pt-6 sm:grid-cols-4">
            {isRent && avgRentMillion !== null ? (
              <>
                <div>
                  <dt className="text-xs text-muted">Giá thuê TB tham khảo</dt>
                  <dd className="mt-0.5 text-lg font-bold text-brand-strong tabular-nums">
                    {avgRentMillion.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} triệu/tháng
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Biên độ thuê phổ biến</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {minRentMillion?.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} –{" "}
                    {maxRentMillion?.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr/tháng
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Tỷ suất cho thuê</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {areaStat.rentalYield.toLocaleString("vi-VN")}%/năm
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Nhu cầu thuê</dt>
                  <dd className="mt-0.5 text-lg font-bold">{areaStat.liquidity}</dd>
                </div>
              </>
            ) : (
              <>
                <div>
                  <dt className="text-xs text-muted">Đơn giá TB khu vực</dt>
                  <dd className="mt-0.5 text-lg font-bold text-brand-strong tabular-nums">
                    {areaStat.avgPerM2.toLocaleString("vi-VN")} triệu/m²
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Tăng trưởng 12 tháng</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 text-lg font-bold tabular-nums">
                    <TrendingUp className="size-4 text-brand" /> +{areaStat.yoyPercent.toLocaleString("vi-VN")}%
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Tỷ suất cho thuê</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {areaStat.rentalYield.toLocaleString("vi-VN")}%/năm
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Thanh khoản</dt>
                  <dd className="mt-0.5 text-lg font-bold">{areaStat.liquidity}</dd>
                </div>
              </>
            )}
          </dl>
        )}
      </header>

      {/* Kết quả */}
      <section>
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">Tin đăng đang mở giao dịch ({total})</h2>
          <Link href={`/tim-kiem?${searchUrl.toString()}`} className="text-sm font-semibold text-brand hover:underline">
            Lọc nâng cao →
          </Link>
        </div>

        {items.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((l, i) => (
              <ListingCard key={l.id} listing={l} priority={i < 4} compact />
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border p-12 text-center">
            <p className="font-semibold">Hiện chưa có tin khớp chính xác phân khu này</p>
            <Link href="/tim-kiem" className="mt-4 inline-flex rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">
              Xem tất cả tin trên toàn quốc
            </Link>
          </div>
        )}
      </section>

      {/* FAQ SEO */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <HelpCircle className="size-5 text-brand" /> Câu hỏi thường gặp về {spec.placeName}
        </h2>
        <div className="mt-4 divide-y divide-border">
          {spec.faqs.map((f) => (
            <details key={f.q} className="group py-3.5" open>
              <summary className="cursor-pointer font-semibold marker:text-brand">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Liên kết SEO nội bộ */}
      <section>
        <h2 className="text-base font-bold">Khám phá thêm khu vực lân cận</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {related.map((r) => (
            <Link
              key={r.slug}
              href={`/nha-dat/${r.slug}`}
              className="rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-muted transition hover:border-brand hover:text-brand-strong"
            >
              {r.label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
