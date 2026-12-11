"use client";

import { useRef, useState, ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeftRight,
  Bath,
  BedDouble,
  Box,
  Check,
  Compass,
  Crown,
  Heart,
  MapPin,
  Maximize2,
  Play,
} from "lucide-react";
import { useCompare } from "@/lib/compare";
import { useFavorites } from "@/lib/favorites";
import { formatListingPrice, formatPricePerM2 } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import type { Direction, Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ListingCardPhotoMeta,
  ListingCardTransactionBadge,
  ListingCardVerifiedBadge,
  PriceText,
} from "./price-text";

const DIRECTION_EN: Record<Direction, string> = {
  "Đông": "East",
  "Tây": "West",
  "Nam": "South",
  "Bắc": "North",
  "Đông Nam": "Southeast",
  "Đông Bắc": "Northeast",
  "Tây Nam": "Southwest",
  "Tây Bắc": "Northwest",
};

function trimEnNumber(value: number, digits = 2): string {
  const fixed = value.toFixed(digits);
  return fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
}

function formatListingPriceForLocale(listing: Listing, isVi: boolean): string {
  if (isVi) return formatListingPrice(listing);
  const BILLION = 1_000_000_000;
  const MILLION = 1_000_000;
  let base: string;
  if (listing.price >= 10 * BILLION) {
    base = `${trimEnNumber(listing.price / BILLION, 1)}B VND`;
  } else if (listing.price >= BILLION) {
    base = `${trimEnNumber(listing.price / BILLION, 2)}B VND`;
  } else if (listing.price >= MILLION) {
    base = `${trimEnNumber(listing.price / MILLION, 1)}M VND`;
  } else {
    base = `${listing.price.toLocaleString("en-US")} VND`;
  }
  return listing.transaction === "thue" ? `${base}/mo` : base;
}

function formatPricePerM2ForLocale(listing: Listing, isVi: boolean): string | null {
  if (isVi) return formatPricePerM2(listing);
  if (listing.transaction === "thue" || listing.area <= 0) return null;
  const millions = listing.price / listing.area / 1_000_000;
  return `${trimEnNumber(millions, 1)}M/m²`;
}

function CardCompareAction({ id, isVi }: { id: string; isVi: boolean }) {
  const { has, toggle } = useCompare();
  const active = has(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(id);
      }}
      aria-pressed={active}
      aria-label={
        isVi
          ? active
            ? "Bỏ khỏi danh sách so sánh"
            : "Thêm vào so sánh"
          : active
            ? "Remove from compare"
            : "Add to compare"
      }
      title={
        isVi
          ? active
            ? "Đã thêm vào so sánh"
            : "So sánh bất động sản"
          : active
            ? "Added to compare"
            : "Add to compare"
      }
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full shadow-card transition hover:scale-105 active:scale-90",
        active ? "bg-brand text-white" : "glass text-foreground",
      )}
    >
      {active ? <Check className="size-4" /> : <ArrowLeftRight className="size-4" />}
    </button>
  );
}

function CardFavoriteAction({ id, isVi }: { id: string; isVi: boolean }) {
  const { has, toggle } = useFavorites();
  const active = has(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(id);
      }}
      aria-pressed={active}
      aria-label={
        isVi
          ? active
            ? "Bỏ lưu tin"
            : "Lưu tin"
          : active
            ? "Remove saved listing"
            : "Save listing"
      }
      title={
        isVi
          ? active
            ? "Đã lưu tin"
            : "Lưu tin"
          : active
            ? "Saved listing"
            : "Save listing"
      }
      className="glass inline-flex size-9 items-center justify-center rounded-full shadow-card transition hover:scale-105 active:scale-90"
    >
      <Heart
        className={cn("size-[18px] transition", active ? "fill-danger text-danger" : "text-foreground")}
      />
    </button>
  );
}

export function ListingCard({
  listing,
  priority,
  compact,
  featuredHero,
  disableViewTransition,
  className,
}: {
  listing: Listing;
  priority?: boolean;
  compact?: boolean;
  featuredHero?: boolean;
  disableViewTransition?: boolean;
  className?: string;
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const priceLabel = formatListingPriceForLocale(listing, isVi);
  const perM2 = formatPricePerM2ForLocale(listing, isVi);
  const previewImages = listing.images.slice(0, 3);
  const hasScrub = previewImages.length > 1;

  const [activeIdx, setActiveIdx] = useState(0);
  const [loadedExtra, setLoadedExtra] = useState(false);
  const photoFrameRef = useRef<HTMLDivElement | null>(null);

  const imageSizes = featuredHero
    ? "(min-width: 1024px) 50vw, 100vw"
    : "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 100vw";

  function handlePointerEnter() {
    if (hasScrub && !loadedExtra) {
      setLoadedExtra(true);
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (!hasScrub || e.pointerType === "touch") return;
    const frame = photoFrameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    if (
      e.clientY < rect.top ||
      e.clientY > rect.bottom ||
      e.clientX < rect.left ||
      e.clientX > rect.right
    ) {
      return;
    }
    if (!loadedExtra) setLoadedExtra(true);
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const nextIdx = Math.min(
      previewImages.length - 1,
      Math.max(0, Math.floor(relX * previewImages.length)),
    );
    if (nextIdx !== activeIdx) {
      setActiveIdx(nextIdx);
    }
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLElement>) {
    if (!hasScrub || e.pointerType === "touch") return;
    if (activeIdx !== 0) {
      setActiveIdx(0);
    }
  }

  const cover = (
    <Image
      src={previewImages[0]}
      alt={listing.title}
      fill
      sizes={imageSizes}
      className={cn(
        "object-cover transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
        activeIdx === 0 ? "opacity-100" : "opacity-0",
      )}
      priority={priority}
    />
  );

  return (
    <article
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        "editorial-card group relative flex h-full cursor-pointer flex-col overflow-hidden bg-surface",
        listing.tier === "vip" && "border-brand/30",
        className,
      )}
    >
      {/* Inset Rounded Gallery Frame — zero full-bleed horizontal divider line */}
      <div className={cn("shrink-0", featuredHero ? "p-3 pb-0" : "p-2.5 pb-0")}>
        <div
          ref={photoFrameRef}
          className="relative aspect-[16/10] overflow-hidden rounded-[16px] bg-surface-2"
        >
          {disableViewTransition ? (
            cover
          ) : (
            <ViewTransition name={`listing-photo-${listing.id}`} share="morph" default="none">
              {cover}
            </ViewTransition>
          )}

          {hasScrub &&
            loadedExtra &&
            previewImages.slice(1).map((src, i) => {
              const idx = i + 1;
              const roomLabel = listing.linkedRooms?.[idx]?.label;
              return (
                <Image
                  key={src}
                  src={src}
                  alt={roomLabel ? `${listing.title} — ${roomLabel}` : `${listing.title} (${idx + 1})`}
                  fill
                  sizes={imageSizes}
                  className={cn(
                    "pointer-events-none object-cover transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
                    activeIdx === idx ? "opacity-100" : "opacity-0",
                  )}
                />
              );
            })}

          {/* Soft bottom vignette inside the rounded gallery frame for crisp pill contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/60 via-black/15 to-transparent"
          />

          {/* Top-left badges: VIP + Transaction type */}
          <div
            className={cn(
              "pointer-events-none absolute top-2.5 left-2.5 z-10 flex",
              featuredHero ? "items-center gap-1.5" : "flex-col items-start gap-1",
            )}
          >
            {listing.tier === "vip" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DFB86C] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.04em] text-[#141008] shadow-sm">
                <Crown className="size-3" aria-hidden />
                VIP
              </span>
            )}
            <ListingCardTransactionBadge transaction={listing.transaction} />
          </div>

          {/* Top-center interactive room-preview scrub bars */}
          {hasScrub && (
            <div
              role="group"
              aria-label={isVi ? "Xem nhanh ảnh các không gian" : "Quick room photo preview"}
              className="absolute top-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/45 px-1.5 py-0.5 opacity-80 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100"
            >
              {previewImages.map((_, idx) => {
                const isActive = activeIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={
                      isVi
                        ? `Xem ảnh ${idx + 1} trên ${previewImages.length}`
                        : `Preview photo ${idx + 1} of ${previewImages.length}`
                    }
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!loadedExtra) setLoadedExtra(true);
                      setActiveIdx(idx);
                    }}
                    className="group/scrub flex cursor-pointer items-center px-0.5 py-1.5 focus-visible:outline-white"
                  >
                    <span
                      className={cn(
                        "block h-1 rounded-full transition-all duration-300",
                        isActive
                          ? "w-4 bg-[#F3D28F]"
                          : "w-2.5 bg-white/70 group-hover/scrub:bg-white",
                      )}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* Top-right Compare & Favorite controls */}
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
            <CardCompareAction id={listing.id} isVi={isVi} />
            <CardFavoriteAction id={listing.id} isVi={isVi} />
          </div>

          {/* Bottom-left photo meta & bottom-right 360° / 3D or Video pill */}
          <ListingCardPhotoMeta
            propertyType={listing.propertyType}
            photoCount={listing.images.length}
            activeIndex={activeIdx}
          />
          {listing.has3dTour ? (
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              <Box className="size-3 text-[#F2D18C]" aria-hidden />
              360° / 3D
            </span>
          ) : listing.videoUrl ? (
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              <Play className="size-3 fill-current text-[#F2D18C]" aria-hidden />
              Video
            </span>
          ) : null}
        </div>
      </div>

      {/* Equal-Height Seamless Property Details (zero horizontal border lines) */}
      <div
        className={cn(
          "flex flex-1 flex-col gap-2",
          compact ? "px-3 pt-3 pb-3.5" : featuredHero ? "p-6 pt-4 sm:p-7 sm:pt-5" : "px-3.5 pt-3.5 pb-4",
        )}
      >
        {/* 1. Fixed single-row Price + triệu/m² */}
        <div
          className={cn(
            "flex min-w-0 items-baseline justify-between gap-2 overflow-hidden whitespace-nowrap",
            !featuredHero && "h-7 items-center",
          )}
        >
          <p
            className={cn(
              "min-w-0 truncate font-bold tracking-tight text-brand-strong tabular-nums",
              featuredHero ? "text-2xl sm:text-[1.65rem]" : "text-lg leading-7",
            )}
          >
            <PriceText
              priceLabel={priceLabel}
              priceVnd={listing.price}
              transaction={listing.transaction}
              className={!featuredHero ? "flex-nowrap whitespace-nowrap" : undefined}
            />
          </p>
          {perM2 && (
            <p className="shrink-0 text-xs font-medium text-muted tabular-nums">
              {perM2}
            </p>
          )}
        </div>

        {/* 2. Fixed 2-line Title height (1-line and 2-line titles share exact height) */}
        <h3
          className={cn(
            "font-display text-foreground transition-colors duration-200 group-hover:text-brand-strong",
            featuredHero
              ? "line-clamp-2 min-h-[2.4em] text-2xl font-semibold leading-[1.2] tracking-[-0.01em] sm:text-[1.75rem]"
              : "line-clamp-2 h-[2.56em] min-h-[2.56em] text-[1.15rem] font-semibold leading-[1.28]",
          )}
        >
          <Link href={`/bat-dong-san/${listing.slug}`} className="after:absolute after:inset-0" prefetch={true}>
            {listing.title}
          </Link>
        </h3>

        {featuredHero && listing.description && (
          <p className="line-clamp-2 text-sm leading-relaxed text-muted">{listing.description}</p>
        )}

        {/* 3. Fixed 1-line Location */}
        <p className="flex h-5 min-w-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium leading-5 text-muted sm:text-[13px]">
          <MapPin className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span className="truncate">
            {listing.district}, {listing.city}
          </span>
        </p>

        {/* 4. Seamless Single-Line Soft Surface Spec Capsule (zero border-t, never wraps, zero clipping) */}
        <div className="mt-auto flex h-9 items-center justify-between gap-1.5 whitespace-nowrap rounded-xl bg-surface-2/80 px-2.5 text-[11px] text-muted tabular-nums">
          <div className="flex min-w-0 items-center gap-1 truncate">
            <Maximize2 className="size-3 shrink-0 text-brand" aria-hidden />
            <span className="font-semibold text-foreground">{listing.area} m²</span>
            {listing.bedrooms > 0 && (
              <>
                <span aria-hidden="true" className="text-muted">
                  ·
                </span>
                {featuredHero && <BedDouble className="size-3.5 shrink-0 text-muted" aria-hidden />}
                <span>
                  {listing.bedrooms} {isVi ? "PN" : "BR"}
                </span>
              </>
            )}
            {listing.bathrooms > 0 && (
              <>
                <span aria-hidden="true" className="text-muted">
                  ·
                </span>
                {featuredHero && <Bath className="size-3.5 shrink-0 text-muted" aria-hidden />}
                <span>
                  {listing.bathrooms} {isVi ? "WC" : "BA"}
                </span>
              </>
            )}
            {featuredHero && listing.direction && (
              <>
                <span aria-hidden="true" className="text-muted">
                  ·
                </span>
                <Compass className="size-3.5 shrink-0 text-muted" aria-hidden />
                <span>{isVi ? listing.direction : (DIRECTION_EN[listing.direction] ?? listing.direction)}</span>
              </>
            )}
          </div>
          {listing.verified && <ListingCardVerifiedBadge className="shrink-0" />}
        </div>
      </div>
    </article>
  );
}
