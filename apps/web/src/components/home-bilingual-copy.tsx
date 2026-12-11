"use client";

import { createContext, type ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Box,
  Building2,
  Castle,
  Compass,
  Eye,
  Home as HomeIcon,
  KeyRound,
  LandPlot,
  LineChart,
  Map,
  MapPin,
  Megaphone,
  MessageSquareText,
  PhoneCall,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import {
  AnimatedCounter,
  FloatingCard,
  ScrollReveal,
  SpotlightCard,
  usePrefersReducedMotion,
} from "@/components/motion/scroll-reveal";
import { useRealtimeMetrics, type UseRealtimeMetricsResult } from "@/hooks/use-realtime-metrics";
import { CURRENT_QUARTER_LABEL, CURRENT_YEAR } from "@/lib/current-time";
import { PROJECT_STATUS_LABEL } from "@/lib/data/projects";
import { UI_COPY, useLocale } from "@/lib/i18n";
import type { RealtimePlatformMetrics } from "@/lib/realtime-metrics";
import type { Listing, Project, PropertyType } from "@/lib/types";
import { cn } from "@/lib/utils";

const HomeRealtimeMetricsContext = createContext<UseRealtimeMetricsResult | null>(null);

export function HomeRealtimeMetricsProvider({
  initialMetrics,
  children,
}: {
  initialMetrics: RealtimePlatformMetrics;
  children: ReactNode;
}) {
  const live = useRealtimeMetrics(initialMetrics);
  return (
    <HomeRealtimeMetricsContext.Provider value={live}>
      {children}
    </HomeRealtimeMetricsContext.Provider>
  );
}

function formatCompactDecimal(value: number, isVi: boolean): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return isVi ? rounded.toFixed(1).replace(".", ",") : rounded.toFixed(1);
}

const ANNOUNCEMENT_STORAGE_KEY = "ancu:announcement-dismissed";
const announcementListeners = new Set<() => void>();

function subscribeAnnouncement(listener: () => void) {
  announcementListeners.add(listener);
  return () => {
    announcementListeners.delete(listener);
  };
}

function getDismissedAnnouncement(): string | null {
  try {
    return window.sessionStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function dismissAnnouncement(rawMessage: string) {
  try {
    window.sessionStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, rawMessage);
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
  announcementListeners.forEach((l) => l());
}

function translateAnnouncementBanner(message: string): string {
  const trimmed = message.trim();
  if (
    trimmed ===
    "Miễn phí xác thực eKYC · Nhập mã ANCU2026 giảm 15% mọi gói VIP trong tháng này."
  ) {
    return "Free eKYC verification · Use code ANCU2026 for 15% off all VIP plans this month.";
  }
  if (trimmed.includes("Miễn phí xác thực eKYC") && trimmed.includes("ANCU2026")) {
    return "Free eKYC verification · Use code ANCU2026 for 15% off all VIP plans this month.";
  }
  return trimmed;
}

export function LocalizedAnnouncementBar({ message }: { message: string }) {
  const { locale } = useLocale();
  const dismissed = useSyncExternalStore(
    subscribeAnnouncement,
    getDismissedAnnouncement,
    () => null,
  );
  if (!message || dismissed === message) return null;

  const isVi = locale === "vi";
  const displayMessage = isVi ? message : translateAnnouncementBanner(message);

  return (
    <div
      data-print-hide
      role="status"
      className="border-b border-brand/20 bg-brand-soft/80 text-brand-strong"
    >
      <div className="container-page flex items-center justify-between gap-3 py-2 text-xs font-medium sm:text-[13px]">
        <p className="flex min-w-0 flex-1 items-center gap-2">
          <Megaphone className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span className="truncate sm:whitespace-normal">{displayMessage}</span>
        </p>
        <button
          type="button"
          onClick={() => dismissAnnouncement(message)}
          aria-label={isVi ? "Đóng thông báo đầu trang" : "Dismiss announcement"}
          className="grid size-6 shrink-0 place-items-center rounded-full text-brand-strong/80 transition hover:bg-brand/15 hover:text-brand-strong"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

const PROJECT_STATUS_EN: Record<Project["status"], string> = {
  "da-ban-giao": "Completed",
  "dang-ban-giao": "Now Handing Over",
  "sap-mo-ban": "Handover Soon",
};

export function HomeProjectStatusBadge({
  status,
  compact = false,
}: {
  status: Project["status"];
  compact?: boolean;
}) {
  const { locale } = useLocale();
  const label = locale === "vi" ? PROJECT_STATUS_LABEL[status] : PROJECT_STATUS_EN[status];
  return (
    <span
      className={cn(
        "glass absolute font-semibold text-foreground shadow-sm",
        compact
          ? "top-3 left-3 rounded-full px-3 py-0.5 text-[11px]"
          : "top-4 left-4 rounded-full px-3.5 py-1 text-xs",
      )}
    >
      {label}
    </span>
  );
}

const CITY_NAME_EN: Record<string, string> = {
  "ho-chi-minh": "Ho Chi Minh City",
  "ha-noi": "Hanoi",
  "da-nang": "Da Nang",
};

const DISTRICT_NAME_EN: Record<string, string> = {
  "quan-1": "District 1",
  "quan-3": "District 3",
  "thu-duc": "Thu Duc",
  "quan-7": "District 7",
  "binh-thanh": "Binh Thanh",
  "phu-nhuan": "Phu Nhuan",
  "go-vap": "Go Vap",
  "tay-ho": "Tay Ho",
  "cau-giay": "Cau Giay",
  "nam-tu-liem": "Nam Tu Liem",
  "ba-dinh": "Ba Dinh",
  "hoan-kiem": "Hoan Kiem",
  "son-tra": "Son Tra",
  "ngu-hanh-son": "Ngu Hanh Son",
  "hai-chau": "Hai Chau",
};

export function HomeCityCardContent({
  citySlug,
  cityName,
  districts,
  count,
  avgPriceText,
}: {
  citySlug: string;
  cityName: string;
  districts: { slug: string; name: string }[];
  count: number;
  avgPriceText?: string;
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const realtime = useContext(HomeRealtimeMetricsContext);
  const liveCity = realtime?.metrics.cityStats.find((c) => c.citySlug === citySlug);
  const displayCity = isVi ? cityName : (CITY_NAME_EN[citySlug] ?? cityName);
  const effectiveCount = liveCity ? liveCity.totalListings : count;
  const effectiveAvgPriceText =
    liveCity && liveCity.avgSalePricePerM2 > 0
      ? isVi
        ? `${formatCompactDecimal(liveCity.avgSalePricePerM2, true)} triệu`
        : `${formatCompactDecimal(liveCity.avgSalePricePerM2, false)}M VND`
      : avgPriceText;

  return (
    <div>
      <h3 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        {displayCity}
      </h3>
      <HomeCityMetaText
        count={effectiveCount}
        avgPriceText={effectiveAvgPriceText}
        saleCount={liveCity?.saleCount}
        rentCount={liveCity?.rentCount}
      />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {districts.map((d) => (
          <span
            key={d.slug}
            className="rounded-full border border-white/22 bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm"
          >
            {isVi ? d.name : (DISTRICT_NAME_EN[d.slug] ?? d.name)}
          </span>
        ))}
      </div>
      <HomeExploreCta />
    </div>
  );
}

export function HomeHeroCopy() {
  const { locale } = useLocale();
  const realtime = useContext(HomeRealtimeMetricsContext);
  const h = UI_COPY[locale].home;
  const isVi = locale === "vi";
  const year = realtime?.metrics.currentYear ?? CURRENT_YEAR;

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-white/22 bg-[#0C111C]/78 px-4 py-1.5 text-xs font-semibold tracking-wide text-white backdrop-blur-md">
        <span className="size-2 rounded-full bg-[#4ADE9E]" aria-hidden />
        <span>
          {isVi
            ? `Bộ sưu tập Bất động sản ${year}`
            : `Curated Real Estate Collection ${year}`}
        </span>
      </span>

      <h1 className="font-display mt-5 text-4xl font-semibold leading-[1.06] tracking-[-0.015em] text-white sm:text-5xl lg:text-6xl">
        {h.heroHeadlinePrefix}
        <span className="italic text-[#F3D28F]">{h.heroHeadlineHighlight}</span>
      </h1>

      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
        {h.heroSubtitle}
      </p>
    </div>
  );
}

export interface HeroFlagshipSummary {
  slug: string;
  title: string;
  shortLabel?: string;
  location: string;
  priceLabel: string;
  area: number;
  image?: string;
}

const HERO_LOCATION_EN_REPLACEMENTS: readonly [string, string][] = [
  ["TP. Hồ Chí Minh", "Ho Chi Minh City"],
  ["TP. Thủ Đức", "Thu Duc"],
  ["Thủ Đức", "Thu Duc"],
  ["Hà Nội", "Hanoi"],
  ["Đà Nẵng", "Da Nang"],
  ["Quận 1", "District 1"],
  ["Quận 3", "District 3"],
  ["Quận 7", "District 7"],
  ["Bình Thạnh", "Binh Thanh"],
  ["Phú Nhuận", "Phu Nhuan"],
  ["Gò Vấp", "Go Vap"],
  ["Tây Hồ", "Tay Ho"],
  ["Cầu Giấy", "Cau Giay"],
  ["Nam Từ Liêm", "Nam Tu Liem"],
  ["Ba Đình", "Ba Dinh"],
  ["Hoàn Kiếm", "Hoan Kiem"],
  ["Sơn Trà", "Son Tra"],
  ["Ngũ Hành Sơn", "Ngu Hanh Son"],
  ["Hải Châu", "Hai Chau"],
];

const HERO_SPOTLIGHT_EN_REPLACEMENTS: readonly [string, string][] = [
  ["Penthouse Quận 1", "District 1 Penthouse"],
  ["The Metropole 2PN", "The Metropole 2BR"],
  ["Biệt thự Thảo Điền", "Thao Dien Villa"],
  ["Biệt thự Hồ Tây", "West Lake Villa"],
];

function localizeHeroPrice(priceLabel: string, isVi: boolean): string {
  if (isVi) return priceLabel;
  return priceLabel
    .replace(/(\d+(?:[.,]\d+)?)\s*tỷ\/tháng/gi, (_, n: string) => `${n.replace(",", ".")}B VND/mo`)
    .replace(
      /(\d+(?:[.,]\d+)?)\s*triệu\/tháng/gi,
      (_, n: string) => `${n.replace(",", ".")}M VND/mo`,
    )
    .replace(/(\d+(?:[.,]\d+)?)\s*tỷ/gi, (_, n: string) => `${n.replace(",", ".")}B VND`)
    .replace(/(\d+(?:[.,]\d+)?)\s*triệu/gi, (_, n: string) => `${n.replace(",", ".")}M VND`);
}

function localizeHeroLocation(location: string, isVi: boolean): string {
  if (isVi) return location;
  let out = location;
  for (const [vi, en] of HERO_LOCATION_EN_REPLACEMENTS) {
    out = out.replaceAll(vi, en);
  }
  return out;
}

function localizeHeroShortLabel(shortLabel: string | undefined, isVi: boolean): string | undefined {
  if (isVi || !shortLabel) return shortLabel;
  let out = shortLabel;
  for (const [vi, en] of HERO_SPOTLIGHT_EN_REPLACEMENTS) {
    out = out.replaceAll(vi, en);
  }
  out = localizeHeroLocation(out, false);
  return localizeHeroPrice(out, false);
}

export function HomeHeroVerifiedPreview({
  flagship,
  items,
}: {
  flagship?: HeroFlagshipSummary;
  items?: HeroFlagshipSummary[];
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const reducedMotion = usePrefersReducedMotion();

  const list = useMemo(() => {
    if (items && items.length > 0) return items;
    return flagship ? [flagship] : [];
  }, [items, flagship]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [hasCycled, setHasCycled] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reducedMotion || paused || list.length <= 1) return;
    const timer = window.setInterval(() => {
      setHasCycled(true);
      setActiveIdx((prev) => (prev + 1) % list.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, paused, list.length]);

  if (list.length === 0) return null;

  const safeIdx = activeIdx % list.length;
  const current = list[safeIdx];
  const displayLocation = localizeHeroLocation(current.location, isVi);
  const displayPriceLabel = localizeHeroPrice(current.priceLabel, isVi);
  const displayShortLabel = localizeHeroShortLabel(current.shortLabel, isVi);

  return (
    <FloatingCard className="mx-auto w-full max-w-2xl">
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        className="animate-hero-pill-enter relative overflow-hidden rounded-2xl border border-white/22 bg-[#0C111C]/90 text-left text-white shadow-2xl backdrop-blur-xl transition duration-300 hover:border-[#F2D18C]/60 hover:bg-[#111827]/95"
      >
        <Link
          href={`/bat-dong-san/${current.slug}`}
          className="group flex flex-wrap items-center justify-between gap-3 p-3 sm:flex-nowrap sm:px-4"
        >
          <div
            key={current.slug}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-3",
              hasCycled && "animate-ticker-slide-fade",
            )}
          >
            {current.image && (
              <div className="relative hidden size-12 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-slate-800 sm:block">
                <Image
                  src={current.image}
                  alt={current.title}
                  fill
                  sizes="48px"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0F2920] px-2.5 py-0.5 text-[11px] font-semibold text-[#8CE8C2]">
                  <ShieldCheck className="size-3" aria-hidden />
                  {isVi ? "Tin xác thực nổi bật" : "Verified Highlight"}
                </span>
                <span className="truncate text-xs text-slate-200">
                  {displayLocation} · {current.area} m²
                </span>
              </div>
              <p className="font-display mt-0.5 truncate text-base font-semibold text-white sm:text-lg">
                {current.title}
              </p>
            </div>
          </div>

          <div
            key={`price-${current.slug}`}
            className={cn(
              "flex shrink-0 items-center gap-3",
              hasCycled && "animate-ticker-slide-fade",
            )}
          >
            <span className="text-sm font-bold text-[#F3D28F] tabular-nums sm:text-base">
              {displayPriceLabel}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/12 px-3 py-1.5 text-xs font-semibold text-white transition group-hover:bg-[#855818]">
              {isVi ? "Xem ngay" : "Inspect"}
              <ArrowUpRight className="size-3.5" aria-hidden />
            </span>
          </div>
        </Link>

        {list.length > 1 && (
          <>
            <div className="flex items-center justify-between border-t border-white/10 px-3 py-1.5 sm:px-4">
              <span className="truncate text-[11px] font-medium text-slate-300 tabular-nums">
                {displayShortLabel
                  ? displayShortLabel
                  : isVi
                    ? "Bộ sưu tập xác thực trực tiếp"
                    : "Live Verified Residence"}{" "}
                · {safeIdx + 1}/{list.length}
              </span>
              <div
                role="group"
                aria-label={isVi ? "Chọn bất động sản nổi bật trên Hero" : "Select spotlight residence"}
                className="flex shrink-0 items-center gap-1"
              >
                {list.map((item, idx) => {
                  const active = idx === safeIdx;
                  const itemShortLabel = localizeHeroShortLabel(item.shortLabel, isVi);
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      aria-pressed={active}
                      aria-label={
                        isVi
                          ? `Xem nhanh tâm điểm ${idx + 1}: ${item.shortLabel ?? item.title}`
                          : `Preview spotlight ${idx + 1}: ${itemShortLabel ?? item.title}`
                      }
                      onClick={() => {
                        setHasCycled(true);
                        setActiveIdx(idx);
                      }}
                      className="group/step flex cursor-pointer items-center px-0.5 py-1 focus-visible:outline-white"
                    >
                      <span
                        className={cn(
                          "block h-1.5 rounded-full transition-all duration-300",
                          active ? "w-5 bg-[#F3D28F]" : "w-2 bg-white/45 group-hover/step:bg-white/80",
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {!reducedMotion && !paused && (
              <div aria-hidden="true" className="h-[2px] w-full bg-white/10">
                <div
                  key={`progress-${safeIdx}`}
                  className="animate-hero-ticker-progress h-full w-full bg-gradient-to-r from-[#C89B4B] via-[#F3D28F] to-[#FFF2CC]"
                />
              </div>
            )}
          </>
        )}
      </div>
    </FloatingCard>
  );
}

const CATEGORY_ITEMS = [
  { key: "canHo", href: "/tim-kiem?propertyType=can-ho", icon: Building2 },
  { key: "nhaPho", href: "/tim-kiem?propertyType=nha-pho", icon: HomeIcon },
  { key: "bietThu", href: "/tim-kiem?propertyType=biet-thu", icon: Castle },
  { key: "datNen", href: "/tim-kiem?propertyType=dat-nen", icon: LandPlot },
  { key: "vanPhong", href: "/tim-kiem?propertyType=van-phong", icon: Store },
  { key: "choThue", href: "/tim-kiem?transaction=thue", icon: KeyRound },
] as const;

export function HomeCategoriesBar() {
  const { locale } = useLocale();
  const cats = UI_COPY[locale].home.categories;

  return (
    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface p-2.5 shadow-float sm:grid-cols-6 sm:gap-2.5 sm:p-3">
      {CATEGORY_ITEMS.map(({ key, href, icon: Icon }) => (
        <Link
          key={key}
          href={href}
          className="group flex flex-col items-center gap-2 rounded-xl border border-transparent px-2 py-3 text-center text-xs font-semibold text-foreground transition duration-200 hover:border-brand/30 hover:bg-surface-2 hover:text-brand-strong sm:text-sm"
        >
          <span className="grid size-11 place-items-center rounded-xl border border-border bg-surface-2 text-brand transition duration-300 group-hover:-translate-y-0.5 group-hover:scale-105 group-hover:border-brand/40 group-hover:bg-brand-soft group-hover:text-brand-strong motion-reduce:transition-none motion-reduce:group-hover:transform-none">
            <Icon className="size-5" aria-hidden />
          </span>
          <span>{cats[key]}</span>
        </Link>
      ))}
    </div>
  );
}

export function HomeTrustProofBar({
  totalListings,
  totalProjects,
}: {
  totalListings?: number;
  totalProjects?: number;
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const numLocale = isVi ? "vi-VN" : "en-US";
  const realtime = useContext(HomeRealtimeMetricsContext);
  const live = realtime?.metrics;

  const activeCount = live?.totalActiveListings ?? totalListings ?? 0;
  const saleCount = live?.saleCount ?? 0;
  const rentCount = live?.rentCount ?? 0;
  const verifiedPct = live?.verifiedPct ?? 0;
  const verifiedCount = live?.verifiedCount ?? 0;
  const projectCount = live?.projectCount ?? totalProjects ?? 0;
  const agentCount = live?.agentCount ?? 0;
  const totalViews = live?.totalViews ?? 0;
  const totalLeads = live?.totalLeads ?? 0;
  const avgSalePerM2 = live?.avgSalePricePerM2 ?? 0;
  const currentYear = live?.currentYear ?? CURRENT_YEAR;
  const currentQuarterLabel = live?.currentQuarterLabel ?? CURRENT_QUARTER_LABEL;

  const kpis = [
    {
      id: "listings",
      title: isVi ? (
        <>
          <AnimatedCounter target={activeCount} formatLocale={numLocale} /> Bất động sản
        </>
      ) : (
        <>
          <AnimatedCounter target={activeCount} formatLocale={numLocale} /> Active Listings
        </>
      ),
      label: isVi
        ? `${saleCount} mua bán · ${rentCount} cho thuê đang hiển thị`
        : `${saleCount} for sale · ${rentCount} for rent live`,
      icon: Sparkles,
    },
    {
      id: "verified",
      title: isVi ? (
        <>
          <AnimatedCounter target={verifiedPct} suffix="%" /> Tin xác thực
        </>
      ) : (
        <>
          <AnimatedCounter target={verifiedPct} suffix="%" /> Verified
        </>
      ),
      label: isVi
        ? `${verifiedCount}/${activeCount} đối chiếu pháp lý · ${agentCount} môi giới CCHN`
        : `${verifiedCount}/${activeCount} title checked · ${agentCount} CCHN agents`,
      icon: ShieldCheck,
    },
    {
      id: "projects",
      title: isVi ? (
        <>
          <AnimatedCounter target={projectCount} formatLocale={numLocale} /> Dự án tâm điểm
        </>
      ) : (
        <>
          <AnimatedCounter target={projectCount} formatLocale={numLocale} /> Developments
        </>
      ),
      label: isVi
        ? `Sa bàn 3D & giỏ hàng trực tiếp · ${currentQuarterLabel}`
        : `Interactive 3D models · Live ${currentQuarterLabel}`,
      icon: Box,
    },
    {
      id: "views",
      title: isVi ? (
        <>
          <AnimatedCounter target={totalViews} formatLocale={numLocale} /> Lượt quan tâm
        </>
      ) : (
        <>
          <AnimatedCounter target={totalViews} formatLocale={numLocale} /> Live Views
        </>
      ),
      label:
        avgSalePerM2 > 0
          ? isVi
            ? `Năm ${currentYear} · TB ${formatCompactDecimal(avgSalePerM2, true)} tr/m² · ${totalLeads} lịch hẹn`
            : `Year ${currentYear} · Avg ${formatCompactDecimal(avgSalePerM2, false)}M/m² · ${totalLeads} leads`
          : isVi
            ? `Chỉ số thị trường thời gian thực · Năm ${currentYear}`
            : `Real-time market index · Year ${currentYear}`,
      icon: Eye,
    },
  ];

  return (
    <div className="mt-4 grid grid-cols-2 gap-4 rounded-2xl border border-border bg-surface px-5 py-4 text-foreground shadow-card sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-border">
      {kpis.map(({ id, title, label, icon: Icon }, idx) => (
        <div key={id} className={cn("flex items-start gap-3", idx > 0 && "lg:pl-6")}>
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
            <Icon className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold leading-snug tracking-tight text-foreground tabular-nums sm:text-xl">
              {title}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted tabular-nums">{label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

interface MarketPulseDisplayItem {
  key: string;
  name: string;
  metric: string;
  countLabel?: string;
  trend?: string;
  href?: string;
}

export function MarketPulseMarquee() {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const realtime = useContext(HomeRealtimeMetricsContext);
  const live = realtime?.metrics;
  const isLive = realtime?.isLive ?? true;
  const lastSyncTime = realtime?.lastSyncTime ?? "";
  const currentYear = live?.currentYear ?? CURRENT_YEAR;

  const items = useMemo<MarketPulseDisplayItem[]>(() => {
    const pulse = live?.districtPulse ?? [];
    if (pulse.length > 0) {
      return pulse.map((d) => {
        const displayDistrict = isVi ? d.district : (DISTRICT_NAME_EN[d.districtSlug] ?? d.district);
        const displayCity = isVi ? d.city : (CITY_NAME_EN[d.citySlug] ?? d.city);
        const deltaFormatted = formatCompactDecimal(Math.abs(d.deltaPct), isVi);
        const trendPrefix = d.deltaPct >= 0 ? "▲ +" : "▼ -";
        return {
          key: `${d.citySlug}-${d.districtSlug}`,
          name: `${displayDistrict} · ${displayCity}`,
          metric: isVi ? d.metricLabelVi : d.metricLabelEn,
          countLabel: isVi ? `${d.activeCount} tin` : `${d.activeCount} live`,
          trend: `${trendPrefix}${deltaFormatted}%`,
          href: d.href,
        };
      });
    }

    return [
      {
        key: "year",
        name: isVi ? `Thị trường ${currentYear}` : `${currentYear} Market`,
        metric: live?.currentQuarterLabel ?? CURRENT_QUARTER_LABEL,
      },
      {
        key: "listings",
        name: isVi ? "Giỏ hàng trực tiếp" : "Active Inventory",
        metric: isVi
          ? `${live?.totalActiveListings ?? 0} tin hoạt động`
          : `${live?.totalActiveListings ?? 0} active listings`,
      },
      {
        key: "projects",
        name: isVi ? "Dự án 3D" : "3D Developments",
        metric: isVi
          ? `${live?.projectCount ?? 0} dự án`
          : `${live?.projectCount ?? 0} projects`,
      },
      {
        key: "verified",
        name: isVi ? "Tỷ lệ xác thực" : "Verified Rate",
        metric: `${live?.verifiedPct ?? 0}%`,
      },
    ];
  }, [live, isVi, currentYear]);

  const renderItemInner = (item: MarketPulseDisplayItem) => (
    <>
      <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
      <span className="font-semibold text-foreground">{item.name}</span>
      <span className="font-bold text-brand-strong tabular-nums">{item.metric}</span>
      {item.countLabel && (
        <span className="text-[11px] font-medium text-muted tabular-nums">({item.countLabel})</span>
      )}
      {item.trend && (
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
          {item.trend}
        </span>
      )}
    </>
  );

  const renderGroup = (duplicate: boolean) => (
    <div
      aria-hidden={duplicate ? "true" : undefined}
      className="flex shrink-0 items-center gap-6 pr-6"
    >
      {items.map((item) =>
        !duplicate && item.href ? (
          <Link
            key={`pri-${item.key}`}
            href={item.href}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-xs transition hover:opacity-85 sm:text-[13px]"
          >
            {renderItemInner(item)}
          </Link>
        ) : (
          <span
            key={`${duplicate ? "dup" : "pri"}-${item.key}`}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-xs sm:text-[13px]"
          >
            {renderItemInner(item)}
          </span>
        ),
      )}
    </div>
  );

  return (
    <div
      role="region"
      aria-label={
        isVi
          ? `Nhịp đập thị trường bất động sản trực tiếp ${currentYear}`
          : `Live ${currentYear} real estate market pulse`
      }
      className="mt-3 flex w-full max-w-full items-center gap-3 overflow-hidden rounded-2xl border border-border bg-surface px-3.5 py-2.5 shadow-card sm:px-5"
    >
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide tabular-nums",
          isLive
            ? "border-emerald-700/25 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-950/70 dark:text-emerald-200"
            : "border-border bg-surface-2 text-muted",
        )}
      >
        <span className="relative flex size-2 shrink-0" aria-hidden="true">
          {isLive && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-70 motion-reduce:animate-none" />
          )}
          <span
            className={cn(
              "relative inline-flex size-2 rounded-full",
              isLive ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted",
            )}
          />
        </span>
        <span className="hidden sm:inline">
          {isVi
            ? lastSyncTime
              ? `Trực tiếp · ${lastSyncTime}`
              : "Trực tiếp"
            : lastSyncTime
              ? `Live · ${lastSyncTime}`
              : "Live"}
        </span>
        <span className="sm:hidden">{lastSyncTime || "Live"}</span>
      </span>

      <div
        className="relative min-w-0 flex-1 overflow-hidden"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 14px, black calc(100% - 14px), transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 14px, black calc(100% - 14px), transparent)",
        }}
      >
        <div className="animate-marquee-x flex w-max items-center hover:[animation-play-state:paused]">
          {renderGroup(false)}
          {renderGroup(true)}
        </div>
      </div>

      <Link
        href="/thi-truong"
        className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-brand-strong transition hover:underline md:inline-flex"
      >
        <span>{isVi ? `Thị trường ${currentYear}` : `${currentYear} Market`}</span>
        <ArrowUpRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

type FeaturedCategoryTab = "all" | Extract<PropertyType, "can-ho" | "biet-thu" | "nha-pho" | "van-phong">;

const FEATURED_TABS: Array<{
  id: FeaturedCategoryTab;
  labelVi: string;
  labelEn: string;
}> = [
  { id: "all", labelVi: "Tất cả", labelEn: "All" },
  { id: "can-ho", labelVi: "Căn hộ", labelEn: "Apartments" },
  { id: "biet-thu", labelVi: "Biệt thự", labelEn: "Villas" },
  { id: "nha-pho", labelVi: "Nhà phố", labelEn: "Townhouses" },
  { id: "van-phong", labelVi: "Văn phòng", labelEn: "Offices" },
];

export function HomeFeaturedShowcase({
  featured,
  allListings,
}: {
  featured: Listing[];
  allListings: Listing[];
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const reducedMotion = usePrefersReducedMotion();
  const sec = UI_COPY[locale].home.sections.featured;
  const eyebrow = SECTION_EYEBROWS.featured;

  const [activeTab, setActiveTab] = useState<FeaturedCategoryTab>("all");
  const [hasSwitched, setHasSwitched] = useState(false);

  const sortedPool = useMemo(() => {
    return [...allListings].sort(
      (a, b) =>
        Number(b.tier === "vip") - Number(a.tier === "vip") || b.postedAt.localeCompare(a.postedAt),
    );
  }, [allListings]);

  const counts = useMemo(() => {
    return {
      all: featured.length,
      "can-ho": sortedPool.filter((l) => l.propertyType === "can-ho").length,
      "biet-thu": sortedPool.filter((l) => l.propertyType === "biet-thu").length,
      "nha-pho": sortedPool.filter((l) => l.propertyType === "nha-pho").length,
      "van-phong": sortedPool.filter((l) => l.propertyType === "van-phong").length,
    };
  }, [featured.length, sortedPool]);

  const visibleListings = useMemo(() => {
    if (activeTab === "all") return featured;
    return sortedPool.filter((l) => l.propertyType === activeTab).slice(0, 8);
  }, [activeTab, featured, sortedPool]);

  const actionHref = activeTab === "all" ? "/tim-kiem" : `/tim-kiem?propertyType=${activeTab}`;

  return (
    <>
      <ScrollReveal>
        <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="editorial-index text-brand-strong">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden />
              <span>{isVi ? eyebrow.vi : eyebrow.en}</span>
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold tracking-[-0.01em] text-foreground sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              {sec.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
            <div
              role="group"
              aria-label={
                isVi
                  ? "Lọc nhanh loại hình bất động sản nổi bật"
                  : "Filter featured properties by category"
              }
              className="flex max-w-full flex-wrap items-center gap-1.5"
            >
              {FEATURED_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const count = counts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      if (tab.id !== activeTab) {
                        setHasSwitched(true);
                        setActiveTab(tab.id);
                      }
                    }}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition duration-200 sm:text-[13px]",
                      isActive
                        ? "border-brand bg-brand text-white shadow-sm"
                        : "border-border bg-surface text-foreground hover:border-brand/50 hover:bg-surface-2 hover:text-brand-strong",
                    )}
                  >
                    <span>{isVi ? tab.labelVi : tab.labelEn}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums",
                        isActive ? "bg-black/25 text-white" : "bg-surface-2 text-muted",
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <Link
              href={actionHref}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition duration-200 hover:border-brand hover:text-brand-strong sm:text-sm"
            >
              {sec.action} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </ScrollReveal>

      {featured.length === 0 && allListings.length === 0 ? (
        <HomeEmptyFeaturedCard />
      ) : visibleListings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface px-6 py-10 text-center shadow-card">
          <p className="font-display text-2xl font-semibold text-foreground">
            {isVi
              ? "Chưa có tin đăng trong phân khúc này"
              : "No active listings in this category yet"}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            {isVi
              ? "Chọn phân khúc khác hoặc mở trang tìm kiếm để khám phá toàn bộ giỏ hàng."
              : "Switch category above or open full search to browse all verified properties."}
          </p>
        </div>
      ) : (
        <div className="mt-8 grid items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {visibleListings.map((listing, idx) =>
            hasSwitched ? (
              <div
                key={`${activeTab}-${listing.id}`}
                className={cn("h-full", !reducedMotion && "animate-tab-card-in")}
                style={!reducedMotion ? { animationDelay: `${idx * 45}ms` } : undefined}
              >
                <ListingCard listing={listing} className="h-full" />
              </div>
            ) : (
              <ScrollReveal
                key={listing.id}
                delay={(idx % 4) * 55}
                className="h-full"
              >
                <ListingCard listing={listing} priority={idx < 4} className="h-full" />
              </ScrollReveal>
            ),
          )}
        </div>
      )}
    </>
  );
}

const SECTION_EYEBROWS: Record<
  "featured" | "projects" | "cities" | "features",
  { vi: string; en: string }
> = {
  featured: { vi: "Tuyển chọn xác thực", en: "Curated Collection" },
  projects: { vi: "Dự án tâm điểm", en: "Iconic Developments" },
  cities: { vi: "Khám phá theo thành phố", en: "Explore by City" },
  features: {
    vi: "Định giá & Phân tích thị trường bằng AI",
    en: "AI Valuation & Market Intelligence",
  },
};

export function HomeSectionHeading({
  section,
  actionHref,
  secondaryHref,
  secondaryLabelVi,
  secondaryLabelEn,
}: {
  section: "featured" | "projects" | "cities" | "features";
  actionHref?: string;
  secondaryHref?: string;
  secondaryLabelVi?: string;
  secondaryLabelEn?: string;
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const sec = UI_COPY[locale].home.sections[section];
  const actionLabel = "action" in sec ? sec.action : undefined;
  const eyebrow = SECTION_EYEBROWS[section];

  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div>
        <p className="editorial-index text-brand-strong">
          <span className="size-1.5 rounded-full bg-brand" aria-hidden />
          <span>{isVi ? eyebrow.vi : eyebrow.en}</span>
        </p>
        <h2 className="font-display mt-2 text-3xl font-semibold tracking-[-0.01em] text-foreground sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
          {sec.title}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {secondaryHref && (secondaryLabelVi || secondaryLabelEn) && (
          <Link
            href={secondaryHref}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition duration-200 hover:bg-brand-strong sm:text-sm"
          >
            <Map className="size-4" aria-hidden />
            {isVi ? secondaryLabelVi : secondaryLabelEn}
          </Link>
        )}
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition duration-200 hover:border-brand hover:text-brand-strong sm:text-sm"
          >
            {actionLabel} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

export function HomeProject3DBadge() {
  const { locale } = useLocale();
  return (
    <span className="gold-pill px-3 py-1 text-[11px]">
      <Box className="size-3.5" aria-hidden />
      {locale === "vi" ? "Sa bàn 3D tương tác" : "Interactive 3D Model"}
    </span>
  );
}

export function HomeProjectFlagshipCta() {
  const { locale } = useLocale();
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-strong">
      {locale === "vi" ? "Khám phá Sa bàn 3D & Giỏ hàng" : "Explore 3D Model & Units"}
      <ArrowRight className="size-4 transition duration-200 group-hover:translate-x-1" aria-hidden />
    </span>
  );
}

export function HomeExperienceShowcase() {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const realtime = useContext(HomeRealtimeMetricsContext);
  const currentYear = realtime?.metrics.currentYear ?? CURRENT_YEAR;

  const cards = [
    {
      href: "/dinh-gia",
      icon: LineChart,
      span: "lg:col-span-6",
      tag: isVi ? "Định giá AI" : "AI Valuation",
      title: isVi ? "Định giá bất động sản tức thì VND & USD" : "Instant AI Fair-Value Estimation",
      desc: isVi
        ? "Đối chiếu giao dịch thực tế từng phường, biên độ lợi suất cho thuê, lịch sử biến động giá 6 quý và tự động quy đổi ngoại tệ."
        : "Benchmark asking prices against verified district comps, rental yields, and 6-quarter historical indices.",
      cta: isVi ? "Trải nghiệm Định giá AI" : "Open AI Valuation",
    },
    {
      href: "/tim-kiem?view=map",
      icon: Map,
      span: "lg:col-span-6",
      tag: isVi ? "Sa bàn Bản đồ 3D" : "3D Property Map",
      title: isVi ? "Khám phá trực quan trên Bản đồ Vệ tinh & 3D" : "Interactive Aerial & 3D Parcel Map",
      desc: isVi
        ? "Quan sát vị trí thực tế, hạ tầng xung quanh và khối kiến trúc 3D của từng dự án, căn hộ và biệt thự đang giao dịch."
        : "Inspect real-world surroundings, parcel boundaries, and architectural 3D models on a live map.",
      cta: isVi ? "Mở Sa bàn Bản đồ 3D" : "Open 3D Map",
    },
    {
      href: "/cong-cu",
      icon: Scale,
      span: "lg:col-span-7",
      tag: isVi ? "Pháp lý minh bạch" : "Legal & Financial Suite",
      title: isVi ? "Soi Sổ hồng OCR, Đặt cọc ký số SHA-256 & Tính thuế phí" : "Title OCR, Digital Contracts & Tax Calculator",
      desc: isVi
        ? "Kiểm định thông tin Sổ hồng tự động, niêm phong hợp đồng đặt cọc bằng chữ ký băm SHA-256, ước tính chi phí sang tên, ROI 5 năm và hướng nhà hợp mệnh."
        : "Verify legal title deeds via OCR, seal digital deposit contracts with SHA-256 hashes, model 5-year ROI, and inspect orientation.",
      cta: isVi ? "Mở Bộ công cụ Pháp lý & Tài chính" : "Launch PropTech Tools",
    },
    {
      href: "/thi-truong",
      icon: Compass,
      span: "lg:col-span-5",
      tag: isVi ? "Dữ liệu trực tiếp" : "Live Market Intelligence",
      title: isVi
        ? `Báo cáo Thị trường & Hạ tầng ${currentYear}`
        : `${currentYear} Live Market & Infrastructure Report`,
      desc: isVi
        ? "Theo dõi đơn giá thực tế theo thời gian thực cùng tác động của Sân bay Long Thành, các tuyến Metro và Vành đai."
        : "Track real-time district price tables alongside airport, metro, and ring-road infrastructure catalysts.",
      cta: isVi ? "Xem Báo cáo Thị trường" : "View Market Reports",
    },
  ];

  return (
    <div className="mt-8 grid items-stretch gap-5 lg:grid-cols-12">
      {cards.map(({ href, icon: Icon, span, tag, title, desc, cta }, idx) => (
        <ScrollReveal key={href} delay={idx * 60} className={cn("h-full", span)}>
          <SpotlightCard
            href={href}
            className="editorial-card group flex h-full flex-col justify-between overflow-hidden p-6 sm:p-8"
          >
            <div>
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl border border-brand/25 bg-brand-soft text-brand-strong transition duration-300 group-hover:scale-105">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="gold-pill px-3 py-1 text-xs">{tag}</span>
              </div>
              <h3 className="font-display mt-5 text-2xl font-semibold leading-snug text-foreground transition-colors group-hover:text-brand-strong sm:text-[1.7rem]">
                {title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">{desc}</p>
            </div>
            <span className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-surface-2/80 px-3.5 py-2.5 text-sm font-semibold text-brand-strong">
              {cta}
              <ArrowRight className="size-4 transition duration-200 group-hover:translate-x-1" aria-hidden />
            </span>
          </SpotlightCard>
        </ScrollReveal>
      ))}
    </div>
  );
}

const FEATURE_ITEMS = [
  { key: "voiceSearch", icon: MessageSquareText },
  { key: "valuation", icon: LineChart },
  { key: "verified", icon: BadgeCheck },
  { key: "tour3d", icon: Box },
] as const;

export function HomeFeaturesGrid() {
  const { locale } = useLocale();
  const features = UI_COPY[locale].home.features;

  return (
    <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {FEATURE_ITEMS.map(({ key, icon: Icon }, idx) => {
        const item = features[key];
        return (
          <ScrollReveal key={key} delay={idx * 60} className="h-full">
            <SpotlightCard className="editorial-card group flex h-full flex-col p-6">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-strong transition duration-300 group-hover:scale-105">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-display mt-4 text-2xl font-semibold leading-snug text-foreground transition-colors group-hover:text-brand-strong">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.desc}</p>
            </SpotlightCard>
          </ScrollReveal>
        );
      })}
    </div>
  );
}

export function HomeCtaBanner() {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const cta = UI_COPY[locale].home.cta;

  return (
    <ScrollReveal>
      <div className="relative overflow-hidden rounded-3xl border border-border bg-surface px-7 py-12 text-foreground shadow-float sm:px-12 sm:py-16 lg:px-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 size-96 rounded-full bg-brand/10 blur-3xl"
        />

        <div className="relative grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <Sparkles className="size-3.5" aria-hidden />
              {isVi ? "Ký gửi & Tư vấn chuyên biệt" : "Advisory & Property Mandate"}
            </span>
            <h2 className="font-display mt-4 text-3xl font-semibold leading-[1.1] tracking-[-0.01em] text-foreground sm:text-5xl">
              {cta.title}
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">{cta.subtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link
                href="/dang-tin"
                className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white shadow-card transition duration-200 hover:bg-brand-strong"
              >
                {cta.primary} <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                href="/thi-truong"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-6 py-3 text-sm font-semibold text-foreground transition duration-200 hover:border-brand hover:text-brand-strong"
              >
                {cta.secondary}
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface-2/70 p-6 lg:col-span-4">
            <p className="text-xs font-semibold tracking-wider text-brand-strong uppercase">
              {isVi ? "Dịch vụ Thẩm định tận nơi" : "Bespoke Property Concierge"}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold text-foreground">
              {isVi ? "Dựng mặt bằng 3D & Quay Tour 360°" : "3D Interior Capture & Valuation"}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {isVi
                ? "Đội ngũ chuyên viên có CCHN hỗ trợ số hóa không gian 3D, xác thực pháp lý Sổ hồng và kết nối người mua phù hợp."
                : "Licensed advisors produce 3D interior models, verify legal titles, and match qualified buyers."}
            </p>
            <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground tabular-nums">
                <PhoneCall className="size-3.5 text-brand" aria-hidden />
                1900 6868
              </span>
              <Link href="/moi-gioi" className="font-semibold text-brand-strong hover:underline">
                {isVi ? "Danh bạ Môi giới →" : "Verified Agents →"}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </ScrollReveal>
  );
}

export function HomeCityMetaText({
  count,
  avgPriceText,
  saleCount,
  rentCount,
}: {
  count: number;
  avgPriceText?: string;
  saleCount?: number;
  rentCount?: number;
}) {
  const { locale } = useLocale();
  const isVi = locale === "vi";
  const meta = UI_COPY[locale].home.cityMeta;
  const splitLabel =
    typeof saleCount === "number" && typeof rentCount === "number" && count > 0
      ? isVi
        ? ` (${saleCount} bán · ${rentCount} thuê)`
        : ` (${saleCount} sale · ${rentCount} rent)`
      : "";
  return (
    <p className="mt-1.5 text-sm text-slate-200 tabular-nums">
      {count} {meta.listingsSuffix}
      {splitLabel}
      {avgPriceText ? ` · ${meta.avgApartmentPrefix} ${avgPriceText}/m²` : ""}
    </p>
  );
}

export function HomeExploreCta() {
  const { locale } = useLocale();
  return (
    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F3D28F]">
      {UI_COPY[locale].home.sections.cities.explore}{" "}
      <ArrowRight className="size-4 transition duration-200 group-hover:translate-x-1" aria-hidden />
    </span>
  );
}

export function HomeProjectCountBadge({ count }: { count: number }) {
  const { locale } = useLocale();
  return (
    <span className="absolute right-3 bottom-3 rounded-full bg-black/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-md tabular-nums">
      {count} {UI_COPY[locale].home.projectMeta.listingsSuffix}
    </span>
  );
}

export function HomeProjectPriceFooter({
  priceText,
}: {
  priceText: string;
}) {
  const { locale } = useLocale();
  const meta = UI_COPY[locale].home.projectMeta;
  return (
    <div className="mt-auto flex items-center justify-between gap-2 whitespace-nowrap rounded-xl bg-surface-2/80 px-3 py-2 text-xs sm:text-[13px]">
      <span className="text-muted">{meta.referencePrice}</span>
      <span className="font-bold text-brand-strong tabular-nums">
        {meta.fromPrefix} {priceText}/m²
      </span>
    </div>
  );
}

export function HomeProjectLocation({
  district,
  city,
}: {
  district: string;
  city: string;
}) {
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted">
      <MapPin className="size-3.5 shrink-0 text-brand" aria-hidden />
      <span className="truncate">
        {district}, {city}
      </span>
    </p>
  );
}

export function HomeEmptyFeaturedCard() {
  const { locale } = useLocale();
  const e = UI_COPY[locale].home.emptyStates;

  return (
    <div className="mt-8 flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-12 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
        <Sparkles className="size-6" aria-hidden />
      </span>
      <h3 className="font-display mt-4 text-2xl font-semibold">{e.featuredTitle}</h3>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">{e.featuredDesc}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dang-tin"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
        >
          <Plus className="size-4" aria-hidden /> {e.featuredPrimary}
        </Link>
        <Link
          href="/tim-kiem"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
        >
          {e.featuredSecondary} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

export function HomeEmptyProjectsCard() {
  const { locale } = useLocale();
  const e = UI_COPY[locale].home.emptyStates;

  return (
    <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
        <Building2 className="size-6" aria-hidden />
      </span>
      <h3 className="font-display mt-4 text-2xl font-semibold text-foreground">{e.projectsTitle}</h3>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">{e.projectsDesc}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/admin/du-an"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
        >
          {e.projectsPrimary} <ArrowRight className="size-4" aria-hidden />
        </Link>
        <Link
          href="/dang-tin"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
        >
          <Plus className="size-4" aria-hidden /> {e.projectsSecondary}
        </Link>
      </div>
    </div>
  );
}
