---
name: remotion-cinema-video
description: Create, edit, and batch-render luxury motion graphics and architectural real-estate cinema films with Remotion 4 (React + TypeScript). Synthesizes haidrrrry/claude-remotion-skill motion-design craft with official remotion-dev/skills Remotion 4 rules and AnCư web-delivery standards.
source:
  - https://github.com/haidrrrry/claude-remotion-skill
  - https://github.com/remotion-dev/skills
---

# Remotion 4 Cinema Video Skill (AnCư Spatial Realty)

Remotion renders React components deterministically frame-by-frame into broadcast-grade video. Code syntax is rarely the bottleneck — **motion-design craft and deterministic frame timing are**. Untrained generation produces linear easing, lone opacity fades, simultaneous entrances, flat dark rectangles, and unverified encodes. This skill encodes hard motion-design rules and Remotion 4 engineering guardrails for every video in this project.

## 10 Non-Negotiable Motion-Design Rules (from `haidrrrry/claude-remotion-skill`)

1. **Zero linear interpolation.** Every `interpolate()` call MUST supply an explicit bezier `easing` curve (from `theme.ease`), and every entrance prefers physics-driven `spring()`. Always clamp both ends: `extrapolateLeft: "clamp", extrapolateRight: "clamp"`.
2. **Multi-property entrances (2–3 properties together).** Combine `opacity` + `translateY` (or `translateX`) + `scale`. A lone opacity fade is forbidden.
3. **Stagger everything.** Words, metadata pills, badges, architectural lines, and crest components enter with `3–6` frame offsets. Nothing enters simultaneously.
4. **Exits are animated and faster than entrances** (`~10` frames vs `~20` frames) with ease-in curves (`theme.ease.in`).
5. **Five-layer cinematic stack in every scene** (bottom to top):
   1. Animated background mesh (`BgMesh` — never a flat solid background)
   2. Media/photo assets with Ken Burns motion (`<Img>` / `<OffthreadVideo>`)
   3. Architectural graphics, crest marks, lower-third typography & corner brackets
   4. Color grade overlay (`Grade` — soft-light warmth + vertical readability gradient)
   5. Procedural film grain (`Grain`) + subtle vignette (`Vignette`) on top
6. **Every still image gets Ken Burns motion.** Smooth scale drift (`1.00 → 1.07` or alternating `1.07 → 1.00`) paired with subtle directional pan using `theme.ease.inOut`. Alternate directions across consecutive shots so transitions breathe naturally.
7. **Idle elements breathe.** Anything staying on screen longer than 2 seconds receives subtle sin-wave micro-motion (`Math.sin(frame / 28)`) so frames never feel dead.
8. **All timing derives from `fps`** via `useVideoConfig()` (e.g. `Math.round(fps * 2.5)`). Avoid arbitrary unscaled magic numbers.
9. **Single `theme.ts` source of truth.** Colors, fonts, easing curves, and spring presets live in one `src/theme.ts` module — never scattered inline across scenes.
10. **Render → Extract Frames → Visually Inspect → Fix → Re-Render.** Never deliver an unverified video. Inspect stills from opening, mid-transition, lower-third, and closing slate before shipping.

## Remotion 4 Technical Rules (from `remotion-dev/skills`)

- **Frame-driven only:** All motion MUST be driven by `useCurrentFrame()`. Never use CSS `transition`, CSS `@keyframes`, `requestAnimationFrame`, or `setInterval` — headless frame capture freezes or desyncs CSS timers.
- **Asset loading:** Always use Remotion's `<Img src={staticFile(...)} />` (never plain `<img>`) so Remotion waits for images to decode before capturing each frame. Use `<OffthreadVideo>` (never `<Video>`) when compositing existing MP4 footage.
- **Deterministic local fonts:** Bundle Vietnamese-capable `.woff2` fonts (`Cormorant Garamond` + `Be Vietnam Pro`, including `vietnamese`, `latin-ext`, and `latin` ranges) in `public/fonts/` and register them with `@font-face` + `delayRender()` / `continueRender()` via `document.fonts.ready` so Vietnamese diacritics (`Ă, Â, Đ, Ê, Ô, Ơ, Ư`) never fall back to system Arial.
- **Scene transitions:** Use `@remotion/transitions` (`<TransitionSeries>`, `<TransitionSeries.Sequence>`, `<TransitionSeries.Transition>`) with `fade()` and subtle `slide()` presentations + `springTiming` or `linearTiming`. Remember that overlapping transitions shorten total `TransitionSeries` duration by the sum of transition durations — calculate exact frame budgets so there is zero trailing black dead air.
- **Workspace isolation:** Keep Remotion inside `tools/remotion-studio/` OUTSIDE the root npm `workspaces` (`apps/*`, `packages/*`) so `apps/web` stays zero-bloat and `npm audit --omit=dev` remains at 0 vulnerabilities.

## Web Delivery & Encoding Specification (`apps/web/public/videos/*.mp4`)

Every production video exported to `apps/web/public/videos/` MUST satisfy:
- **Resolution & FPS:** `1280×720` (16:9 HD), `30 fps`
- **Codec & Pixel Format:** H.264 (`libx264`), `yuv420p` (`--codec=h264 --pixel-format=yuv420p`) for universal Safari/iOS/Chrome/Firefox playback
- **Quality & Weight:** `--crf=21`–`22` (crisp typography & architectural textures, ~1–5 MB per 10–12s film)
- **Web Streaming (`+faststart`):** `moov` atom MUST precede `mdat` so `<video preload="metadata">` and hero autoplay start instantaneously without waiting for full download. Remux with `ffmpeg -movflags +faststart -c copy` whenever needed and verify atom order programmatically.
- **1-to-1 Listing Media Integrity:** Keep exact filenames in `apps/web/public/videos/` (`hero-saigon.mp4`, 7 flagship `tour-*.mp4`, 8 `tour-unit-*.mp4`) and feed each tour STRICTLY its own property/project's 3 unique images — zero cross-listing image leakage.

## Studio Commands (`tools/remotion-studio/`)

```powershell
# Interactive preview studio
npm.cmd --prefix tools/remotion-studio run studio

# Render flagship hero brand film (hero-saigon.mp4)
npm.cmd --prefix tools/remotion-studio run render:hero

# Batch-render all 15 property/unit cinema tours
npm.cmd --prefix tools/remotion-studio run render:tours

# Render all 16 videos + faststart verification
npm.cmd --prefix tools/remotion-studio run render:all
```

## Reference Files
- `references/motion-patterns.md` — AnCư Remotion 4 reusable motion primitives (`Entrance`, `WordReveal`, `BgMesh`, `Grade`, `Grain`, `Vignette`, `KenBurns`, `TransitionSeries`, architectural brackets, crest draw-in).
- `references/design-rules.md` — Luxury Obsidian & Champagne Gold color ratios, Vietnamese typography pairing, pacing architecture, and mandatory pre-delivery checklist.
