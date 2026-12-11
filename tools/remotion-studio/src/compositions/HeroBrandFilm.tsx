import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { AncuCrest } from "../components/AncuCrest";
import { ArchitecturalBrackets, BgMesh, Grade, Grain, KenBurnsPlate, Vignette } from "../components/Layers";
import { Entrance, GoldRule, SceneExit, WordReveal } from "../components/Motion";
import type { HeroBrandFilmProps, HeroChapter } from "../data/catalog";
import { useStudioFonts } from "../fonts";
import { theme } from "../theme";

/**
 * Scene 1 — Luxury Obsidian Lacquer Opening (78 frames ≈ 2.6s)
 */
const OpeningSlate: React.FC<{
  brandTitle: string;
  brandSubtitle: string;
  yearTag: string;
}> = ({ brandTitle, brandSubtitle, yearTag }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const trackingP = spring({ frame: frame - 14, fps, config: theme.spring.smooth });
  const letterSpacing = interpolate(trackingP, [0, 1], [16, 8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <BgMesh goldAura />
      <ArchitecturalBrackets delay={4} inset={34} size={26} />
      <SceneExit exitDuration={10} driftY={-16}>
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: `${theme.layout.safeY}px ${theme.layout.safeX}px`,
            gap: 20,
          }}
        >
          <AncuCrest size={112} animated delay={2} glow uid="hero-open" />

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <Entrance delay={12} distance={20}>
              <div
                style={{
                  fontFamily: theme.fonts.display,
                  fontSize: 64,
                  fontWeight: 700,
                  lineHeight: 1.0,
                  letterSpacing: `${letterSpacing}px`,
                  color: theme.colors.text,
                  textTransform: "uppercase",
                  paddingLeft: letterSpacing,
                }}
              >
                <span>{brandTitle.split(" ")[0]} </span>
                <span style={{ color: theme.colors.gold }}>{brandTitle.split(" ").slice(1).join(" ")}</span>
              </div>
            </Entrance>

            <GoldRule delay={18} width={180} centered />

            <Entrance delay={22} distance={14}>
              <div
                style={{
                  fontFamily: theme.fonts.sans,
                  fontSize: 15,
                  fontWeight: 600,
                  letterSpacing: "0.34em",
                  color: theme.colors.textSecondary,
                  textTransform: "uppercase",
                  paddingLeft: 5,
                }}
              >
                {brandSubtitle}
              </div>
            </Entrance>

            <Entrance delay={28} distance={12}>
              <div
                style={{
                  marginTop: 6,
                  padding: "6px 18px",
                  borderRadius: 999,
                  border: `1px solid ${theme.colors.hairline}`,
                  background: theme.colors.glass,
                  fontFamily: theme.fonts.sans,
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: "0.16em",
                  color: theme.colors.goldBright,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {yearTag}
              </div>
            </Entrance>
          </div>
        </AbsoluteFill>
      </SceneExit>
    </AbsoluteFill>
  );
};

/**
 * Scenes 2–4 — Architectural Key-Art Chapter with Ken Burns + Telemetry Lower-Third (86 frames each)
 */
const ArchitecturalChapterScene: React.FC<{
  chapter: HeroChapter;
  chapterIndex: number;
  totalChapters: number;
}> = ({ chapter, chapterIndex, totalChapters }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const barProgress = interpolate(frame, [0, 86], [0, 1], {
    easing: theme.ease.inOut,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const topPillP = spring({ frame: frame - 4, fps, config: theme.spring.smooth });

  return (
    <AbsoluteFill>
      <KenBurnsPlate src={chapter.src} direction={chapter.kenBurns} panX={chapter.panX} panY={chapter.panY} />
      <Grade scrimStrength="editorial" />
      <ArchitecturalBrackets delay={4} inset={28} size={22} />

      {/* Top HUD Bar: Compact Crest Mark + Chapter Indicator */}
      <div
        style={{
          position: "absolute",
          top: 44,
          left: theme.layout.safeX,
          right: theme.layout.safeX,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: interpolate(topPillP, [0, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          transform: `translate3d(0, ${interpolate(topPillP, [0, 1], [-12, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px, 0)`,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "7px 15px 7px 9px",
            borderRadius: 999,
            background: theme.colors.glass,
            border: `1px solid ${theme.colors.hairline}`,
          }}
        >
          <AncuCrest size={28} uid={`hero-hud-${chapterIndex}`} />
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span
              style={{
                fontFamily: theme.fonts.display,
                fontSize: 20,
                fontWeight: 700,
                letterSpacing: "0.08em",
                color: theme.colors.text,
              }}
            >
              AN <span style={{ color: theme.colors.gold }}>CƯ</span>
            </span>
            <span
              style={{
                fontFamily: theme.fonts.sans,
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: "0.2em",
                color: theme.colors.textSecondary,
              }}
            >
              SPATIAL
            </span>
          </div>
        </div>

        {/* Chapter Dots & Active Progress */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 16px",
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
            {chapter.indexLabel} / 0{totalChapters}
          </span>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {Array.from({ length: totalChapters }).map((_, i) => (
              <div
                key={i}
                style={{
                  width: i === chapterIndex ? 36 : 12,
                  height: 3,
                  borderRadius: 99,
                  background: "rgba(245, 242, 235, 0.22)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width:
                      i < chapterIndex ? "100%" : i === chapterIndex ? `${Math.round(barProgress * 100)}%` : "0%",
                    height: "100%",
                    background: theme.colors.gold,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Architectural Frosted-Obsidian Lower-Third */}
      <SceneExit exitDuration={10} driftY={-10}>
        <div
          style={{
            position: "absolute",
            left: theme.layout.safeX,
            right: theme.layout.safeX,
            bottom: 48,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 24,
          }}
        >
          <Entrance delay={6} distance={22}>
            <div
              style={{
                padding: "20px 28px",
                borderRadius: 18,
                background: theme.colors.glassStrong,
                border: `1px solid ${theme.colors.hairline}`,
                boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
                maxWidth: 740,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontFamily: theme.fonts.sans,
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.2em",
                  color: theme.colors.gold,
                  textTransform: "uppercase",
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: theme.colors.gold,
                  }}
                />
                <span>
                  CHƯƠNG {chapter.indexLabel} · {chapter.eyebrow}
                </span>
              </div>

              <WordReveal
                text={chapter.title}
                delay={10}
                staggerFrames={3}
                gapPx={12}
                style={{
                  fontFamily: theme.fonts.display,
                  fontSize: 44,
                  fontWeight: 700,
                  lineHeight: 1.08,
                  color: theme.colors.text,
                  letterSpacing: "-0.01em",
                }}
              />

              <Entrance delay={18} distance={10}>
                <div
                  style={{
                    fontFamily: theme.fonts.sans,
                    fontSize: 14,
                    fontWeight: 500,
                    color: theme.colors.textSecondary,
                    letterSpacing: "0.04em",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {chapter.telemetry}
                </div>
              </Entrance>
            </div>
          </Entrance>

          <Entrance delay={16} distance={18}>
            <div
              style={{
                padding: "12px 18px",
                borderRadius: 14,
                background: theme.colors.glass,
                border: `1px solid ${theme.colors.hairlineSubtle}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 3,
              }}
            >
              <span
                style={{
                  fontFamily: theme.fonts.sans,
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: "0.18em",
                  color: theme.colors.textMuted,
                  textTransform: "uppercase",
                }}
              >
                3D SPATIAL · AI VERIFIED
              </span>
              <span
                style={{
                  fontFamily: theme.fonts.sans,
                  fontSize: 14,
                  fontWeight: 600,
                  color: theme.colors.goldBright,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                TP.HCM · HÀ NỘI · ĐÀ NẴNG
              </span>
            </div>
          </Entrance>
        </div>
      </SceneExit>
    </AbsoluteFill>
  );
};

/**
 * Scene 5 — Refined Luxury Closing Brand Slate (80 frames ≈ 2.67s)
 */
const ClosingSlate: React.FC<{
  brandTitle: string;
  brandSubtitle: string;
  signatureLine: string;
  showcaseBackdrop: string;
}> = ({ brandTitle, brandSubtitle, signatureLine, showcaseBackdrop }) => {
  return (
    <AbsoluteFill>
      <BgMesh goldAura />
      {/* Subtle ghosted sculptural emblem backdrop for tactile obsidian depth */}
      <KenBurnsPlate src={showcaseBackdrop} direction="zoom-out" panX={10} panY={-6} opacity={0.18} />
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(7,10,16,0.52) 0%, rgba(7,10,16,0.92) 78%, rgba(5,7,11,0.98) 100%)",
        }}
      />
      <ArchitecturalBrackets delay={4} inset={34} size={26} />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: `${theme.layout.safeY}px ${theme.layout.safeX}px`,
          gap: 18,
        }}
      >
        <AncuCrest size={108} animated delay={2} glow uid="hero-close" />

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <Entrance delay={10} distance={18}>
            <div
              style={{
                fontFamily: theme.fonts.display,
                fontSize: 54,
                fontWeight: 700,
                lineHeight: 1.0,
                letterSpacing: "0.14em",
                color: theme.colors.text,
                textTransform: "uppercase",
                paddingLeft: 8,
              }}
            >
              <span>{brandTitle.split(" ")[0]} </span>
              <span style={{ color: theme.colors.gold }}>{brandTitle.split(" ").slice(1).join(" ")}</span>
              <span style={{ color: theme.colors.gold, margin: "0 14px", fontWeight: 600 }}>·</span>
              <span style={{ fontSize: 34, letterSpacing: "0.18em", color: theme.colors.textSecondary }}>
                {brandSubtitle}
              </span>
            </div>
          </Entrance>

          <GoldRule delay={16} width={220} centered />

          <Entrance delay={20} distance={14}>
            <div
              style={{
                marginTop: 6,
                padding: "8px 22px",
                borderRadius: 999,
                border: `1px solid ${theme.colors.hairline}`,
                background: theme.colors.glassStrong,
                fontFamily: theme.fonts.sans,
                fontSize: 14,
                fontWeight: 500,
                letterSpacing: "0.16em",
                color: theme.colors.goldBright,
              }}
            >
              {signatureLine}
            </div>
          </Entrance>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * HeroBrandFilm — 1280×720, 30fps, 360 frames (12.0s)
 * Exact TransitionSeries frame math: 78 + 86 + 86 + 86 + 80 - (14 * 4) = 360 frames
 */
export const HeroBrandFilm: React.FC<HeroBrandFilmProps> = (props) => {
  useStudioFonts();

  return (
    <AbsoluteFill style={{ background: theme.colors.bg }}>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={78}>
          <OpeningSlate
            brandTitle={props.brandTitle}
            brandSubtitle={props.brandSubtitle}
            yearTag={props.yearTag}
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />

        <TransitionSeries.Sequence durationInFrames={86}>
          <ArchitecturalChapterScene
            chapter={props.chapters[0]}
            chapterIndex={0}
            totalChapters={props.chapters.length}
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: 14 })}
        />

        <TransitionSeries.Sequence durationInFrames={86}>
          <ArchitecturalChapterScene
            chapter={props.chapters[1]}
            chapterIndex={1}
            totalChapters={props.chapters.length}
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />

        <TransitionSeries.Sequence durationInFrames={86}>
          <ArchitecturalChapterScene
            chapter={props.chapters[2]}
            chapterIndex={2}
            totalChapters={props.chapters.length}
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />

        <TransitionSeries.Sequence durationInFrames={80}>
          <ClosingSlate
            brandTitle={props.brandTitle}
            brandSubtitle={props.brandSubtitle}
            signatureLine={props.signatureLine}
            showcaseBackdrop={props.showcaseBackdrop}
          />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      {/* Topmost 5-layer film finish across entire composition */}
      <Grain />
      <Vignette />
    </AbsoluteFill>
  );
};
