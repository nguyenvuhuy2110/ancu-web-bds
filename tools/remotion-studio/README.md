# AnCư Spatial Realty — Remotion 4 Cinema Video Studio

Standalone Remotion 4 (`React + TypeScript`) motion-graphics and architectural cinema studio for **AnCư Spatial Realty** (*Crafted by NguyenVuHuy*).

Lives in `tools/remotion-studio/` **outside** the root npm `workspaces` (`apps/*`, `packages/*`) so `apps/web` and root `package-lock.json` / `npm audit --omit=dev` stay zero-bloat and zero-vulnerability.

## Compositions

1. **`HeroBrandFilm`** (`1280×720`, `30fps`, `360 frames = 12.0s`) → `apps/web/public/videos/hero-saigon.mp4`
   - Obsidian lacquer opening slate with spring-animated 1:1 `A·C` architectural pavilion crest
   - 3 golden-hour / twilight architectural key-art chapters (`Thủ Thiêm · TP. Hồ Chí Minh`, `Sky Penthouse & Tây Hồ Tây`, `Mỹ Khê · Đà Nẵng`) with `@remotion/transitions` (`fade` & `slide`), alternating Ken Burns drift, golden corner brackets, and frosted-obsidian telemetry lower-thirds
   - Luxury closing brand slate featuring the sculptural brand showcase plate, `A·C` crest, `"AN CƯ · SPATIAL REALTY"`, and `"Crafted by NguyenVuHuy"`
2. **`PropertyCinemaTour`** (`1280×720`, `30fps`, `300 frames = 10.0s`) → all 15 project & unit tour MP4s in `apps/web/public/videos/`
   - Parameterized `inputProps` backed by `src/data/catalog.ts` (`45` 100%-disjoint project & unit plates — zero cross-listing media leakage)
   - Local Vietnamese `.woff2` typography (`Cormorant Garamond` + `Be Vietnam Pro`) with `delayRender()` font readiness
   - Refined `"AnCư · by NguyenVuHuy"` closing slate

## Commands

```powershell
# Install standalone dependencies
npm.cmd --prefix tools/remotion-studio install

# Launch interactive Remotion Studio preview
npm.cmd --prefix tools/remotion-studio run studio

# Type-check studio sources
npm.cmd --prefix tools/remotion-studio run typecheck

# Render preview PNG stills into tools/remotion-studio/out/
npm.cmd --prefix tools/remotion-studio run render:stills

# Render HeroBrandFilm only -> apps/web/public/videos/hero-saigon.mp4
npm.cmd --prefix tools/remotion-studio run render:hero

# Render all 15 property/unit cinema tours
npm.cmd --prefix tools/remotion-studio run render:tours

# Render all 16 H.264 yuv420p +faststart videos + verification table
npm.cmd --prefix tools/remotion-studio run render:all
```

## Skill References
- `.agents/skills/remotion-cinema-video/SKILL.md`
- `.agents/skills/luxury-realestate-visuals/SKILL.md`
