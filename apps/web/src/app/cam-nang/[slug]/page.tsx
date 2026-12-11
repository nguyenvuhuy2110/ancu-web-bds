import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Clock, FileSignature } from "lucide-react";
import { formatDate } from "@/lib/format";
import { getPublishedArticleBySlug, getPublishedArticleSlugs } from "@/lib/queries";
import { SITE } from "@/lib/site";

const FALLBACK_COVER = "/images/listings/apt-tower.jpg";

export async function generateStaticParams() {
  const slugs = await getPublishedArticleSlugs();
  if (slugs.length === 0) return [{ slug: "__placeholder__" }];
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/cam-nang/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedArticleBySlug(slug);
  if (!article) return { title: "Không tìm thấy bài viết" };
  const cover = article.coverImage || FALLBACK_COVER;
  return {
    title: article.title,
    description: article.excerpt,
    alternates: { canonical: `/cam-nang/${article.slug}` },
    openGraph: { title: article.title, description: article.excerpt, images: [cover], type: "article" },
  };
}

export default function GuideDetailPage({ params }: PageProps<"/cam-nang/[slug]">) {
  return (
    <Suspense fallback={<div className="container-page max-w-3xl py-10 h-96 animate-pulse rounded-3xl bg-surface-2" />}>
      <GuideContent params={params} />
    </Suspense>
  );
}

async function GuideContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await getPublishedArticleBySlug(slug);
  if (!article) notFound();

  const cover = article.coverImage || FALLBACK_COVER;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt,
    datePublished: article.publishedAt,
    author: { "@type": "Organization", name: article.author },
    image: cover.startsWith("http") ? cover : `${SITE.url}${cover}`,
    mainEntityOfPage: `${SITE.url}/cam-nang/${article.slug}`,
  };

  return (
    <article className="container-page max-w-3xl py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/cam-nang" className="hover:text-foreground">Cẩm nang</Link>
        <ChevronRight className="size-3.5" />
        <span className="truncate font-medium text-foreground">{article.category}</span>
      </nav>

      <header className="space-y-4">
        <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
          {article.category}
        </span>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl">
          {article.title}
        </h1>
        <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
          <span>{article.author}</span>
          <span>·</span>
          <span>{formatDate(article.publishedAt)}</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-4" /> {article.readMinutes} phút đọc
          </span>
        </p>
      </header>

      <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-[var(--radius-card)] border border-border">
        <Image
          src={cover}
          alt={article.title}
          fill
          priority
          unoptimized={cover.startsWith("http")}
          sizes="(min-width: 768px) 768px, 100vw"
          className="object-cover"
        />
      </div>

      <p className="mt-6 text-base font-medium leading-relaxed text-foreground/90">{article.excerpt}</p>

      <div className="mt-8 space-y-8">
        {article.sections.map((s) => (
          <section key={s.heading} className="space-y-2.5">
            <h2 className="text-xl font-bold tracking-tight">{s.heading}</h2>
            <p className="leading-relaxed text-foreground/85">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/50 p-6">
        <div>
          <p className="font-bold">Sẵn sàng kiểm tra Sổ hồng hoặc soạn Hợp đồng đặt cọc?</p>
          <p className="mt-1 text-sm text-muted">Dùng miễn phí bộ công cụ pháp lý AI &amp; ký số SHA-256 trên AnCư.</p>
        </div>
        <Link
          href="/cong-cu"
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
        >
          <FileSignature className="size-4" /> Mở Công cụ pháp lý
        </Link>
      </div>

      <div className="mt-8">
        <Link href="/cam-nang" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
          <ArrowLeft className="size-4" /> Quay lại danh sách Cẩm nang
        </Link>
      </div>
    </article>
  );
}
