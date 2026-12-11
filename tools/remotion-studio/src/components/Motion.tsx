import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { theme } from "../theme";

/**
 * Multi-property spring entrance (opacity + translateY + scale).
 * Never uses lone opacity fades.
 */
export const Entrance: React.FC<{
  delay?: number;
  distance?: number;
  scaleFrom?: number;
  config?: (typeof theme.spring)[keyof typeof theme.spring];
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ delay = 0, distance = 24, scaleFrom = 0.96, config = theme.spring.smooth, style, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config });

  const opacity = interpolate(p, [0, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const translateY = interpolate(p, [0, 1], [distance, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scale = interpolate(p, [0, 1], [scaleFrom, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        opacity,
        transform: `translate3d(0, ${translateY}px, 0) scale(${scale})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Staggered word-by-word reveal with explicit pixel gaps (never em on flex wrappers).
 */
export const WordReveal: React.FC<{
  text: string;
  delay?: number;
  staggerFrames?: number;
  gapPx?: number;
  highlightLast?: boolean;
  style?: React.CSSProperties;
}> = ({ text, delay = 0, staggerFrames = 3, gapPx = 10, highlightLast = false, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.split(" ");

  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: gapPx, rowGap: 4, ...style }}>
      {words.map((word, index) => {
        const p = spring({
          frame: frame - delay - index * staggerFrames,
          fps,
          config: theme.spring.snappy,
        });
        const opacity = interpolate(p, [0, 1], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const y = interpolate(p, [0, 1], [18, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const isGold = highlightLast && index === words.length - 1;
        return (
          <span
            key={`${word}-${index}`}
            style={{
              display: "inline-block",
              opacity,
              color: isGold ? theme.colors.gold : undefined,
              transform: `translate3d(0, ${y}px, 0)`,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

/**
 * Expanding champagne-gold hairline divider driven by easeOutExpo.
 */
export const GoldRule: React.FC<{ delay?: number; width?: number; centered?: boolean }> = ({
  delay = 8,
  width = 120,
  centered = false,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [delay, delay + 22], [0, 1], {
    easing: theme.ease.out,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        width: width * progress,
        height: 1.5,
        marginLeft: centered ? "auto" : 0,
        marginRight: centered ? "auto" : 0,
        background: `linear-gradient(90deg, transparent 0%, ${theme.colors.goldBright} 45%, ${theme.colors.gold} 70%, transparent 100%)`,
        opacity: progress,
      }}
    />
  );
};

/**
 * Fast scene exit wrapper (~10 frames with ease-in curve).
 */
export const SceneExit: React.FC<{
  exitDuration?: number;
  driftY?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ exitDuration = 10, driftY = -14, style, children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const start = Math.max(0, durationInFrames - exitDuration - 2);
  const end = Math.max(start + 1, durationInFrames - 2);

  const opacity = interpolate(frame, [start, end], [1, 0], {
    easing: theme.ease.in,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(frame, [start, end], [0, driftY], {
    easing: theme.ease.in,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        opacity,
        transform: `translate3d(0, ${y}px, 0)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
