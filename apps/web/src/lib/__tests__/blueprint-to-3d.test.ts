import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

const cookieMockState = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
}));

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  io: async () => {},
  updateTag: () => {},
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn((name: string) =>
      name === "ancu_session" && cookieMockState.sessionToken
        ? { name, value: cookieMockState.sessionToken }
        : undefined,
    ),
    set: vi.fn(),
    delete: vi.fn(),
  })),
  headers: vi.fn(async () => new Headers()),
}));

import { POST as analyzeBlueprintPost } from "@/app/api/blueprint/analyze/route";
import { DEMO_ACCOUNTS, encodeSession } from "../auth";
import {
  analyzeBlueprintImage,
  analyzeBlueprintImages,
  BlueprintAnalysisError,
} from "../blueprint-to-3d";
import {
  computeLargestInscribedRect,
  computePolygonAreaM2,
  pointInPolygon,
  rebuildFixturesForCustomRooms,
  rebuildFixturesForLevel,
  sanitizeCustomBlueprint,
  type ArchitecturalBlueprint,
  type BlueprintFloorLevel,
  type BlueprintWallSensitivity,
} from "../floor-plan";
import { getStoragePaths } from "../store";

/**
 * Tạo ảnh PNG bản vẽ mặt bằng căn hộ 5 phòng chân thực (Phòng khách, Bếp, PN Master, PN2, WC)
 * có tường bao dày, vách ngăn nội thất, khe cửa mở thông thủy, lề trắng và khung tên tách rời.
 */
async function createSynthetic5RoomFloorplanPng(opts?: {
  darkTheme?: boolean;
  includeTitleBlock?: boolean;
}): Promise<Buffer> {
  const bg = opts?.darkTheme ? "#0B192C" : "#FFFFFF";
  const wall = opts?.darkTheme ? "#F4F8FF" : "#111111";
  const label = opts?.darkTheme ? "#8AA8CC" : "#B5BCC6";

  // Khung ảnh 840×600; khung mặt bằng nằm trong [60..760] × [50..500] (700×450 -> tỷ lệ ~1.56)
  // Chia thành 5 phòng khép kín với các khe cửa mở thực tế (rộng 48–60px):
  // - Trên-trái (60..420, 50..310): Phòng khách (lớn nhất)
  // - Dưới-trái (60..300, 310..500): Khu Bếp
  // - Dưới-giữa (300..420, 310..500): Phòng tắm / WC (nhỏ nhất)
  // - Trên-phải (420..760, 50..275): Phòng ngủ Master
  // - Dưới-phải (420..760, 275..500): Phòng ngủ 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="600" viewBox="0 0 840 600">
    <rect width="840" height="600" fill="${bg}" />

    <!-- Tường bao ngoài (14px) chừa lỗ cửa chính ở cạnh đáy phòng khách/bếp -->
    <rect x="60" y="50" width="700" height="14" fill="${wall}" />
    <rect x="60" y="486" width="140" height="14" fill="${wall}" />
    <!-- Cửa chính ở x=200..256 -->
    <rect x="256" y="486" width="504" height="14" fill="${wall}" />
    <rect x="60" y="50" width="14" height="450" fill="${wall}" />
    <rect x="746" y="50" width="14" height="450" fill="${wall}" />

    <!-- Tường ngăn dọc trục chính x=416 (tách khu sinh hoạt trái và 2 phòng ngủ phải) -->
    <!-- Đoạn trên -> chừa cửa vào PN Master ở y=175..228 -->
    <rect x="416" y="50" width="10" height="125" fill="${wall}" />
    <rect x="416" y="228" width="10" height="110" fill="${wall}" />
    <!-- Cửa vào PN 2 ở y=338..392 -->
    <rect x="416" y="392" width="10" height="108" fill="${wall}" />

    <!-- Tường ngăn ngang trái y=306 (tách Phòng khách trên với Bếp + WC dưới) -->
    <rect x="60" y="306" width="110" height="10" fill="${wall}" />
    <!-- Lối mở Phòng khách <-> Bếp ở x=170..235 -->
    <rect x="235" y="306" width="95" height="10" fill="${wall}" />
    <!-- Cửa WC ở x=330..378 -->
    <rect x="378" y="306" width="48" height="10" fill="${wall}" />

    <!-- Tường ngăn dọc Bếp | WC ở x=298 -->
    <rect x="298" y="306" width="10" height="194" fill="${wall}" />

    <!-- Tường ngăn ngang PN Master | PN 2 ở y=272 -->
    <rect x="416" y="272" width="344" height="10" fill="${wall}" />

    <!-- Nhãn mờ mô phỏng chữ ghi chú trên bản vẽ thực tế -->
    <text x="220" y="185" fill="${label}" font-size="16" font-family="sans-serif">PHONG KHACH</text>
    <text x="150" y="405" fill="${label}" font-size="14" font-family="sans-serif">BEP</text>
    <text x="342" y="405" fill="${label}" font-size="13" font-family="sans-serif">WC</text>
    <text x="550" y="165" fill="${label}" font-size="15" font-family="sans-serif">PN MASTER</text>
    <text x="560" y="390" fill="${label}" font-size="15" font-family="sans-serif">PN 2</text>

    ${
      opts?.includeTitleBlock
        ? `<g>
            <rect x="640" y="542" width="170" height="36" fill="none" stroke="${wall}" stroke-width="2" />
            <text x="655" y="565" fill="${label}" font-size="12" font-family="sans-serif">ANCƯ CAD SCALE 1:100</text>
          </g>`
        : ""
    }
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Tạo ảnh PNG bản vẽ nhà phố dạng ống hẹp (tỷ lệ dọc ~0.48) gồm 3 khu vực nối tiếp.
 */
async function createSyntheticTownhousePng(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="760" viewBox="0 0 420 760">
    <rect width="420" height="760" fill="#FFFFFF" />
    <!-- Khung bao 260×640 tại [80..340] × [60..700] -->
    <rect x="80" y="60" width="260" height="14" fill="#111111" />
    <rect x="80" y="686" width="90" height="14" fill="#111111" />
    <rect x="230" y="686" width="110" height="14" fill="#111111" />
    <rect x="80" y="60" width="14" height="640" fill="#111111" />
    <rect x="326" y="60" width="14" height="640" fill="#111111" />

    <!-- Vách ngăn 1 tại y=270 (chừa cửa 60px) -->
    <rect x="80" y="270" width="120" height="10" fill="#111111" />
    <rect x="260" y="270" width="80" height="10" fill="#111111" />

    <!-- Vách ngăn 2 tại y=490 (chừa cửa 60px) -->
    <rect x="80" y="490" width="120" height="10" fill="#111111" />
    <rect x="260" y="490" width="80" height="10" fill="#111111" />
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Tạo ảnh PNG bản vẽ chữ L 1 tầng tường đôi màu be/hồng nhạt + tường trong xám +
 * đường kích thước bên ngoài + sân hiên chữ L mở (mô phỏng bản vẽ CAD châu Âu/Revit).
 */
async function createSyntheticLShapePaleCadPng(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="660" viewBox="0 0 900 660">
    <rect width="900" height="660" fill="#FFFFFF" />

    <!-- Đường kích thước & mũi tên xám nhạt nằm NGOÀI nhà (phải bị loại bỏ hoàn toàn) -->
    <line x1="120" y1="35" x2="780" y2="35" stroke="#CFCFCF" stroke-width="1.5" />
    <line x1="120" y1="26" x2="120" y2="44" stroke="#CFCFCF" stroke-width="1.5" />
    <line x1="780" y1="26" x2="780" y2="44" stroke="#CFCFCF" stroke-width="1.5" />
    <text x="450" y="28" text-anchor="middle" fill="#BDBDBD" font-size="14" font-family="sans-serif">14.20 m</text>
    <circle cx="840" cy="590" r="24" fill="none" stroke="#CCCCCC" stroke-width="1.5" />
    <text x="840" y="595" text-anchor="middle" fill="#BBBBBB" font-size="13" font-family="sans-serif">N</text>

    <!-- Tường bao ngoài chữ L bằng tường đôi màu be/hồng (dày 14px, viền xám mảnh) -->
    <!-- Cạnh trên: x=120..780, y=80 -->
    <rect x="120" y="80" width="660" height="14" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />
    <!-- Cạnh trái trên (nhánh trái): x=120, y=80..360 -->
    <rect x="120" y="80" width="14" height="280" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />
    <!-- Bậc lõm chữ L ngang (nhìn ra sân hiên dưới-trái): x=120..440, y=346 -->
    <rect x="120" y="346" width="320" height="14" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />
    <!-- Bậc lõm chữ L dọc: x=426, y=346..580 -->
    <rect x="426" y="346" width="14" height="234" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />
    <!-- Cạnh đáy nhánh phải: x=426..780, y=566 -->
    <rect x="426" y="566" width="354" height="14" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />
    <!-- Cạnh phải toàn chiều cao: x=766, y=80..580 -->
    <rect x="766" y="80" width="14" height="500" fill="#D8B9A6" stroke="#8D7A6E" stroke-width="1.5" />

    <!-- Vách ngăn nội thất màu xám trung bình bên trong hình chữ L -->
    <!-- Vách dọc tách cánh trái & cánh phải: x=426, y=94..346 (chừa khe cửa) -->
    <rect x="426" y="94" width="8" height="100" fill="#9E9E9E" />
    <rect x="426" y="240" width="8" height="106" fill="#9E9E9E" />
    <!-- Vách dọc chia 2 phòng ngủ bên trái: x=275, y=94..346 (chừa cửa dưới) -->
    <rect x="275" y="94" width="8" height="186" fill="#9E9E9E" />
    <!-- Vách ngang chia WC & bếp trên cánh phải: x=434..766, y=346 (chừa lối thông) -->
    <rect x="434" y="346" width="150" height="8" fill="#9E9E9E" />
    <rect x="640" y="346" width="126" height="8" fill="#9E9E9E" />
    <!-- Vách nhỏ tách WC trên-phải: x=610, y=94..220 -->
    <rect x="610" y="94" width="8" height="126" fill="#9E9E9E" />
    <rect x="610" y="212" width="156" height="8" fill="#9E9E9E" />
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Tạo ảnh PNG bản vẽ nhà phố 2 tầng xếp dọc trong CÙNG 1 ẢNH (MẶT BẰNG TẦNG TRỆT + TẦNG LẦU)
 * kèm logo thương hiệu góc phải trên và đường lưới nét mảnh.
 */
async function createSynthetic2FloorStackedTownhousePng(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="720" viewBox="0 0 900 720">
    <rect width="900" height="720" fill="#FFFFFF" />

    <!-- Watermark/logo nhỏ góc trên-phải (phải bị loại bỏ) -->
    <rect x="820" y="20" width="44" height="32" fill="#181818" rx="4" />
    <text x="842" y="42" text-anchor="middle" fill="#FFFFFF" font-size="14" font-family="sans-serif">PH</text>

    <!-- TẦNG 1 (TẦNG TRỆT): y=56..290, x=90..760 -->
    <text x="425" y="38" text-anchor="middle" fill="#555555" font-size="16" font-family="sans-serif">MAT BANG TANG TRET</text>
    <rect x="90" y="56" width="670" height="14" fill="#111111" />
    <rect x="90" y="276" width="220" height="14" fill="#111111" />
    <rect x="370" y="276" width="390" height="14" fill="#111111" />
    <rect x="90" y="56" width="14" height="234" fill="#111111" />
    <rect x="746" y="56" width="14" height="234" fill="#111111" />
    <!-- Vách ngăn T1: Khách (90..410), Bếp+Cầu thang (410..585), PN1+WC (585..760) -->
    <rect x="410" y="56" width="10" height="130" fill="#111111" />
    <rect x="410" y="230" width="10" height="60" fill="#111111" />
    <rect x="585" y="56" width="10" height="115" fill="#111111" />
    <rect x="585" y="218" width="10" height="72" fill="#111111" />
    <rect x="585" y="185" width="175" height="10" fill="#111111" />
    <!-- Nét mảnh nội thất giả lập -->
    <rect x="150" y="110" width="90" height="45" fill="none" stroke="#444444" stroke-width="1.5" />

    <!-- KHOẢNG TRẮNG SẠCH NGĂN 2 TẦNG: y=290..405 -->

    <!-- TẦNG 2 (TẦNG LẦU): y=408..656, x=90..760 -->
    <text x="425" y="388" text-anchor="middle" fill="#555555" font-size="16" font-family="sans-serif">MAT BANG TANG LAU</text>
    <rect x="90" y="408" width="670" height="14" fill="#111111" />
    <rect x="90" y="642" width="670" height="14" fill="#111111" />
    <rect x="90" y="408" width="14" height="248" fill="#111111" />
    <rect x="746" y="408" width="14" height="248" fill="#111111" />
    <!-- Vách ngăn T2: PN Master (90..350), Sảnh+WC (350..530), PN2 (530..760) -->
    <rect x="350" y="408" width="10" height="140" fill="#111111" />
    <rect x="350" y="594" width="10" height="62" fill="#111111" />
    <rect x="530" y="408" width="10" height="135" fill="#111111" />
    <rect x="530" y="590" width="10" height="66" fill="#111111" />
    <rect x="350" y="520" width="190" height="10" fill="#111111" />
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function assertValidNonOverlappingPolygons(level: BlueprintFloorLevel): void {
  for (const r of level.rooms) {
    expect(r.polygon).toBeDefined();
    const poly = r.polygon!;
    expect(poly.length).toBeGreaterThanOrEqual(4);
    expect(poly.length).toBeLessThanOrEqual(32);
    for (const pt of poly) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
      expect(pt.x).toBeGreaterThanOrEqual(-0.01);
      expect(pt.x).toBeLessThanOrEqual(level.widthM + 0.01);
      expect(pt.y).toBeGreaterThanOrEqual(-0.01);
      expect(pt.y).toBeLessThanOrEqual(level.depthM + 0.01);
    }
    expect(computePolygonAreaM2(poly)).toBeGreaterThan(0.4);
  }

  // Kiểm tra chồng lấp đa giác giữa mọi cặp phòng trên lưới 0.15m
  const step = 0.15;
  let overlapCells = 0;
  for (let y = step / 2; y < level.depthM; y += step) {
    for (let x = step / 2; x < level.widthM; x += step) {
      let insideCount = 0;
      for (const r of level.rooms) {
        if (r.polygon && pointInPolygon({ x, y }, r.polygon, false)) {
          insideCount += 1;
        }
      }
      if (insideCount >= 2) overlapCells += 1;
    }
  }
  const overlapAreaM2 = overlapCells * step * step;
  expect(overlapAreaM2).toBeLessThanOrEqual(0.25);
}

/**
 * Tạo ảnh PNG bản vẽ nhà phố 2 tầng xếp dọc trong đó Tầng 2 phóng to 1.25x so với Tầng 1
 * (mô phỏng chính xác bản vẽ thật có sân trước/sau ở Tầng 1) + hốc WC2 góc trên-phải Tầng 2 + cầu thang song song!
 */
async function createSyntheticZoomed2FloorWithNotchAndStairsPng(): Promise<Buffer> {
  const treadsF1 = Array.from({ length: 10 }, (_, idx) => {
    const tx = 340 + idx * 8;
    return `<line x1="${tx}" y1="54" x2="${tx}" y2="96" stroke="#222222" stroke-width="1.5" />`;
  }).join("");
  const treadsF2 = Array.from({ length: 10 }, (_, idx) => {
    const tx = 360 + idx * 10;
    return `<line x1="${tx}" y1="364" x2="${tx}" y2="416" stroke="#222222" stroke-width="1.5" />`;
  }).join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="680" viewBox="0 0 900 680">
    <rect width="900" height="680" fill="#FFFFFF" />

    <!-- TẦNG 1 (nhỏ hơn 1.25x trên ảnh: 540x174 tại x=180..720, y=42..216) -->
    <rect x="180" y="42" width="540" height="12" fill="#111111" />
    <rect x="180" y="204" width="180" height="12" fill="#111111" />
    <rect x="415" y="204" width="305" height="12" fill="#111111" />
    <rect x="180" y="42" width="12" height="174" fill="#111111" />
    <rect x="708" y="42" width="12" height="174" fill="#111111" />
    <!-- Vách phòng ngủ sau + WC Tầng 1 -->
    <rect x="520" y="42" width="9" height="105" fill="#111111" />
    <rect x="520" y="147" width="120" height="9" fill="#111111" />
    <rect x="640" y="42" width="9" height="114" fill="#111111" />
    ${treadsF1}

    <!-- TẦNG 2 (phóng to 1.25x trên ảnh: 676x218 tại x=112..788, y=350..568 — cùng tỷ lệ 3.1:1!) -->
    <rect x="112" y="350" width="676" height="14" fill="#111111" />
    <rect x="112" y="554" width="676" height="14" fill="#111111" />
    <rect x="112" y="350" width="14" height="218" fill="#111111" />
    <rect x="774" y="350" width="14" height="218" fill="#111111" />
    <!-- Vách ngăn PN Master | Khu giữa | PN 2 -->
    <rect x="330" y="350" width="11" height="118" fill="#111111" />
    <rect x="330" y="508" width="11" height="60" fill="#111111" />
    <rect x="550" y="350" width="11" height="115" fill="#111111" />
    <rect x="550" y="505" width="11" height="63" fill="#111111" />
    <!-- Hốc WC2 góc trên-phải bên trong PN 2 (tạo hình chữ L cho PN 2!) -->
    <rect x="655" y="350" width="10" height="20" fill="#111111" />
    <rect x="655" y="410" width="10" height="32" fill="#111111" />
    <rect x="655" y="432" width="133" height="10" fill="#111111" />
    ${treadsF2}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Tạo ảnh PNG bản vẽ AutoCAD Việt Nam chuẩn tường hatch xám 2 nét (`#B2B2B2` + viền `#2D2D2D`)
 * kết hợp cột bê tông đặc đen (`#111111`) trên lưới trục (1..4, A..C), vòng trục & mũi tên chú thích bên ngoài,
 * cầu thang chữ U (vế phải nét liền + vế trái nét đứt), WC dưới gầm thang, phòng ngủ kín, bếp mở, sảnh thang & phòng khách!
 */
async function createSyntheticAutoCadGrayColumnFloorplanPng(): Promise<Buffer> {
  const solidTreads = Array.from({ length: 8 }, (_, idx) => {
    const ty = 240 + idx * 8;
    return `<line x1="278" y1="${ty}" x2="312" y2="${ty}" stroke="#333333" stroke-width="1.3" />`;
  }).join("");
  const dashedTreads = Array.from({ length: 6 }, (_, idx) => {
    const ty = 264 + idx * 8;
    return `<line x1="234" y1="${ty}" x2="268" y2="${ty}" stroke="#555555" stroke-width="1.2" stroke-dasharray="4 3" />`;
  }).join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
    <rect width="640" height="480" fill="#FFFFFF" />

    <!-- Vòng trục & đường lưới mảnh bên ngoài công trình (phải bị loại sạch!) -->
    <line x1="115" y1="45" x2="115" y2="425" stroke="#CCCCCC" stroke-width="1" stroke-dasharray="6 4" />
    <line x1="226" y1="45" x2="226" y2="425" stroke="#CCCCCC" stroke-width="1" stroke-dasharray="6 4" />
    <line x1="316" y1="45" x2="316" y2="425" stroke="#CCCCCC" stroke-width="1" stroke-dasharray="6 4" />
    <line x1="455" y1="45" x2="455" y2="425" stroke="#CCCCCC" stroke-width="1" stroke-dasharray="6 4" />
    <circle cx="115" cy="36" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="226" cy="36" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="316" cy="36" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="455" cy="36" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="32" cy="105" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="32" cy="235" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <circle cx="32" cy="365" r="10" fill="none" stroke="#333333" stroke-width="1.2" />
    <text x="320" y="458" text-anchor="middle" fill="#222222" font-size="14" font-family="sans-serif">MAT BANG TANG 1</text>

    <!-- Tường bao ngoài hatch xám 2 nét (dày 9px, lõi #B2B2B2, viền #2E2E2E) -->
    <!-- Trục A (tường trên) -->
    <rect x="110" y="100" width="335" height="9" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <!-- Trục C (tường dưới) -->
    <rect x="110" y="360" width="350" height="9" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <!-- Trục 1 (tường trái, chừa 2 cửa sổ & cửa hông) -->
    <rect x="110" y="100" width="9" height="72" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <line x1="112" y1="172" x2="112" y2="220" stroke="#777777" stroke-width="1.2" />
    <line x1="117" y1="172" x2="117" y2="220" stroke="#777777" stroke-width="1.2" />
    <rect x="110" y="220" width="9" height="50" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <line x1="112" y1="270" x2="112" y2="322" stroke="#777777" stroke-width="1.2" />
    <line x1="117" y1="270" x2="117" y2="322" stroke="#777777" stroke-width="1.2" />
    <rect x="110" y="322" width="9" height="47" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />

    <!-- Trục 4* (mặt tiền giật cấp trên chừa cửa chính đôi) + giật cấp ngang + Trục 4 (dưới chừa cửa sổ) -->
    <rect x="436" y="100" width="9" height="36" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <rect x="436" y="186" width="9" height="52" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <rect x="436" y="231" width="24" height="8" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <rect x="451" y="231" width="9" height="40" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />
    <line x1="453" y1="271" x2="453" y2="324" stroke="#777777" stroke-width="1.2" />
    <line x1="458" y1="271" x2="458" y2="324" stroke="#777777" stroke-width="1.2" />
    <rect x="451" y="324" width="9" height="45" fill="#B2B2B2" stroke="#2E2E2E" stroke-width="1.4" />

    <!-- Vách ngăn nội thất hatch xám dày 7px -->
    <!-- Tường trên phòng ngủ (chừa cửa vào phòng ngủ) -->
    <rect x="119" y="246" width="76" height="7" fill="#B6B6B6" stroke="#2E2E2E" stroke-width="1.2" />
    <!-- Tường dọc Trục 2 (tách phòng ngủ và cầu thang/WC) -->
    <rect x="223" y="246" width="7" height="114" fill="#B6B6B6" stroke="#2E2E2E" stroke-width="1.2" />
    <!-- Tường trên WC dưới gầm thang (chừa cửa WC bên trái) -->
    <rect x="256" y="320" width="64" height="7" fill="#B6B6B6" stroke="#2E2E2E" stroke-width="1.2" />
    <!-- Tường dọc Trục 3 (vách WC phía Đông) -->
    <rect x="313" y="320" width="7" height="44" fill="#B6B6B6" stroke="#2E2E2E" stroke-width="1.2" />

    <!-- Hệ 12 cột bê tông cốt thép đen đặc nằm trên lưới trục kết cấu (1..4, A..C) -->
    <rect x="110" y="100" width="9" height="9" fill="#111111" />
    <rect x="222" y="100" width="10" height="9" fill="#111111" />
    <rect x="312" y="100" width="10" height="9" fill="#111111" />
    <rect x="436" y="100" width="9" height="9" fill="#111111" />
    <rect x="110" y="231" width="9" height="10" fill="#111111" />
    <rect x="222" y="231" width="10" height="10" fill="#111111" />
    <rect x="312" y="231" width="10" height="10" fill="#111111" />
    <rect x="451" y="231" width="9" height="10" fill="#111111" />
    <rect x="110" y="360" width="9" height="9" fill="#111111" />
    <rect x="222" y="360" width="10" height="9" fill="#111111" />
    <rect x="312" y="360" width="10" height="9" fill="#111111" />
    <rect x="451" y="360" width="9" height="9" fill="#111111" />

    <!-- Cầu thang chữ U (vế phải nét liền + vế trái nét đứt) -->
    ${solidTreads}
    ${dashedTreads}
    <line x1="274" y1="236" x2="274" y2="306" stroke="#333333" stroke-width="1.2" />
    <line x1="315" y1="236" x2="315" y2="318" stroke="#444444" stroke-width="1.2" />

    <!-- Đồ nội thất nét mảnh (bàn ăn, ghế sofa, giường, kệ TV — KHÔNG được tạo thành tường giả!) -->
    <rect x="148" y="156" width="44" height="58" fill="none" stroke="#555555" stroke-width="1.2" />
    <rect x="132" y="264" width="68" height="12" fill="none" stroke="#555555" stroke-width="1.2" />
    <rect x="140" y="294" width="56" height="52" fill="none" stroke="#555555" stroke-width="1.2" />
    <rect x="348" y="330" width="76" height="22" fill="none" stroke="#555555" stroke-width="1.2" />
    <rect x="366" y="280" width="38" height="26" fill="none" stroke="#555555" stroke-width="1.2" />
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function assertAllRoomsBfsReachable(bp: ArchitecturalBlueprint): void {
  const entryDoor = bp.doors.find((d) => d.kind === "entry");
  expect(entryDoor).toBeDefined();
  const startRoom = entryDoor?.connects.find((c) => c !== "exterior") ?? bp.entranceRoomId;

  const adj = new Map<string, Set<string>>();
  for (const r of bp.rooms) adj.set(r.id, new Set());
  for (const d of bp.doors) {
    const [a, b] = d.connects;
    if (a !== "exterior" && b !== "exterior") {
      adj.get(a)?.add(b);
      adj.get(b)?.add(a);
    }
  }

  const visited = new Set<string>([startRoom]);
  const q = [startRoom];
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        q.push(nxt);
      }
    }
  }

  expect(visited.size).toBe(bp.rooms.length);
}

const createdUploadFiles: string[] = [];

afterEach(() => {
  cookieMockState.sessionToken = undefined;
  const { uploadDir } = getStoragePaths();
  while (createdUploadFiles.length > 0) {
    const fname = createdUploadFiles.pop()!;
    const full = join(uploadDir, fname);
    if (existsSync(full)) {
      try {
        unlinkSync(full);
      } catch {
        // ignore cleanup race
      }
    }
  }
});

describe("Computer Vision Blueprint → 3D Reconstruction Engine (blueprint-to-3d.ts)", () => {
  it("extracts real walls, 5 enclosed rooms, reachable doorways & non-colliding fixtures from a 5-room CAD PNG", async () => {
    const png = await createSynthetic5RoomFloorplanPng({ includeTitleBlock: true });
    const res = await analyzeBlueprintImage(png, {
      areaM2: 96,
      propertyType: "can-ho",
      bedroomsHint: 2,
      bathroomsHint: 1,
      wallHeightM: 3.1,
      sourceImageUrl: "/api/media/bp-demo-5room.webp",
      skipGeminiVision: true,
    });

    const { blueprint, inferredMeta } = res;
    expect(inferredMeta.method).toBe("cv-sharp");
    expect(blueprint.isCustomUploaded).toBe(true);
    expect(blueprint.sourceImageUrl).toBe("/api/media/bp-demo-5room.webp");
    expect(blueprint.wallHeightM).toBe(3.1);

    // Phát hiện đủ 5 không gian riêng biệt từ bản vẽ CAD 5 phòng
    expect(blueprint.rooms.length).toBe(5);
    expect(inferredMeta.detectedRooms).toBe(5);

    // Đã tách được tường bao ngoài (0.20m) & vách ngăn nội thất (0.11m) thực tế
    expect(blueprint.customWalls).toBeDefined();
    const customWalls = blueprint.customWalls ?? [];
    expect(customWalls.length).toBeGreaterThanOrEqual(8);
    expect(customWalls.some((w) => w.isExterior && w.thicknessM >= 0.18)).toBe(true);
    expect(customWalls.some((w) => !w.isExterior && w.thicknessM <= 0.14)).toBe(true);
    expect(inferredMeta.wallSegments).toBe(customWalls.length);

    // Kiểm tra tỷ lệ rộng/sâu khớp với khung bản vẽ (700/450 ≈ 1.56) & tổng diện tích khớp 96m²
    const aspect = blueprint.widthM / blueprint.depthM;
    expect(aspect).toBeGreaterThan(1.3);
    expect(aspect).toBeLessThan(1.8);
    const areaSum = blueprint.rooms.reduce((s, r) => s + r.areaM2, 0);
    expect(Math.abs(areaSum - 96)).toBeLessThanOrEqual(0.8);

    // Kiểm tra phân loại công năng chính xác (khách, bếp, 2 phòng ngủ, 1 WC)
    expect(blueprint.rooms.some((r) => r.zone === "living")).toBe(true);
    expect(blueprint.rooms.some((r) => r.zone === "kitchen")).toBe(true);
    expect(blueprint.rooms.filter((r) => r.zone === "bedroom").length).toBe(2);
    expect(blueprint.rooms.filter((r) => r.zone === "wet").length).toBe(1);
    expect(inferredMeta.bedrooms).toBe(2);
    expect(inferredMeta.bathrooms).toBe(1);

    // 100% phòng liên thông qua cửa đi từ cửa chính (BFS) & có cửa sổ ngoại thất
    assertAllRoomsBfsReachable(blueprint);
    expect(blueprint.windows.length).toBeGreaterThanOrEqual(2);

    // Mọi fixture nội thất đều nằm gọn bên trong ranh giới phòng chứa nó
    expect(blueprint.fixtures.length).toBeGreaterThanOrEqual(6);
    const roomById = new Map(blueprint.rooms.map((r) => [r.id, r]));
    for (const fx of blueprint.fixtures) {
      const rm = roomById.get(fx.roomId);
      expect(rm).toBeDefined();
      expect(fx.mx).toBeGreaterThanOrEqual(rm!.mx - 0.05);
      expect(fx.my).toBeGreaterThanOrEqual(rm!.my - 0.05);
      expect(fx.mx + fx.mw).toBeLessThanOrEqual(rm!.mx + rm!.mw + 0.05);
      expect(fx.my + fx.md).toBeLessThanOrEqual(rm!.my + rm!.md + 0.05);
    }

    // Độ tin cậy cao trên bản vẽ CAD rõ nét
    expect(inferredMeta.confidence).toBeGreaterThanOrEqual(72);
    expect(inferredMeta.confidence).toBeLessThanOrEqual(98);
    expect(blueprint.extractionSummary).toContain("đoạn tường");
  });

  it("auto-inverts dark-background blueprint drawings (white lines on dark navy) and extracts rooms cleanly", async () => {
    const darkPng = await createSynthetic5RoomFloorplanPng({ darkTheme: true });
    const res = await analyzeBlueprintImage(darkPng, {
      areaM2: 88,
      skipGeminiVision: true,
    });

    expect(res.blueprint.rooms.length).toBeGreaterThanOrEqual(4);
    expect((res.blueprint.customWalls ?? []).length).toBeGreaterThanOrEqual(8);
    assertAllRoomsBfsReachable(res.blueprint);
  });

  it("preserves narrow vertical aspect ratio for townhouse blueprints and infers area when omitted", async () => {
    const townhousePng = await createSyntheticTownhousePng();
    const res = await analyzeBlueprintImage(townhousePng, {
      propertyType: "nha-pho",
      skipGeminiVision: true,
    });

    expect(res.blueprint.rooms.length).toBe(3);
    expect(res.blueprint.depthM).toBeGreaterThan(res.blueprint.widthM * 1.6);
    expect(res.inferredMeta.area).toBeGreaterThanOrEqual(45);
    expect(res.inferredMeta.area).toBeLessThanOrEqual(240);
    assertAllRoomsBfsReachable(res.blueprint);
  });

  it("reconstructs all 5 rooms cleanly from the exact Studio 1-Click CAD sample blueprint geometry (incl. light swing arcs & JPEG noise)", async () => {
    // Khớp 1:1 kích thước & toạ độ từ `generateSampleCadBlueprintFile()` trong blueprint-uploader.tsx
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="680" viewBox="0 0 1000 680">
      <rect width="1000" height="680" fill="#FFFFFF" />
      <rect x="71" y="61" width="858" height="18" fill="#0F1419" />
      <rect x="71" y="601" width="858" height="18" fill="#0F1419" />
      <rect x="71" y="61" width="18" height="558" fill="#0F1419" />
      <rect x="911" y="61" width="18" height="558" fill="#0F1419" />
      <rect x="494" y="70" width="12" height="540" fill="#0F1419" />
      <rect x="80" y="419" width="420" height="12" fill="#0F1419" />
      <rect x="344" y="425" width="12" height="185" fill="#0F1419" />
      <rect x="500" y="344" width="420" height="12" fill="#0F1419" />
      <!-- Khoảng mở cửa đi giống hệt canvas mẫu -->
      <rect x="62" y="212" width="36" height="46" fill="#FFFFFF" />
      <rect x="186" y="413" width="52" height="24" fill="#FFFFFF" />
      <rect x="392" y="413" width="40" height="24" fill="#FFFFFF" />
      <rect x="488" y="254" width="24" height="44" fill="#FFFFFF" />
      <rect x="488" y="366" width="24" height="44" fill="#FFFFFF" />
      <!-- Cung mở cửa & nhãn xám nhạt như bản vẽ thật -->
      <path d="M 86 258 A 46 46 0 0 0 132 212" fill="none" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="5 4" />
      <text x="290" y="248" text-anchor="middle" fill="#B8C4D4" font-size="18" font-family="sans-serif">PHONG KHACH</text>
      <text x="215" y="518" text-anchor="middle" fill="#B8C4D4" font-size="18" font-family="sans-serif">BEP &amp; AN</text>
      <text x="425" y="518" text-anchor="middle" fill="#B8C4D4" font-size="18" font-family="sans-serif">WC</text>
      <text x="710" y="210" text-anchor="middle" fill="#B8C4D4" font-size="18" font-family="sans-serif">PN MASTER</text>
      <text x="710" y="480" text-anchor="middle" fill="#B8C4D4" font-size="18" font-family="sans-serif">PN 2</text>
    </svg>`;
    const jpegBuf = await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();

    const res = await analyzeBlueprintImage(jpegBuf, {
      areaM2: 88,
      propertyType: "can-ho",
      bedroomsHint: 2,
      bathroomsHint: 1,
      skipGeminiVision: true,
    });

    expect(res.blueprint.rooms.length).toBe(5);
    expect(res.inferredMeta.detectedRooms).toBe(5);
    expect(res.inferredMeta.bedrooms).toBe(2);
    expect(res.inferredMeta.bathrooms).toBe(1);
    expect((res.blueprint.customWalls ?? []).length).toBeGreaterThanOrEqual(8);
    expect(res.inferredMeta.confidence).toBeGreaterThanOrEqual(75);
    assertAllRoomsBfsReachable(res.blueprint);
  });

  it("rejects corrupt or too-small buffers cleanly with BlueprintAnalysisError", async () => {
    await expect(
      analyzeBlueprintImage(Buffer.from("not-a-valid-image"), { skipGeminiVision: true }),
    ).rejects.toThrow(BlueprintAnalysisError);

    const tinyPng = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .png()
      .toBuffer();

    await expect(analyzeBlueprintImage(tinyPng, { skipGeminiVision: true })).rejects.toThrow(
      BlueprintAnalysisError,
    );
  });

  it("reconstructs 1-floor L-shaped pale/tinted double-line CAD drawings with true exterior terrace notch", async () => {
    const lShapePng = await createSyntheticLShapePaleCadPng();
    const res = await analyzeBlueprintImage(lShapePng, {
      areaM2: 145,
      propertyType: "biet-thu",
      sensitivity: "auto",
      skipGeminiVision: true,
    });

    const { blueprint, inferredMeta } = res;
    expect(inferredMeta.floors).toBe(1);
    expect(inferredMeta.sensitivity).toBe("light-lines");
    expect(blueprint.floorCount).toBe(1);
    expect(blueprint.levels?.length).toBe(1);
    expect(blueprint.rooms.length).toBeGreaterThanOrEqual(4);
    expect((blueprint.customWalls ?? []).length).toBeGreaterThanOrEqual(6);
    // Nhận diện đúng vùng lõm chữ L là Sân vườn / Terrace ngoại thất
    expect(blueprint.rooms.some((r) => r.zone === "outdoor" && r.isExterior)).toBe(true);
    // Có footprintMask cho hình chữ L
    expect(blueprint.levels?.[0]?.footprintMask?.length).toBeGreaterThan(0);
    assertAllRoomsBfsReachable(blueprint);
  });

  it("auto-splits a 2-floor stacked townhouse CAD sheet in ONE image into Tầng 1 & Tầng 2 with distinct cropBoxes", async () => {
    const stackedPng = await createSynthetic2FloorStackedTownhousePng();
    const res = await analyzeBlueprintImage(stackedPng, {
      areaM2: 140,
      propertyType: "nha-pho",
      sensitivity: "auto",
      sourceImageUrl: "/api/media/bp-stacked-2f.webp",
      skipGeminiVision: true,
    });

    const { blueprint, inferredMeta } = res;
    expect(inferredMeta.floors).toBe(2);
    expect(inferredMeta.sensitivity).toBe("bold-cad");
    expect(blueprint.floorCount).toBe(2);
    expect(blueprint.levels?.length).toBe(2);

    const lvl1 = blueprint.levels![0]!;
    const lvl2 = blueprint.levels![1]!;
    expect(lvl1.level).toBe(1);
    expect(lvl2.level).toBe(2);
    expect(lvl1.rooms.length).toBeGreaterThanOrEqual(3);
    expect(lvl2.rooms.length).toBeGreaterThanOrEqual(3);
    expect(lvl1.customWalls.length).toBeGreaterThanOrEqual(5);
    expect(lvl2.customWalls.length).toBeGreaterThanOrEqual(5);

    // CropBox tầng 1 nằm nửa trên, tầng 2 nằm nửa dưới và không chồng đè lên nhau
    expect(lvl1.cropBox).toBeDefined();
    expect(lvl2.cropBox).toBeDefined();
    expect(lvl1.cropBox!.y + lvl1.cropBox!.h).toBeLessThan(lvl2.cropBox!.y + 0.05);
    expect(lvl1.sourceImageUrl).toBe("/api/media/bp-stacked-2f.webp");
    expect(lvl2.sourceImageUrl).toBe("/api/media/bp-stacked-2f.webp");
    expect(inferredMeta.detectedRooms).toBe(lvl1.rooms.length + lvl2.rooms.length);
  });

  it("combines 3 separate floor drawings into a 3-story multi-floor blueprint via analyzeBlueprintImages", async () => {
    const f1 = await createSynthetic5RoomFloorplanPng();
    const f2 = await createSyntheticTownhousePng();
    const f3 = await createSynthetic5RoomFloorplanPng();

    const res = await analyzeBlueprintImages(
      [
        { buffer: f1, sourceImageUrl: "/api/media/bp-f1.webp", label: "Tầng 1 (Trệt)" },
        { buffer: f2, sourceImageUrl: "/api/media/bp-f2.webp", label: "Tầng 2 (Lầu 1)" },
        { buffer: f3, sourceImageUrl: "/api/media/bp-f3.webp", label: "Tầng 3 (Lầu 2)" },
      ],
      {
        areaM2: 240,
        propertyType: "nha-pho",
        wallHeightM: 3.3,
        skipGeminiVision: true,
      },
    );

    expect(res.inferredMeta.floors).toBe(3);
    expect(res.blueprint.floorCount).toBe(3);
    expect(res.blueprint.levels?.length).toBe(3);
    expect(res.blueprint.levels![0]!.sourceImageUrl).toBe("/api/media/bp-f1.webp");
    expect(res.blueprint.levels![1]!.sourceImageUrl).toBe("/api/media/bp-f2.webp");
    expect(res.blueprint.levels![2]!.sourceImageUrl).toBe("/api/media/bp-f3.webp");
    expect(res.blueprint.levels![0]!.label).toBe("Tầng 1 (Trệt)");
    expect(res.blueprint.levels![2]!.label).toBe("Tầng 3 (Lầu 2)");
    expect(res.blueprint.wallHeightM).toBe(3.3);
  });

  it("aligns multi-floor dimensions within <= 12% even when Floor 2 is drawn 1.25x larger, extracts non-overlapping polygons, staircase & doors/windows", async () => {
    const png = await createSyntheticZoomed2FloorWithNotchAndStairsPng();
    const res = await analyzeBlueprintImage(png, {
      propertyType: "nha-pho",
      skipGeminiVision: true,
    });

    const { blueprint } = res;
    expect(blueprint.levels?.length).toBe(2);
    const lvl1 = blueprint.levels![0]!;
    const lvl2 = blueprint.levels![1]!;

    // Chống lệch tỷ lệ Jenga: Tầng 1 và Tầng 2 cùng một căn nhà phải khớp <= 12% chiều rộng & chiều sâu
    const widthDrift = Math.abs(lvl1.widthM - lvl2.widthM) / Math.max(lvl1.widthM, lvl2.widthM);
    const depthDrift = Math.abs(lvl1.depthM - lvl2.depthM) / Math.max(lvl1.depthM, lvl2.depthM);
    expect(widthDrift).toBeLessThanOrEqual(0.12);
    expect(depthDrift).toBeLessThanOrEqual(0.12);

    // Mọi phòng trên cả 2 tầng đều có đa giác trực giao hợp lệ và 0% chồng lấp
    assertValidNonOverlappingPolygons(lvl1);
    assertValidNonOverlappingPolygons(lvl2);

    // Cả 2 tầng đều phát hiện được cầu thang song song & đặt fixture staircase
    expect(lvl1.fixtures.some((f) => f.kind === "staircase")).toBe(true);
    expect(lvl2.fixtures.some((f) => f.kind === "staircase")).toBe(true);

    // Tầng 2 phải tách riêng hốc WC2 góc trên-phải ra khỏi phòng ngủ chữ L ôm quanh nó
    expect(lvl2.rooms.some((r) => (r.polygon?.length ?? 0) >= 6)).toBe(true);
    expect(lvl2.rooms.some((r) => r.zone === "wet" && r.mx >= lvl2.widthM * 0.65)).toBe(true);

    // Kiểm tra toạ độ mét chuẩn xác trên doors & windows (bao gồm alias v2 widthM & wallOrientation)
    for (const lvl of [lvl1, lvl2]) {
      for (const d of lvl.doors) {
        expect(Number.isFinite(d.mx)).toBe(true);
        expect(Number.isFinite(d.my)).toBe(true);
        expect(d.widthM).toBeGreaterThanOrEqual(0.55);
        expect(d.mx).toBeGreaterThanOrEqual(0);
        expect(d.mx).toBeLessThanOrEqual(lvl.widthM);
        expect(d.my).toBeGreaterThanOrEqual(0);
        expect(d.my).toBeLessThanOrEqual(lvl.depthM);
      }
      expect(lvl.windows.length).toBeGreaterThanOrEqual(1);
      for (const w of lvl.windows) {
        expect(Number.isFinite(w.mx)).toBe(true);
        expect(Number.isFinite(w.my)).toBe(true);
        expect(w.widthM).toBe(w.lengthM);
        expect(w.wallOrientation).toBe(w.orientation);
      }
    }
  });

  it("auto-detects Vietnamese AutoCAD gray-hatched double-line walls + column grid, suppresses stair treads, avoids fake terrace leak & splits open-plan cleanly", async () => {
    const grayCadPng = await createSyntheticAutoCadGrayColumnFloorplanPng();
    const res = await analyzeBlueprintImage(grayCadPng, {
      sensitivity: "auto",
      skipGeminiVision: true,
    });

    const { blueprint, inferredMeta } = res;
    expect(inferredMeta.sensitivity).toBe("autocad-gray");
    expect(blueprint.wallSensitivity).toBe("autocad-gray");
    expect(inferredMeta.floors).toBe(1);
    expect(blueprint.levels?.length).toBe(1);

    const lvl = blueprint.levels![0]!;
    // Khung cắt loại bỏ vòng trục bên ngoài (nằm gọn quanh cột 110..460 × 100..369)
    expect(lvl.cropBox).toBeDefined();
    expect(lvl.cropBox!.x).toBeGreaterThan(0.12);
    expect(lvl.cropBox!.y).toBeGreaterThan(0.16);
    expect(lvl.cropBox!.w).toBeLessThan(0.65);
    expect(lvl.cropBox!.h).toBeLessThan(0.65);

    // Không bị rò rỉ tạo Sân vườn/Terrace khổng lồ chiếm > 45% khung nhà
    const totalArea = lvl.rooms.reduce((s, r) => s + r.areaM2, 0);
    for (const r of lvl.rooms) {
      if (r.isExterior) {
        expect(r.areaM2).toBeLessThan(totalArea * 0.45);
      }
    }

    // Nhận diện đúng đầy đủ không gian chính & không sinh đám phòng ảo từ bậc cầu thang!
    expect(lvl.rooms.length).toBeGreaterThanOrEqual(5);
    expect(lvl.rooms.length).toBeLessThanOrEqual(8);
    expect(lvl.rooms.some((r) => r.zone === "living")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "kitchen")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "bedroom")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "wet")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "circulation" && /cầu thang/i.test(r.name))).toBe(true);

    // Chỉ có đúng 1 bộ fixture cầu thang (không đặt nhầm cầu thang thứ 2 trong Sảnh thang!)
    const stairFixtures = lvl.fixtures.filter((f) => f.kind === "staircase");
    expect(stairFixtures.length).toBe(1);

    // Không chồng lấp đa giác, 100% liên thông BFS & cửa đi nằm trong giới hạn kiến trúc thực (<= 2.2m khi không có Gara)
    assertValidNonOverlappingPolygons(lvl);
    assertAllRoomsBfsReachable(blueprint);
    for (const d of lvl.doors) {
      expect(d.widthM).toBeGreaterThanOrEqual(0.7);
      expect(d.widthM).toBeLessThanOrEqual(2.25);
    }

    // sanitizeCustomBlueprint giữ nguyên wallSensitivity = "autocad-gray"
    const sanitized = sanitizeCustomBlueprint(blueprint);
    expect(sanitized?.wallSensitivity).toBe("autocad-gray");
  });

  it("reconstructs the real Vietnamese AutoCAD BP3 ground-floor benchmark cleanly when BLUEPRINT_BENCHMARK_BP3_PATH is provided", async () => {
    const bp3Path = process.env.BLUEPRINT_BENCHMARK_BP3_PATH?.trim() ?? "";
    if (!bp3Path || !existsSync(bp3Path)) return;

    const buf = readFileSync(bp3Path);
    const res = await analyzeBlueprintImage(buf, {
      sensitivity: "auto",
      skipGeminiVision: true,
    });

    const { blueprint, inferredMeta } = res;
    expect(inferredMeta.sensitivity).toBe("autocad-gray");
    expect(inferredMeta.floors).toBe(1);
    const lvl = blueprint.levels![0]!;

    // 6 không gian kiến trúc sạch: Phòng khách, Khu bếp & Bàn ăn, Phòng ngủ, Sảnh thang, Cầu thang, WC
    expect(lvl.rooms.length).toBe(6);
    expect(lvl.rooms.some((r) => r.zone === "living")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "kitchen")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "bedroom")).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "wet" && r.areaM2 <= 5.5)).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "circulation" && /sảnh thang/i.test(r.name))).toBe(true);
    expect(lvl.rooms.some((r) => r.zone === "circulation" && /cầu thang/i.test(r.name))).toBe(true);
    // Tuyệt đối không tạo Sân vườn/Terrace khổng lồ 171m²
    expect(lvl.rooms.some((r) => r.isExterior && r.areaM2 > 40)).toBe(false);
    // Duy nhất 1 fixture cầu thang nằm trong phòng Cầu thang (không đặt trùng trong Sảnh thang)
    expect(lvl.fixtures.filter((f) => f.kind === "staircase").length).toBe(1);
    // Không chồng lấp đa giác & 100% liên thông
    assertValidNonOverlappingPolygons(lvl);
    assertAllRoomsBfsReachable(blueprint);
    for (const d of lvl.doors) {
      expect(d.widthM).toBeGreaterThanOrEqual(0.7);
      expect(d.widthM).toBeLessThanOrEqual(2.25);
    }
  });
});

describe("Client-Safe Custom Blueprint Helpers (floor-plan.ts)", () => {
  it("rebuildFixturesForCustomRooms updates materials, wet/exterior flags & non-colliding fixtures when room zone changes", async () => {
    const png = await createSynthetic5RoomFloorplanPng();
    const { blueprint } = await analyzeBlueprintImage(png, {
      areaM2: 92,
      skipGeminiVision: true,
    });

    // Chuyển một phòng ngủ sang phòng tắm (wet) và một phòng khác sang phòng làm việc (workspace)
    const bedIdx = blueprint.rooms.findIndex((r) => r.zone === "bedroom");
    expect(bedIdx).toBeGreaterThanOrEqual(0);
    const targetRoomId = blueprint.rooms[bedIdx].id;

    const modifiedRooms = blueprint.rooms.map((r, idx) =>
      idx === bedIdx
        ? { ...r, name: "Phòng tắm Master mới", zone: "wet" as const }
        : r,
    );

    const rebuilt = rebuildFixturesForCustomRooms({
      ...blueprint,
      rooms: modifiedRooms,
    });

    const updatedRoom = rebuilt.rooms.find((r) => r.id === targetRoomId)!;
    expect(updatedRoom.floorMaterial).toBe("porcelain_wet");
    expect(updatedRoom.isWetZone).toBe(true);
    expect(updatedRoom.isExterior).toBe(false);
    expect(updatedRoom.shortLabel).toContain("WC");

    const wetFixtures = rebuilt.fixtures.filter((f) => f.roomId === targetRoomId);
    expect(wetFixtures.length).toBeGreaterThanOrEqual(2);
    expect(
      wetFixtures.some(
        (f) => f.kind === "shower_glass" || f.kind === "bathtub" || f.kind === "vanity_sink" || f.kind === "toilet",
      ),
    ).toBe(true);

    // Chuyển tiếp sang ban công (outdoor)
    const outdoorRebuilt = rebuildFixturesForCustomRooms({
      ...rebuilt,
      rooms: rebuilt.rooms.map((r) =>
        r.id === targetRoomId ? { ...r, name: "Ban công hướng sông", zone: "outdoor" as const } : r,
      ),
    });
    const outdoorRoom = outdoorRebuilt.rooms.find((r) => r.id === targetRoomId)!;
    expect(outdoorRoom.floorMaterial).toBe("teak_deck");
    expect(outdoorRoom.isExterior).toBe(true);
    expect(outdoorRoom.isWetZone).toBe(true);
  });

  it("sanitizeCustomBlueprint blocks malformed payloads, NaN/Infinity & unsafe URLs while preserving valid blueprints", async () => {
    expect(sanitizeCustomBlueprint(null)).toBeUndefined();
    expect(sanitizeCustomBlueprint([])).toBeUndefined();
    expect(sanitizeCustomBlueprint({ widthM: Number.NaN, depthM: 8, rooms: [] })).toBeUndefined();
    expect(sanitizeCustomBlueprint({ widthM: 12, depthM: 8, rooms: [] })).toBeUndefined();
    expect(sanitizeCustomBlueprint({ widthM: 999, depthM: 8, rooms: [{ id: "a", name: "A", mx: 0, my: 0, mw: 4, md: 4 }] })).toBeUndefined();

    const png = await createSynthetic5RoomFloorplanPng();
    const { blueprint } = await analyzeBlueprintImage(png, {
      areaM2: 90,
      sourceImageUrl: "/api/media/bp-safe.webp",
      skipGeminiVision: true,
    });

    // Thử chèn URL độc hại & số vượt ngưỡng
    const hostilePayload = {
      ...blueprint,
      sourceImageUrl: "javascript:alert(1)",
      wallHeightM: 99,
      extractionConfidence: 999,
      rooms: [
        ...blueprint.rooms,
        { id: "bad", name: "Broken", mx: Number.POSITIVE_INFINITY, my: 0, mw: 3, md: 3 },
      ],
    };

    const sanitized = sanitizeCustomBlueprint(hostilePayload);
    expect(sanitized).toBeDefined();
    expect(sanitized!.sourceImageUrl).toBeUndefined();
    expect(sanitized!.wallHeightM).toBe(5.5);
    expect(sanitized!.extractionConfidence).toBe(100);
    expect(sanitized!.rooms.length).toBe(blueprint.rooms.length);
    expect(sanitized!.wallSpans.length).toBeGreaterThan(0);

    // URL local hợp lệ được giữ nguyên
    const safeSanitized = sanitizeCustomBlueprint(blueprint);
    expect(safeSanitized?.sourceImageUrl).toBe("/api/media/bp-safe.webp");
  });

  it("sanitizeCustomBlueprint and rebuildFixturesForLevel validate & rebuild multi-floor levels safely", async () => {
    const stackedPng = await createSynthetic2FloorStackedTownhousePng();
    const { blueprint } = await analyzeBlueprintImage(stackedPng, {
      areaM2: 140,
      propertyType: "nha-pho",
      sourceImageUrl: "/api/media/bp-multi-ok.webp",
      skipGeminiVision: true,
    });
    expect(blueprint.levels?.length).toBe(2);

    const hostileMulti = {
      ...blueprint,
      wallSensitivity: "light-lines" as BlueprintWallSensitivity,
      levels: [
        {
          ...blueprint.levels![0]!,
          sourceImageUrl: "https://evil.example/x.png",
          wallHeightM: 12,
          cropBox: { x: -0.2, y: 0.05, w: 0.8, h: 0.45 },
        },
        {
          ...blueprint.levels![1]!,
          sourceImageUrl: "/api/media/bp-lvl2.webp",
          cropBox: { x: 0.05, y: 0.5, w: 1.5, h: 0.8 },
        },
        // Invalid level with empty rooms must be dropped
        {
          level: 3,
          label: "Broken",
          widthM: 10,
          depthM: 8,
          areaM2: 80,
          wallHeightM: 3,
          rooms: [],
          doors: [],
          windows: [],
          fixtures: [],
          customWalls: [],
        },
      ],
    };

    const clean = sanitizeCustomBlueprint(hostileMulti);
    expect(clean).toBeDefined();
    expect(clean!.floorCount).toBe(2);
    expect(clean!.levels?.length).toBe(2);
    expect(clean!.wallSensitivity).toBe("light-lines");
    // Unsafe external URL & invalid negative cropBox stripped from level 1 while safe local URL & clamped cropBox kept on level 2
    expect(clean!.levels![0]!.sourceImageUrl).toBeUndefined();
    expect(clean!.levels![0]!.wallHeightM).toBe(5.5);
    expect(clean!.levels![0]!.cropBox).toBeUndefined();
    expect(clean!.levels![1]!.sourceImageUrl).toBe("/api/media/bp-lvl2.webp");
    expect(clean!.levels![1]!.cropBox).toEqual({ x: 0.05, y: 0.5, w: 0.95, h: 0.5 });

    // rebuildFixturesForLevel updates a single level's room materials & fixtures
    const lvl2 = clean!.levels![1]!;
    const targetId = lvl2.rooms[0]!.id;
    const rebuiltLvl2 = rebuildFixturesForLevel({
      ...lvl2,
      rooms: lvl2.rooms.map((r) =>
        r.id === targetId ? { ...r, name: "Ban công tầng 2", zone: "outdoor" as const } : r,
      ),
    });
    expect(rebuiltLvl2.rooms.find((r) => r.id === targetId)?.isExterior).toBe(true);
    expect(rebuiltLvl2.fixtures.some((f) => f.roomId === targetId)).toBe(true);
  });

  it("places fixtures strictly inside the largest inscribed box of L-shaped room polygons, places staircases on circulation stair rooms, and sanitizes v2 polygon/window fields", () => {
    // Phòng ngủ chữ L kích thước 6m × 5m có khoét hốc WC 2.5m × 2.5m ở góc trên-phải [3.5..6] × [0..2.5]
    const lBedroomPoly = [
      { x: 0, y: 0 },
      { x: 3.5, y: 0 },
      { x: 3.5, y: 2.5 },
      { x: 6, y: 2.5 },
      { x: 6, y: 5 },
      { x: 0, y: 5 },
    ];
    const safeBox = computeLargestInscribedRect(lBedroomPoly, { mx: 0, my: 0, mw: 6, md: 5 });
    expect(safeBox.mw * safeBox.md).toBeGreaterThanOrEqual(15);
    // Hộp an toàn tuyệt đối không lấn vào hốc WC [3.5..6] × [0..2.5]
    expect(
      safeBox.mx + safeBox.mw <= 3.51 || safeBox.my >= 2.49,
    ).toBe(true);

    const level = rebuildFixturesForLevel({
      level: 1,
      label: "Tầng 1",
      widthM: 8,
      depthM: 5,
      areaM2: 33.8,
      wallHeightM: 3.0,
      rooms: [
        {
          id: "bed_l",
          name: "Phòng ngủ Master",
          shortLabel: "PN Master",
          note: "",
          zone: "bedroom",
          floorMaterial: "oak_herringbone",
          isWetZone: false,
          isExterior: false,
          areaM2: 23.8,
          widthM: 5,
          lengthM: 6,
          mx: 0,
          my: 0,
          mw: 6,
          md: 5,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          polygon: lBedroomPoly,
        },
        {
          id: "room_stair_1",
          name: "Cầu thang bộ",
          shortLabel: "Cầu thang",
          note: "",
          zone: "circulation",
          floorMaterial: "travertine_stone",
          isWetZone: false,
          isExterior: false,
          areaM2: 10,
          widthM: 2,
          lengthM: 5,
          mx: 6,
          my: 0,
          mw: 2,
          md: 5,
          x: 100,
          y: 0,
          w: 40,
          h: 100,
        },
      ],
      doors: [
        {
          id: "d1",
          mx: 6,
          my: 3.5,
          widthM: 0.9,
          x: 0,
          y: 0,
          width: 0,
          orientation: "v",
          kind: "swing",
          hingeSide: "start",
          swingSign: -1,
          connects: ["room_stair_1", "bed_l"],
        },
      ],
      windows: [
        {
          id: "w1",
          roomId: "bed_l",
          mx: 1.8,
          my: 0,
          lengthM: 1.6,
          widthM: 1.6,
          x: 0,
          y: 0,
          length: 0,
          sillHeightM: 0.5,
          headHeightM: 2.3,
          orientation: "h",
          wallOrientation: "h",
          wallSide: "north",
        },
      ],
      fixtures: [],
      customWalls: [],
    });

    const bedFixtures = level.fixtures.filter((f) => f.roomId === "bed_l");
    expect(bedFixtures.length).toBeGreaterThanOrEqual(2);
    for (const fx of bedFixtures) {
      // Mọi góc và tâm nội thất đều nằm trọn trong đa giác chữ L (không bao giờ tràn sang hốc WC!)
      const cx = fx.mx + fx.mw / 2;
      const cy = fx.my + fx.md / 2;
      expect(pointInPolygon({ x: cx, y: cy }, lBedroomPoly, true)).toBe(true);
      expect(fx.mx + fx.mw <= 3.55 || fx.my >= 2.45).toBe(true);
    }

    const stairFx = level.fixtures.find((f) => f.roomId === "room_stair_1" && f.kind === "staircase");
    expect(stairFx).toBeDefined();
    // Cầu thang trong khoang dọc 2m × 5m phải xoay theo trục dọc (md > mw)
    expect(stairFx!.md).toBeGreaterThan(stairFx!.mw);

    // Kiểm tra sanitizeCustomBlueprint bảo toàn polygon + window.widthM/wallOrientation & lọc điểm lỗi
    const sanitized = sanitizeCustomBlueprint({
      widthM: 8,
      depthM: 5,
      rooms: [
        {
          ...level.rooms[0],
          polygon: [...lBedroomPoly, { x: Number.NaN, y: 1 }, { x: 999, y: 999 }],
        },
      ],
      doors: level.doors,
      windows: [
        {
          id: "w_alias",
          roomId: "bed_l",
          mx: 1.8,
          my: 0,
          widthM: 1.5,
          wallOrientation: "h",
        },
      ],
    });
    expect(sanitized).toBeDefined();
    expect(sanitized!.rooms[0].polygon?.length).toBe(6);
    expect(sanitized!.windows[0].lengthM).toBe(1.5);
    expect(sanitized!.windows[0].widthM).toBe(1.5);
    expect(sanitized!.windows[0].orientation).toBe("h");
    expect(sanitized!.windows[0].wallOrientation).toBe("h");
  });
});

describe("API Route Integration: POST /api/blueprint/analyze", () => {
  it("returns 401 when unauthenticated", async () => {
    const png = await createSynthetic5RoomFloorplanPng();
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(png)], "plan.png", { type: "image/png" }));

    const res = await analyzeBlueprintPost(
      new Request("http://localhost:3000/api/blueprint/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "10.22.0.1" },
        body: fd,
      }),
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error.length).toBeGreaterThan(5);
  });

  it("analyzes an uploaded multi-room PNG floorplan for authenticated users, saves WebP & returns complete 3D blueprint", async () => {
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);

    const png = await createSynthetic5RoomFloorplanPng();
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(png)], "can-ho-2pn.png", { type: "image/png" }));
    fd.append("area", "95");
    fd.append("propertyType", "can-ho");
    fd.append("bedrooms", "2");
    fd.append("bathrooms", "1");
    fd.append("wallHeightM", "3.2");

    const res = await analyzeBlueprintPost(
      new Request("http://localhost:3000/api/blueprint/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "10.22.0.2" },
        body: fd,
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      ok: boolean;
      blueprintImageUrl: string;
      blueprint: ArchitecturalBlueprint;
      inferredMeta: {
        area: number;
        bedrooms: number;
        bathrooms: number;
        lotWidthM: number;
        lotDepthM: number;
        detectedRooms: number;
        wallSegments: number;
        confidence: number;
        method: "cv-sharp" | "cv-sharp+gemini";
      };
    };

    expect(data.ok).toBe(true);
    expect(data.blueprintImageUrl).toMatch(/^\/api\/media\/bp-[a-zA-Z0-9-]+\.webp$/);
    const savedName = data.blueprintImageUrl.slice("/api/media/".length);
    createdUploadFiles.push(savedName);

    expect(data.blueprint.isCustomUploaded).toBe(true);
    expect(data.blueprint.sourceImageUrl).toBe(data.blueprintImageUrl);
    expect(data.blueprint.wallHeightM).toBe(3.2);
    expect(data.blueprint.rooms.length).toBe(5);
    expect((data.blueprint.customWalls ?? []).length).toBeGreaterThanOrEqual(8);
    expect(data.inferredMeta.detectedRooms).toBe(5);
    expect(data.inferredMeta.wallSegments).toBeGreaterThanOrEqual(8);
    expect(data.inferredMeta.confidence).toBeGreaterThanOrEqual(70);
  });

  it("rejects non-image payloads with 400", async () => {
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);

    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(Buffer.from("plain text"))], "fake.png", { type: "image/png" }));

    const res = await analyzeBlueprintPost(
      new Request("http://localhost:3000/api/blueprint/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "10.22.0.3" },
        body: fd,
      }),
    );

    expect(res.status).toBe(400);
    const data = (await res.json()) as { ok: boolean; error: string };
    expect(data.ok).toBe(false);
  });

  it("supports multi-file 3-floor upload via files[] and sensitivity re-analysis via existingSourceUrls", async () => {
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);

    const f1 = await createSynthetic5RoomFloorplanPng();
    const f2 = await createSyntheticTownhousePng();
    const f3 = await createSynthetic5RoomFloorplanPng();

    const fd = new FormData();
    fd.append("files", new File([new Uint8Array(f1)], "tang-1.png", { type: "image/png" }));
    fd.append("files", new File([new Uint8Array(f2)], "tang-2.png", { type: "image/png" }));
    fd.append("files", new File([new Uint8Array(f3)], "tang-3.png", { type: "image/png" }));
    fd.append("area", "210");
    fd.append("propertyType", "nha-pho");
    fd.append("wallHeightM", "3.2");
    fd.append("sensitivity", "bold-cad");

    const res = await analyzeBlueprintPost(
      new Request("http://localhost:3000/api/blueprint/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "10.22.0.4" },
        body: fd,
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      ok: boolean;
      blueprintImageUrl: string;
      blueprintImageUrls: string[];
      blueprint: ArchitecturalBlueprint;
      inferredMeta: {
        floors: number;
        sensitivity: BlueprintWallSensitivity;
        detectedRooms: number;
      };
    };

    expect(data.ok).toBe(true);
    expect(data.blueprintImageUrls.length).toBe(3);
    for (const url of data.blueprintImageUrls) {
      expect(url).toMatch(/^\/api\/media\/bp-[a-zA-Z0-9-]+\.webp$/);
      createdUploadFiles.push(url.slice("/api/media/".length));
    }
    expect(data.inferredMeta.floors).toBe(3);
    expect(data.inferredMeta.sensitivity).toBe("bold-cad");
    expect(data.blueprint.levels?.length).toBe(3);

    // Re-analyze the same saved URLs with a different sensitivity without re-uploading binaries
    const reFd = new FormData();
    reFd.append("existingSourceUrls", JSON.stringify(data.blueprintImageUrls));
    reFd.append("sensitivity", "autocad-gray");
    reFd.append("area", "210");
    reFd.append("propertyType", "nha-pho");

    const reRes = await analyzeBlueprintPost(
      new Request("http://localhost:3000/api/blueprint/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "10.22.0.5" },
        body: reFd,
      }),
    );
    expect(reRes.status).toBe(200);
    const reData = (await reRes.json()) as {
      ok: boolean;
      blueprintImageUrl: string;
      blueprint: ArchitecturalBlueprint;
      inferredMeta: { floors: number; sensitivity: BlueprintWallSensitivity };
    };
    expect(reData.ok).toBe(true);
    expect(reData.blueprintImageUrl).toBe(data.blueprintImageUrls[0]);
    expect(reData.inferredMeta.floors).toBe(3);
    expect(reData.inferredMeta.sensitivity).toBe("autocad-gray");
    expect(reData.blueprint.levels?.length).toBe(3);
  });
});
