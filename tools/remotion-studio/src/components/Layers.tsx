import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import grainTileUrl from "../assets/grain-tile.png";
import { theme } from "../theme";

/**
 * Layer 1 — Obsidian Lacquer drifting mesh backdrop (never a flat solid).
 * Uses smooth multi-stop radial gradients (zero heavy CPU Gaussian filter passes).
 */
export const BgMesh: React.FC<{ goldAura?: boolean }> = ({ goldAura = true }) => {
  const frame = useCurrentFrame();
  const driftX = Math.sin(frame / 48) * 44;
  const driftY = Math.cos(frame / 62) * 32;

  return (
    <AbsoluteFill style={{ background: theme.colors.bg, overflow: "hidden" }}>
      {goldAura && (
        <div
          style={{
            position: "absolute",
            width: 1120,
            height: 1120,
            borderRadius: "50%",
            top: -420 + driftY,
            left: 80 + driftX,
            background:
              "radial-gradient(circle, rgba(226,184,107,0.16) 0%, rgba(226,184,107,0.06) 36%, transparent 68%)",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          width: 1080,
          height: 1080,
          borderRadius: "50%",
          bottom: -520 - driftY * 0.7,
          right: -240 - driftX * 0.8,
          background:
            "radial-gradient(circle, rgba(27,45,76,0.44) 0%, rgba(27,45,76,0.16) 40%, transparent 70%)",
        }}
      />
      {/* Subtle architectural meridian blueprint lines */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.06,
          backgroundImage:
            "linear-gradient(to right, rgba(226,184,107,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,184,107,0.45) 1px, transparent 1px)",
          backgroundSize: "128px 128px",
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * Layer 2 — Ken Burns plate motion on every architectural photograph.
 * Alternating zoom directions + non-linear easeInOut keep pacing fluid.
 */
export const KenBurnsPlate: React.FC<{
  src: string;
  direction?: "zoom-in" | "zoom-out";
  panX?: number;
  panY?: number;
  opacity?: number;
}> = ({ src, direction = "zoom-in", panX = -22, panY = -8, opacity = 1 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const scaleRange: [number, number] = direction === "zoom-in" ? [1.0, 1.075] : [1.075, 1.0];
  const scale = interpolate(frame, [0, durationInFrames], scaleRange, {
    easing: theme.ease.inOut,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tx = interpolate(frame, [0, durationInFrames], [0, panX], {
    easing: theme.ease.inOut,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ty = interpolate(frame, [0, durationInFrames], [0, panY], {
    easing: theme.ease.inOut,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const normalized = src.replace(/^\/+/, "");

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: theme.colors.bg }}>
      <Img
        src={staticFile(normalized)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity,
          filter: "contrast(1.04) saturate(1.06)",
          transform: `scale(${scale}) translate3d(${tx}px, ${ty}px, 0)`,
          transformOrigin: "center center",
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * Layer 3 helper — Architectural golden registration corner brackets.
 */
export const ArchitecturalBrackets: React.FC<{ delay?: number; inset?: number; size?: number }> = ({
  delay = 4,
  inset = 28,
  size = 24,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: theme.spring.smooth });
  const len = interpolate(p, [0, 1], [6, size], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const opacity = interpolate(p, [0, 1], [0, 0.72], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const border = `1.5px solid ${theme.colors.gold}`;

  const cornerBase: React.CSSProperties = {
    position: "absolute",
    width: len,
    height: len,
    opacity,
    pointerEvents: "none",
  };

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ ...cornerBase, top: inset, left: inset, borderTop: border, borderLeft: border }} />
      <div style={{ ...cornerBase, top: inset, right: inset, borderTop: border, borderRight: border }} />
      <div style={{ ...cornerBase, bottom: inset, left: inset, borderBottom: border, borderLeft: border }} />
      <div style={{ ...cornerBase, bottom: inset, right: inset, borderBottom: border, borderRight: border }} />
    </AbsoluteFill>
  );
};

/**
 * Layer 4 — Unified cinema color grade + readability scrim.
 */
export const Grade: React.FC<{ scrimStrength?: "soft" | "editorial" }> = ({ scrimStrength = "editorial" }) => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <AbsoluteFill
      style={{
        backgroundColor: theme.colors.gold,
        mixBlendMode: "soft-light",
        opacity: 0.09,
      }}
    />
    <AbsoluteFill
      style={{
        background:
          scrimStrength === "editorial"
            ? "linear-gradient(180deg, rgba(7,10,16,0.46) 0%, rgba(7,10,16,0.06) 24%, rgba(7,10,16,0.12) 56%, rgba(7,10,16,0.84) 100%)"
            : "linear-gradient(180deg, rgba(7,10,16,0.22) 0%, transparent 28%, transparent 74%, rgba(7,10,16,0.34) 100%)",
      }}
    />
  </AbsoluteFill>
);

/**
 * Layer 5a — Deterministic tiled film grain with subtle per-frame flicker (zero SVG filter CPU stall).
 */
export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundImage: `url(${grainTileUrl})`,
        backgroundRepeat: "repeat",
        backgroundSize: "128px 128px",
        backgroundPosition: `${(frame * 17) % 128}px ${(frame * 29) % 128}px`,
        opacity: 0.42,
        mixBlendMode: "overlay",
      }}
    />
  );
};

/**
 * Layer 5b — Cinema lens edge vignette (topmost layer).
 */
export const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      background: "radial-gradient(ellipse at center, transparent 54%, rgba(4, 6, 10, 0.44) 100%)",
    }}
  />
);
