import { useId } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Biểu trưng kiến trúc AnCư — Interlocking A·C Pavilion & Horizon Arc
 * Thiết kế nguyên bản bởi NguyenVuHuy.
 */
export function ArchitecturalCrestSvg({
  className,
  idPrefix,
}: {
  className?: string;
  idPrefix?: string;
}) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const uid = idPrefix ?? `crest-${reactId}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-10 shrink-0", className)}
      aria-hidden="true"
      data-signature="by-NguyenVuHuy"
    >
      <desc>AnCư Spatial Realty Crest — Designed by NguyenVuHuy</desc>
      <defs>
        <radialGradient
          id={`${uid}-bg`}
          cx="15.75"
          cy="10.5"
          r="42"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1D2535" />
          <stop offset="56%" stopColor="#0D1119" />
          <stop offset="100%" stopColor="#06080C" />
        </radialGradient>
        <linearGradient
          id={`${uid}-rim`}
          x1="4.5"
          y1="2.25"
          x2="43.5"
          y2="45.75"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FBF0CB" />
          <stop offset="32%" stopColor="#DFB05C" />
          <stop offset="68%" stopColor="#9C691C" />
          <stop offset="100%" stopColor="#F3D58D" />
        </linearGradient>
        <linearGradient
          id={`${uid}-blade-sun`}
          x1="12.75"
          y1="8.25"
          x2="23.25"
          y2="33.75"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFF4D2" />
          <stop offset="50%" stopColor="#EAC06F" />
          <stop offset="100%" stopColor="#D49E44" />
        </linearGradient>
        <linearGradient
          id={`${uid}-blade-chamfer`}
          x1="13.5"
          y1="8.25"
          x2="18.75"
          y2="33"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.82" />
          <stop offset="58%" stopColor="#FBF0CB" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#E2B560" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient
          id={`${uid}-blade-shade`}
          x1="24"
          y1="9"
          x2="35.25"
          y2="33.75"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#C99742" />
          <stop offset="54%" stopColor="#A16F20" />
          <stop offset="100%" stopColor="#7D5114" />
        </linearGradient>
        <linearGradient
          id={`${uid}-orbit`}
          x1="12"
          y1="10.5"
          x2="37.5"
          y2="36.75"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A67424" stopOpacity="0.48" />
          <stop offset="34%" stopColor="#D9A64C" stopOpacity="0.96" />
          <stop offset="60%" stopColor="#FBF0CB" />
          <stop offset="84%" stopColor="#E2B560" />
          <stop offset="100%" stopColor="#FFF4D2" />
        </linearGradient>
        <linearGradient
          id={`${uid}-diamond`}
          x1="24"
          y1="22.65"
          x2="24"
          y2="29.55"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFDF6" />
          <stop offset="52%" stopColor="#F8E4B4" />
          <stop offset="100%" stopColor="#D9A54D" />
        </linearGradient>
        <radialGradient
          id={`${uid}-glow`}
          cx="24"
          cy="26.1"
          r="10.875"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FBF0CB" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FBF0CB" stopOpacity="0" />
        </radialGradient>
        <mask id={`${uid}-interlock`}>
          <rect width="48" height="48" fill="#FFFFFF" />
          <path
            d="M 7.95 27.6 C 12.6 39.75, 32.4 40.2, 38.25 26.1 C 39.825 22.35, 40.05 18.3, 38.55 14.4 L 42 36.75 L 9 39 Z"
            fill="#000000"
            stroke="#000000"
            strokeWidth="4.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </mask>
      </defs>

      {/* Obsidian Lacquer Squircle Medallion & Double-Bevel Champagne-Gold Metallic Rim */}
      <rect
        x="1.65"
        y="1.65"
        width="44.7"
        height="44.7"
        rx="13"
        fill={`url(#${uid}-bg)`}
        stroke={`url(#${uid}-rim)`}
        strokeWidth="1.6"
      />
      <rect
        x="4.2"
        y="4.2"
        width="39.6"
        height="39.6"
        rx="10.2"
        stroke="#E9C274"
        strokeOpacity="0.22"
        strokeWidth="0.6"
      />

      {/* Soft Sanctuary Ambient Radiance */}
      <circle cx="24" cy="26.1" r="10.875" fill={`url(#${uid}-glow)`} />

      {/* Sweeping Continuous Golden River-Horizon C Arc & 360° Spatial Lens Orbit */}
      <path
        d="M 36.15 13.2 C 31.65 10.875, 25.65 10.575, 20.1 11.85 C 10.05 14.1, 5.7 23.1, 9.45 30.9 C 14.4 40.8, 32.4 40.95, 38.4 27.75 C 40.425 23.4, 40.35 18.45, 37.95 14.25 C 39.225 18.3, 38.925 22.125, 37.35 25.35 C 31.5 37.65, 14.4 37.5, 10.275 29.25 C 7.05 22.8, 11.25 14.7, 20.7 12.45 C 26.1 11.175, 31.8 11.55, 36.15 13.2 Z"
        fill={`url(#${uid}-orbit)`}
      />

      {/* Sculpted Faceted Architectural A Pavilion Spire (Interlocked with Horizon Arc) */}
      <g mask={`url(#${uid}-interlock)`}>
        <path
          d="M 24 8.4 L 35.4 33.6 L 30.3 33.6 L 24 18.3 Z"
          fill={`url(#${uid}-blade-shade)`}
        />
        <path
          d="M 24 8.4 L 24 18.3 L 17.7 33.6 L 12.6 33.6 Z"
          fill={`url(#${uid}-blade-sun)`}
        />
        <path
          d="M 24 8.4 L 22.575 11.7 L 14.025 33.6 L 12.6 33.6 Z"
          fill={`url(#${uid}-blade-chamfer)`}
        />
      </g>

      {/* Luminous Floating Warm-Ivory Diamond Sanctuary Keystone */}
      <polygon
        points="24,22.65 26.55,26.1 24,29.55 21.45,26.1"
        fill={`url(#${uid}-diamond)`}
      />
      <polygon points="24,22.65 26.55,26.1 24,26.1" fill="#FFFFFF" fillOpacity="0.48" />
      <polygon points="24,29.55 21.45,26.1 24,26.1" fill="#8C5D18" fillOpacity="0.30" />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  tone = "auto",
  showByline = false,
}: {
  className?: string;
  compact?: boolean;
  tone?: "auto" | "dark";
  showByline?: boolean;
}) {
  const isDarkSurface = tone === "dark";

  return (
    <Link
      href="/"
      className={cn("group inline-flex items-center gap-2.5 select-none", className)}
      aria-label={
        compact
          ? "AnCư – Trang chủ"
          : showByline
            ? "AnCư Spatial Realty by NguyenVuHuy – Trang chủ"
            : "AnCư Spatial Realty – Trang chủ"
      }
      data-brand-author="NguyenVuHuy"
    >
      <span className="relative grid place-items-center transition-transform duration-300 ease-out group-hover:scale-[1.03]">
        <ArchitecturalCrestSvg className={compact ? "size-9" : "size-11"} />
      </span>

      <span className="flex flex-col justify-center leading-none">
        <span
          className={cn(
            "font-display font-bold tracking-[0.11em] uppercase",
            compact ? "text-[1.3rem]" : "text-[1.45rem]",
            isDarkSurface ? "text-[#F5F2EB]" : "text-foreground",
          )}
        >
          <span>An</span>
          <span className={cn("ml-1", isDarkSurface ? "text-[#E8C379]" : "text-brand")}>
            Cư
          </span>
        </span>
        {!compact && (
          <>
            {" "}
            <span
              className={cn(
                "mt-1 block text-[9px] font-semibold tracking-[0.26em] uppercase",
                isDarkSurface ? "text-[#B8B0A0]" : "text-muted",
              )}
            >
              SPATIAL REALTY
            </span>
          </>
        )}
        {!compact && showByline && (
          <>
            {" "}
            <span
              className={cn(
                "mt-1 block text-[10px] font-medium tracking-[0.08em]",
                isDarkSurface ? "text-[#E6C075]" : "text-brand-strong",
              )}
            >
              by NguyenVuHuy
            </span>
          </>
        )}
      </span>
    </Link>
  );
}
