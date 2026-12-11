import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { AncuCrest } from "../components/AncuCrest";
import { ArchitecturalBrackets, BgMesh, Grade, Grain, KenBurnsPlate, Vignette } from "../components/Layers";
import { Entrance, GoldRule, SceneExit } from "../components/Motion";
import type { PropertyCinemaTourProps, TourPlate } from "../data/catalog";
import { useStudioFonts } from "../fonts";
import { theme } from "../theme";

const TourPlateScene: React.FC<{
  tour: PropertyCinemaTourProps;
  plate: TourPlate;
  plateIndex: number;
}> = ({ tour, plate, plateIndex }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const barProgress = interpolate(frame, [0, durationInFrames], [0, 1], {
    easing: theme.ease.inOut,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const captionP = spring({ frame: frame - 8, fps, config: theme.spring.snappy });

  return (
    <AbsoluteFill>
      <KenBurnsPlate src={plate.src} direction={plate.kenBurns} panX={plate.panX} panY={plate.panY} />
      <Grade scrimStrength="editorial" />
      <ArchitecturalBrackets delay={3} inset={26} size={20} />

      {/* Top-Left Compact AnCư Crest Watermark & Top-Right Space Progress */}
      <div
        style={{
          position: "absolute",
          top: 40,
          left: theme.layout.safeX,
          right: theme.layout.safeX,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            padding: "6px 14px 6px 8px",
            borderRadius: 999,
            background: theme.colors.glass,
            border: `1px solid ${theme.colors.hairline}`,
          }}
        >
          <AncuCrest size={26} uid={`${tour.id}-hud-${plateIndex}`} />
          <span
            style={{
              fontFamily: theme.fonts.display,
              fontSize: 19,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: theme.colors.text,
            }}
          >
            AN <span style={{ color: theme.colors.gold }}>CƯ</span>
          </span>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "7px 14px",
            borderRadius: 999,
            background: theme.colors.glass,
            border: `1px solid ${theme.colors.hairlineSubtle}`,
          }}
        >
          <span
            style={{
              fontFamily: theme.fonts.sans,
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.14em",
              color: theme.colors.goldBright,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            0{plateIndex + 1} / 03
          </span>
          <div style={{ display: "flex", gap: 5 }}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  width: i === plateIndex ? 30 : 12,
                  height: 3,
                  borderRadius: 99,
                  background: "rgba(245, 242, 235, 0.22)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width:
                      i < plateIndex ? "100%" : i === plateIndex ? `${Math.round(barProgress * 100)}%` : "0%",
                    height: "100%",
                    background: theme.colors.gold,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Architectural Lower-Third + Price/Area Telemetry Pill */}
      <SceneExit exitDuration={10} driftY={-10}>
        <div
          style={{
            position: "absolute",
            left: theme.layout.safeX,
            right: theme.layout.safeX,
            bottom: 44,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          {/* Left Property Identity Card */}
          <Entrance delay={plateIndex === 0 ? 5 : 3} distance={20}>
            <div
              style={{
                padding: "18px 24px",
                borderRadius: 16,
                background: theme.colors.glassStrong,
                border: `1px solid ${theme.colors.hairline}`,
                boxShadow: "0 22px 54px rgba(0, 0, 0, 0.55)",
                maxWidth: 820,
                display: "flex",
                flexDirection: "column",
                gap: 7,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: theme.fonts.sans,
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.16em",
                  color: theme.colors.gold,
                  textTransform: "uppercase",
                }}
              >
                <span>{tour.category}</span>
                <span style={{ opacity: 0.5 }}>•</span>
                <span style={{ color: theme.colors.textSecondary }}>{tour.location}</span>
              </div>

              <div
                style={{
                  fontFamily: theme.fonts.display,
                  fontSize: tour.title.length > 32 ? 31 : 36,
                  fontWeight: 700,
                  lineHeight: 1.14,
                  color: theme.colors.text,
                  letterSpacing: "-0.01em",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {tour.title}
              </div>

              {/* Room / Space Caption with snappy spring reveal */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  opacity: interpolate(captionP, [0, 1], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  }),
                  transform: `translate3d(0, ${interpolate(captionP, [0, 1], [10, 0], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  })}px, 0)`,
                }}
              >
                <span
                  style={{
                    width: 18,
                    height: 1.5,
                    background: theme.colors.gold,
                    display: "inline-block",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontFamily: theme.fonts.sans,
                    fontSize: 14,
                    fontWeight: 500,
                    color: theme.colors.textSecondary,
                  }}
                >
                  {plate.caption}
                </span>
              </div>
            </div>
          </Entrance>

          {/* Right Price & Area Architectural Telemetry Pill */}
          <Entrance delay={plateIndex === 0 ? 10 : 6} distance={18}>
            <div
              style={{
                padding: "16px 22px",
                borderRadius: 16,
                background: theme.colors.glassStrong,
                border: `1px solid ${theme.colors.hairline}`,
                boxShadow: "0 20px 50px rgba(0, 0, 0, 0.52)",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 5,
                flexShrink: 0,
                minWidth: 230,
              }}
            >
              <span
                style={{
                  fontFamily: theme.fonts.sans,
                  fontSize: 24,
                  fontWeight: 700,
                  color: theme.colors.goldBright,
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1.1,
                }}
              >
                {tour.priceLabel}
              </span>
              <span
                style={{
                  fontFamily: theme.fonts.sans,
                  fontSize: 13,
                  fontWeight: 500,
                  color: theme.colors.textSecondary,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {tour.specsLabel}
              </span>
            </div>
          </Entrance>
        </div>
      </SceneExit>
    </AbsoluteFill>
  );
};

/**
 * Refined 1.6s+ Closing Slate ("AnCư · by NguyenVuHuy")
 */
const TourClosingSlate: React.FC<{ tour: PropertyCinemaTourProps }> = ({ tour }) => {
  return (
    <AbsoluteFill>
      <BgMesh goldAura />
      <ArchitecturalBrackets delay={2} inset={32} size={24} />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: `${theme.layout.safeY}px ${theme.layout.safeX}px`,
          gap: 14,
        }}
      >
        <AncuCrest size={88} animated delay={0} glow uid={`${tour.id}-close`} />

        <Entrance delay={6} distance={16}>
          <div
            style={{
              fontFamily: theme.fonts.display,
              fontSize: 38,
              fontWeight: 700,
              color: theme.colors.text,
              letterSpacing: "0.02em",
              textAlign: "center",
              maxWidth: 920,
            }}
          >
            {tour.title}
          </div>
        </Entrance>

        <Entrance delay={10} distance={12}>
          <div
            style={{
              fontFamily: theme.fonts.sans,
              fontSize: 14,
              fontWeight: 500,
              color: theme.colors.textSecondary,
              letterSpacing: "0.08em",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {tour.location} · {tour.priceLabel} · {tour.specsLabel}
          </div>
        </Entrance>

        <GoldRule delay={12} width={170} centered />

        <Entrance delay={15} distance={12}>
          <div
            style={{
              marginTop: 4,
              padding: "7px 20px",
              borderRadius: 999,
              border: `1px solid ${theme.colors.hairline}`,
              background: theme.colors.glassStrong,
              fontFamily: theme.fonts.sans,
              fontSize: 13,
              fontWeight: 600,
              letterSpacing: "0.16em",
              color: theme.colors.goldBright,
            }}
          >
            AnCư · by NguyenVuHuy
          </div>
        </Entrance>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * PropertyCinemaTour — 1280×720, 30fps, 300 frames (10.0s)
 * Exact TransitionSeries frame math: 92 + 92 + 92 + 60 - (12 * 3) = 300 frames
 */
export const PropertyCinemaTour: React.FC<PropertyCinemaTourProps> = (props) => {
  useStudioFonts();

  return (
    <AbsoluteFill style={{ background: theme.colors.bg }}>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={92}>
          <TourPlateScene tour={props} plate={props.plates[0]} plateIndex={0} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 12 })} />

        <TransitionSeries.Sequence durationInFrames={92}>
          <TourPlateScene tour={props} plate={props.plates[1]} plateIndex={1} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: 12 })}
        />

        <TransitionSeries.Sequence durationInFrames={92}>
          <TourPlateScene tour={props} plate={props.plates[2]} plateIndex={2} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 12 })} />

        <TransitionSeries.Sequence durationInFrames={60}>
          <TourClosingSlate tour={props} />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <Grain />
      <Vignette />
    </AbsoluteFill>
  );
};
