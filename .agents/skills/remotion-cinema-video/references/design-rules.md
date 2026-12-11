# Design Rules — AnCư Luxury Architectural Cinema

Adapted from `haidrrrry/claude-remotion-skill` (`references/design-rules.md`) tailored to AnCư Spatial Realty's luxury Vietnamese PropTech visual system.

## Color System (60 / 30 / 10 Rule)
- **60% Base (Obsidian Lacquer):** `#070A10` primary backdrop, `#0F1420` elevated frosted glass surfaces.
- **30% Architectural Neutrals:** `#F5F2EB` warm alabaster primary ink, `#C8C1B4` limestone secondary copy, `#1E2738` architectural hairline borders.
- **10% Hero Accent (Brushed Champagne Gold):** `#E2B86B` (highlight `#F8E7B9`, deep bronze `#9C691C`).
- **One Hero Glow Rule:** Apply subtle radial gold glow (`rgba(226, 184, 107, 0.28)`) to AT MOST one focal element per frame (e.g. the `A·C` crest on slates or the active price accent pill — never multiple competing glows).

## Typography & Vietnamese Diacritic Hygiene
- **Display Serif:** `Cormorant Garamond` (weights 600–700, `letterSpacing: -0.015em` for Vietnamese titles, `0.18em` for uppercase brand wordmarks).
- **UI & Telemetry Sans:** `Be Vietnam Pro` (weights 400–700, engineered specifically for crisp stacked Vietnamese diacritics such as `Thủ Thiêm`, `Đà Nẵng`, `Tây Hồ`, `Biệt thự`, `tỷ`, `m²`).
- **Tabular Figures:** Always set `fontVariantNumeric: "tabular-nums"` on prices, areas (`m²`), bedroom counts, and telemetry coordinates.
- **Safe Zones (1280×720 Landscape):** Keep all lower-third cards, corner brackets, and watermarks inside at least `48px` horizontal and `40px` vertical safe padding so video player chrome never clips typography.

## Pacing & Rhythm
- **Hero Brand Film (12s = 360 frames @ 30fps):**
  - `0.0–2.5s`: Obsidian Lacquer Opening (`A·C` crest draw-in + `"AN CƯ · SPATIAL REALTY"` kinetic reveal)
  - `2.5–9.8s`: 3 architectural key-art chapters (Thủ Thiêm · TP.HCM → Tây Hồ Tây · Hà Nội → Mỹ Khê · Đà Nẵng) linked by smooth `@remotion/transitions` fades/slides with alternating Ken Burns drift & frosted-obsidian lower-thirds
  - `9.8–12.0s`: Refined luxury end-slate (`A·C` crest + `"AN CƯ · SPATIAL REALTY"` + `"Crafted by NguyenVuHuy"`)
- **Property Cinema Tour (10s = 300 frames @ 30fps):**
  - `0.0–8.5s`: 3 unique property spaces (Exterior/Signature View → Living/Architecture → Interior/Sanctuary) with alternating Ken Burns zoom/pan, top-left compact `AnCư` crest mark, room caption progress pills, and real Vietnamese title + district + price/area lower-third
  - `8.5–10.0s`: Refined closing brand slate (`A·C` crest + `"AnCư · by NguyenVuHuy"`)

## Mandatory Pre-Delivery Checklist
- [ ] Zero linear easing anywhere; every `interpolate()` clamped (`extrapolateLeft/Right: "clamp"`).
- [ ] Entrances combine 2–3 properties and are staggered by 3–6 frames.
- [ ] Exits are animated (~10 frames, faster than entrances).
- [ ] Every still uses alternating Ken Burns motion.
- [ ] 5-layer stack active (BgMesh, Assets, Graphics/Type, Grade, Grain+Vignette).
- [ ] Local `.woff2` `Cormorant Garamond` & `Be Vietnam Pro` loaded via `delayRender()` — zero Vietnamese diacritic clipping or fallback fonts.
- [ ] Every MP4 encoded as `1280×720`, `30fps`, H.264 `yuv420p`, `+faststart` (`moov` before `mdat`), `1–6 MB`.
- [ ] Preview stills visually inspected for opening crest, mid-film lower-third, and closing `"by NguyenVuHuy"` slate.
