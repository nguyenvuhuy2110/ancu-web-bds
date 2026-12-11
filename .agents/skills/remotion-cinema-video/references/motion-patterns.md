# Remotion 4 Motion Patterns — Component Library

Adapted from `haidrrrry/claude-remotion-skill` (`remotion-motion-graphics/references/motion-patterns.md`) for AnCư Spatial Realty's luxury architectural film pipeline.

## 1. Multi-Property Spring Entrance (`fade + rise + scale`)
```tsx
export const Entrance: React.FC<{ delay?: number; distance?: number; children: React.ReactNode }> = ({
  delay = 0,
  distance = 28,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: theme.spring.smooth });
  return (
    <div
      style={{
        opacity: interpolate(p, [0, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        transform: `translate3d(0, ${interpolate(p, [0, 1], [distance, 0])}px, 0) scale(${interpolate(p, [0, 1], [0.96, 1])})`,
      }}
    >
      {children}
    </div>
  );
};
```

## 2. Staggered Word-by-Word Kinetic Reveal
- Offset words by `3–4` frames using `theme.spring.snappy`.
- Use explicit pixel `gap` values (never `em` on flex wrappers around large display text).

## 3. Five-Layer Cinematic Stack
1. **`BgMesh`**: Obsidian lacquer base (`#070A10`) with two slow sin/cos-drifting radial glows (champagne gold `#E2B86B` at 14% opacity + deep sapphire-slate `#1B2942` at 24% opacity).
2. **`KenBurnsPlate`**: `<Img>` scaled smoothly with `theme.ease.inOut` (`1.00 → 1.07` or `1.07 → 1.00`) + subtle horizontal/vertical camera drift (`±24px`) and subtle brightness/contrast balance.
3. **`ArchitecturalOverlay`**: Hairline gold corner brackets (`22px` legs), top-left compact AnCư `A·C` watermark pill, and frosted obsidian lower-third plate (`rgba(8, 11, 18, 0.78)` with `1px solid rgba(226, 184, 107, 0.28)` border).
4. **`Grade`**: Warm champagne soft-light wash (`opacity: 0.10`) + top/bottom dark vignette gradient ensuring WCAG-grade text contrast over bright daylight or golden-hour photography.
5. **`Grain` + `Vignette`**: Deterministic SVG `feTurbulence` film grain shifting position per frame (`(frame * 7) % 220`) at `opacity: 0.038` + radial edge vignette (`rgba(4, 6, 10, 0.42)`).

## 4. Interlocking `A·C` Crest Reveal
- Animate medallion outer container with `theme.spring.smooth` (`scale: 0.86 → 1`, `opacity: 0 → 1`).
- Reveal architectural `A` blades staggered by `4` frames, sweeping river-horizon `C` arc via `strokeDasharray` / `strokeDashoffset` interpolated with `theme.ease.out`, and finally the ivory sanctuary diamond keystone popping in with `theme.spring.bouncy`.
- Add subtle radial gold aura behind the crest ONLY during the opening and closing slates (respecting the "max one glowing hero element per frame" rule).

## 5. `@remotion/transitions` Scene Sequencing
```tsx
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";

// Total duration = sum(sequence durations) - sum(transition durations)
<TransitionSeries>
  <TransitionSeries.Sequence durationInFrames={84}><OpeningSlate /></TransitionSeries.Sequence>
  <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
  <TransitionSeries.Sequence durationInFrames={86}><PlateScene index={0} /></TransitionSeries.Sequence>
  <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={linearTiming({ durationInFrames: 14 })} />
  ...
</TransitionSeries>
```

## 6. Fast Scene Exit (`~10 frames`)
- Exit opacity + slight upward drift (`-18px`) over the final 10 frames before cuts using `theme.ease.in`, clamped strictly on both ends.
