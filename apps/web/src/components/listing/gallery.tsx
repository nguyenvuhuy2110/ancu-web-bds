"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Box,
  ChevronLeft,
  ChevronRight,
  Film,
  Images,
  Loader2,
  Maximize2,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import type { LinkedRoomPhoto, TourScene } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VirtualTourViewer } from "./virtual-tour";

export type GalleryMode = "residential" | "project" | "commercial" | "land";

type ModalMode = "photos" | "video" | "tour360";

interface OpenMediaDetail {
  mode?: ModalMode;
  sceneIndex?: number;
  photoIndex?: number;
}

interface ModeCopy {
  defaultLabels: readonly string[];
  stripAriaLabel: string;
  heroVideoBtn: string;
  heroTourBtn: string;
  stripNextBtn: string;
  stripZoomBtn: string;
  stripVideoBtn: string;
  stripTourBtn: string;
  modalNextBtn: string;
  modalVideoBtn: string;
  modalTourBtn: string;
  videoBadge: string;
  videoPlayingPrefix: string;
  chapterGroupAriaLabel: string;
  chapterHintSuffix: string;
}

const MODE_COPY: Record<GalleryMode, ModeCopy> = {
  project: {
    defaultLabels: [
      "Phối cảnh tổng thể",
      "Quy hoạch & Cảnh quan",
      "Tiện ích nội khu",
      "Kiến trúc mặt dựng",
    ],
    stripAriaLabel: "Chuỗi phối cảnh và không gian dự án",
    heroVideoBtn: "Xem Video dự án",
    heroTourBtn: "Mở Tour 360°",
    stripNextBtn: "Ảnh tiếp theo →",
    stripZoomBtn: "Phóng to ảnh",
    stripVideoBtn: "Xem Video dự án",
    stripTourBtn: "Mở Tour 360°",
    modalNextBtn: "Ảnh tiếp theo",
    modalVideoBtn: "Xem Video dự án",
    modalTourBtn: "Mở Tour 360°",
    videoBadge: "PHIM PHỐI CẢNH & QUY HOẠCH DỰ ÁN",
    videoPlayingPrefix: "Phân cảnh đang phát:",
    chapterGroupAriaLabel: "Chọn phân cảnh trong video dự án",
    chapterHintSuffix: "Chọn từng phân cảnh để xem phối cảnh tổng thể, quy hoạch và tiện ích nội khu",
  },
  land: {
    defaultLabels: [
      "Mặt tiền lô đất",
      "Hạ tầng đường nội khu",
      "Trục cảnh quan khu vực",
      "Kết nối giao thông",
    ],
    stripAriaLabel: "Chuỗi góc nhìn thực địa lô đất",
    heroVideoBtn: "Video thực địa",
    heroTourBtn: "Mở Tour 360°",
    stripNextBtn: "Góc nhìn tiếp theo →",
    stripZoomBtn: "Phóng to ảnh",
    stripVideoBtn: "Xem Video thực địa",
    stripTourBtn: "Mở Tour 360°",
    modalNextBtn: "Góc nhìn tiếp theo",
    modalVideoBtn: "Xem Video thực địa",
    modalTourBtn: "Mở Tour 360°",
    videoBadge: "VIDEO KHẢO SÁT THỰC ĐỊA",
    videoPlayingPrefix: "Góc nhìn đang phát:",
    chapterGroupAriaLabel: "Chọn góc nhìn trong video thực địa",
    chapterHintSuffix: "Chọn từng góc nhìn để kiểm tra mặt tiền, lộ giới và hạ tầng xung quanh",
  },
  commercial: {
    defaultLabels: [
      "Mặt tiền tòa nhà",
      "Không gian làm việc",
      "Khu tiếp khách & Họp",
      "Sảnh & Tiện ích",
    ],
    stripAriaLabel: "Chuỗi không gian thương mại",
    heroVideoBtn: "Video Tour",
    heroTourBtn: "Mở Tour 360°",
    stripNextBtn: "Không gian tiếp theo →",
    stripZoomBtn: "Mở ảnh không gian",
    stripVideoBtn: "Xem Video không gian",
    stripTourBtn: "Mở Tour 360°",
    modalNextBtn: "Không gian tiếp theo",
    modalVideoBtn: "Video không gian này",
    modalTourBtn: "Mở Tour 360°",
    videoBadge: "VIDEO KHÁM PHÁ KHÔNG GIAN THƯƠNG MẠI",
    videoPlayingPrefix: "Khu vực đang phát:",
    chapterGroupAriaLabel: "Chọn khu vực trong video không gian",
    chapterHintSuffix: "Chọn từng khu vực để chuyển nhanh đến đúng không gian làm việc thực tế",
  },
  residential: {
    defaultLabels: [
      "Phối cảnh ngoại quan",
      "Phòng khách",
      "Bếp & Bàn ăn",
      "Phòng ngủ & Ban công",
    ],
    stripAriaLabel: "Chuỗi không gian liên kết từng phòng",
    heroVideoBtn: "Video Tour",
    heroTourBtn: "Tour 360°",
    stripNextBtn: "Xem phòng kế tiếp →",
    stripZoomBtn: "Xem ảnh lớn",
    stripVideoBtn: "Xem Video không gian",
    stripTourBtn: "Mở Tour 360°",
    modalNextBtn: "Xem phòng kế tiếp",
    modalVideoBtn: "Video góc này",
    modalTourBtn: "Mở Tour 360°",
    videoBadge: "HÀNH TRÌNH ĐIỆN ẢNH KHÔNG GIAN",
    videoPlayingPrefix: "Không gian đang phát:",
    chapterGroupAriaLabel: "Chọn phân đoạn không gian trong video tour",
    chapterHintSuffix: "Chọn từng phân đoạn để tua nhanh đến đúng không gian thực tế",
  },
};

function stripLeadingIndex(label: string): string {
  return label.replace(/^\s*\d+\s*(?:\/\/|[·.:/-])\s*/, "").trim();
}

export function Gallery({
  images,
  title,
  hero,
  videoUrl,
  tourScenes,
  linkedRooms,
  mode: explicitMode,
}: {
  images: string[];
  title: string;
  hero: React.ReactNode;
  videoUrl?: string;
  tourScenes?: TourScene[];
  linkedRooms?: LinkedRoomPhoto[];
  mode?: GalleryMode;
}) {
  const galleryMode: GalleryMode = useMemo(() => {
    if (explicitMode) return explicitMode;
    if (linkedRooms?.[0]?.id?.startsWith("zone-")) return "project";
    return "residential";
  }, [explicitMode, linkedRooms]);

  const copy = MODE_COPY[galleryMode];

  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [activeStripIdx, setActiveStripIdx] = useState(0);
  const [tourStartIdx, setTourStartIdx] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  const closeRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingSeekPctRef = useRef<number | null>(null);

  const spatialRooms = useMemo(() => {
    return images.map((src, idx) => {
      const linked = linkedRooms?.[idx];
      if (linked) {
        return {
          ...linked,
          label: stripLeadingIndex(linked.label),
        };
      }
      const fallbackLabel = copy.defaultLabels[idx] ?? `Góc nhìn ${idx + 1}`;
      const nextId = `space-${(idx + 1) % Math.max(1, images.length)}`;
      return {
        id: `space-${idx}`,
        label: fallbackLabel,
        image: src,
        connectedTo: images.length > 1 ? [nextId] : [],
        caption: `Hình ảnh thực tế ${fallbackLabel.toLowerCase()} tại ${title}.`,
      } satisfies LinkedRoomPhoto;
    });
  }, [copy.defaultLabels, images, linkedRooms, title]);

  const videoChapters = useMemo(() => {
    const chapterCount = Math.min(4, Math.max(1, spatialRooms.length));
    return Array.from({ length: chapterCount }, (_, idx) => {
      const pct = Math.round((idx / chapterCount) * 100);
      const roomLabel = spatialRooms[idx]?.label ?? copy.defaultLabels[idx] ?? `Phân cảnh ${idx + 1}`;
      return {
        idx,
        pct,
        ratio: idx / chapterCount,
        shortRoom: roomLabel,
      };
    });
  }, [copy.defaultLabels, spatialRooms]);

  const close = useCallback(() => setModalMode(null), []);
  const go = useCallback(
    (delta: number) => setPhotoIdx((i) => (i + delta + images.length) % images.length),
    [images.length],
  );

  const isOpen = modalMode !== null;

  // Listen to room-sync media events dispatched from FloorPlanExplorer / Dollhouse3DViewer
  useEffect(() => {
    const onOpenMedia = (event: Event) => {
      const detail = (event as CustomEvent<OpenMediaDetail>).detail;
      if (!detail) return;
      if (detail.mode === "tour360" && tourScenes && tourScenes.length > 0) {
        const sIdx = Math.max(0, Math.min(tourScenes.length - 1, detail.sceneIndex ?? 0));
        setTourStartIdx(sIdx);
        setModalMode("tour360");
      } else {
        const pIdx = Math.max(0, Math.min(images.length - 1, detail.photoIndex ?? 0));
        setPhotoIdx(pIdx);
        setActiveStripIdx(pIdx);
        setModalMode("photos");
      }
    };
    window.addEventListener("ancu:open-media", onOpenMedia);
    return () => window.removeEventListener("ancu:open-media", onOpenMedia);
  }, [images.length, tourScenes]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (modalMode === "photos" && e.key === "ArrowRight") go(1);
      if (modalMode === "photos" && e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previouslyFocused?.focus();
    };
  }, [isOpen, modalMode, close, go]);

  const seekVideoToChapter = useCallback(
    (chapterIdx: number) => {
      const clamped = Math.max(0, Math.min(videoChapters.length - 1, chapterIdx));
      const pctRatio = videoChapters[clamped]?.ratio ?? 0;
      setActiveChapterIdx(clamped);

      const vid = videoRef.current;
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
        vid.currentTime = pctRatio * vid.duration;
        vid.play().catch(() => {});
        pendingSeekPctRef.current = null;
      } else {
        pendingSeekPctRef.current = pctRatio;
      }
    },
    [videoChapters],
  );

  const openVideoAtIndex = useCallback(
    (spaceIdx: number) => {
      const chIdx = Math.max(0, Math.min(videoChapters.length - 1, spaceIdx));
      setActiveChapterIdx(chIdx);
      pendingSeekPctRef.current = videoChapters[chIdx]?.ratio ?? 0;
      setModalMode("video");
    },
    [videoChapters],
  );

  const openTourAtIndex = useCallback(
    (spaceIdx: number) => {
      if (!tourScenes || tourScenes.length === 0) return;
      const clamped = Math.max(0, Math.min(tourScenes.length - 1, spaceIdx));
      setTourStartIdx(clamped);
      setModalMode("tour360");
    },
    [tourScenes],
  );

  const thumbs = images.slice(1, 5);
  const thumbSpan = (i: number) => {
    if (thumbs.length === 1) return "md:col-span-2 md:row-span-2";
    if (thumbs.length === 2) return "md:col-span-2";
    if (thumbs.length === 3 && i === 2) return "md:col-span-2";
    return "";
  };

  function openPhoto(index: number) {
    setPhotoIdx(index);
    setActiveStripIdx(index);
    setModalMode("photos");
  }

  const activeStripRoom = spatialRooms[activeStripIdx] ?? spatialRooms[0];
  const nextStripIdx = images.length > 0 ? (activeStripIdx + 1) % images.length : 0;
  const nextStripRoom = spatialRooms[nextStripIdx];

  const currentModalRoom = spatialRooms[photoIdx] ?? spatialRooms[0];
  const nextModalRoom = spatialRooms[(photoIdx + 1) % Math.max(1, spatialRooms.length)];

  return (
    <div className="space-y-3">
      {/* Bento Hero Photo Grid */}
      <div className="relative grid h-[300px] gap-2 overflow-hidden rounded-[var(--radius-card)] sm:h-[460px] md:grid-cols-4 md:grid-rows-2">
        <button
          type="button"
          onClick={() => openPhoto(0)}
          className={cn(
            "group relative overflow-hidden bg-surface-2 text-left",
            thumbs.length ? "md:col-span-2 md:row-span-2" : "md:col-span-4 md:row-span-2",
          )}
        >
          {hero}
          {spatialRooms[0] && (
            <span className="pointer-events-none absolute left-3.5 top-3.5 rounded-full border border-white/20 bg-[#0B0F17]/85 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
              {spatialRooms[0].label}
            </span>
          )}
        </button>

        {thumbs.map((src, i) => {
          const roomMeta = spatialRooms[i + 1];
          const isBottomRowThumb =
            (thumbs.length === 1 && i === 0) ||
            (thumbs.length === 2 && i === 1) ||
            (thumbs.length >= 3 && i >= 2);
          return (
            <button
              key={src + i}
              type="button"
              onClick={() => openPhoto(i + 1)}
              className={cn("group relative hidden overflow-hidden bg-surface-2 text-left md:block", thumbSpan(i))}
            >
              <Image
                src={src}
                alt={`${title} – ${roomMeta ? roomMeta.label : `ảnh ${i + 2}`}`}
                fill
                sizes="25vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
              {roomMeta && (
                <span
                  className={cn(
                    "pointer-events-none absolute left-2.5 rounded-full border border-white/15 bg-[#0B0F17]/85 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md truncate",
                    isBottomRowThumb
                      ? "top-2.5 max-w-[calc(100%-1.25rem)]"
                      : "bottom-2.5 max-w-[calc(100%-1.25rem)]",
                  )}
                >
                  {roomMeta.label}
                </span>
              )}
            </button>
          );
        })}

        {/* Primary Multimedia Launch Buttons */}
        <div className="absolute bottom-4 right-4 flex flex-wrap items-center justify-end gap-2">
          {videoUrl && (
            <button
              type="button"
              onClick={() => openVideoAtIndex(activeStripIdx)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#8A5E1D] px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-[#6E4A14]"
            >
              <Play className="size-4 fill-current" aria-hidden /> {copy.heroVideoBtn}
            </button>
          )}
          {tourScenes && tourScenes.length > 0 && (
            <button
              type="button"
              onClick={() => openTourAtIndex(activeStripIdx)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0B0F17]/90 px-4 py-2 text-sm font-semibold text-white shadow-card backdrop-blur-md transition hover:bg-[#171F2E]"
            >
              <Box className="size-4 text-[#E8C478]" aria-hidden /> {copy.heroTourBtn}
            </button>
          )}
          <button
            type="button"
            onClick={() => openPhoto(activeStripIdx)}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0B0F17]/90 px-4 py-2 text-sm font-semibold text-white shadow-card backdrop-blur-md transition hover:bg-[#171F2E]"
          >
            <Images className="size-4 text-[#E8C478]" aria-hidden /> Xem {images.length} ảnh
          </button>
        </div>
      </div>

      {/* Mode-Aware Spatial / Architectural Connection Strip (Zero Number Prefixes) */}
      {spatialRooms.length >= 2 && (
        <div
          aria-label={copy.stripAriaLabel}
          className="rounded-2xl border border-border bg-surface p-3.5 shadow-card sm:p-4"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {spatialRooms.map((room, idx) => {
              const isSelected = idx === activeStripIdx;
              return (
                <div key={room.id} className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveStripIdx(idx)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                      isSelected
                        ? "border-foreground bg-foreground text-background shadow-sm"
                        : "border-border bg-surface-2/70 text-foreground hover:border-brand/50 hover:bg-surface",
                    )}
                  >
                    <span>{room.label}</span>
                  </button>
                  {idx < spatialRooms.length - 1 && (
                    <span className="text-xs font-semibold text-muted select-none" aria-hidden>
                      ·
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {activeStripRoom && (
            <div className="mt-3 flex flex-col justify-between gap-3 border-t border-border pt-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-xs leading-relaxed text-muted">
                  <strong className="font-semibold text-foreground">{activeStripRoom.label}:</strong>{" "}
                  {activeStripRoom.caption}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {nextStripRoom && images.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setActiveStripIdx(nextStripIdx)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D4B06A]/70 bg-[#F6EFE0] px-3 py-1.5 text-xs font-bold text-[#1E1910] transition hover:bg-[#EFE2C6]"
                  >
                    <span>{copy.stripNextBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openPhoto(activeStripIdx)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
                >
                  <Maximize2 className="size-3" aria-hidden />
                  <span>{copy.stripZoomBtn}</span>
                </button>
                {videoUrl && (
                  <button
                    type="button"
                    onClick={() => openVideoAtIndex(activeStripIdx)}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
                  >
                    <Film className="size-3 text-brand" aria-hidden />
                    <span>{copy.stripVideoBtn}</span>
                  </button>
                )}
                {tourScenes && tourScenes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openTourAtIndex(activeStripIdx)}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-brand/50"
                  >
                    <Box className="size-3 text-brand" aria-hidden />
                    <span>{copy.stripTourBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Lightbox, Chaptered Cinema Video & 360° Portal Modal */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thư viện hình ảnh, video và tour 360 độ"
          className="fixed inset-0 z-[60] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden bg-[#06080D] text-white"
          onClick={close}
        >
          {/* Modal Top Navigation Bar */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0A0D14] px-4 py-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <ModeTab active={modalMode === "photos"} onClick={() => setModalMode("photos")}>
                <Images className="size-4" aria-hidden /> Ảnh ({images.length})
              </ModeTab>
              {videoUrl && (
                <ModeTab active={modalMode === "video"} onClick={() => setModalMode("video")}>
                  <Play className="size-4" aria-hidden /> {copy.heroVideoBtn}
                </ModeTab>
              )}
              {tourScenes && tourScenes.length > 0 && (
                <ModeTab active={modalMode === "tour360"} onClick={() => setModalMode("tour360")}>
                  <Box className="size-4" aria-hidden /> Tour 360°
                </ModeTab>
              )}
            </div>
            {modalMode === "photos" && (
              <span className="hidden text-sm font-medium text-white/80 sm:inline">
                {photoIdx + 1}/{images.length} · {currentModalRoom?.label}
              </span>
            )}
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="grid size-10 place-items-center rounded-full text-white hover:bg-white/10"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          {/* MODE 1: Space-Linked Photo Lightbox */}
          {modalMode === "photos" && (
            <>
              <div className="relative min-h-0 flex-1 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <Loader2
                  className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/40"
                  aria-hidden
                />
                <Image
                  key={images[photoIdx]}
                  src={images[photoIdx]}
                  alt={`${title} – ${currentModalRoom?.label || `ảnh ${photoIdx + 1}`}`}
                  fill
                  sizes="100vw"
                  className="object-contain"
                />
                {images.length > 1 && (
                  <>
                    <NavButton side="left" onClick={() => go(-1)} />
                    <NavButton side="right" onClick={() => go(1)} />
                  </>
                )}

                {currentModalRoom && (
                  <div className="absolute inset-x-4 bottom-3 mx-auto flex max-w-3xl flex-col justify-between gap-2.5 rounded-2xl border border-white/15 bg-[#0B0F17]/90 p-3.5 backdrop-blur-xl sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-wide text-[#E8C478]">{currentModalRoom.label}</p>
                      {currentModalRoom.caption && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-white/90">{currentModalRoom.caption}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {videoUrl && (
                        <button
                          type="button"
                          onClick={() => openVideoAtIndex(photoIdx)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                        >
                          <Play className="size-3 fill-current text-[#E8C478]" aria-hidden />
                          <span>{copy.modalVideoBtn}</span>
                        </button>
                      )}
                      {tourScenes && tourScenes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openTourAtIndex(photoIdx)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                        >
                          <Box className="size-3 text-[#E8C478]" aria-hidden />
                          <span>{copy.modalTourBtn}</span>
                        </button>
                      )}
                      {images.length > 1 && nextModalRoom && (
                        <button
                          type="button"
                          onClick={() => go(1)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#D4B06A] px-3.5 py-1.5 text-xs font-bold text-[#141619] transition hover:bg-[#E5C682]"
                        >
                          <span>{copy.modalNextBtn}</span>
                          <ArrowRight className="size-3.5" aria-hidden />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Thumbnail Filmstrip */}
              <div
                className="scrollbar-none flex shrink-0 justify-start gap-2.5 overflow-x-auto border-t border-white/10 bg-[#0A0D14] px-4 py-2.5 sm:justify-center"
                onClick={(e) => e.stopPropagation()}
              >
                {images.map((src, i) => {
                  const r = spatialRooms[i];
                  const thumbLabel = r?.label ?? `Ảnh ${i + 1}`;
                  return (
                    <button
                      key={src + i}
                      type="button"
                      onClick={() => setPhotoIdx(i)}
                      className={cn(
                        "relative h-14 w-28 shrink-0 overflow-hidden rounded-xl border transition",
                        i === photoIdx
                          ? "border-[#E8C478] ring-2 ring-[#E8C478]"
                          : "border-white/15 opacity-65 hover:opacity-100",
                      )}
                    >
                      <Image src={src} alt="" fill sizes="112px" className="object-cover" />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-black/78 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {thumbLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* MODE 2: Architectural Cinema Video Tour + Clean Chapter Scrubbers */}
          {modalMode === "video" && videoUrl && (
            <div
              className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-4 sm:px-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full max-w-5xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B06A]/45 bg-[#121722] px-3 py-1 font-semibold tracking-wider text-[#E8C478]">
                    <Sparkles className="size-3.5" aria-hidden />
                    {copy.videoBadge}
                  </span>
                  <span className="text-white/75">
                    {copy.videoPlayingPrefix}{" "}
                    <strong className="text-white">{videoChapters[activeChapterIdx]?.shortRoom}</strong>
                  </span>
                </div>

                <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#D4B06A]/35 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
                  <video
                    ref={videoRef}
                    key={videoUrl}
                    src={videoUrl}
                    poster={images[0]}
                    controls
                    autoPlay
                    playsInline
                    onLoadedMetadata={(e) => {
                      const vid = e.currentTarget;
                      if (pendingSeekPctRef.current !== null && Number.isFinite(vid.duration) && vid.duration > 0) {
                        vid.currentTime = pendingSeekPctRef.current * vid.duration;
                        pendingSeekPctRef.current = null;
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const vid = e.currentTarget;
                      if (!Number.isFinite(vid.duration) || vid.duration <= 0) return;
                      const ratio = vid.currentTime / vid.duration;
                      const idx = Math.min(
                        videoChapters.length - 1,
                        Math.max(0, Math.floor(ratio * videoChapters.length)),
                      );
                      setActiveChapterIdx((prev) => (prev === idx ? prev : idx));
                    }}
                    className="h-full w-full object-contain"
                  />
                </div>

                <div
                  role="group"
                  aria-label={copy.chapterGroupAriaLabel}
                  className={cn(
                    "grid grid-cols-2 gap-2",
                    videoChapters.length >= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3",
                  )}
                >
                  {videoChapters.map((ch) => {
                    const active = ch.idx === activeChapterIdx;
                    return (
                      <button
                        key={ch.idx}
                        type="button"
                        aria-pressed={active}
                        onClick={() => seekVideoToChapter(ch.idx)}
                        className={cn(
                          "flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition",
                          active
                            ? "border-[#F5D996] bg-[#D4B06A] text-[#141619]"
                            : "border-white/15 bg-[#101520] text-white hover:border-[#D4B06A]/60 hover:bg-[#171E2C]",
                        )}
                      >
                        <span
                          className={cn(
                            "text-[10px] font-bold uppercase tracking-wider tabular-nums",
                            active ? "text-[#141619]/80" : "text-[#E8C478]",
                          )}
                        >
                          Mốc {ch.pct}%
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-xs font-semibold">{ch.shortRoom}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-center text-xs text-white/70">
                  {title} — {copy.chapterHintSuffix}
                </p>
              </div>
            </div>
          )}

          {/* MODE 3: Spatial Portal 360° Tour */}
          {modalMode === "tour360" && tourScenes && tourScenes.length > 0 && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
              <VirtualTourViewer
                key={`tour-${tourStartIdx}`}
                scenes={tourScenes}
                initialSceneIndex={tourStartIdx}
                mode={galleryMode}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ModeTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm",
        active ? "bg-[#D4B06A] text-[#141619]" : "text-white/85 hover:bg-white/10 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

function NavButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Ảnh trước" : "Ảnh sau"}
      className={cn(
        "absolute top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#0B0F17]/80 text-white backdrop-blur hover:bg-[#182030]",
        side === "left" ? "left-4" : "right-4",
      )}
    >
      <Icon className="size-6" aria-hidden />
    </button>
  );
}
