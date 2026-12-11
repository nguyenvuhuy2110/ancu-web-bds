---
name: luxury-realestate-visuals
description: Art-direction, architectural photography prompt architecture, color grading, multi-room property set coherence, and brand emblem integration for luxury Vietnamese real estate (AnCư Spatial Realty).
---

# Luxury Real-Estate Visual Direction Skill (AnCư Spatial Realty)

Use this skill when generating, curating, or compositing architectural photography, hero key-art stills, 360° panoramas, or cinema video plates for luxury Vietnamese residential and commercial real estate.

## Core Aesthetic Pillars

1. **Architectural Golden-Hour & Blue-Hour Twilight:**
   - Capture Vietnam's signature waterfront skylines (Saigon River & Ba Son Bridge in Thủ Thiêm, West Lake & Starlake in Hà Nội, Han River & Mỹ Khê coastline in Đà Nẵng) during warm golden hour (`3200K–4200K` sunlit amber) balanced against deep cobalt twilight shadows (`#0D1626`).
   - Interior lights glow at warm `2700K–3000K` tungsten over cool twilight skies for unmistakable architectural photography contrast (Architectural Digest / Foster + Partners monograph look).

2. **Signature Material Language:**
   - **Stone:** Honed Italian travertine, veined Calacatta marble, brushed basalt.
   - **Wood:** Smoked walnut slats, Burmese teak decks, Nordic light oak herringbone floors.
   - **Metal & Glass:** Low-E floor-to-ceiling frameless glazing, slim anodized obsidian mullions, brushed champagne-brass accents (`#E2B86B`).
   - **Tropical Biophilia:** Manicured tropical foliage, reflective infinity pool water, subtle Indochine timber louvers where appropriate (Hà Nội Quảng An / Starlake).

3. **Prompt Skeleton for Coherent Architectural Sets:**
   Keep camera lens, lighting time, and color temperature LOCKED across all 3 plates of a property while varying only the architectural vantage point:
   ```text
   [Specific Vietnamese architectural subject & location], ultra-luxury architectural photography,
   24mm tilt-shift lens with straight vertical lines, golden-hour twilight sky, warm 2900K interior
   architectural lighting, travertine marble and smoked walnut finishes, serene reflective water,
   magazine-grade composition, no people, no text, no watermarks, 16:9 widescreen
   ```

4. **Strict 1-to-1 Property Set Integrity (Zero Leakage):**
   - Every listing (`1001`–`3004`) owns its own 3 disjoint architectural plates (`/images/units/<id>/01..03.jpg`) depicting a coherent spatial sequence:
     1. **Plate 01 (Establishing / Signature View):** Exterior facade, skyline balcony, or infinity pool establishing geography.
     2. **Plate 02 (Primary Living Volume):** Double-height salon, open kitchen island, or sunlit lounge sharing identical flooring/millwork.
     3. **Plate 03 (Private Sanctuary):** Master suite, terrace lounge, or executive boardroom maintaining exact material continuity.
   - Every flagship development (`/images/projects/<slug>/*-2027.jpg`) maintains its own 3 independent plates (`cover-2027.jpg`, `promenade-2027.jpg`, `amenity-2027.jpg`) completely disjoint from unit galleries.
   - Brand showcase key-art lives exclusively in `apps/web/public/images/brand/` and feeds the flagship `HeroBrandFilm` (`hero-saigon.mp4`) and editorial brand showcases.

5. **Color Unification & Motion Grading:**
   - When compositing stills into Remotion video, apply a unified champagne soft-light grade (`#E2B86B` at `8–12%`), subtle contrast lift (`contrast(1.04) saturate(1.06)`), bottom readability gradient (`transparent → rgba(7,10,16,0.82)`), and micro film grain (`3.5–4.5%`) so AI key-art and unit plates read as a single cinema camera reel.

6. **Brand Emblem & Authorship Integration:**
   - Pair architectural plates with the interlocking **`A·C` Obsidian & Champagne-Gold Pavilion Crest** (obsidian lacquer squircle medallion + faceted sunlit/shaded `A` spire + sweeping river-horizon `C` arc + ivory sanctuary diamond keystone).
   - Keep HUD watermarks restrained (`12–16px` top-left margin, frosted obsidian pill) so architecture remains the undisputed hero.
   - Close flagship brand films and property cinema tours on a serene obsidian lacquer end-slate presenting the `A·C` crest, `"AN CƯ · SPATIAL REALTY"`, and the refined signature `"Crafted by NguyenVuHuy"` / `"AnCư · by NguyenVuHuy"`.
