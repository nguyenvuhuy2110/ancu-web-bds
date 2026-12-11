import Image from "next/image";
import { Building2, CheckCircle2 } from "lucide-react";
import { AiSearchBox } from "@/components/ai-search-box";
import { HeroVideo } from "@/components/hero-video";
import {
  type HeroFlagshipSummary,
  HomeCategoriesBar,
  HomeCityCardContent,
  HomeCtaBanner,
  HomeEmptyProjectsCard,
  HomeExperienceShowcase,
  HomeFeaturedShowcase,
  HomeFeaturesGrid,
  HomeHeroCopy,
  HomeHeroVerifiedPreview,
  HomeProject3DBadge,
  HomeProjectCountBadge,
  HomeProjectFlagshipCta,
  HomeProjectLocation,
  HomeProjectPriceFooter,
  HomeProjectStatusBadge,
  HomeRealtimeMetricsProvider,
  HomeSectionHeading,
  HomeTrustProofBar,
  MarketPulseMarquee,
} from "@/components/home-bilingual-copy";
import { ListingCard } from "@/components/listing-card";
import { ScrollReveal, SpotlightCard } from "@/components/motion/scroll-reveal";
import { PersonalizedRail } from "@/components/personalized-rail";
import { IMAGES, VIDEOS } from "@/lib/data/images";
import { CITIES } from "@/lib/data/locations";
import { formatListingPrice, formatPrice } from "@/lib/format";
import { getAllListings, getAllProjects, getCityStats, getFeaturedListings } from "@/lib/queries";
import { getCachedRealtimePlatformMetrics } from "@/lib/realtime-metrics";
import type { Listing } from "@/lib/types";

const CITY_IMAGES: Record<string, string> = {
  "ho-chi-minh": IMAGES.heroSkyline,
  "ha-noi": IMAGES.hanoiIndochine,
  "da-nang": IMAGES.beachCondo,
};

const HERO_SPOTLIGHT_LABELS: Record<string, string> = {
  "1002": "Penthouse Quận 1",
  "1001": "The Metropole 2PN",
  "1004": "Biệt thự Thảo Điền",
  "2001": "Biệt thự Hồ Tây",
};

function toHeroSummary(listing: Listing): HeroFlagshipSummary {
  const label = HERO_SPOTLIGHT_LABELS[listing.id];
  return {
    slug: listing.slug,
    title: listing.title,
    shortLabel: label ? `${label} · ${formatListingPrice(listing)}` : undefined,
    location: `${listing.district}, ${listing.city}`,
    priceLabel: formatListingPrice(listing),
    area: listing.area,
    image: listing.images[0],
  };
}

export default async function HomePage() {
  const [featured, stats, projects, allListings, realtimeMetrics] = await Promise.all([
    getFeaturedListings(8),
    getCityStats(),
    getAllProjects(),
    getAllListings(),
    getCachedRealtimePlatformMetrics(),
  ]);

  const [flagshipProject, ...secondaryProjects] = projects.slice(0, 5);

  const preferredHeroIds = ["1002", "1001", "1004", "2001"];
  const pickedHeroListings = preferredHeroIds
    .map((id) => allListings.find((l) => l.id === id && l.verified))
    .filter((l): l is Listing => Boolean(l));

  const heroTickerListings =
    pickedHeroListings.length >= 2
      ? pickedHeroListings
      : featured.filter((l) => l.verified).slice(0, 4);

  const heroTickerItems = heroTickerListings.map(toHeroSummary);

  return (
    <HomeRealtimeMetricsProvider initialMetrics={realtimeMetrics}>
      {/* ───────── FULL-BLEED CINEMATIC HERO + UNCLIPPED AI COMMAND BAR ───────── */}
      {/* Outer Hero <section> has NO z-index and NO isolate so z-0 video sits BELOW z-10 Category Dock while z-30 foreground + z-50 dropdown float ABOVE Category Dock */}
      <section className="relative -mt-16 pt-16 pb-20 text-white sm:pb-24 lg:pb-28">
        {/* Background Video/Photo + Ambient Champagne-Gold Shimmer Wrapper (z-0 + overflow-hidden isolated here) */}
        <div className="hero-kenburns-stage pointer-events-none absolute inset-0 z-0 overflow-hidden border-b border-border/60 bg-[#0b0e14]">
          <HeroVideo
            videoSrc={VIDEOS.heroSaigon}
            posterSrc={IMAGES.heroSkyline}
            alt="Toàn cảnh đô thị hiện đại lúc hoàng hôn"
          />
          <div
            aria-hidden="true"
            className="animate-gold-aura pointer-events-none absolute -top-24 left-1/2 z-[3] h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(243,210,143,0.16)_0%,rgba(212,163,89,0.06)_45%,transparent_72%)] blur-2xl"
          />
          <div
            aria-hidden="true"
            className="animate-gold-aura-alt pointer-events-none absolute top-16 right-[8%] z-[3] h-[260px] w-[420px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(226,184,107,0.12)_0%,transparent_70%)] blur-2xl"
          />
        </div>

        <div className="container-page relative z-30 pt-12 sm:pt-16 lg:pt-20">
          <HomeHeroCopy />

          {/* Search Command Wrapper: z-40 so suggestions dropdown paints cleanly above pill & dock */}
          <div className="relative z-40 mx-auto mt-7 max-w-2xl">
            <AiSearchBox tone="hero" />
          </div>

          {/* Live Cycling Verified Residence Ticker Card: z-10 below dropdown */}
          {heroTickerItems.length > 0 && (
            <div className="relative z-10 mt-7">
              <HomeHeroVerifiedPreview items={heroTickerItems} />
            </div>
          )}
        </div>
      </section>

      {/* ───────── FLOATING CATEGORY DOCK, ANIMATED TRUST BAR & MARKET PULSE MARQUEE ───────── */}
      <section className="container-page relative z-10 -mt-10">
        <HomeCategoriesBar />
        <HomeTrustProofBar
          totalListings={realtimeMetrics.totalActiveListings}
          totalProjects={realtimeMetrics.projectCount}
        />
        <MarketPulseMarquee />
      </section>

      {/* ───────── PERSONALIZED RAIL ───────── */}
      <PersonalizedRail
        excludeIds={featured.map((l) => l.id)}
        meta={allListings.map((l) => ({
          id: l.id,
          citySlug: l.citySlug,
          propertyType: l.propertyType,
          transaction: l.transaction,
        }))}
        cards={allListings.map((l) => (
          <ListingCard key={l.id} listing={l} compact disableViewTransition />
        ))}
      />

      {/* ───────── BẤT ĐỘNG SẢN NỔI BẬT (INTERACTIVE LIVE CATEGORY SHOWCASE) ───────── */}
      <section className="container-page mt-20 sm:mt-24">
        <HomeFeaturedShowcase featured={featured} allListings={allListings} />
      </section>

      {/* ───────── DỰ ÁN TÂM ĐIỂM (BENTO FEATURED DEVELOPMENTS) ───────── */}
      <section className="mt-24 border-y border-border bg-surface-2/55 py-20 sm:mt-28 sm:py-24 dark:bg-surface/35">
        <div className="container-page">
          <ScrollReveal>
            <HomeSectionHeading
              section="projects"
              actionHref="/du-an"
              secondaryHref="/tim-kiem?view=map"
              secondaryLabelVi="Mở Sa Bàn Map 3D"
              secondaryLabelEn="Open 3D Map"
            />
          </ScrollReveal>

          {projects.length === 0 || !flagshipProject ? (
            <HomeEmptyProjectsCard />
          ) : (
            <div className="mt-8 space-y-6">
              {/* Flagship Project Bento Card */}
              <ScrollReveal>
                <SpotlightCard
                  href={`/du-an/${flagshipProject.slug}`}
                  className="editorial-card group grid overflow-hidden lg:grid-cols-12"
                >
                  <div className="p-3 pb-0 lg:col-span-7 lg:p-3.5 lg:pr-0">
                    <div className="relative aspect-[16/10] h-full overflow-hidden rounded-[16px] bg-surface-2 lg:aspect-auto lg:min-h-[370px]">
                      <Image
                        src={flagshipProject.coverImage}
                        alt={flagshipProject.name}
                        fill
                        sizes="(min-width: 1024px) 58vw, 100vw"
                        className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/65 via-black/15 to-transparent"
                      />
                      <HomeProjectStatusBadge status={flagshipProject.status} />
                      <HomeProjectCountBadge count={flagshipProject.listingCount} />
                    </div>
                  </div>

                  <div className="flex flex-col p-6 sm:p-8 lg:col-span-5 lg:p-9">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong">
                        <Building2 className="size-3.5 text-brand" aria-hidden />
                        {flagshipProject.developer}
                      </span>
                      <HomeProject3DBadge />
                    </div>
                    <h3 className="font-display mt-3 text-3xl font-semibold leading-tight text-foreground transition-colors duration-200 group-hover:text-brand-strong sm:text-4xl">
                      {flagshipProject.name}
                    </h3>
                    <HomeProjectLocation district={flagshipProject.district} city={flagshipProject.city} />
                    <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted">
                      {flagshipProject.description}
                    </p>
                    {flagshipProject.highlights.length > 0 && (
                      <ul className="mt-5 space-y-1.5 rounded-xl bg-surface-2/70 p-3.5 text-xs text-foreground/90 sm:text-sm">
                        {flagshipProject.highlights.slice(0, 2).map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-auto pt-5">
                      <HomeProjectPriceFooter priceText={formatPrice(flagshipProject.priceFromPerM2)} />
                      <div className="mt-4">
                        <HomeProjectFlagshipCta />
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </ScrollReveal>

              {/* Secondary Developments Bento Grid */}
              {secondaryProjects.length > 0 && (
                <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {secondaryProjects.map((p, idx) => (
                    <ScrollReveal key={p.id} delay={idx * 65} className="h-full">
                      <SpotlightCard
                        href={`/du-an/${p.slug}`}
                        className="editorial-card group flex h-full flex-col overflow-hidden"
                      >
                        <div className="shrink-0 p-2.5 pb-0">
                          <div className="relative aspect-[16/10] overflow-hidden rounded-[16px] bg-surface-2">
                            <Image
                              src={p.coverImage}
                              alt={p.name}
                              fill
                              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                              className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent"
                            />
                            <HomeProjectStatusBadge status={p.status} compact />
                            <HomeProjectCountBadge count={p.listingCount} />
                          </div>
                        </div>
                        <div className="flex flex-1 flex-col px-4 pt-3.5 pb-4">
                          <p className="truncate text-xs font-semibold text-brand-strong">
                            {p.developer}
                          </p>
                          <h3 className="font-display mt-1 line-clamp-2 min-h-[2.56em] text-[1.2rem] font-semibold leading-[1.28] text-foreground transition-colors group-hover:text-brand-strong">
                            {p.name}
                          </h3>
                          <HomeProjectLocation district={p.district} city={p.city} />
                          <div className="mt-4 flex flex-1 flex-col justify-end">
                            <HomeProjectPriceFooter priceText={formatPrice(p.priceFromPerM2)} />
                          </div>
                        </div>
                      </SpotlightCard>
                    </ScrollReveal>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ───────── KHÁM PHÁ THEO THÀNH PHỐ (INTERACTIVE CITY SHOWCASE) ───────── */}
      <section className="container-page mt-24 sm:mt-28">
        <ScrollReveal>
          <HomeSectionHeading section="cities" actionHref="/tim-kiem" />
        </ScrollReveal>
        <div className="mt-8 grid items-stretch gap-6 md:grid-cols-3">
          {CITIES.map((city, i) => {
            const s = stats.find((x) => x.citySlug === city.slug);
            return (
              <ScrollReveal key={city.slug} delay={i * 75} className="h-full">
                <SpotlightCard
                  href={`/tim-kiem?city=${city.slug}`}
                  tone="dark"
                  className="group relative isolate flex h-full min-h-[370px] flex-col justify-end overflow-hidden rounded-2xl border border-border bg-[#090D16] p-7 text-white shadow-card transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-brand/50 hover:shadow-float sm:min-h-[410px]"
                >
                  <Image
                    src={CITY_IMAGES[city.slug]}
                    alt={city.name}
                    fill
                    sizes="(min-width: 768px) 33vw, 100vw"
                    className="-z-20 object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 bg-gradient-to-t from-[#080C14]/92 via-[#080C14]/38 to-transparent"
                  />

                  <HomeCityCardContent
                    citySlug={city.slug}
                    cityName={city.name}
                    districts={city.districts.slice(0, 3)}
                    count={s?.count ?? 0}
                    avgPriceText={s?.avgPricePerM2 ? formatPrice(s.avgPricePerM2) : undefined}
                  />
                </SpotlightCard>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* ───────── ĐỊNH GIÁ & PHÂN TÍCH THỊ TRƯỜNG BẰNG AI (MODERN PROPTECH SUITE) ───────── */}
      <section className="container-page mt-24 sm:mt-28">
        <ScrollReveal>
          <HomeSectionHeading section="features" />
        </ScrollReveal>
        <HomeExperienceShowcase />
        <HomeFeaturesGrid />
      </section>

      {/* ───────── TƯ VẤN & KÝ GỬI CHUYÊN BIỆT ───────── */}
      <section className="container-page mt-24 sm:mt-28">
        <HomeCtaBanner />
      </section>
    </HomeRealtimeMetricsProvider>
  );
}
