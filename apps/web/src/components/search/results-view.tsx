"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, Columns2, LayoutGrid, List, Maximize2, Navigation, RotateCcw } from "lucide-react";
import { useCompare } from "@/lib/compare";
import { formatShortPrice } from "@/lib/format";
import { isInBounds, isInRadius, type MapBounds, type RadiusFilter } from "@/lib/geo";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ListingMap, type MapPoint } from "../map/listing-map";

type DesktopLayout = "split" | "map" | "grid";
type InitialView = "list" | "split" | "map" | "grid";

function resolveDesktopMode(view: InitialView): DesktopLayout {
  if (view === "map") return "map";
  if (view === "grid") return "grid";
  return "split";
}

export function ResultsView({
  items,
  mapItems,
  initialView,
  cards,
}: {
  items: Listing[];
  /** Toàn bộ tin khớp bộ lọc (không bị cắt phân trang) cho Sa bàn 3D & cụm khu vực */
  mapItems?: Listing[];
  initialView: InitialView;
  /** Danh sách thẻ tin (render trên server) theo đúng thứ tự `items` */
  cards: React.ReactNode[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ids: compareIds } = useCompare();

  const [prevInitialView, setPrevInitialView] = useState<InitialView>(initialView);
  const [mobileView, setMobileView] = useState<"list" | "map">(
    initialView === "map" ? "map" : "list",
  );
  const [desktopMode, setDesktopMode] = useState<DesktopLayout>(resolveDesktopMode(initialView));

  if (initialView !== prevInitialView) {
    setPrevInitialView(initialView);
    setDesktopMode(resolveDesktopMode(initialView));
    setMobileView(initialView === "map" ? "map" : "list");
  }

  const [hoverId, setHoverId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ id: string; seq: number } | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [radiusFilter, setRadiusFilter] = useState<RadiusFilter | null>(null);

  const allMapItems = mapItems ?? items;

  const visibleIndices = useMemo(
    () =>
      items
        .map((l, i) => ({ l, i }))
        .filter(({ l }) => (!bounds ? true : isInBounds(l, bounds)))
        .filter(({ l }) => (!radiusFilter ? true : isInRadius(l, radiusFilter))),
    [items, bounds, radiusFilter],
  );

  const visibleMapItems = useMemo(
    () =>
      allMapItems
        .filter((l) => (!bounds ? true : isInBounds(l, bounds)))
        .filter((l) => (!radiusFilter ? true : isInRadius(l, radiusFilter))),
    [allMapItems, bounds, radiusFilter],
  );

  const points = useMemo<MapPoint[]>(() => {
    const source = visibleMapItems.length > 0 ? visibleMapItems : allMapItems;
    return source.map((l) => ({
      id: l.id,
      lat: l.lat,
      lng: l.lng,
      label: formatShortPrice(l),
      transaction: l.transaction,
      kind: "listing" as const,
      vip: l.tier === "vip",
      title: l.title,
      subtitle: `${l.district}, ${l.city}`,
      image: l.images[0],
      href: `/bat-dong-san/${l.slug}`,
      propertyType: l.propertyType,
      floors: l.floors,
      area: l.area,
      projectName: l.project,
      projectSlug: l.projectSlug,
      districtSlug: l.districtSlug,
      bearingDeg: l.bearingDeg,
      lotWidthM: l.lotWidthM,
      lotDepthM: l.lotDepthM,
    }));
  }, [allMapItems, visibleMapItems]);

  function syncViewUrl(nextView: "split" | "grid" | "map") {
    const params = new URLSearchParams(searchParams.toString());
    if (nextView === "split") {
      params.delete("view");
    } else {
      params.set("view", nextView);
    }
    const qs = params.toString();
    router.replace(`/tim-kiem${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function selectFromMap(id: string) {
    setSelectedId(id);
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function triggerFlyToOnMap(id: string) {
    setSelectedId(id);
    if (desktopMode === "grid") {
      setDesktopMode("split");
      syncViewUrl("split");
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    }
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileView("map");
      syncViewUrl("map");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    setFocusRequest((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
  }

  function switchDesktopMode(next: DesktopLayout) {
    setDesktopMode(next);
    setMobileView(next === "map" ? "map" : "list");
    syncViewUrl(next);
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
  }

  function switchMobileView(next: "list" | "map") {
    setMobileView(next);
    if (next === "map") {
      syncViewUrl("map");
      window.scrollTo({ top: 0, behavior: "instant" });
    } else if (searchParams.get("view") === "map") {
      syncViewUrl("split");
    }
  }

  return (
    <div className="space-y-4">
      {/* Thanh chuyển chế độ hiển thị Danh sách & Sa bàn 3D (Mobile + Desktop) */}
      <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-border bg-surface px-3.5 py-2.5 shadow-card sm:justify-between">
        <div className="hidden min-w-0 flex-1 items-center gap-2.5 sm:flex">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
            <Box className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold uppercase tracking-wider text-brand-strong">
              Sa bàn ảo 3D · Chỉ dựng khối BĐS dịch vụ
            </p>
            <p className="truncate text-xs text-muted">
              Bấm vào toà nhà kính 3D hoặc thẻ tin để bay cận cảnh trên nền ảnh vệ tinh thực tế
            </p>
          </div>
        </div>

        {/* Chuyển Danh sách / Sa bàn 3D trên Mobile & Tablet */}
        <div
          role="group"
          aria-label="Chế độ xem trên di động"
          className="inline-flex max-w-full flex-wrap rounded-full border border-border bg-surface-2 p-0.5 lg:hidden"
        >
          <button
            type="button"
            aria-pressed={mobileView === "list"}
            onClick={() => switchMobileView("list")}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition",
              mobileView === "list"
                ? "bg-foreground text-background shadow-card"
                : "text-muted hover:text-foreground",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            Danh sách ({visibleIndices.length})
          </button>
          <button
            type="button"
            aria-pressed={mobileView === "map"}
            onClick={() => switchMobileView("map")}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition",
              mobileView === "map"
                ? "bg-foreground text-background shadow-card"
                : "text-muted hover:text-foreground",
            )}
          >
            <Box className="size-3.5" aria-hidden="true" />
            Sa bàn 3D ({points.length})
          </button>
        </div>

        {/* Chuyển bố cục Split / Full Sa bàn 3D / Lưới trên Desktop */}
        <div
          role="group"
          aria-label="Bố cục hiển thị kết quả"
          className="hidden items-center gap-1 rounded-full border border-border bg-surface-2 p-1 lg:inline-flex"
        >
          <button
            type="button"
            aria-pressed={desktopMode === "split"}
            onClick={() => switchDesktopMode("split")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition",
              desktopMode === "split"
                ? "bg-foreground text-background shadow-card"
                : "text-muted hover:text-foreground",
            )}
          >
            <Columns2 className="size-3.5" aria-hidden="true" />
            Chia đôi &amp; Sa bàn 3D
          </button>
          <button
            type="button"
            aria-pressed={desktopMode === "map"}
            onClick={() => switchDesktopMode("map")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition",
              desktopMode === "map"
                ? "bg-foreground text-background shadow-card"
                : "text-muted hover:text-foreground",
            )}
          >
            <Maximize2 className="size-3.5" aria-hidden="true" />
            Toàn cảnh Sa bàn 3D
          </button>
          <button
            type="button"
            aria-pressed={desktopMode === "grid"}
            onClick={() => switchDesktopMode("grid")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition",
              desktopMode === "grid"
                ? "bg-foreground text-background shadow-card"
                : "text-muted hover:text-foreground",
            )}
          >
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            Lưới 3 cột
          </button>
        </div>
      </div>

      {/* Thanh báo trạng thái đang lọc theo Vùng khung nhìn / Bán kính */}
      {(bounds || radiusFilter) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand/35 bg-brand-soft px-4 py-2.5 text-xs font-medium text-foreground">
          <span>
            {radiusFilter
              ? `Đang lọc trong bán kính ${radiusFilter.radiusKm} km: `
              : "Đang lọc theo khung bản đồ: "}
            <strong className="text-brand-strong">{visibleMapItems.length}</strong> / {allMapItems.length} tin
          </span>
          <button
            type="button"
            onClick={() => {
              setBounds(null);
              setRadiusFilter(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 font-semibold text-brand-strong shadow-card transition hover:bg-surface-2"
          >
            <RotateCcw className="size-3" aria-hidden="true" /> Hiện lại toàn bộ
          </button>
        </div>
      )}

      <div
        className={cn(
          desktopMode === "split" &&
            "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:items-start lg:gap-6",
        )}
      >
        {/* Danh sách thẻ BĐS */}
        <div
          className={cn(
            mobileView === "map" ? "hidden" : "block",
            desktopMode === "map" ? "lg:hidden" : "lg:block",
          )}
        >
          {visibleIndices.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface p-12 text-center text-sm text-muted">
              Không có tin nào nằm trong khung bản đồ vừa chọn. Hãy thu nhỏ bản đồ hoặc bấm “Hiện lại toàn bộ”.
            </div>
          ) : (
            <div
              className={cn(
                "grid items-stretch gap-5 sm:grid-cols-2",
                desktopMode === "grid" && "lg:grid-cols-3",
              )}
            >
              {visibleIndices.map(({ l, i }) => {
                const isSelected = selectedId === l.id;
                return (
                  <div
                    key={l.id}
                    id={`card-${l.id}`}
                    onMouseEnter={() => setHoverId(l.id)}
                    onMouseLeave={() => setHoverId(null)}
                    className={cn(
                      "group/mapcard relative flex h-full flex-col rounded-[var(--radius-card)] transition",
                      isSelected && "ring-2 ring-brand ring-offset-2 ring-offset-background",
                    )}
                  >
                    <div className="flex flex-1 flex-col [&>*]:h-full [&>*]:flex-1">{cards[i]}</div>
                    <div className="mt-1.5 flex items-center justify-between px-1">
                      <span className="truncate text-[11px] font-medium text-muted">
                        {l.project ? `Dự án ${l.project}` : `${l.district}, ${l.city}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerFlyToOnMap(l.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-brand-strong transition hover:border-brand hover:bg-brand-soft"
                      >
                        <Navigation className="size-3" aria-hidden="true" />
                        Bay tới 3D
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Khung Sa Bàn Ảo Map 3D */}
        <div
          className={cn(
            mobileView === "list" ? "hidden" : "block h-[calc(100dvh-13.5rem)] min-h-[440px]",
            desktopMode === "grid"
              ? "lg:hidden"
              : desktopMode === "map"
                ? "lg:block lg:h-[calc(100dvh-11rem)] lg:min-h-[580px]"
                : "lg:sticky lg:top-20 lg:block lg:h-[calc(100dvh-6.25rem)] lg:min-h-[540px]",
          )}
        >
          <div className="relative h-full overflow-hidden rounded-[var(--radius-card)] border border-border shadow-float">
            <ListingMap
              points={points}
              activeId={hoverId ?? selectedId}
              focusRequest={focusRequest}
              onHover={setHoverId}
              onSelect={selectFromMap}
              onSearchArea={setBounds}
              radiusFilter={radiusFilter}
              onRadiusChange={setRadiusFilter}
              className="h-full"
            />
          </div>
        </div>
      </div>

      {/* Thanh cuộn nhanh danh sách BĐS khi ở chế độ Toàn cảnh Sa bàn 3D trên Desktop */}
      {desktopMode === "map" && visibleMapItems.length > 0 && (
        <div
          aria-label="Danh sách nhanh BĐS trên Sa bàn 3D"
          className="hidden gap-3 overflow-x-auto pb-2 pt-1 scrollbar-none lg:flex"
        >
          {visibleMapItems.map((l) => {
            const active = (hoverId ?? selectedId) === l.id;
            return (
              <div
                key={`strip-${l.id}`}
                onMouseEnter={() => setHoverId(l.id)}
                onMouseLeave={() => setHoverId(null)}
                className={cn(
                  "flex w-72 shrink-0 flex-col justify-between rounded-2xl border p-3 transition",
                  active
                    ? "border-brand bg-brand-soft shadow-card"
                    : "border-border bg-surface hover:border-brand/50",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-brand-strong">
                      {formatShortPrice(l)}
                    </span>
                    <button
                      type="button"
                      onClick={() => triggerFlyToOnMap(l.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background"
                    >
                      <Navigation className="size-2.5" aria-hidden="true" />
                      Bay 3D
                    </button>
                  </div>
                  <Link
                    href={`/bat-dong-san/${l.slug}`}
                    className="mt-1 line-clamp-1 text-xs font-semibold text-foreground hover:underline"
                  >
                    {l.title}
                  </Link>
                </div>
                <p className="mt-1 truncate text-[11px] text-muted">
                  {l.area} m² · {l.district}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Nút nổi chuyển nhanh Danh sách / Bản đồ Sa bàn 3D trên điện thoại (ẩn trên tablet md+ để tránh đè nút thẻ tin) */}
      {compareIds.length === 0 && (
        <button
          type="button"
          onClick={() => switchMobileView(mobileView === "list" ? "map" : "list")}
          className="fixed bottom-20 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#D9A74A] bg-[#0B0F17] px-5 py-2.5 text-sm font-bold text-[#FFE29A] shadow-float md:hidden"
        >
          {mobileView === "list" ? (
            <>
              <Box className="size-4 text-[#F5C469]" aria-hidden="true" /> Sa bàn 3D
            </>
          ) : (
            <>
              <List className="size-4 text-[#F5C469]" aria-hidden="true" /> Danh sách
            </>
          )}
        </button>
      )}
    </div>
  );
}
