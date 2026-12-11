"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function HeroVideo({
  videoSrc,
  posterSrc,
  alt,
  framed = false,
}: {
  videoSrc: string;
  posterSrc: string;
  alt: string;
  framed?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { locale } = useLocale();
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const isVi = locale === "vi";
  const buttonLabel = playing
    ? isVi
      ? "Tạm dừng cảnh quay"
      : "Pause reel"
    : isVi
      ? "Phát cảnh quay"
      : "Play reel";

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      v.pause();
      return;
    }
    v.play().catch(() => {
      /* Trình duyệt chặn tự phát thì hiển thị ảnh poster chất lượng cao */
    });
  }, []);

  function toggle() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-[#090D16]")}>
      <Image
        src={posterSrc}
        alt={alt}
        fill
        priority
        sizes={framed ? "(min-width: 1024px) 58vw, 100vw" : "100vw"}
        className="pointer-events-none z-0 object-cover object-center"
      />
      <video
        ref={videoRef}
        src={videoSrc}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        onPlaying={() => {
          setReady(true);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        className={cn(
          "pointer-events-none absolute inset-0 z-[1] h-full w-full object-cover object-center transition-opacity duration-1000 ease-out",
          ready ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Soft Modern Editorial Vignette — keeps skyline luminous while guaranteeing >= 7:1 text contrast */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-[2]",
          framed
            ? "bg-gradient-to-t from-[#080C14]/85 via-[#080C14]/25 to-[#080C14]/45"
            : "bg-gradient-to-b from-[#080C14]/76 via-[#080C14]/58 to-[#080C14]/88",
        )}
      />

      <button
        type="button"
        onClick={toggle}
        aria-label={buttonLabel}
        className={cn(
          "pointer-events-auto z-20 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-[#0C111C]/78 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition duration-200 hover:border-white/50 hover:bg-[#0C111C]",
          framed ? "absolute top-4 right-4 inline-flex" : "absolute right-6 bottom-14 hidden lg:inline-flex",
        )}
      >
        {playing ? (
          <Pause className="size-3.5 text-[#F2D18C]" aria-hidden />
        ) : (
          <Play className="size-3.5 text-[#F2D18C]" aria-hidden />
        )}
        <span>{buttonLabel}</span>
      </button>
    </div>
  );
}
