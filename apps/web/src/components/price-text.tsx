"use client";

import { ShieldCheck } from "lucide-react";
import { formatUsdApprox, UI_COPY, useLocale } from "@/lib/i18n";
import type { PropertyType, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PriceText({
  priceLabel,
  priceVnd,
  transaction,
  className,
  badgeClassName,
}: {
  priceLabel: string;
  priceVnd: number;
  transaction?: TransactionType;
  className?: string;
  badgeClassName?: string;
}) {
  const { locale } = useLocale();
  const showUsd = locale === "en" && priceVnd > 0;
  const usdLabel = showUsd
    ? `${formatUsdApprox(priceVnd)}${transaction === "thue" ? "/mo" : ""}`
    : null;

  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5", className)}>
      <span className="shrink-0">{priceLabel}</span>
      {usdLabel && (
        <span
          data-testid="usd-price-badge"
          className={cn(
            "inline-flex shrink-0 items-center rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold leading-tight text-brand-strong",
            badgeClassName,
          )}
        >
          {usdLabel}
        </span>
      )}
    </span>
  );
}

export function ListingCardTransactionBadge({ transaction }: { transaction: TransactionType }) {
  const { locale } = useLocale();
  const copy = UI_COPY[locale].listingCard;
  return (
    <span className="glass inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-foreground shadow-sm">
      {transaction === "thue" ? copy.forRent : copy.forSale}
    </span>
  );
}

export function ListingCardPhotoMeta({
  propertyType,
  photoCount,
  activeIndex = 0,
}: {
  propertyType: PropertyType;
  photoCount: number;
  activeIndex?: number;
}) {
  const { locale } = useLocale();
  const copy = UI_COPY[locale].listingCard;
  return (
    <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md tabular-nums">
      {copy.propertyTypes[propertyType]} ·{" "}
      {activeIndex > 0 && photoCount > 1
        ? `${activeIndex + 1}/${photoCount}`
        : `${photoCount} ${copy.photos}`}
    </span>
  );
}

export function ListingCardVerifiedBadge({ className }: { className?: string }) {
  const { locale } = useLocale();
  const copy = UI_COPY[locale].listingCard;
  const compactLabel = locale === "vi" ? "Xác thực" : copy.verified;
  return (
    <span
      className={cn(
        "ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-brand-strong",
        className,
      )}
      title={copy.verifiedAria}
    >
      <ShieldCheck className="size-3 shrink-0 text-brand" aria-hidden />
      <span>{compactLabel}</span>
    </span>
  );
}
