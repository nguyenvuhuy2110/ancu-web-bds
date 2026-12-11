import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import {
  AlertTriangle,
  Bath,
  BedDouble,
  Box,
  Building,
  Check,
  ChevronRight,
  Compass,
  Eye,
  FileCheck2,
  Layers,
  MapPin,
  Maximize2,
  Play,
  ShieldCheck,
  Sofa,
} from "lucide-react";
import { CompareButton } from "@/components/compare-button";
import { FavoriteButton } from "@/components/favorite-button";
import { ListingCard } from "@/components/listing-card";
import { ContactCard } from "@/components/listing/contact-card";
import { FloorPlanExplorer } from "@/components/listing/floor-plan";
import { LandLotPlan } from "@/components/listing/land-lot-plan";
import { Gallery } from "@/components/listing/gallery";
import { LoanCalculator } from "@/components/listing/loan-calculator";
import { NearbyPois } from "@/components/listing/nearby-pois";
import { OwnershipInsights } from "@/components/listing/ownership-insights";
import { PriceHistoryCard } from "@/components/listing/price-history-card";
import { PrintBrochureButton } from "@/components/listing/print-button";
import { ReportListingButton } from "@/components/listing/report-listing-button";
import { ValuationCard } from "@/components/listing/valuation-card";
import { VirtualStaging } from "@/components/listing/virtual-staging";
import { ListingMap } from "@/components/map/listing-map";
import { RecentlyViewedTracker } from "@/components/recently-viewed-tracker";
import { ShareButton } from "@/components/listing/share-button";
import { getCurrentUser, type SessionUser } from "@/lib/auth";
import { getNearbyPois } from "@/lib/geo";
import {
  formatDate,
  formatListingPrice,
  formatNumber,
  formatPricePerM2,
  formatShortPrice,
  LEGAL_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_LABEL,
} from "@/lib/format";
import { buildListingPriceHistory } from "@/lib/price-history";
import {
  getAllListingSlugs,
  getListingBySlug,
  getListingPreviewBySlug,
  getSimilarListings,
  getValuation,
  type ListingPreview,
  type ListingPreviewState,
} from "@/lib/queries";
import { SITE, toAbsoluteUrl } from "@/lib/site";
import type { Listing } from "@/lib/types";

function canPreviewListing(user: SessionUser | null, preview: ListingPreview): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "moderator") return true;
  return Boolean(preview.ownerId && preview.ownerId === user.id);
}

const PREVIEW_BANNER_META: Record<
  ListingPreviewState,
  { badge: string; title: string; description: string }
> = {
  pending: {
    badge: "Chờ duyệt",
    title: "Tin đăng đang chờ duyệt — Chế độ xem trước",
    description:
      "Tin chưa hiển thị công khai và không được công cụ tìm kiếm lập chỉ mục (noindex). Chỉ chủ tin và đội kiểm duyệt có thể xem trang này.",
  },
  draft: {
    badge: "Chờ duyệt · Bản nháp",
    title: "Bản nháp chưa xuất bản — Chế độ xem trước",
    description:
      "Tin đang ở trạng thái nháp và chưa gửi kiểm duyệt. Hoàn thiện thông tin để gửi duyệt và hiển thị công khai.",
  },
  rejected: {
    badge: "Chờ duyệt lại · Từ chối",
    title: "Tin chưa đạt kiểm duyệt — Chế độ xem trước",
    description:
      "Tin đã bị từ chối hiển thị công khai. Vui lòng chỉnh sửa theo ghi chú kiểm duyệt và gửi lại.",
  },
  archived: {
    badge: "Đã lưu trữ",
    title: "Tin đã lưu trữ — Không hiển thị công khai",
    description:
      "Tin này đang được lưu trữ (ẩn khỏi tìm kiếm và sitemap). Chỉ chủ tin và quản trị viên có thể xem trước.",
  },
  hidden: {
    badge: "Tạm ẩn",
    title: "Tin đang tạm ẩn bởi Quản trị viên — Chế độ xem trước",
    description:
      "Tin đang bị tạm ẩn khỏi công chúng và công cụ tìm kiếm (noindex).",
  },
};

export async function generateStaticParams() {
  const slugs = await getAllListingSlugs();
  if (slugs.length === 0) return [{ slug: "__placeholder__" }];
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/bat-dong-san/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) {
    const preview = await getListingPreviewBySlug(slug);
    if (preview) {
      let user: SessionUser | null = null;
      try {
        user = await getCurrentUser();
      } catch {
        user = null;
      }
      if (canPreviewListing(user, preview)) {
        return {
          title: `[Chờ duyệt] ${preview.listing.title}`,
          robots: { index: false, follow: false },
        };
      }
    }
    return { title: "Không tìm thấy tin", robots: { index: false, follow: false } };
  }
  const title = `${listing.title} – ${formatListingPrice(listing)}`;
  const bedroomBit = listing.bedrooms > 0 ? `, ${listing.bedrooms} PN` : "";
  const description = `${PROPERTY_TYPE_LABEL[listing.propertyType]} ${listing.area} m²${bedroomBit} tại ${listing.district}, ${listing.city}. ${listing.description.slice(0, 120)}…`;
  return {
    title,
    description,
    alternates: { canonical: `/bat-dong-san/${listing.slug}` },
    openGraph: { title, description, type: "article" },
  };
}

export default function ListingPage({ params }: PageProps<"/bat-dong-san/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ListingDetail params={params} />
    </Suspense>
  );
}

function DetailSkeleton() {
  return (
    <div className="container-page py-6" aria-busy="true" aria-label="Đang tải tin đăng">
      <div className="mb-4 h-5 w-72 animate-pulse rounded-full bg-surface-2" />
      <div className="h-[300px] animate-pulse rounded-[var(--radius-card)] bg-surface-2 sm:h-[460px]" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className="h-9 w-3/4 animate-pulse rounded-xl bg-surface-2" />
          <div className="h-5 w-1/2 animate-pulse rounded-xl bg-surface-2" />
          <div className="h-24 animate-pulse rounded-2xl bg-surface-2" />
        </div>
        <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
      </div>
    </div>
  );
}

async function ListingDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const publicListing = await getListingBySlug(slug);
  let preview: ListingPreview | undefined;
  let previewViewerRole: SessionUser["role"] | undefined;
  let listing: Listing | undefined = publicListing;

  if (!listing) {
    preview = await getListingPreviewBySlug(slug);
    if (!preview) notFound();
    const user = await getCurrentUser();
    if (!canPreviewListing(user, preview)) notFound();
    listing = preview.listing;
    previewViewerRole = user?.role;
  }

  const isPreview = Boolean(preview);
  const previewBanner = preview ? PREVIEW_BANNER_META[preview.state] : null;

  const [similar, valuation] = await Promise.all([getSimilarListings(listing), getValuation(listing)]);
  const perM2 = formatPricePerM2(listing);
  const priceHistory = buildListingPriceHistory(listing);
  const isLand = listing.propertyType === "dat-nen";
  const galleryMode = isLand
    ? "land"
    : listing.propertyType === "van-phong"
      ? "commercial"
      : "residential";
  const activeTourScenes =
    listing.has3dTour && listing.tourScenes && listing.tourScenes.length > 0
      ? listing.tourScenes
      : undefined;

  const legalDisplay =
    listing.transaction === "thue" &&
    (listing.legal === "hdmb" || LEGAL_LABEL[listing.legal] === "Hợp đồng mua bán")
      ? "Hợp đồng thuê dài hạn (6–12 tháng)"
      : LEGAL_LABEL[listing.legal];

  const facts = [
    { icon: Maximize2, label: "Diện tích", value: `${listing.area} m²` },
    listing.bedrooms > 0 && { icon: BedDouble, label: "Phòng ngủ", value: `${listing.bedrooms}` },
    listing.bathrooms > 0 && { icon: Bath, label: "Phòng tắm", value: `${listing.bathrooms}` },
    listing.floors && { icon: Layers, label: "Số tầng", value: `${listing.floors}` },
    listing.direction && { icon: Compass, label: "Hướng", value: listing.direction },
    { icon: FileCheck2, label: "Pháp lý", value: legalDisplay },
    isLand
      ? { icon: MapPin, label: "Loại đất", value: "Đất ở đô thị" }
      : { icon: Sofa, label: "Nội thất", value: listing.furnished ? "Đầy đủ" : "Cơ bản" },
    listing.project && {
      icon: Building,
      label: "Dự án",
      value: listing.project,
      href: listing.projectSlug ? `/du-an/${listing.projectSlug}` : undefined,
    },
  ].filter(Boolean) as { icon: typeof Maximize2; label: string; value: string; href?: string }[];

  return (
    <div className="container-page py-6">
      {!isPreview && <RecentlyViewedTracker id={listing.id} />}
      {!isPreview && <JsonLd listing={listing} />}

      {preview && previewBanner && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-50/90 p-4 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                  {previewBanner.badge}
                </span>
                <span className="font-semibold">{previewBanner.title}</span>
              </div>
              <p className="text-xs leading-relaxed opacity-90">{previewBanner.description}</p>
              {preview.rejectionReason && (
                <p className="text-xs font-medium">Lý do kiểm duyệt: {preview.rejectionReason}</p>
              )}
            </div>
          </div>
          <Link
            href={
              previewViewerRole === "admin" || previewViewerRole === "moderator"
                ? "/admin/kiem-duyet"
                : "/tai-khoan/tin-cua-toi"
            }
            className="shrink-0 rounded-full border border-amber-500/40 bg-background/80 px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-background"
          >
            {previewViewerRole === "admin" || previewViewerRole === "moderator"
              ? "Mở hàng chờ kiểm duyệt"
              : "Quản lý tin của tôi"}
          </Link>
        </div>
      )}

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <ChevronRight className="size-3.5" />
        <Link href={`/tim-kiem?transaction=${listing.transaction}`} className="hover:text-foreground">
          {TRANSACTION_LABEL[listing.transaction]}
        </Link>
        <ChevronRight className="size-3.5" />
        <Link
          href={`/tim-kiem?transaction=${listing.transaction}&city=${listing.citySlug}`}
          className="hover:text-foreground"
        >
          {listing.city}
        </Link>
        <ChevronRight className="size-3.5" />
        <Link
          href={`/tim-kiem?transaction=${listing.transaction}&city=${listing.citySlug}&district=${listing.districtSlug}`}
          className="hover:text-foreground"
        >
          {listing.district}
        </Link>
      </nav>

      <Gallery
        mode={galleryMode}
        images={listing.images}
        title={listing.title}
        videoUrl={listing.videoUrl}
        tourScenes={activeTourScenes}
        linkedRooms={listing.linkedRooms}
        hero={
          <ViewTransition name={`listing-photo-${listing.id}`} share="morph" default="none">
            <Image
              src={listing.images[0]}
              alt={listing.title}
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </ViewTransition>
        }
      />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          {/* Tiêu đề & giá */}
          <header className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <span
                className={
                  listing.transaction === "thue"
                    ? "rounded-full border border-emerald-600/25 bg-emerald-600/12 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200"
                    : "rounded-full border border-brand/25 bg-brand-soft px-3 py-1 text-xs font-bold text-brand-strong"
                }
              >
                {TRANSACTION_LABEL[listing.transaction]}
              </span>
              {listing.tier === "vip" && (
                <span className="rounded-full bg-[#D4B06A] px-3 py-1 text-xs font-bold uppercase text-[#141619]">VIP</span>
              )}
              {listing.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                  <ShieldCheck className="size-3.5" /> Tin đã xác thực
                </span>
              )}
              {listing.videoUrl && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">
                  <Play className="size-3.5 text-brand" /> Có Video Tour
                </span>
              )}
              {listing.has3dTour && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">
                  <Box className="size-3.5 text-brand" /> Có Tour 360°
                </span>
              )}
              <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">
                {PROPERTY_TYPE_LABEL[listing.propertyType]}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-balance sm:text-4xl">{listing.title}</h1>
            <p className="flex items-start gap-1.5 text-muted">
              <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
              <span>
                {listing.address}, {listing.ward}, {listing.city} · Khu vực {listing.district}
              </span>
            </p>
            <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border py-5">
              <div>
                <p className="text-3xl font-bold text-brand-strong">{formatListingPrice(listing)}</p>
                {perM2 && <p className="mt-1 text-sm text-muted">~ {perM2}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2" data-print-hide>
                <CompareButton id={listing.id} withLabel />
                <FavoriteButton id={listing.id} withLabel />
                <ShareButton title={listing.title} />
                <PrintBrochureButton />
              </div>
            </div>
          </header>

          {/* Thông số */}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Đặc điểm bất động sản</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map(({ icon: Icon, label, value, href }) => (
                <div key={label} className="rounded-2xl border border-border bg-surface p-4">
                  <dt className="flex items-center gap-1.5 text-xs text-muted">
                    <Icon className="size-3.5" /> {label}
                  </dt>
                  <dd className="mt-1 font-semibold">
                    {href ? (
                      <Link href={href} className="text-brand-strong hover:underline">
                        {value}
                      </Link>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {valuation && <ValuationCard listing={listing} valuation={valuation} />}

          {listing.propertyType === "dat-nen" ? (
            <LandLotPlan
              area={listing.area}
              address={`${listing.address}, ${listing.ward}, ${listing.district}, ${listing.city}`}
              direction={listing.direction}
              priceLabel={formatListingPrice(listing)}
              legalLabel={LEGAL_LABEL[listing.legal]}
              title={listing.title}
            />
          ) : (
            <>
              {listing.propertyType !== "van-phong" && <VirtualStaging />}
              <FloorPlanExplorer
                area={listing.area}
                bedrooms={listing.bedrooms}
                bathrooms={listing.bathrooms}
                propertyType={listing.propertyType}
                floors={listing.floors}
                direction={listing.direction}
                title={listing.title}
                roomImages={listing.images}
                linkedRooms={listing.linkedRooms}
                has3dTour={Boolean(activeTourScenes)}
                customBlueprint={listing.customBlueprint}
              />
            </>
          )}

          {/* Mô tả */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">Mô tả</h2>
            <p className="whitespace-pre-line leading-relaxed text-foreground/90">{listing.description}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
              <p className="flex flex-wrap gap-x-4 gap-y-1">
                <span>Mã tin: {listing.id}</span>
                <span>Ngày đăng: {formatDate(listing.postedAt)}</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="size-3.5" /> {formatNumber(listing.views)} lượt xem
                </span>
              </p>
              <ReportListingButton
                listingId={listing.id}
                listingSlug={listing.slug}
                listingTitle={listing.title}
              />
            </div>
          </section>

          {/* Tiện ích */}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Tiện ích nổi bật</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {listing.amenities.map((a) => (
                <li key={a} className="flex items-center gap-2 text-sm">
                  <span className="grid size-6 place-items-center rounded-full bg-brand-soft text-brand-strong">
                    <Check className="size-3.5" />
                  </span>
                  {a}
                </li>
              ))}
            </ul>
          </section>

          {/* Bản đồ & Tiện ích xung quanh */}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Vị trí &amp; Kết nối khu vực</h2>
            <ListingMap
              points={[
                {
                  id: listing.id,
                  lat: listing.lat,
                  lng: listing.lng,
                  label: formatShortPrice(listing),
                  vip: listing.tier === "vip",
                  title: listing.title,
                  subtitle: `${listing.district}, ${listing.city}`,
                  image: listing.images[0],
                  href: `/bat-dong-san/${listing.slug}`,
                  propertyType: listing.propertyType,
                  transaction: listing.transaction,
                  kind: "listing",
                  floors: listing.floors,
                  area: listing.area,
                  projectName: listing.project,
                  projectSlug: listing.projectSlug,
                  districtSlug: listing.districtSlug,
                  bearingDeg: listing.bearingDeg,
                  lotWidthM: listing.lotWidthM,
                  lotDepthM: listing.lotDepthM,
                },
              ]}
              activeId={listing.id}
              zoom={15.6}
              interactive={false}
              className="h-80 rounded-[var(--radius-card)] border border-border"
            />
            <NearbyPois pois={getNearbyPois(listing.lat, listing.lng, listing.citySlug, 6)} />
          </section>

          <PriceHistoryCard listingId={listing.id} transaction={listing.transaction} history={priceHistory} />

          {listing.transaction === "ban" && <LoanCalculator price={listing.price} />}

          <OwnershipInsights
            price={listing.price}
            transaction={listing.transaction}
            propertyType={listing.propertyType}
            direction={listing.direction}
          />
        </div>

        {/* Cột liên hệ */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <ContactCard
            agent={listing.agent}
            listingTitle={listing.title}
            listingSlug={listing.slug}
            transaction={listing.transaction}
            propertyType={listing.propertyType}
          />
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">Bất động sản tương tự</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((l) => (
              <ListingCard key={l.id} listing={l} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Dữ liệu có cấu trúc schema.org cho Google & các AI assistant (SEO + GEO) */
function JsonLd({ listing }: { listing: Listing }) {
  const url = `${SITE.url}/bat-dong-san/${listing.slug}`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RealEstateListing",
        "@id": url,
        url,
        name: listing.title,
        description: listing.description,
        datePosted: listing.postedAt,
        image: listing.images.map((src) => toAbsoluteUrl(src)),
        offers: {
          "@type": "Offer",
          price: listing.price,
          priceCurrency: "VND",
          businessFunction:
            listing.transaction === "thue" ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell",
          availability: "https://schema.org/InStock",
        },
        mainEntity: {
          "@type": listing.propertyType === "can-ho" ? "Apartment" : listing.propertyType === "dat-nen" ? "Place" : "House",
          floorSize: { "@type": "QuantitativeValue", value: listing.area, unitCode: "MTK" },
          numberOfRooms: listing.bedrooms || undefined,
          numberOfBathroomsTotal: listing.bathrooms || undefined,
          address: {
            "@type": "PostalAddress",
            streetAddress: listing.address,
            addressLocality: listing.ward,
            addressRegion: listing.city,
            addressCountry: "VN",
          },
          geo: { "@type": "GeoCoordinates", latitude: listing.lat, longitude: listing.lng },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE.url },
          {
            "@type": "ListItem",
            position: 2,
            name: listing.city,
            item: `${SITE.url}/tim-kiem?transaction=${listing.transaction}&city=${listing.citySlug}`,
          },
          { "@type": "ListItem", position: 3, name: listing.title, item: url },
        ],
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
