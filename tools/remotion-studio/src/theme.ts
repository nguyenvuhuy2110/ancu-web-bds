import { Easing } from "remotion";

/**
 * Single source of truth for AnCư Spatial Realty's Remotion 4 Cinema Studio.
 * Follows haidrrrry/claude-remotion-skill rule #9: never inline brand hex colors,
 * easing curves, or spring presets inside individual scene components.
 */
export const theme = {
  colors: {
    // 60% Obsidian Lacquer base
    bg: "#070A10",
    bgElevated: "#0D121D",
    glass: "rgba(9, 13, 21, 0.78)",
    glassStrong: "rgba(8, 11, 18, 0.88)",
    // 30% Architectural Alabaster & Limestone neutrals
    text: "#F5F2EB",
    textSecondary: "#CFC8BA",
    textMuted: "#9BA3B4",
    hairline: "rgba(226, 184, 107, 0.28)",
    hairlineSubtle: "rgba(245, 242, 235, 0.14)",
    // 10% Brushed Champagne Gold hero accent (max 1 glowing focal element per frame)
    gold: "#E2B86B",
    goldBright: "#F8E7B9",
    goldBronze: "#9C691C",
    goldGlow: "rgba(226, 184, 107, 0.34)",
    goldSoft: "rgba(226, 184, 107, 0.14)",
    // Deep sapphire atmospheric counterweight
    ambientNavy: "rgba(27, 45, 76, 0.42)",
    // Verified emerald micro-indicator
    emerald: "#4ADE9E",
  },
  fonts: {
    display: '"Cormorant Garamond", Georgia, serif',
    sans: '"Be Vietnam Pro", system-ui, -apple-system, sans-serif',
  },
  // Zero linear interpolation — bezier curves only
  ease: {
    out: Easing.bezier(0.16, 1, 0.3, 1), // easeOutExpo — entrances & line draws
    inOut: Easing.bezier(0.65, 0, 0.35, 1), // cinematic smooth Ken Burns & pans
    in: Easing.bezier(0.7, 0, 0.84, 0), // crisp exits (faster than entrances)
  },
  spring: {
    snappy: { damping: 16, stiffness: 170, mass: 0.65 },
    smooth: { damping: 22, stiffness: 95, mass: 1 },
    bouncy: { damping: 12, stiffness: 180, mass: 0.7 },
  },
  layout: {
    width: 1280,
    height: 720,
    fps: 30,
    safeX: 52,
    safeY: 42,
  },
} as const;
