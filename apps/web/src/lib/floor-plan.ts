import { isSafeLocalMediaUrl } from "./listing-compliance";
import type { PropertyType } from "./types";

export interface FloorRoom {
  id: string;
  name: string;
  areaM2: number;
  widthM: number;
  lengthM: number;
  note: string;
  /** Toạ độ hiển thị trên bản vẽ SVG (viewBox 0 0 600 380) */
  x: number;
  y: number;
  w: number;
  h: number;
}

export type BlueprintArchetype =
  | "studio"
  | "can-ho-1pn"
  | "can-ho-2pn"
  | "can-ho-3pn"
  | "penthouse-villa"
  | "nha-pho"
  | "van-phong";

export type BlueprintZone =
  | "entry"
  | "living"
  | "kitchen"
  | "bedroom"
  | "wet"
  | "outdoor"
  | "circulation"
  | "workspace";

export type BlueprintFloorMaterial =
  | "oak_herringbone"
  | "travertine_stone"
  | "porcelain_wet"
  | "teak_deck"
  | "granite_paver"
  | "carpet_tile";

export type BlueprintFixtureKind =
  | "shoe_cabinet"
  | "sofa_sectional"
  | "coffee_table"
  | "tv_console"
  | "dining_set"
  | "kitchen_counter"
  | "kitchen_island"
  | "sink"
  | "induction_stove"
  | "fridge_double"
  | "washer_dryer"
  | "bed_king"
  | "bed_queen"
  | "wardrobe"
  | "nightstand"
  | "desk_chair"
  | "toilet"
  | "vanity_sink"
  | "shower_glass"
  | "bathtub"
  | "staircase"
  | "car_sedan"
  | "pool_deck"
  | "reception_desk"
  | "workstation_pod"
  | "conference_table";

export interface BlueprintPoint2D {
  x: number;
  y: number;
}

export interface BlueprintRoom extends FloorRoom {
  shortLabel: string;
  zone: BlueprintZone;
  floorMaterial: BlueprintFloorMaterial;
  isWetZone: boolean;
  isExterior: boolean;
  /** Toạ độ mét thực tế trong khung bao [0..widthM] × [0..depthM] */
  mx: number;
  my: number;
  mw: number;
  md: number;
  /** Đa giác trực giao chính xác của phòng (toạ độ mét trong [0..widthM] × [0..depthM]) */
  polygon?: BlueprintPoint2D[];
}

export interface BlueprintDoor {
  id: string;
  /** Tâm cửa theo toạ độ SVG (0..600 × 0..380) */
  x: number;
  y: number;
  /** Bề rộng thông thuỷ cửa theo pixel SVG */
  width: number;
  /** Tâm cửa & bề rộng theo hệ mét thực tế */
  mx: number;
  my: number;
  widthM: number;
  orientation: "h" | "v";
  kind: "entry" | "swing" | "sliding" | "open";
  /** Vị trí bản lề ở đầu mút nhỏ ("start") hay đầu mút lớn ("end") của đoạn cửa */
  hingeSide: "start" | "end";
  /** Chiều mở cánh cửa: +1 về phía +y/+x, -1 về phía -y/-x */
  swingSign: 1 | -1;
  /** Hai không gian được kết nối qua cửa (cửa chính nối từ "exterior" vào sảnh/gara) */
  connects: [string, string];
}

export interface BlueprintWindow {
  id: string;
  roomId: string;
  /** Tâm cửa sổ trên tường bao ngoài theo SVG */
  x: number;
  y: number;
  /** Chiều dài ô cửa sổ theo SVG */
  length: number;
  /** Tâm & chiều dài theo hệ mét thực tế */
  mx: number;
  my: number;
  lengthM: number;
  /** Alias chiều rộng ô cửa sổ theo mét (đồng bộ 1:1 với lengthM cho v2 CAD/3D cutouts) */
  widthM?: number;
  sillHeightM: number;
  headHeightM: number;
  orientation: "h" | "v";
  /** Alias hướng tường chứa cửa sổ (đồng bộ 1:1 với orientation) */
  wallOrientation?: "h" | "v";
  wallSide: "north" | "south" | "east" | "west";
}

export interface BlueprintFixture {
  id: string;
  roomId: string;
  kind: BlueprintFixtureKind;
  label: string;
  spec: string;
  /** Khung bao thực tế trên mặt bằng SVG (gốc trên-trái x, y và kích thước w, h đã xoay đúng hướng) */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Khung bao thực tế theo mét trong hệ [0..widthM] × [0..depthM] */
  mx: number;
  my: number;
  mw: number;
  md: number;
  /** Góc hướng mặt chính của thiết bị/nội thất: 0 (+y/Nam), 90 (-x/Tây), 180 (-y/Bắc), 270 (+x/Đông) */
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface BlueprintWallSpan {
  /** Đoạn tường đặc đã trừ lỗ mở cửa đi (toạ độ SVG & mét) */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx1: number;
  my1: number;
  mx2: number;
  my2: number;
  isExterior: boolean;
  orientation: "h" | "v";
}

export type BlueprintWallSensitivity = "auto" | "bold-cad" | "light-lines" | "autocad-gray";

export interface BlueprintCropBox {
  /** Tọa độ chuẩn hóa [0..1] của vùng mặt bằng tầng trong ảnh bản vẽ gốc */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BlueprintWallSegment {
  id: string;
  x1M: number;
  y1M: number;
  x2M: number;
  y2M: number;
  thicknessM: number;
  isExterior: boolean;
}

export interface BlueprintFloorLevel {
  level: number;
  label: string;
  widthM: number;
  depthM: number;
  areaM2: number;
  wallHeightM: number;
  rooms: BlueprintRoom[];
  doors: BlueprintDoor[];
  windows: BlueprintWindow[];
  fixtures: BlueprintFixture[];
  customWalls: BlueprintWallSegment[];
  sourceImageUrl?: string;
  cropBox?: BlueprintCropBox;
  /** Lưới nhị phân thô (0 = ngoài nhà, 1 = trong nhà) hỗ trợ hình dáng chữ L / đa giác */
  footprintMask?: number[][];
}

export interface ArchitecturalBlueprint {
  archetype: BlueprintArchetype;
  archetypeLabel: string;
  floorLevel: number;
  totalFloors: number;
  floorLabel: string;
  /** Diện tích sàn tầng đang hiển thị (m²) — khớp tổng diện tích các phòng trên tầng */
  floorAreaM2?: number;
  /** Tổng diện tích sử dụng toàn bộ căn nhà / các tầng (m²) */
  totalAreaM2?: number;
  /** Kích thước phủ bì thực tế của mặt bằng tầng (mét) */
  widthM: number;
  depthM: number;
  /** Kích thước khung vẽ SVG chuẩn đồng nhất tỷ lệ */
  svgWidth: number;
  svgHeight: number;
  originX: number;
  originY: number;
  pxPerMeter: number;
  entranceRoomId: string;
  rooms: BlueprintRoom[];
  doors: BlueprintDoor[];
  windows: BlueprintWindow[];
  fixtures: BlueprintFixture[];
  wallSpans: BlueprintWallSpan[];
  /** Các đoạn tường thực tế tách ra từ bản vẽ mặt bằng 2D người dùng tải lên */
  customWalls?: BlueprintWallSegment[];
  /** Đường dẫn ảnh bản vẽ gốc đã qua chuẩn hoá (.webp) */
  sourceImageUrl?: string;
  /** Chiều cao thông thuỷ trần/tường khi dựng khối 3D (m) */
  wallHeightM?: number;
  /** Đánh dấu hồ sơ được phân tích trực tiếp từ ảnh bản vẽ 2D tải lên */
  isCustomUploaded?: boolean;
  /** Độ tin cậy nhận diện kiến trúc (0..100) */
  extractionConfidence?: number;
  /** Tóm tắt kết quả nhận diện tường, phòng & tỷ lệ */
  extractionSummary?: string;
  /** Danh sách mặt bằng nhiều tầng (1, 2, 3, 4+ tầng) — tầng 1 đồng bộ 1:1 với các trường cấp trên */
  levels?: BlueprintFloorLevel[];
  /** Tổng số tầng phát hiện hoặc người dùng tải lên */
  floorCount?: number;
  /** Chế độ nhạy nét tường được sử dụng khi phân tích bản vẽ */
  wallSensitivity?: BlueprintWallSensitivity;
  /** Vùng cắt chuẩn hóa [0..1] của tầng 1 trong ảnh bản vẽ gốc (dùng cho bản vẽ nhiều tầng xếp chung 1 ảnh) */
  cropBox?: BlueprintCropBox;
}

export interface BlueprintInput {
  area: number;
  bedrooms: number;
  bathrooms: number;
  propertyType?: PropertyType;
  floors?: number;
  floorLevel?: number;
}

interface RawRoomDef {
  id: string;
  name: string;
  shortLabel: string;
  note: string;
  zone: BlueprintZone;
  floorMaterial: BlueprintFloorMaterial;
  isWetZone?: boolean;
  isExterior?: boolean;
  mx: number;
  my: number;
  mw: number;
  md: number;
}

interface RawDoorDef {
  id: string;
  mx: number;
  my: number;
  widthM: number;
  orientation: "h" | "v";
  kind: "entry" | "swing" | "sliding" | "open";
  hingeSide: "start" | "end";
  swingSign: 1 | -1;
  connects: [string, string];
}

interface RawWindowDef {
  id: string;
  roomId: string;
  mx: number;
  my: number;
  lengthM: number;
  sillHeightM: number;
  headHeightM: number;
  orientation: "h" | "v";
  wallSide: "north" | "south" | "east" | "west";
}

interface RawFixtureDef {
  id: string;
  roomId: string;
  kind: BlueprintFixtureKind;
  label: string;
  spec: string;
  mx: number;
  my: number;
  mw: number;
  md: number;
  rotationDeg: 0 | 90 | 180 | 270;
}

interface RawArchetypeTemplate {
  archetype: BlueprintArchetype;
  archetypeLabel: string;
  floorLabel: string;
  baseWidthM: number;
  baseDepthM: number;
  entranceRoomId: string;
  rooms: RawRoomDef[];
  doors: RawDoorDef[];
  windows: RawWindowDef[];
  fixtures: RawFixtureDef[];
}

const SVG_WIDTH = 600;
const SVG_HEIGHT = 380;
const SVG_PAD_X = 46;
const SVG_PAD_Y = 40;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function resolveBlueprintArchetype(input: BlueprintInput): BlueprintArchetype {
  const propType = input.propertyType;
  if (propType === "van-phong") return "van-phong";
  if (propType === "nha-pho") return "nha-pho";
  if (propType === "biet-thu" || input.bedrooms >= 4) return "penthouse-villa";
  if (input.bedrooms === 3) return "can-ho-3pn";
  if (input.bedrooms === 2) return "can-ho-2pn";
  if (input.bedrooms <= 1 && input.area <= 42) return "studio";
  return "can-ho-1pn";
}

function buildStudioTemplate(): RawArchetypeTemplate {
  // Khung bao 7.2m × 5.0m = 36.0 m²
  return {
    archetype: "studio",
    archetypeLabel: "Căn hộ Studio thông minh",
    floorLabel: "Mặt bằng căn hộ Studio điển hình",
    baseWidthM: 7.2,
    baseDepthM: 5.0,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Sảnh đón & Bếp chữ I",
        shortLabel: "Sảnh & Bếp",
        note: "Tủ giày kịch trần tích hợp hệ bếp từ âm & tủ lạnh âm tủ",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 2.3,
        mw: 2.5,
        md: 2.7,
      },
      {
        id: "living",
        name: "Không gian Ngủ & Tiếp khách",
        shortLabel: "Ngủ & Khách",
        note: "Thiết kế mở liên thông sofa tiếp khách, giường Queen & hệ kính kịch trần",
        zone: "living",
        floorMaterial: "oak_herringbone",
        mx: 2.5,
        my: 1.25,
        mw: 4.7,
        md: 3.75,
      },
      {
        id: "wc_common",
        name: "Phòng tắm khép kín",
        shortLabel: "Phòng tắm",
        note: "Vách kính tắm đứng cường lực 10mm, lavabo đá tự nhiên & gạch chống trượt",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 0,
        my: 0,
        mw: 2.5,
        md: 2.3,
      },
      {
        id: "balcony",
        name: "Ban công & Khu giặt sấy",
        shortLabel: "Ban công & Giặt",
        note: "Lan can kính Low-E đón sáng tự nhiên kèm hốc đặt tháp giặt sấy riêng",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 2.5,
        my: 0,
        mw: 4.7,
        md: 1.25,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 1.45,
        my: 5.0,
        widthM: 0.92,
        orientation: "h",
        kind: "entry",
        hingeSide: "end",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-wc",
        mx: 1.65,
        my: 2.3,
        widthM: 0.78,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["foyer", "wc_common"],
      },
      {
        id: "door-foyer-living",
        mx: 2.5,
        my: 3.65,
        widthM: 1.35,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-living-balcony",
        mx: 3.85,
        my: 1.25,
        widthM: 1.9,
        orientation: "h",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "balcony"],
      },
    ],
    windows: [
      {
        id: "win-studio-balcony",
        roomId: "balcony",
        mx: 4.85,
        my: 0,
        lengthM: 3.8,
        sillHeightM: 0.15,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-studio-living",
        roomId: "living",
        mx: 7.2,
        my: 3.1,
        lengthM: 1.8,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-studio-wc",
        roomId: "wc_common",
        mx: 0,
        my: 1.15,
        lengthM: 0.75,
        sillHeightM: 1.45,
        headHeightM: 2.25,
        orientation: "v",
        wallSide: "west",
      },
    ],
    fixtures: [
      {
        id: "fx-st-shoe",
        roomId: "foyer",
        kind: "shoe_cabinet",
        label: "Tủ giày & Tủ kho âm tường",
        spec: "Gỗ chống ẩm phủ Melamine vân sồi · Đèn LED hắt chân tủ",
        mx: 2.02,
        my: 4.38,
        mw: 0.4,
        md: 0.52,
        rotationDeg: 90,
      },
      {
        id: "fx-st-kcounter",
        roomId: "foyer",
        kind: "kitchen_counter",
        label: "Hệ bếp chữ I đá thạch anh",
        spec: "Mặt đá thạch anh trắng Vicostone · Phụ kiện Hafele giảm chấn",
        mx: 0.1,
        my: 2.45,
        mw: 0.62,
        md: 1.75,
        rotationDeg: 270,
      },
      {
        id: "fx-st-sink",
        roomId: "foyer",
        kind: "sink",
        label: "Chậu rửa Inox 304 âm bàn",
        spec: "Inox 304 phủ Nano chống ồn · Vòi nóng lạnh cổ thiên nga",
        mx: 0.16,
        my: 2.58,
        mw: 0.48,
        md: 0.52,
        rotationDeg: 270,
      },
      {
        id: "fx-st-stove",
        roomId: "foyer",
        kind: "induction_stove",
        label: "Bếp từ đôi âm & Hút mùi",
        spec: "Mặt kính Schott Ceran Đức · Công suất 4.200W",
        mx: 0.16,
        my: 3.38,
        mw: 0.48,
        md: 0.58,
        rotationDeg: 270,
      },
      {
        id: "fx-st-fridge",
        roomId: "foyer",
        kind: "fridge_double",
        label: "Tủ lạnh âm tủ Inverter",
        spec: "Tủ lạnh 2 cánh phẳng đồng bộ hệ tủ bếp Bosch",
        mx: 0.1,
        my: 4.26,
        mw: 0.65,
        md: 0.64,
        rotationDeg: 270,
      },
      {
        id: "fx-st-bed",
        roomId: "living",
        kind: "bed_queen",
        label: "Giường Queen bọc nỉ cao cấp",
        spec: "Khung gỗ sồi tự nhiên · Đệm lò xo túi độc lập 1,6m × 2,0m",
        mx: 5.05,
        my: 1.55,
        mw: 2.0,
        md: 1.65,
        rotationDeg: 90,
      },
      {
        id: "fx-st-nightstand",
        roomId: "living",
        kind: "nightstand",
        label: "Tab đầu giường & Đèn ngủ",
        spec: "Gỗ óc chó tự nhiên tích hợp sạc không dây",
        mx: 6.58,
        my: 3.26,
        mw: 0.46,
        md: 0.44,
        rotationDeg: 90,
      },
      {
        id: "fx-st-wardrobe",
        roomId: "living",
        kind: "wardrobe",
        label: "Tủ áo cánh kính khói kịch trần",
        spec: "Khung nhôm Champagne · Kính cường lực màu trà tích hợp LED",
        mx: 2.64,
        my: 1.62,
        mw: 0.58,
        md: 1.32,
        rotationDeg: 270,
      },
      {
        id: "fx-st-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa băng Bouclé Ý",
        spec: "Nỉ dệt Bouclé chống bám bẩn · Chân gỗ tần bì",
        mx: 4.55,
        my: 4.12,
        mw: 1.95,
        md: 0.76,
        rotationDeg: 180,
      },
      {
        id: "fx-st-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà mặt đá Travertine",
        spec: "Đá Travertine tự nhiên bo tròn an toàn",
        mx: 5.05,
        my: 3.48,
        mw: 0.92,
        md: 0.5,
        rotationDeg: 0,
      },
      {
        id: "fx-st-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Kệ TV treo tường & Smart TV 55\"",
        spec: "Hệ lam gỗ óc chó & Màn hình OLED mỏng sát tường",
        mx: 2.65,
        my: 4.52,
        mw: 1.55,
        md: 0.36,
        rotationDeg: 180,
      },
      {
        id: "fx-st-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Buồng tắm kính cường lực 10mm",
        spec: "Sen tắm mưa âm trần Hansgrohe · Sàn đá chống trượt",
        mx: 0.1,
        my: 0.1,
        mw: 1.05,
        md: 1.05,
        rotationDeg: 0,
      },
      {
        id: "fx-st-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu treo tường két âm",
        spec: "Sứ kháng khuẩn Toto CeFiONtect · Nắp rửa điện tử",
        mx: 0.12,
        my: 1.42,
        mw: 0.66,
        md: 0.44,
        rotationDeg: 270,
      },
      {
        id: "fx-st-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Tủ Lavabo mặt đá & Gương LED",
        spec: "Đá cẩm thạch trắng · Gương sấy sương cảm ứng",
        mx: 1.32,
        my: 0.12,
        mw: 0.98,
        md: 0.5,
        rotationDeg: 0,
      },
      {
        id: "fx-st-washer",
        roomId: "balcony",
        kind: "washer_dryer",
        label: "Tháp máy giặt sấy lồng ngang",
        spec: "Máy giặt 10kg & Máy sấy bơm nhiệt Heatpump LG WashTower",
        mx: 2.68,
        my: 0.22,
        mw: 0.68,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-st-btable",
        roomId: "balcony",
        kind: "coffee_table",
        label: "Bàn trà ban công & Tiểu cảnh xanh",
        spec: "Gỗ Teak chịu thời tiết ngoài trời",
        mx: 6.15,
        my: 0.28,
        mw: 0.68,
        md: 0.62,
        rotationDeg: 90,
      },
    ],
  };
}

function buildCanHo1PnTemplate(): RawArchetypeTemplate {
  // Khung bao 9.0m × 6.0m = 54.0 m²
  return {
    archetype: "can-ho-1pn",
    archetypeLabel: "Căn hộ 1 Phòng ngủ + Logia riêng",
    floorLabel: "Mặt bằng Căn hộ 1PN điển hình",
    baseWidthM: 9.0,
    baseDepthM: 6.0,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Sảnh đón & Tủ giày",
        shortLabel: "Sảnh đón",
        note: "Sảnh đệm riêng tư tích hợp tủ giày kịch trần & khóa vân tay thông minh",
        zone: "entry",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 4.4,
        mw: 3.0,
        md: 1.6,
      },
      {
        id: "kitchen",
        name: "Bếp chữ L & Bàn ăn",
        shortLabel: "Bếp & Ăn",
        note: "Hệ bếp chữ L thông thẳng ra logia giặt phơi giúp thoát mùi triệt để",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 1.3,
        mw: 3.0,
        md: 3.1,
      },
      {
        id: "living",
        name: "Phòng khách",
        shortLabel: "Phòng khách",
        note: "Trục sinh hoạt trung tâm kết nối ban công kính tràn đón sáng tự nhiên",
        zone: "living",
        floorMaterial: "oak_herringbone",
        mx: 3.0,
        my: 1.3,
        mw: 3.0,
        md: 4.7,
      },
      {
        id: "balcony",
        name: "Ban công kính",
        shortLabel: "Ban công",
        note: "Lan can kính cường lực 2 lớp tầm nhìn thoáng rộng",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 3.0,
        my: 0,
        mw: 3.0,
        md: 1.3,
      },
      {
        id: "master",
        name: "Phòng ngủ Master",
        shortLabel: "PN Master",
        note: "Phòng ngủ góc 2 mặt thoáng với hệ kính Low-E & tủ áo âm tường",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 6.0,
        my: 0,
        mw: 3.0,
        md: 3.8,
      },
      {
        id: "wc_common",
        name: "Phòng tắm",
        shortLabel: "Phòng tắm",
        note: "Tiếp cận trực tiếp từ phòng khách, phân khu khô – ướt bằng vách kính",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 6.0,
        my: 3.8,
        mw: 3.0,
        md: 2.2,
      },
      {
        id: "laundry",
        name: "Logia giặt phơi",
        shortLabel: "Logia giặt",
        note: "Khu giặt sấy & dàn nóng điều hoà che lam nhôm thẩm mỹ",
        zone: "outdoor",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        isExterior: true,
        mx: 0,
        my: 0,
        mw: 3.0,
        md: 1.3,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 1.4,
        my: 6.0,
        widthM: 0.96,
        orientation: "h",
        kind: "entry",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-living",
        mx: 3.0,
        my: 5.15,
        widthM: 1.15,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-foyer-kitchen",
        mx: 1.85,
        my: 4.4,
        widthM: 1.25,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "kitchen"],
      },
      {
        id: "door-kitchen-living",
        mx: 3.0,
        my: 3.75,
        widthM: 1.1,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["kitchen", "living"],
      },
      {
        id: "door-kitchen-laundry",
        mx: 2.05,
        my: 1.3,
        widthM: 0.85,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["kitchen", "laundry"],
      },
      {
        id: "door-living-balcony",
        mx: 4.5,
        my: 1.3,
        widthM: 2.1,
        orientation: "h",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "balcony"],
      },
      {
        id: "door-living-master",
        mx: 6.0,
        my: 3.15,
        widthM: 0.9,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["living", "master"],
      },
      {
        id: "door-living-wc",
        mx: 6.0,
        my: 4.65,
        widthM: 0.8,
        orientation: "v",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "wc_common"],
      },
    ],
    windows: [
      {
        id: "win-1pn-laundry",
        roomId: "laundry",
        mx: 1.5,
        my: 0,
        lengthM: 2.1,
        sillHeightM: 0.9,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-1pn-balcony",
        roomId: "balcony",
        mx: 4.5,
        my: 0,
        lengthM: 2.5,
        sillHeightM: 0.15,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-1pn-master-n",
        roomId: "master",
        mx: 7.5,
        my: 0,
        lengthM: 2.0,
        sillHeightM: 0.35,
        headHeightM: 2.5,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-1pn-master-e",
        roomId: "master",
        mx: 9.0,
        my: 1.85,
        lengthM: 1.65,
        sillHeightM: 0.55,
        headHeightM: 2.45,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-1pn-wc-e",
        roomId: "wc_common",
        mx: 9.0,
        my: 4.9,
        lengthM: 0.8,
        sillHeightM: 1.45,
        headHeightM: 2.25,
        orientation: "v",
        wallSide: "east",
      },
    ],
    fixtures: [
      {
        id: "fx-1p-shoe",
        roomId: "foyer",
        kind: "shoe_cabinet",
        label: "Hệ tủ giày kịch trần & Ghế thay giày",
        spec: "Veneer gỗ óc chó · Hộc để ô & đèn LED cảm biến mở cửa",
        mx: 0.12,
        my: 4.55,
        mw: 0.45,
        md: 1.28,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-kcounter",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Hệ tủ bếp chữ L đá Calacatta",
        spec: "Đá thạch anh Vicostone · Tủ bếp trên dưới kịch trần 2,76m",
        mx: 0.1,
        my: 1.42,
        mw: 0.62,
        md: 2.15,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa âm bàn & Vòi rút",
        spec: "Chậu đá Granite Hafele · Vòi nóng lạnh mạ Nickel mờ",
        mx: 0.16,
        my: 1.62,
        mw: 0.48,
        md: 0.56,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp từ Bosch 3 vùng nấu & Hút mùi",
        spec: "Kính gốm Schott Ceran · Hút mùi âm tủ than hoạt tính",
        mx: 0.16,
        my: 2.58,
        mw: 0.48,
        md: 0.62,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh Side-by-Side 560L",
        spec: "Mặt kính đen nhám chống vân tay Inverter",
        mx: 0.1,
        my: 3.64,
        mw: 0.72,
        md: 0.66,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-dining",
        roomId: "kitchen",
        kind: "dining_set",
        label: "Bàn ăn mặt đá 4 ghế bọc da",
        spec: "Đá cẩm thạch tự nhiên 1,35m × 0,80m · Chân gỗ tần bì",
        mx: 1.52,
        my: 2.32,
        mw: 1.12,
        md: 1.25,
        rotationDeg: 0,
      },
      {
        id: "fx-1p-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa góc chữ L nỉ Bouclé Ý",
        spec: "Chuẩn thiết kế Poliform · Đệm lông vũ êm ái",
        mx: 4.98,
        my: 1.68,
        mw: 0.86,
        md: 1.05,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà đôi mặt đá & Kính trà",
        spec: "Đá Travertine Ý kết hợp chân đồng xước",
        mx: 4.12,
        my: 1.72,
        mw: 0.58,
        md: 0.82,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Kệ TV gỗ óc chó & Smart TV 65\"",
        spec: "Vách ốp đá & Lam gỗ tiêu âm · TV OLED 65 inch không viền",
        mx: 3.12,
        my: 1.62,
        mw: 0.38,
        md: 1.35,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-bed",
        roomId: "master",
        kind: "bed_king",
        label: "Giường King bọc nệm Suite 5 sao",
        spec: "Đầu giường bọc da Nappa · Khung gỗ sồi 1,8m × 2,0m",
        mx: 6.82,
        my: 0.72,
        mw: 2.02,
        md: 1.82,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-night1",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường & Đèn ngủ ấm 2700K",
        spec: "Mặt đá tự nhiên & Ngăn kéo giảm chấn",
        mx: 8.38,
        my: 0.2,
        mw: 0.46,
        md: 0.44,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-wardrobe",
        roomId: "master",
        kind: "wardrobe",
        label: "Hệ tủ áo cánh kính kịch trần",
        spec: "Kính cường lực màu khói · Đèn LED thanh treo cảm biến",
        mx: 6.12,
        my: 0.14,
        mw: 0.58,
        md: 1.95,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-desk",
        roomId: "master",
        kind: "desk_chair",
        label: "Bàn trang điểm & Làm việc",
        spec: "Gỗ óc chó tự nhiên kèm ghế bọc nỉ chân xoay",
        mx: 7.25,
        my: 3.18,
        mw: 1.15,
        md: 0.5,
        rotationDeg: 180,
      },
      {
        id: "fx-1p-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Vách kính tắm đứng & Sen mưa",
        spec: "Kính cường lực 10mm phủ Nano · Sen nhiệt độ Hansgrohe",
        mx: 7.78,
        my: 3.92,
        mw: 1.1,
        md: 1.05,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu thông minh Toto Neorest",
        spec: "Tự động đóng mở nắp · Khử mùi & sưởi bệ ngồi",
        mx: 8.18,
        my: 5.22,
        mw: 0.68,
        md: 0.44,
        rotationDeg: 90,
      },
      {
        id: "fx-1p-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Tủ Lavabo treo & Gương LED viền sáng",
        spec: "Mặt đá cẩm thạch Calacatta · Chậu sứ âm bàn Kohler",
        mx: 6.45,
        my: 5.38,
        mw: 1.15,
        md: 0.5,
        rotationDeg: 180,
      },
      {
        id: "fx-1p-washer",
        roomId: "laundry",
        kind: "washer_dryer",
        label: "Tháp máy giặt sấy lồng ngang",
        spec: "Electrolux UltimateCare · Lồng giặt chăm sóc sợi vải",
        mx: 0.18,
        my: 0.25,
        mw: 0.68,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-1p-lsink",
        roomId: "laundry",
        kind: "sink",
        label: "Chậu giặt tay phụ Inox 304",
        spec: "Tiện lợi vệ sinh giày & đồ giặt tay tại logia",
        mx: 1.02,
        my: 0.28,
        mw: 0.52,
        md: 0.46,
        rotationDeg: 0,
      },
      {
        id: "fx-1p-btable",
        roomId: "balcony",
        kind: "coffee_table",
        label: "Bàn trà thư giãn ngoài trời",
        spec: "Sàn gỗ Teak & Bộ bàn ghế mây nhựa chống tia UV",
        mx: 4.95,
        my: 0.3,
        mw: 0.72,
        md: 0.64,
        rotationDeg: 90,
      },
    ],
  };
}

function buildCanHo2PnTemplate(): RawArchetypeTemplate {
  // Khung bao 11.4m × 7.6m = 86.64 m² (Chuẩn căn góc 2PN - 2WC riêng biệt)
  return {
    archetype: "can-ho-2pn",
    archetypeLabel: "Căn hộ 2PN · 2WC Chuẩn thương mại",
    floorLabel: "Mặt bằng Căn hộ 2PN – 2WC điển hình",
    baseWidthM: 11.4,
    baseDepthM: 7.6,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Sảnh đón",
        shortLabel: "Sảnh đón",
        note: "Sảnh đón tách biệt tầm nhìn trực diện, bố trí hệ tủ giày âm tường kịch trần",
        zone: "entry",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 5.8,
        mw: 2.6,
        md: 1.8,
      },
      {
        id: "kitchen",
        name: "Bếp & Bàn ăn 4–6 ghế",
        shortLabel: "Bếp & Bàn ăn",
        note: "Khu bếp nấu kết nối trực tiếp logia giặt phơi & bàn ăn 6 ghế đá cẩm thạch",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 1.4,
        mw: 2.6,
        md: 4.4,
      },
      {
        id: "laundry",
        name: "Logia giặt phơi",
        shortLabel: "Logia phụ",
        note: "Logia kỹ thuật & giặt phơi kín đáo có cửa ngăn mùi riêng với bếp",
        zone: "outdoor",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        isExterior: true,
        mx: 0,
        my: 0,
        mw: 2.6,
        md: 1.4,
      },
      {
        id: "living",
        name: "Phòng khách",
        shortLabel: "Phòng khách",
        note: "Phòng khách rộng thoáng mở trượt toàn phần ra ban công chính đón gió tự nhiên",
        zone: "living",
        floorMaterial: "oak_herringbone",
        mx: 2.6,
        my: 1.4,
        mw: 3.2,
        md: 6.2,
      },
      {
        id: "balcony",
        name: "Ban công chính",
        shortLabel: "Ban công",
        note: "Ban công kính toàn cảnh chiều sâu 1,4m lý tưởng trồng cây & thưởng trà",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 2.6,
        my: 0,
        mw: 3.2,
        md: 1.4,
      },
      {
        id: "corridor",
        name: "Sảnh phân phối",
        shortLabel: "Sảnh đệm",
        note: "Hành lang phân phối riêng tư kết nối 2 phòng ngủ & WC chung không chồng chéo",
        zone: "circulation",
        floorMaterial: "oak_herringbone",
        mx: 5.8,
        my: 3.7,
        mw: 2.6,
        md: 1.4,
      },
      {
        id: "master",
        name: "Phòng ngủ Master",
        shortLabel: "PN Master",
        note: "Phòng ngủ Master góc 2 mặt thoáng tích hợp hệ tủ kính & WC khép kín riêng",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 8.4,
        my: 0,
        mw: 3.0,
        md: 5.1,
      },
      {
        id: "wc_master",
        name: "WC Master khép kín",
        shortLabel: "WC Master",
        note: "Phòng tắm riêng trong Master với vách kính tắm đứng, bàn đá đôi & cửa sổ thoáng",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 8.4,
        my: 5.1,
        mw: 3.0,
        md: 2.5,
      },
      {
        id: "bed2",
        name: "Phòng ngủ 2",
        shortLabel: "Phòng ngủ 2",
        note: "Phòng ngủ 2 đón sáng tự nhiên qua cửa sổ lớn mặt ngoài, bố trí bàn học & tủ âm",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 5.8,
        my: 0,
        mw: 2.6,
        md: 3.7,
      },
      {
        id: "wc_common",
        name: "WC Chung",
        shortLabel: "WC Chung",
        note: "WC chung tiếp cận trực tiếp từ sảnh phân phối, tiện lợi cho khách & Phòng ngủ 2",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 5.8,
        my: 5.1,
        mw: 2.6,
        md: 2.5,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 1.35,
        my: 7.6,
        widthM: 1.0,
        orientation: "h",
        kind: "entry",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-living",
        mx: 2.6,
        my: 6.65,
        widthM: 1.25,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-foyer-kitchen",
        mx: 1.65,
        my: 5.8,
        widthM: 1.25,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "kitchen"],
      },
      {
        id: "door-kitchen-living",
        mx: 2.6,
        my: 5.05,
        widthM: 1.3,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["kitchen", "living"],
      },
      {
        id: "door-kitchen-laundry",
        mx: 1.85,
        my: 1.4,
        widthM: 0.82,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["kitchen", "laundry"],
      },
      {
        id: "door-living-balcony",
        mx: 4.2,
        my: 1.4,
        widthM: 2.3,
        orientation: "h",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "balcony"],
      },
      {
        id: "door-living-corridor",
        mx: 5.8,
        my: 4.4,
        widthM: 1.1,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "corridor"],
      },
      {
        id: "door-corridor-bed2",
        mx: 7.1,
        my: 3.7,
        widthM: 0.86,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["corridor", "bed2"],
      },
      {
        id: "door-corridor-wc-common",
        mx: 7.1,
        my: 5.1,
        widthM: 0.8,
        orientation: "h",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["corridor", "wc_common"],
      },
      {
        id: "door-corridor-master",
        mx: 8.4,
        my: 4.4,
        widthM: 0.9,
        orientation: "v",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["corridor", "master"],
      },
      {
        id: "door-master-wc",
        mx: 9.45,
        my: 5.1,
        widthM: 0.8,
        orientation: "h",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["master", "wc_master"],
      },
    ],
    windows: [
      {
        id: "win-2pn-laundry",
        roomId: "laundry",
        mx: 1.3,
        my: 0,
        lengthM: 1.9,
        sillHeightM: 0.9,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-2pn-balcony",
        roomId: "balcony",
        mx: 4.2,
        my: 0,
        lengthM: 2.7,
        sillHeightM: 0.15,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-2pn-bed2",
        roomId: "bed2",
        mx: 7.1,
        my: 0,
        lengthM: 1.75,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-2pn-master-n",
        roomId: "master",
        mx: 9.9,
        my: 0,
        lengthM: 2.1,
        sillHeightM: 0.25,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-2pn-master-e",
        roomId: "master",
        mx: 11.4,
        my: 2.4,
        lengthM: 2.0,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-2pn-wcm-e",
        roomId: "wc_master",
        mx: 11.4,
        my: 6.35,
        lengthM: 0.85,
        sillHeightM: 1.45,
        headHeightM: 2.25,
        orientation: "v",
        wallSide: "east",
      },
    ],
    fixtures: [
      {
        id: "fx-2p-shoe",
        roomId: "foyer",
        kind: "shoe_cabinet",
        label: "Hệ tủ giày & Tủ kho âm tường",
        spec: "Gỗ óc chó chống ẩm · Đèn LED cảm biến chào đón",
        mx: 0.12,
        my: 5.95,
        mw: 0.45,
        md: 1.45,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-kcounter",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Hệ tủ bếp chữ I đá thạch anh Calacatta",
        spec: "Đá thạch anh nguyên tấm · Phụ kiện Blum giảm chấn",
        mx: 0.1,
        my: 1.55,
        mw: 0.62,
        md: 2.65,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa đôi âm bàn đá",
        spec: "Inox 304 phủ PVD xước mờ · Vòi cảm ứng kéo dây",
        mx: 0.15,
        my: 1.78,
        mw: 0.5,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp từ âm Bosch Series 8 & Hút mùi",
        spec: "3 vùng nấu cảm ứng trượt · Công suất 7.400W",
        mx: 0.15,
        my: 2.95,
        mw: 0.5,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh 2 cánh Inverter 600L",
        spec: "Hệ tủ lạnh âm phẳng mặt gương khói Bosch",
        mx: 0.1,
        my: 4.32,
        mw: 0.72,
        md: 0.74,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-dining",
        roomId: "kitchen",
        kind: "dining_set",
        label: "Bàn ăn đá cẩm thạch 6 ghế",
        spec: "Mặt đá Calacatta tự nhiên 1,65m × 0,85m · Ghế bọc da Ý",
        mx: 1.18,
        my: 2.55,
        mw: 1.18,
        md: 1.75,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-washer",
        roomId: "laundry",
        kind: "washer_dryer",
        label: "Tháp giặt sấy LG WashTower",
        spec: "Giặt hơi nước diệt khuẩn & Sấy bơm nhiệt 10kg/9kg",
        mx: 0.16,
        my: 0.25,
        mw: 0.68,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-lsink",
        roomId: "laundry",
        kind: "sink",
        label: "Chậu rửa phụ khu giặt phơi",
        spec: "Chậu Inox âm kệ kèm giàn phơi thông minh",
        mx: 0.96,
        my: 0.28,
        mw: 0.5,
        md: 0.46,
        rotationDeg: 0,
      },
      {
        id: "fx-2p-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa nỉ Bouclé Ý chữ L",
        spec: "Chuẩn thiết kế Minotti · Đế gỗ óc chó Bắc Mỹ",
        mx: 4.72,
        my: 1.78,
        mw: 0.94,
        md: 1.78,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà đá Travertine nguyên khối",
        spec: "Đá tự nhiên Ý xử lý chống thấm mờ",
        mx: 3.78,
        my: 2.02,
        mw: 0.66,
        md: 1.12,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Hệ kệ TV gỗ óc chó & Smart TV 65\"",
        spec: "Lam gỗ tiêu âm kịch trần · TV OLED 65 inch treo phẳng",
        mx: 2.74,
        my: 1.82,
        mw: 0.4,
        md: 1.65,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-btable",
        roomId: "balcony",
        kind: "coffee_table",
        label: "Bàn trà ngắm cảnh & Tiểu cảnh xanh",
        spec: "Sàn gỗ Teak tự nhiên & Ghế thư giãn ngoài trời",
        mx: 4.82,
        my: 0.32,
        mw: 0.72,
        md: 0.66,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-corridor-cab",
        roomId: "corridor",
        kind: "shoe_cabinet",
        label: "Hệ tủ trang trí âm hốc hành lang",
        spec: "Hốc trưng bày nghệ thuật & đèn rọi tranh 3000K",
        mx: 7.68,
        my: 3.78,
        mw: 0.52,
        md: 0.22,
        rotationDeg: 0,
      },
      {
        id: "fx-2p-mbed",
        roomId: "master",
        kind: "bed_king",
        label: "Giường King bọc da lộn Suite 5 sao",
        spec: "Đệm lò xo túi 2,0m × 2,0m · Vách đầu giường bọc nỉ nhung",
        mx: 9.18,
        my: 1.15,
        mw: 2.05,
        md: 1.9,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-mnight1",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường đá tự nhiên (Bắc)",
        spec: "Đèn thả đầu giường đồng xước ấm áp",
        mx: 10.72,
        my: 0.62,
        mw: 0.48,
        md: 0.44,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-mnight2",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường đá tự nhiên (Nam)",
        spec: "Tích hợp công tắc thông minh hai chiều",
        mx: 10.72,
        my: 3.12,
        mw: 0.48,
        md: 0.44,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-mwardrobe",
        roomId: "master",
        kind: "wardrobe",
        label: "Tủ áo cánh kính khói kịch trần",
        spec: "Hệ nhôm Rimadesio · Cảm biến đèn LED thanh treo",
        mx: 8.52,
        my: 0.2,
        mw: 0.58,
        md: 2.45,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-mdesk",
        roomId: "master",
        kind: "desk_chair",
        label: "Bàn trang điểm & Làm việc Master",
        spec: "Mặt gỗ óc chó kèm gương tròn viền đồng",
        mx: 10.05,
        my: 4.46,
        mw: 1.12,
        md: 0.5,
        rotationDeg: 180,
      },
      {
        id: "fx-2p-wcm-shower",
        roomId: "wc_master",
        kind: "shower_glass",
        label: "Buồng tắm đứng kính 10mm & Sen mưa",
        spec: "Sen tắm âm trần Grohe Đức · Sàn đá Travertine",
        mx: 10.15,
        my: 5.22,
        mw: 1.12,
        md: 1.08,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-wcm-toilet",
        roomId: "wc_master",
        kind: "toilet",
        label: "Bồn cầu treo tường Toto Neorest",
        spec: "Két nước âm tường Geberit Thụy Sĩ",
        mx: 10.55,
        my: 6.72,
        mw: 0.68,
        md: 0.46,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-wcm-vanity",
        roomId: "wc_master",
        kind: "vanity_sink",
        label: "Tủ Lavabo đá cẩm thạch & Gương LED",
        spec: "Chậu rửa Kohler âm bàn · Gương sấy sương chống mờ",
        mx: 8.58,
        my: 6.95,
        mw: 1.35,
        md: 0.52,
        rotationDeg: 180,
      },
      {
        id: "fx-2p-b2bed",
        roomId: "bed2",
        kind: "bed_queen",
        label: "Giường Queen gỗ sồi & Đệm cao cấp",
        spec: "Vải lanh tự nhiên thoáng khí 1,6m × 2,0m",
        mx: 5.95,
        my: 0.72,
        mw: 1.92,
        md: 1.54,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-b2night",
        roomId: "bed2",
        kind: "nightstand",
        label: "Tab đầu giường gỗ sồi",
        spec: "Đèn đọc sách ánh sáng ấm bảo vệ mắt",
        mx: 5.95,
        my: 0.2,
        mw: 0.44,
        md: 0.44,
        rotationDeg: 270,
      },
      {
        id: "fx-2p-b2wardrobe",
        roomId: "bed2",
        kind: "wardrobe",
        label: "Tủ áo âm tường kịch trần",
        spec: "Gỗ An Cường phủ Veneer sồi sáng",
        mx: 7.72,
        my: 2.42,
        mw: 0.56,
        md: 1.14,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-b2desk",
        roomId: "bed2",
        kind: "desk_chair",
        label: "Bàn học / Làm việc cạnh cửa sổ",
        spec: "Đón ánh sáng tự nhiên mặt Bắc không chói",
        mx: 7.45,
        my: 0.16,
        mw: 0.82,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-2p-wcc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Vách kính tắm đứng khép kín",
        spec: "Kính cường lực an toàn · Phụ kiện Inox 304 mờ",
        mx: 5.92,
        my: 6.42,
        mw: 1.08,
        md: 1.05,
        rotationDeg: 0,
      },
      {
        id: "fx-2p-wcc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu 1 khối kháng khuẩn",
        spec: "Xả xoáy êm Tornado · Tiết kiệm nước",
        mx: 7.58,
        my: 6.82,
        mw: 0.68,
        md: 0.45,
        rotationDeg: 90,
      },
      {
        id: "fx-2p-wcc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Bàn đá Lavabo & Gương tròn LED",
        spec: "Đá nhân tạo gốc thạch anh chống thấm ố",
        mx: 7.72,
        my: 5.38,
        mw: 0.54,
        md: 1.05,
        rotationDeg: 90,
      },
    ],
  };
}

function buildCanHo3PnTemplate(): RawArchetypeTemplate {
  // Khung bao 13.2m × 8.4m = 110.88 m² (3PN riêng biệt + 2WC riêng biệt + Bếp đảo + Logia)
  return {
    archetype: "can-ho-3pn",
    archetypeLabel: "Căn hộ 3PN Góc · Bếp đảo & 2WC",
    floorLabel: "Mặt bằng Căn hộ 3PN Góc điển hình",
    baseWidthM: 13.2,
    baseDepthM: 8.4,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Sảnh đón",
        shortLabel: "Sảnh đón",
        note: "Sảnh đón sang trọng lát đá cẩm thạch kèm hệ tủ giày & tủ kho âm tường",
        zone: "entry",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 6.4,
        mw: 2.6,
        md: 2.0,
      },
      {
        id: "kitchen",
        name: "Bếp đảo & Bếp nấu",
        shortLabel: "Bếp đảo",
        note: "Hệ bếp chữ I kết hợp đảo bếp đá Waterfall & cửa ra logia giặt phơi riêng",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 1.5,
        mw: 2.6,
        md: 4.9,
      },
      {
        id: "laundry",
        name: "Logia giặt phơi",
        shortLabel: "Logia giặt",
        note: "Logia giặt sấy độc lập thông gió tự nhiên, tách biệt hoàn toàn khỏi ban công cảnh quan",
        zone: "outdoor",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        isExterior: true,
        mx: 0,
        my: 0,
        mw: 2.6,
        md: 1.5,
      },
      {
        id: "living",
        name: "Phòng khách & Bàn ăn",
        shortLabel: "Khách & Ăn",
        note: "Không gian tiếp khách liên thông bàn ăn 6–8 ghế & ban công toàn cảnh rộng 3,6m",
        zone: "living",
        floorMaterial: "oak_herringbone",
        mx: 2.6,
        my: 1.5,
        mw: 3.6,
        md: 6.9,
      },
      {
        id: "balcony",
        name: "Ban công toàn cảnh",
        shortLabel: "Ban công",
        note: "Ban công Panorama lan can kính Low-E không khung đón trọn tầm nhìn sông/công viên",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 2.6,
        my: 0,
        mw: 3.6,
        md: 1.5,
      },
      {
        id: "corridor",
        name: "Hành lang",
        shortLabel: "Hành lang",
        note: "Hành lang phân khu nghỉ ngơi kết nối trực tiếp 3 phòng ngủ & WC chung",
        zone: "circulation",
        floorMaterial: "oak_herringbone",
        mx: 6.2,
        my: 3.3,
        mw: 3.0,
        md: 2.0,
      },
      {
        id: "master",
        name: "Phòng ngủ Master",
        shortLabel: "PN Master",
        note: "Master Suite căn góc 2 mặt kính tràn, hệ tủ áo kính khói & phòng tắm khép kín",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 9.2,
        my: 0,
        mw: 4.0,
        md: 4.3,
      },
      {
        id: "wc_master",
        name: "WC Master",
        shortLabel: "WC Master",
        note: "Phòng tắm Master chuẩn Spa gồm bồn tắm nằm độc lập, vách kính sen mưa & lavabo đôi",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 11.2,
        my: 4.3,
        mw: 2.0,
        md: 4.1,
      },
      {
        id: "bed2",
        name: "Phòng ngủ 2",
        shortLabel: "Phòng ngủ 2",
        note: "Phòng ngủ 2 mặt thoáng hướng Bắc, đầy đủ giường đôi, tủ áo âm tường & bàn học",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 6.2,
        my: 0,
        mw: 3.0,
        md: 3.3,
      },
      {
        id: "bed3",
        name: "Phòng ngủ 3",
        shortLabel: "Phòng ngủ 3",
        note: "Phòng ngủ 3 cửa sổ lớn hướng Nam, linh hoạt làm phòng trẻ em hoặc phòng làm việc",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 6.2,
        my: 5.3,
        mw: 3.0,
        md: 3.1,
      },
      {
        id: "wc_common",
        name: "WC Chung",
        shortLabel: "WC Chung",
        note: "WC chung cửa vào trực tiếp từ hành lang, có ô thoáng tự nhiên & vách tắm kính riêng",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 9.2,
        my: 4.3,
        mw: 2.0,
        md: 4.1,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 1.35,
        my: 8.4,
        widthM: 1.05,
        orientation: "h",
        kind: "entry",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-living",
        mx: 2.6,
        my: 7.35,
        widthM: 1.35,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-foyer-kitchen",
        mx: 1.65,
        my: 6.4,
        widthM: 1.25,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "kitchen"],
      },
      {
        id: "door-kitchen-living",
        mx: 2.6,
        my: 5.55,
        widthM: 1.45,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["kitchen", "living"],
      },
      {
        id: "door-kitchen-laundry",
        mx: 1.85,
        my: 1.5,
        widthM: 0.84,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["kitchen", "laundry"],
      },
      {
        id: "door-living-balcony",
        mx: 4.4,
        my: 1.5,
        widthM: 2.6,
        orientation: "h",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "balcony"],
      },
      {
        id: "door-living-corridor",
        mx: 6.2,
        my: 4.3,
        widthM: 1.2,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "corridor"],
      },
      {
        id: "door-corridor-bed2",
        mx: 7.55,
        my: 3.3,
        widthM: 0.86,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["corridor", "bed2"],
      },
      {
        id: "door-corridor-bed3",
        mx: 7.55,
        my: 5.3,
        widthM: 0.86,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["corridor", "bed3"],
      },
      {
        id: "door-corridor-master",
        mx: 9.2,
        my: 3.8,
        widthM: 0.82,
        orientation: "v",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["corridor", "master"],
      },
      {
        id: "door-corridor-wcc",
        mx: 9.2,
        my: 4.8,
        widthM: 0.76,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["corridor", "wc_common"],
      },
      {
        id: "door-master-wcm",
        mx: 12.68,
        my: 4.3,
        widthM: 0.78,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["master", "wc_master"],
      },
    ],
    windows: [
      {
        id: "win-3pn-laundry",
        roomId: "laundry",
        mx: 1.3,
        my: 0,
        lengthM: 1.9,
        sillHeightM: 0.9,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-3pn-balcony",
        roomId: "balcony",
        mx: 4.4,
        my: 0,
        lengthM: 3.0,
        sillHeightM: 0.15,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-3pn-bed2",
        roomId: "bed2",
        mx: 7.7,
        my: 0,
        lengthM: 2.0,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-3pn-master-n",
        roomId: "master",
        mx: 11.2,
        my: 0,
        lengthM: 2.6,
        sillHeightM: 0.2,
        headHeightM: 2.55,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-3pn-master-e",
        roomId: "master",
        mx: 13.2,
        my: 2.1,
        lengthM: 2.1,
        sillHeightM: 0.4,
        headHeightM: 2.45,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-3pn-wcm-e",
        roomId: "wc_master",
        mx: 13.2,
        my: 6.35,
        lengthM: 1.0,
        sillHeightM: 1.4,
        headHeightM: 2.3,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-3pn-wcc-s",
        roomId: "wc_common",
        mx: 10.2,
        my: 8.4,
        lengthM: 0.85,
        sillHeightM: 1.45,
        headHeightM: 2.25,
        orientation: "h",
        wallSide: "south",
      },
      {
        id: "win-3pn-bed3-s",
        roomId: "bed3",
        mx: 7.7,
        my: 8.4,
        lengthM: 1.9,
        sillHeightM: 0.5,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "south",
      },
    ],
    fixtures: [
      {
        id: "fx-3p-shoe",
        roomId: "foyer",
        kind: "shoe_cabinet",
        label: "Hệ tủ giày & Tủ áo khoác âm tường",
        spec: "Veneer óc chó · Kệ đá tự nhiên để túi xách & chìa khóa",
        mx: 0.12,
        my: 6.55,
        mw: 0.46,
        md: 1.65,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-kcounter",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Hệ tủ bếp kịch trần mặt đá thạch anh",
        spec: "Đá Calacatta Vicostone · Phụ kiện Blum Servo-Drive",
        mx: 0.1,
        my: 1.65,
        mw: 0.64,
        md: 3.35,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa đôi Blanco Đức & Vòi cảm ứng",
        spec: "Đá Granite kháng khuẩn · Lọc nước uống tại vòi",
        mx: 0.16,
        my: 1.95,
        mw: 0.5,
        md: 0.78,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp từ Miele 4 vùng nấu & Hút mùi âm",
        spec: "Mặt gốm Schott Ceran · Kết nối tự động với máy hút mùi",
        mx: 0.16,
        my: 3.35,
        mw: 0.5,
        md: 0.76,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh French-Door 650L âm hệ tủ",
        spec: "Ngăn đông mềm bảo quản thực phẩm chuẩn Châu Âu",
        mx: 0.1,
        my: 5.15,
        mw: 0.74,
        md: 0.82,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-island",
        roomId: "kitchen",
        kind: "kitchen_island",
        label: "Đảo bếp đá cẩm thạch vát thác nước",
        spec: "Đá tự nhiên Waterfall 2,15m × 0,72m tích hợp quầy điểm tâm",
        mx: 1.48,
        my: 2.55,
        mw: 0.74,
        md: 2.15,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-washer",
        roomId: "laundry",
        kind: "washer_dryer",
        label: "Tháp máy giặt sấy Miele TwinDos",
        spec: "Tự động phân bổ nước giặt & Sấy bơm nhiệt tiết kiệm điện",
        mx: 0.16,
        my: 0.3,
        mw: 0.68,
        md: 0.68,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-lsink",
        roomId: "laundry",
        kind: "sink",
        label: "Chậu sơ chế & Giặt tay Logia",
        spec: "Inox 304 dày 1,2mm kèm tủ hóa chất giặt tẩy",
        mx: 0.98,
        my: 0.32,
        mw: 0.52,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-3p-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa góc chữ L nỉ Bouclé Ý cao cấp",
        spec: "Chuẩn thiết kế Minotti Freeman · Dài 2,85m",
        mx: 5.05,
        my: 1.88,
        mw: 0.98,
        md: 1.38,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà đá Travertine & Gỗ óc chó",
        spec: "Thiết kế 2 tầng mặt đá tự nhiên Ý",
        mx: 4.02,
        my: 1.98,
        mw: 0.68,
        md: 1.05,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Hệ vách TV đá nung kết & OLED 75\"",
        spec: "Đèn LED khe trần & Điều hoà âm trần nối ống gió",
        mx: 2.74,
        my: 1.85,
        mw: 0.4,
        md: 1.65,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-dining",
        roomId: "living",
        kind: "dining_set",
        label: "Bàn ăn đá Calacatta 6–8 ghế",
        spec: "Mặt đá nguyên tấm 2,0m × 0,95m · Đèn thả pha lê đương đại",
        mx: 3.45,
        my: 5.55,
        mw: 1.95,
        md: 1.35,
        rotationDeg: 0,
      },
      {
        id: "fx-3p-btable",
        roomId: "balcony",
        kind: "coffee_table",
        label: "Bộ bàn ghế Lounge ban công",
        spec: "Sàn gỗ Teak Myanmar & Cây xanh nhiệt đới",
        mx: 5.15,
        my: 0.35,
        mw: 0.78,
        md: 0.72,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-cor-cab",
        roomId: "corridor",
        kind: "shoe_cabinet",
        label: "Hệ tủ trưng bày & Lưu trữ âm tường",
        spec: "Kính soi tràn & Kệ trang trí đèn LED 2700K",
        mx: 6.32,
        my: 3.42,
        mw: 0.6,
        md: 0.28,
        rotationDeg: 0,
      },
      {
        id: "fx-3p-mbed",
        roomId: "master",
        kind: "bed_king",
        label: "Giường King Master Suite 2,0m × 2,2m",
        spec: "Đầu giường bọc da Nappa Ý & Lam gỗ óc chó tiêu âm",
        mx: 10.95,
        my: 1.05,
        mw: 2.1,
        md: 1.95,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-mnight1",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường đá tự nhiên (Bắc)",
        spec: "Đèn ngủ pha lê & Cổng sạc USB-C âm",
        mx: 12.56,
        my: 0.5,
        mw: 0.48,
        md: 0.45,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-mnight2",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường đá tự nhiên (Nam)",
        spec: "Công tắc rèm tự động thông minh",
        mx: 12.56,
        my: 3.08,
        mw: 0.48,
        md: 0.45,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-mwardrobe",
        roomId: "master",
        kind: "wardrobe",
        label: "Hệ tủ áo Walk-in cánh kính khói",
        spec: "Khung nhôm Champagne · Đèn LED thanh treo toàn phần",
        mx: 9.34,
        my: 0.2,
        mw: 0.6,
        md: 2.85,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-mdesk",
        roomId: "master",
        kind: "desk_chair",
        label: "Bàn trang điểm & Đọc sách Master",
        spec: "Gỗ óc chó tự nhiên cạnh vách kính hướng Bắc",
        mx: 10.22,
        my: 0.18,
        mw: 1.05,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-3p-wcm-tub",
        roomId: "wc_master",
        kind: "bathtub",
        label: "Bồn tắm nằm độc lập Solid Surface",
        spec: "Đá đúc nguyên khối Kohler 1,65m · Vòi xả sàn mạ đồng PVD",
        mx: 11.38,
        my: 6.58,
        mw: 1.64,
        md: 0.78,
        rotationDeg: 180,
      },
      {
        id: "fx-3p-wcm-shower",
        roomId: "wc_master",
        kind: "shower_glass",
        label: "Vách kính tắm đứng & Sen mưa âm trần",
        spec: "Kính siêu trong 10mm · Sen nhiệt độ Axor Đức",
        mx: 11.32,
        my: 4.45,
        mw: 0.95,
        md: 1.02,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-wcm-toilet",
        roomId: "wc_master",
        kind: "toilet",
        label: "Bồn cầu thông minh Toto Neorest",
        spec: "Khử khuẩn tia UV · Sấy khô & Sưởi ấm tự động",
        mx: 11.34,
        my: 5.68,
        mw: 0.68,
        md: 0.45,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-wcm-vanity",
        roomId: "wc_master",
        kind: "vanity_sink",
        label: "Tủ Lavabo đá cẩm thạch & Gương LED",
        spec: "Chậu rửa âm bàn · Gương cảm ứng chống đọng sương",
        mx: 12.54,
        my: 5.05,
        mw: 0.52,
        md: 1.25,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-b2bed",
        roomId: "bed2",
        kind: "bed_queen",
        label: "Giường Queen Phòng ngủ 2",
        spec: "Khung gỗ sồi tự nhiên 1,6m × 2,0m · Nệm cao su thiên nhiên",
        mx: 6.35,
        my: 0.72,
        mw: 1.95,
        md: 1.56,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-b2night",
        roomId: "bed2",
        kind: "nightstand",
        label: "Tab đầu giường Phòng ngủ 2",
        spec: "Gỗ sồi sáng kèm đèn ngủ đọc sách",
        mx: 6.35,
        my: 0.18,
        mw: 0.44,
        md: 0.44,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-b2ward",
        roomId: "bed2",
        kind: "wardrobe",
        label: "Tủ áo kịch trần Phòng ngủ 2",
        spec: "Hệ cánh mở giảm chấn Hafele",
        mx: 8.5,
        my: 1.15,
        mw: 0.56,
        md: 1.85,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-b2desk",
        roomId: "bed2",
        kind: "desk_chair",
        label: "Bàn học cạnh cửa sổ hướng Bắc",
        spec: "Mặt bàn gỗ sồi chống lóa",
        mx: 8.05,
        my: 0.18,
        mw: 0.98,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-3p-b3bed",
        roomId: "bed3",
        kind: "bed_queen",
        label: "Giường Queen Phòng ngủ 3",
        spec: "Thiết kế hiện đại tối ưu không gian 1,6m × 1,95m",
        mx: 6.35,
        my: 6.08,
        mw: 1.92,
        md: 1.52,
        rotationDeg: 270,
      },
      {
        id: "fx-3p-b3ward",
        roomId: "bed3",
        kind: "wardrobe",
        label: "Tủ áo âm tường Phòng ngủ 3",
        spec: "Gỗ chống ẩm phủ Laminate vân vải",
        mx: 8.5,
        my: 5.55,
        mw: 0.56,
        md: 1.75,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-b3desk",
        roomId: "bed3",
        kind: "desk_chair",
        label: "Bàn làm việc / Đọc sách hướng Nam",
        spec: "Ghế công thái học & Kệ sách treo",
        mx: 7.95,
        my: 7.75,
        mw: 1.05,
        md: 0.48,
        rotationDeg: 180,
      },
      {
        id: "fx-3p-wcc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Buồng tắm đứng kính cường lực",
        spec: "Sen tắm cây nhiệt độ · Thoát sàn dài Inox 304",
        mx: 9.35,
        my: 7.12,
        mw: 1.7,
        md: 1.12,
        rotationDeg: 180,
      },
      {
        id: "fx-3p-wcc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu treo tường két âm",
        spec: "Sứ vệ sinh Kohler kháng khuẩn",
        mx: 10.38,
        my: 6.22,
        mw: 0.68,
        md: 0.45,
        rotationDeg: 90,
      },
      {
        id: "fx-3p-wcc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Tủ Lavabo mặt đá & Gương LED",
        spec: "Đá thạch anh trắng · Tủ nhựa Picomat chịu nước 100%",
        mx: 10.52,
        my: 4.58,
        mw: 0.54,
        md: 1.22,
        rotationDeg: 90,
      },
    ],
  };
}

function buildPenthouseVillaTemplate(propertyType?: PropertyType): RawArchetypeTemplate {
  // Khung bao 15.6m × 9.6m = 149.76 m² (4PN / Biệt thự / Penthouse hạng sang)
  const isVilla = propertyType === "biet-thu";
  return {
    archetype: "penthouse-villa",
    archetypeLabel: isVilla ? "Biệt thự Đơn lập Sân vườn & Hồ bơi" : "Penthouse / Căn hộ 4PN Hạng sang",
    floorLabel: isVilla ? "Mặt bằng Biệt thự & Cảnh quan Hồ bơi" : "Mặt bằng Penthouse / Sky Villa 4PN",
    baseWidthM: 15.6,
    baseDepthM: 9.6,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Sảnh đón lớn",
        shortLabel: "Sảnh đón lớn",
        note: "Sảnh khánh tiết cửa đôi 2 cánh lát đá cẩm thạch hoa văn đối xứng",
        zone: "entry",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 7.6,
        mw: 3.2,
        md: 2.0,
      },
      {
        id: "living",
        name: "Phòng khách lớn & Phòng ăn",
        shortLabel: "Khách lớn & Ăn",
        note: "Không gian đại sảnh thông thoáng kết nối bàn tiệc 8–10 ghế & tầm nhìn hồ bơi/Sky Terrace",
        zone: "living",
        floorMaterial: "travertine_stone",
        mx: 3.2,
        my: 2.0,
        mw: 5.0,
        md: 7.6,
      },
      {
        id: "kitchen",
        name: "Bếp đảo & Bếp ướt",
        shortLabel: "Bếp đảo & Ướt",
        note: "Hệ bếp khô trưng bày đảo đá Waterfall kết hợp khu bếp ướt nấu nướng chuyên biệt",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 3.4,
        mw: 3.2,
        md: 4.2,
      },
      {
        id: "balcony",
        name: isVilla ? "Sân vườn & Hồ bơi riêng" : "Sky Terrace toàn cảnh",
        shortLabel: isVilla ? "Vườn & Hồ bơi" : "Sky Terrace",
        note: isVilla
          ? "Sàn gỗ Teak nghỉ dưỡng & hồ bơi tràn viền muối khoáng riêng biệt"
          : "Sân thượng Sky Terrace kính tràn ngắm trọn đường chân trời thành phố",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 3.2,
        my: 0,
        mw: 5.0,
        md: 2.0,
      },
      {
        id: "corridor",
        name: "Sảnh hành lang riêng tư",
        shortLabel: "Hành lang",
        note: "Trục giao thông sang trọng tách biệt hoàn toàn khu tiếp khách và khu nghỉ ngơi",
        zone: "circulation",
        floorMaterial: "oak_herringbone",
        mx: 8.2,
        my: 3.8,
        mw: 3.2,
        md: 2.0,
      },
      {
        id: "master",
        name: "Master Suite & Tủ áo Walk-in",
        shortLabel: "Master Suite",
        note: "Phòng ngủ Tổng thống tích hợp khu thay đồ Walk-in Closet & góc đọc sách panorama",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 11.4,
        my: 0,
        mw: 4.2,
        md: 4.8,
      },
      {
        id: "wc_master",
        name: "Phòng tắm Spa & Bồn tắm nằm",
        shortLabel: "WC Spa Master",
        note: "Phòng tắm Spa 5 sao gồm bồn tắm đá nguyên khối, buồng tắm sen mưa & bàn Lavabo đôi",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 13.3,
        my: 4.8,
        mw: 2.3,
        md: 4.8,
      },
      {
        id: "bed2",
        name: "Phòng ngủ 2",
        shortLabel: "Phòng ngủ 2",
        note: "Phòng ngủ 2 hướng cảnh quan chính với hệ kính tràn kịch trần",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 8.2,
        my: 0,
        mw: 3.2,
        md: 3.8,
      },
      {
        id: "bed3",
        name: "Phòng ngủ 3",
        shortLabel: "Phòng ngủ 3",
        note: "Phòng ngủ 3 thoáng sáng tự nhiên, bố trí giường đôi & tủ âm kịch trần",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 8.2,
        my: 5.8,
        mw: 3.2,
        md: 3.8,
      },
      {
        id: "bed4",
        name: "Phòng ngủ 4 / Phòng làm việc",
        shortLabel: "PN 4 / Thư phòng",
        note: "Phòng đa năng 2 mặt thoáng vừa có giường nghỉ vừa làm thư phòng yên tĩnh",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 0,
        my: 0,
        mw: 3.2,
        md: 3.4,
      },
      {
        id: "wc_common",
        name: "WC Chung",
        shortLabel: "WC Chung",
        note: "Phòng tắm chung cao cấp phục vụ khách và các phòng ngủ phụ từ hành lang",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 11.4,
        my: 4.8,
        mw: 1.9,
        md: 4.8,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 1.6,
        my: 9.6,
        widthM: 1.3,
        orientation: "h",
        kind: "entry",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-living",
        mx: 3.2,
        my: 8.5,
        widthM: 1.5,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-foyer-kitchen",
        mx: 1.85,
        my: 7.6,
        widthM: 1.3,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "kitchen"],
      },
      {
        id: "door-kitchen-living",
        mx: 3.2,
        my: 5.4,
        widthM: 2.5,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["kitchen", "living"],
      },
      {
        id: "door-living-bed4",
        mx: 3.2,
        my: 2.7,
        widthM: 0.88,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["living", "bed4"],
      },
      {
        id: "door-living-balcony",
        mx: 5.7,
        my: 2.0,
        widthM: 3.4,
        orientation: "h",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "balcony"],
      },
      {
        id: "door-living-corridor",
        mx: 8.2,
        my: 4.8,
        widthM: 1.35,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "corridor"],
      },
      {
        id: "door-corridor-bed2",
        mx: 9.7,
        my: 3.8,
        widthM: 0.88,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["corridor", "bed2"],
      },
      {
        id: "door-corridor-bed3",
        mx: 9.7,
        my: 5.8,
        widthM: 0.88,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["corridor", "bed3"],
      },
      {
        id: "door-corridor-master",
        mx: 11.4,
        my: 4.3,
        widthM: 0.84,
        orientation: "v",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["corridor", "master"],
      },
      {
        id: "door-corridor-wcc",
        mx: 11.4,
        my: 5.3,
        widthM: 0.78,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["corridor", "wc_common"],
      },
      {
        id: "door-master-wcm",
        mx: 15.02,
        my: 4.8,
        widthM: 0.82,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["master", "wc_master"],
      },
    ],
    windows: [
      {
        id: "win-pv-bed4-n",
        roomId: "bed4",
        mx: 1.6,
        my: 0,
        lengthM: 2.0,
        sillHeightM: 0.45,
        headHeightM: 2.5,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-pv-kitchen-w",
        roomId: "kitchen",
        mx: 0,
        my: 5.5,
        lengthM: 1.8,
        sillHeightM: 0.95,
        headHeightM: 2.4,
        orientation: "v",
        wallSide: "west",
      },
      {
        id: "win-pv-balcony",
        roomId: "balcony",
        mx: 5.7,
        my: 0,
        lengthM: 4.2,
        sillHeightM: 0.15,
        headHeightM: 2.6,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-pv-bed2-n",
        roomId: "bed2",
        mx: 9.8,
        my: 0,
        lengthM: 2.1,
        sillHeightM: 0.35,
        headHeightM: 2.5,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-pv-master-n",
        roomId: "master",
        mx: 13.5,
        my: 0,
        lengthM: 2.8,
        sillHeightM: 0.18,
        headHeightM: 2.6,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-pv-master-e",
        roomId: "master",
        mx: 15.6,
        my: 2.3,
        lengthM: 2.4,
        sillHeightM: 0.25,
        headHeightM: 2.55,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-pv-wcm-e",
        roomId: "wc_master",
        mx: 15.6,
        my: 7.2,
        lengthM: 1.4,
        sillHeightM: 1.1,
        headHeightM: 2.4,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-pv-wcc-s",
        roomId: "wc_common",
        mx: 12.35,
        my: 9.6,
        lengthM: 0.85,
        sillHeightM: 1.45,
        headHeightM: 2.25,
        orientation: "h",
        wallSide: "south",
      },
      {
        id: "win-pv-bed3-s",
        roomId: "bed3",
        mx: 9.8,
        my: 9.6,
        lengthM: 2.0,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "h",
        wallSide: "south",
      },
    ],
    fixtures: [
      {
        id: "fx-pv-shoe",
        roomId: "foyer",
        kind: "shoe_cabinet",
        label: "Hệ tủ khánh tiết & Tủ giày Sảnh lớn",
        spec: "Gỗ óc chó Bắc Mỹ kết hợp đá Onyx xuyên sáng",
        mx: 0.14,
        my: 7.76,
        mw: 0.5,
        md: 1.65,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-kcounter",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Hệ tủ bếp ướt & Bếp khô Gaggenau",
        spec: "Đá nung kết Neolith Tây Ban Nha chống trầy xước & nhiệt độ cao",
        mx: 0.12,
        my: 3.55,
        mw: 0.66,
        md: 3.1,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa đôi Workstation Inox 316",
        spec: "Tích hợp thớt gỗ Teak & Vòi lọc nước nóng lạnh tức thì",
        mx: 0.18,
        my: 3.85,
        mw: 0.52,
        md: 0.82,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp từ đa điểm Gaggenau & Hút mùi âm bàn",
        spec: "Đặt nồi tự do toàn vùng nấu · Hút mùi Downdraft nâng hạ",
        mx: 0.18,
        my: 5.2,
        mw: 0.52,
        md: 0.82,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh Sub-Zero & Tủ rượu vang âm",
        spec: "Hệ bảo quản kép chuẩn nhà hàng Michelin",
        mx: 0.12,
        my: 6.72,
        mw: 0.76,
        md: 0.78,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-island",
        roomId: "kitchen",
        kind: "kitchen_island",
        label: "Đảo bếp đá cẩm thạch Calacatta Gold",
        spec: "Đảo đá nguyên khối 2,4m × 0,85m kèm ghế quầy bar da thật",
        mx: 1.72,
        my: 4.25,
        mw: 0.85,
        md: 2.4,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa chữ L Minotti Hamilton cỡ lớn",
        spec: "Nỉ Bouclé & Da thuộc Ý · Kích thước 3,4m × 2,1m",
        mx: 3.55,
        my: 2.55,
        mw: 1.25,
        md: 3.1,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà đôi đá Travertine & Gỗ óc chó",
        spec: "Chế tác thủ công Bespoke 1,5m × 0,9m",
        mx: 5.05,
        my: 3.35,
        mw: 0.88,
        md: 1.45,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Vách đá đối vân Bookmatch & TV 85\"",
        spec: "Hệ loa âm tường Bang & Olufsen tích hợp",
        mx: 7.55,
        my: 2.35,
        mw: 0.45,
        md: 1.25,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-dining",
        roomId: "living",
        kind: "dining_set",
        label: "Bàn tiệc 8–10 ghế đá cẩm thạch nguyên tấm",
        spec: "Dài 2,6m × 1,05m · Đèn chùm pha lê Tiệp Khắc",
        mx: 4.35,
        my: 6.55,
        mw: 2.65,
        md: 1.55,
        rotationDeg: 0,
      },
      {
        id: "fx-pv-pool",
        roomId: "balcony",
        kind: "pool_deck",
        label: isVilla ? "Hồ bơi tràn viền & Ghế tắm nắng Teak" : "Jacuzzi ngoài trời & Sàn gỗ Sky Terrace",
        spec: isVilla
          ? "Điện phân muối khoáng tự nhiên · Đèn sợi quang đáy hồ"
          : "Sàn gỗ Teak chịu nắng mưa & Ghế Lounge nghỉ dưỡng",
        mx: 3.65,
        my: 0.25,
        mw: 4.1,
        md: 1.35,
        rotationDeg: 0,
      },
      {
        id: "fx-pv-cor-cab",
        roomId: "corridor",
        kind: "shoe_cabinet",
        label: "Tủ Console nghệ thuật Sảnh phòng ngủ",
        spec: "Mặt đá Onyx & Đèn hắt tranh âm trần",
        mx: 10.35,
        my: 5.38,
        mw: 0.72,
        md: 0.28,
        rotationDeg: 180,
      },
      {
        id: "fx-pv-mbed",
        roomId: "master",
        kind: "bed_king",
        label: "Giường Emperor King 2,2m × 2,2m",
        spec: "Vách da lộn chần bông & Hệ rèm tự động 2 lớp",
        mx: 13.15,
        my: 1.25,
        mw: 2.2,
        md: 2.05,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-mnight1",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường Master (Bắc)",
        spec: "Mặt đá tự nhiên & Đèn ngủ đồng xước",
        mx: 14.85,
        my: 0.65,
        mw: 0.5,
        md: 0.46,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-mnight2",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường Master (Nam)",
        spec: "Điều khiển kịch bản ánh sáng toàn phòng",
        mx: 14.85,
        my: 3.38,
        mw: 0.5,
        md: 0.46,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-mward",
        roomId: "master",
        kind: "wardrobe",
        label: "Phòng thay đồ Walk-in Closet kính khói",
        spec: "Hệ tủ đảo phụ kiện & Kính trà khung nhôm Rimadesio",
        mx: 11.55,
        my: 0.22,
        mw: 0.64,
        md: 3.45,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-mdesk",
        roomId: "master",
        kind: "desk_chair",
        label: "Bàn trang điểm Bespoke mặt đá",
        spec: "Ghế bọc nhung Ý & Gương trang điểm ánh sáng chuẩn Studio",
        mx: 12.45,
        my: 0.2,
        mw: 1.15,
        md: 0.5,
        rotationDeg: 0,
      },
      {
        id: "fx-pv-wcm-tub",
        roomId: "wc_master",
        kind: "bathtub",
        label: "Bồn tắm đá nguyên khối Freestanding",
        spec: "Đặt cạnh cửa sổ kính ngắm cảnh · Vòi sàn Axor mạ vàng hồng",
        mx: 13.52,
        my: 7.55,
        mw: 1.75,
        md: 0.82,
        rotationDeg: 180,
      },
      {
        id: "fx-pv-wcm-shower",
        roomId: "wc_master",
        kind: "shower_glass",
        label: "Buồng tắm kính Spa & Xông hơi ướt",
        spec: "Sen trần 400mm tích hợp liệu pháp ánh sáng Chromotherapy",
        mx: 13.42,
        my: 4.95,
        mw: 1.05,
        md: 1.15,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-wcm-toilet",
        roomId: "wc_master",
        kind: "toilet",
        label: "Bồn cầu thông minh Toto Neorest NX",
        spec: "Thiết kế điêu khắc liền khối cao cấp nhất của Toto",
        mx: 13.45,
        my: 6.38,
        mw: 0.7,
        md: 0.46,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-wcm-vanity",
        roomId: "wc_master",
        kind: "vanity_sink",
        label: "Bàn đá Lavabo đôi His & Hers",
        spec: "Hai chậu rửa độc lập · Gương LED tràn viền chống mờ",
        mx: 14.88,
        my: 5.35,
        mw: 0.56,
        md: 1.65,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-b2bed",
        roomId: "bed2",
        kind: "bed_queen",
        label: "Giường Queen Phòng ngủ 2",
        spec: "Gỗ sồi Bắc Mỹ & Nệm lò xo túi 1,6m × 2,0m",
        mx: 8.36,
        my: 0.85,
        mw: 2.0,
        md: 1.62,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-b2ward",
        roomId: "bed2",
        kind: "wardrobe",
        label: "Tủ áo kịch trần Phòng ngủ 2",
        spec: "Cánh gỗ Veneer óc chó giảm chấn",
        mx: 10.68,
        my: 1.25,
        mw: 0.58,
        md: 2.1,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-b3bed",
        roomId: "bed3",
        kind: "bed_queen",
        label: "Giường Queen Phòng ngủ 3",
        spec: "Bọc vải lanh tự nhiên cao cấp 1,6m × 2,0m",
        mx: 8.36,
        my: 6.95,
        mw: 2.0,
        md: 1.62,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-b3ward",
        roomId: "bed3",
        kind: "wardrobe",
        label: "Tủ áo âm tường Phòng ngủ 3",
        spec: "Hệ ray trượt êm Hafele Đức",
        mx: 10.68,
        my: 6.15,
        mw: 0.58,
        md: 2.1,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-b4bed",
        roomId: "bed4",
        kind: "bed_queen",
        label: "Giường nghỉ / Daybed Thư phòng",
        spec: "Đa năng cho khách lưu trú hoặc nghỉ trưa",
        mx: 0.16,
        my: 0.72,
        mw: 1.92,
        md: 1.48,
        rotationDeg: 270,
      },
      {
        id: "fx-pv-b4ward",
        roomId: "bed4",
        kind: "wardrobe",
        label: "Hệ tủ sách & Tủ áo kịch trần",
        spec: "Gỗ óc chó kết hợp kệ trưng bày sách",
        mx: 0.18,
        my: 2.68,
        mw: 1.85,
        md: 0.56,
        rotationDeg: 180,
      },
      {
        id: "fx-pv-b4desk",
        roomId: "bed4",
        kind: "desk_chair",
        label: "Bàn làm việc Thư phòng cạnh cửa sổ",
        spec: "Mặt bàn da bò Ý & Ghế làm việc công thái học",
        mx: 2.15,
        my: 0.22,
        mw: 0.88,
        md: 0.52,
        rotationDeg: 0,
      },
      {
        id: "fx-pv-wcc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Buồng tắm đứng kính 10mm",
        spec: "Sen tắm nhiệt độ Hansgrohe",
        mx: 11.52,
        my: 8.22,
        mw: 1.65,
        md: 1.18,
        rotationDeg: 180,
      },
      {
        id: "fx-pv-wcc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu treo tường két âm",
        spec: "Sứ kháng khuẩn Duravit Đức",
        mx: 12.48,
        my: 7.15,
        mw: 0.68,
        md: 0.45,
        rotationDeg: 90,
      },
      {
        id: "fx-pv-wcc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Bàn đá Lavabo & Gương LED",
        spec: "Đá cẩm thạch tự nhiên chống thấm",
        mx: 12.62,
        my: 5.35,
        mw: 0.54,
        md: 1.32,
        rotationDeg: 90,
      },
    ],
  };
}

function buildNhaPhoGroundTemplate(): RawArchetypeTemplate {
  // Nhà phố liền kề Việt Nam 5,6m × 15,2m = 85.12 m²/tầng (Tầng trệt: Gara -> Khách -> Thang & Giếng trời + WC -> Bếp ăn -> Sân sau)
  return {
    archetype: "nha-pho",
    archetypeLabel: "Nhà phố hiện đại Giếng trời",
    floorLabel: "Tầng trệt (Gara · Phòng khách · Bếp ăn · Sân sau)",
    baseWidthM: 15.2,
    baseDepthM: 5.6,
    entranceRoomId: "garage",
    rooms: [
      {
        id: "garage",
        name: "Sân trước / Gara ô tô",
        shortLabel: "Sân / Gara ô tô",
        note: "Sân trước lát đá Granite nhám đỗ vừa ô tô 7 chỗ & xe máy, cổng tự động an ninh",
        zone: "entry",
        floorMaterial: "granite_paver",
        isExterior: true,
        mx: 0,
        my: 0,
        mw: 3.4,
        md: 5.6,
      },
      {
        id: "living",
        name: "Phòng khách",
        shortLabel: "Phòng khách",
        note: "Phòng khách trần cao thoáng rộng nối liền cửa kính 4 cánh mở ra sân trước",
        zone: "living",
        floorMaterial: "travertine_stone",
        mx: 3.4,
        my: 0,
        mw: 3.8,
        md: 5.6,
      },
      {
        id: "stair",
        name: "Cầu thang & Giếng trời",
        shortLabel: "Thang & Giếng trời",
        note: "Cầu thang bản rộng kết hợp giếng trời thông tầng lấy sáng & đối lưu gió tự nhiên",
        zone: "circulation",
        floorMaterial: "travertine_stone",
        mx: 7.2,
        my: 0,
        mw: 2.6,
        md: 3.4,
      },
      {
        id: "wc_common",
        name: "WC Tầng trệt",
        shortLabel: "WC Tầng trệt",
        note: "Phòng vệ sinh tầng trệt bố trí gọn gàng cạnh sảnh thang, đầy đủ sen tắm & lavabo",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 7.2,
        my: 3.4,
        mw: 2.6,
        md: 2.2,
      },
      {
        id: "kitchen",
        name: "Bếp & Phòng ăn",
        shortLabel: "Bếp & Phòng ăn",
        note: "Không gian bếp chữ L rộng rãi kèm bàn ăn gia đình 6 ghế nhìn ra sân vườn sau",
        zone: "kitchen",
        floorMaterial: "travertine_stone",
        mx: 9.8,
        my: 0,
        mw: 3.8,
        md: 5.6,
      },
      {
        id: "laundry",
        name: "Sân sau thoáng gió",
        shortLabel: "Sân sau",
        note: "Khoảng lùi thông tầng phía sau theo quy chuẩn xây dựng giúp thoát mùi bếp & giặt phơi",
        zone: "outdoor",
        floorMaterial: "granite_paver",
        isWetZone: true,
        isExterior: true,
        mx: 13.6,
        my: 0,
        mw: 1.6,
        md: 5.6,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 0,
        my: 2.8,
        widthM: 2.4,
        orientation: "v",
        kind: "entry",
        hingeSide: "start",
        swingSign: 1,
        connects: ["exterior", "garage"],
      },
      {
        id: "door-garage-living",
        mx: 3.4,
        my: 2.8,
        widthM: 2.2,
        orientation: "v",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["garage", "living"],
      },
      {
        id: "door-living-stair",
        mx: 7.2,
        my: 2.55,
        widthM: 1.35,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "stair"],
      },
      {
        id: "door-stair-kitchen",
        mx: 9.8,
        my: 2.55,
        widthM: 1.35,
        orientation: "v",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["stair", "kitchen"],
      },
      {
        id: "door-stair-wc",
        mx: 8.5,
        my: 3.4,
        widthM: 0.78,
        orientation: "h",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["stair", "wc_common"],
      },
      {
        id: "door-kitchen-laundry",
        mx: 13.6,
        my: 2.8,
        widthM: 1.8,
        orientation: "v",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["kitchen", "laundry"],
      },
    ],
    windows: [
      {
        id: "win-np1-backyard",
        roomId: "laundry",
        mx: 15.2,
        my: 2.8,
        lengthM: 2.8,
        sillHeightM: 0.9,
        headHeightM: 2.5,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-np1-skylight",
        roomId: "stair",
        mx: 8.5,
        my: 0,
        lengthM: 1.6,
        sillHeightM: 0.6,
        headHeightM: 2.5,
        orientation: "h",
        wallSide: "north",
      },
    ],
    fixtures: [
      {
        id: "fx-np1-car",
        roomId: "garage",
        kind: "car_sedan",
        label: "Khoang đỗ Ô tô 5–7 chỗ trong nhà",
        spec: "Nền đá Granite chống trượt · Ổ sạc xe điện treo tường",
        mx: 0.42,
        my: 1.45,
        mw: 2.65,
        md: 1.55,
        rotationDeg: 270,
      },
      {
        id: "fx-np1-shoe",
        roomId: "garage",
        kind: "shoe_cabinet",
        label: "Tủ giày & Mũ bảo hiểm âm tường",
        spec: "Gỗ nhựa chống nước 100% tích hợp khe thoáng khí",
        mx: 0.45,
        my: 5.02,
        mw: 1.85,
        md: 0.44,
        rotationDeg: 180,
      },
      {
        id: "fx-np1-sofa",
        roomId: "living",
        kind: "sofa_sectional",
        label: "Sofa da Ý chữ L tiếp khách",
        spec: "Da bò thật nguyên tấm · Bàn giao chuẩn nhà phố hạng sang",
        mx: 3.85,
        my: 0.28,
        mw: 2.65,
        md: 1.05,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-coffee",
        roomId: "living",
        kind: "coffee_table",
        label: "Bàn trà mặt đá tự nhiên",
        spec: "Đá cẩm thạch vân mây kèm thảm dệt thủ công",
        mx: 4.55,
        my: 1.62,
        mw: 1.25,
        md: 0.68,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-tv",
        roomId: "living",
        kind: "tv_console",
        label: "Hệ kệ TV gỗ óc chó & Smart TV 75\"",
        spec: "Vách ốp lam gỗ & Đá xuyên sáng sang trọng",
        mx: 4.15,
        my: 5.05,
        mw: 2.2,
        md: 0.42,
        rotationDeg: 180,
      },
      {
        id: "fx-np1-stair",
        roomId: "stair",
        kind: "staircase",
        label: "Cầu thang gỗ sồi lan can kính & Giếng trời",
        spec: "Mặt bậc gỗ sồi dày 38mm · Đèn LED cảm biến từng bậc thang",
        mx: 7.35,
        my: 0.18,
        mw: 2.3,
        md: 1.58,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-wcc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Khu tắm đứng vách kính",
        spec: "Sen tắm nóng lạnh Inax / Toto cao cấp",
        mx: 7.32,
        my: 4.42,
        mw: 0.98,
        md: 1.02,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-wcc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu 1 khối kháng khuẩn",
        spec: "Sứ tráng men Nano chống bám bẩn",
        mx: 9.02,
        my: 4.98,
        mw: 0.66,
        md: 0.44,
        rotationDeg: 180,
      },
      {
        id: "fx-np1-wcc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Lavabo treo tường & Gương LED",
        spec: "Mặt đá trắng vân mây chống thấm",
        mx: 9.18,
        my: 3.65,
        mw: 0.48,
        md: 0.95,
        rotationDeg: 90,
      },
      {
        id: "fx-np1-kcounter",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Hệ tủ bếp chữ I dài 3,4m kịch trần",
        spec: "Gỗ chống ẩm An Cường · Mặt đá thạch anh trắng",
        mx: 10.05,
        my: 0.14,
        mw: 2.55,
        md: 0.64,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa đôi Inox 304 & Vòi nóng lạnh",
        spec: "Chậu rửa âm bàn chống ồn cao cấp",
        mx: 10.35,
        my: 0.2,
        mw: 0.72,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp từ 3 vùng nấu & Máy hút mùi",
        spec: "Ống thoát mùi dẫn thẳng ra sân sau thoáng khí",
        mx: 11.55,
        my: 0.2,
        mw: 0.72,
        md: 0.48,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh Side-by-Side 600L",
        spec: "Inverter tiết kiệm điện làm đá tự động",
        mx: 12.72,
        my: 0.14,
        mw: 0.74,
        md: 0.7,
        rotationDeg: 0,
      },
      {
        id: "fx-np1-dining",
        roomId: "kitchen",
        kind: "dining_set",
        label: "Bàn ăn gia đình 6 ghế gỗ óc chó",
        spec: "Mặt đá tự nhiên 1,8m × 0,9m nhìn ra tiểu cảnh sân sau",
        mx: 10.75,
        my: 3.55,
        mw: 1.85,
        md: 1.25,
        rotationDeg: 180,
      },
      {
        id: "fx-np1-washer",
        roomId: "laundry",
        kind: "washer_dryer",
        label: "Khu máy giặt sấy & Giàn phơi sân sau",
        spec: "Có mái kính lấy sáng che mưa tự động",
        mx: 14.32,
        my: 0.35,
        mw: 0.68,
        md: 0.68,
        rotationDeg: 90,
      },
      {
        id: "fx-np1-bsink",
        roomId: "laundry",
        kind: "sink",
        label: "Vòi rửa & Chậu sơ chế sân sau",
        spec: "Thuận tiện chăm sóc cây cảnh & vệ sinh sân vườn",
        mx: 14.45,
        my: 4.65,
        mw: 0.56,
        md: 0.52,
        rotationDeg: 90,
      },
    ],
  };
}

function buildNhaPhoUpperTemplate(totalFloors: number): RawArchetypeTemplate {
  // Tầng lầu điển hình Nhà phố 5,6m × 15,2m = 85.12 m² (Ban công mặt tiền -> PN Master + WC Master -> Sảnh thang Giếng trời -> PN sau + WC Chung)
  return {
    archetype: "nha-pho",
    archetypeLabel: "Nhà phố hiện đại Giếng trời",
    floorLabel: `Tầng lầu điển hình (Tầng 2–${Math.max(2, totalFloors)}: 2 Phòng ngủ · 2 WC riêng)`,
    baseWidthM: 15.2,
    baseDepthM: 5.6,
    entranceRoomId: "stair",
    rooms: [
      {
        id: "balcony",
        name: "Ban công mặt tiền",
        shortLabel: "Ban công",
        note: "Ban công kính cường lực vươn ra mặt tiền kèm bồn cây xanh chắn nắng Tây",
        zone: "outdoor",
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        mx: 0,
        my: 0,
        mw: 1.5,
        md: 5.6,
      },
      {
        id: "master",
        name: "Phòng ngủ Master mặt tiền",
        shortLabel: "PN Master trước",
        note: "Phòng ngủ Master rộng thoáng mở ra ban công mặt tiền, tích hợp tủ áo lớn & WC riêng",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 1.5,
        my: 0,
        mw: 5.7,
        md: 3.6,
      },
      {
        id: "wc_master",
        name: "WC Master",
        shortLabel: "WC Master",
        note: "Phòng tắm khép kín trong Master đầy đủ bồn tắm nằm, vách kính sen mưa & lavabo đá",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 1.5,
        my: 3.6,
        mw: 5.7,
        md: 2.0,
      },
      {
        id: "stair",
        name: "Sảnh thang & Giếng trời",
        shortLabel: "Sảnh thang",
        note: "Sảnh tầng ngập tràn ánh sáng tự nhiên từ mái kính giếng trời trung tâm",
        zone: "circulation",
        floorMaterial: "oak_herringbone",
        mx: 7.2,
        my: 0,
        mw: 2.8,
        md: 5.6,
      },
      {
        id: "bed2",
        name: "Phòng ngủ sau",
        shortLabel: "Phòng ngủ sau",
        note: "Phòng ngủ phía sau yên tĩnh đón gió mát từ khoảng thông tầng sân sau",
        zone: "bedroom",
        floorMaterial: "oak_herringbone",
        mx: 10.0,
        my: 0,
        mw: 5.2,
        md: 3.6,
      },
      {
        id: "wc_common",
        name: "WC Chung",
        shortLabel: "WC Chung",
        note: "Phòng tắm tầng lầu tiếp cận thuận tiện từ sảnh thang, có cửa sổ thông gió mặt sau",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 10.0,
        my: 3.6,
        mw: 5.2,
        md: 2.0,
      },
    ],
    doors: [
      {
        id: "door-stair-arrival",
        mx: 8.6,
        my: 5.6,
        widthM: 1.2,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "stair"],
      },
      {
        id: "door-stair-master",
        mx: 7.2,
        my: 2.65,
        widthM: 0.9,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["stair", "master"],
      },
      {
        id: "door-master-balcony",
        mx: 1.5,
        my: 1.8,
        widthM: 2.1,
        orientation: "v",
        kind: "sliding",
        hingeSide: "start",
        swingSign: 1,
        connects: ["master", "balcony"],
      },
      {
        id: "door-master-wcm",
        mx: 5.85,
        my: 3.6,
        widthM: 0.82,
        orientation: "h",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["master", "wc_master"],
      },
      {
        id: "door-stair-bed2",
        mx: 10.0,
        my: 2.65,
        widthM: 0.9,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["stair", "bed2"],
      },
      {
        id: "door-stair-wcc",
        mx: 10.0,
        my: 4.55,
        widthM: 0.8,
        orientation: "v",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["stair", "wc_common"],
      },
    ],
    windows: [
      {
        id: "win-np2-balcony",
        roomId: "balcony",
        mx: 0,
        my: 2.8,
        lengthM: 4.2,
        sillHeightM: 0.15,
        headHeightM: 2.55,
        orientation: "v",
        wallSide: "west",
      },
      {
        id: "win-np2-bed2-e",
        roomId: "bed2",
        mx: 15.2,
        my: 1.8,
        lengthM: 2.0,
        sillHeightM: 0.45,
        headHeightM: 2.45,
        orientation: "v",
        wallSide: "east",
      },
      {
        id: "win-np2-wcc-e",
        roomId: "wc_common",
        mx: 15.2,
        my: 4.6,
        lengthM: 0.9,
        sillHeightM: 1.4,
        headHeightM: 2.25,
        orientation: "v",
        wallSide: "east",
      },
    ],
    fixtures: [
      {
        id: "fx-np2-btable",
        roomId: "balcony",
        kind: "coffee_table",
        label: "Bàn trà sáng & Bồn cây mặt tiền",
        spec: "Gỗ Teak ngoài trời & Hệ tưới nhỏ giọt tự động",
        mx: 0.35,
        my: 4.15,
        mw: 0.78,
        md: 0.85,
        rotationDeg: 270,
      },
      {
        id: "fx-np2-mbed",
        roomId: "master",
        kind: "bed_king",
        label: "Giường King Phòng ngủ Master trước",
        spec: "Đầu giường bọc da Ý 2,0m × 2,0m · Rèm tự động 2 lớp",
        mx: 3.15,
        my: 0.25,
        mw: 1.95,
        md: 2.05,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-mnight",
        roomId: "master",
        kind: "nightstand",
        label: "Tab đầu giường gỗ óc chó",
        spec: "Đèn ngủ ấm 2700K tích hợp sạc không dây",
        mx: 2.55,
        my: 0.25,
        mw: 0.46,
        md: 0.46,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-mward",
        roomId: "master",
        kind: "wardrobe",
        label: "Hệ tủ áo cánh kính khói dài 2,6m",
        spec: "Kính trà khung nhôm mạ Anode · Đèn LED thanh treo",
        mx: 5.55,
        my: 0.2,
        mw: 1.45,
        md: 0.58,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-mdesk",
        roomId: "master",
        kind: "desk_chair",
        label: "Bàn trang điểm & Đọc sách mặt tiền",
        spec: "Cạnh cửa kính ban công đón ánh sáng tự nhiên",
        mx: 2.05,
        my: 2.95,
        mw: 1.15,
        md: 0.5,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcm-tub",
        roomId: "wc_master",
        kind: "bathtub",
        label: "Bồn tắm nằm thư giãn Master",
        spec: "Acrylic ngọc trai giữ nhiệt Kohler 1,65m",
        mx: 1.72,
        my: 4.58,
        mw: 1.65,
        md: 0.78,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcm-shower",
        roomId: "wc_master",
        kind: "shower_glass",
        label: "Buồng tắm kính cường lực 10mm",
        spec: "Sen tắm mưa nhiệt độ Hansgrohe",
        mx: 3.62,
        my: 4.38,
        mw: 1.05,
        md: 1.05,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcm-toilet",
        roomId: "wc_master",
        kind: "toilet",
        label: "Bồn cầu thông minh Toto",
        spec: "Tự động xả xoáy & Khử mùi Ozone",
        mx: 4.92,
        my: 4.78,
        mw: 0.48,
        md: 0.68,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcm-vanity",
        roomId: "wc_master",
        kind: "vanity_sink",
        label: "Bàn đá Lavabo & Gương LED",
        spec: "Đá thạch anh trắng vân mây",
        mx: 3.55,
        my: 3.72,
        mw: 1.35,
        md: 0.5,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-stair",
        roomId: "stair",
        kind: "staircase",
        label: "Cầu thang thông tầng & Khoảng sáng Giếng trời",
        spec: "Lan can kính cường lực tay vịn gỗ óc chó",
        mx: 7.45,
        my: 0.25,
        mw: 2.3,
        md: 1.65,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-b2bed",
        roomId: "bed2",
        kind: "bed_queen",
        label: "Giường Queen Phòng ngủ sau",
        spec: "Gỗ sồi tự nhiên 1,6m × 2,0m thoáng mát",
        mx: 11.65,
        my: 0.25,
        mw: 1.68,
        md: 2.0,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-b2ward",
        roomId: "bed2",
        kind: "wardrobe",
        label: "Tủ áo kịch trần Phòng ngủ sau",
        spec: "Veneer sồi sáng chống ẩm",
        mx: 10.2,
        my: 0.2,
        mw: 1.25,
        md: 0.58,
        rotationDeg: 0,
      },
      {
        id: "fx-np2-b2desk",
        roomId: "bed2",
        kind: "desk_chair",
        label: "Bàn làm việc cạnh cửa sổ sân sau",
        spec: "Đón ánh sáng dịu và gió đối lưu",
        mx: 13.85,
        my: 2.95,
        mw: 1.1,
        md: 0.5,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Vách kính tắm đứng WC Chung",
        spec: "Kính cường lực 10mm · Sen cây Inox 304",
        mx: 13.85,
        my: 3.75,
        mw: 1.12,
        md: 1.02,
        rotationDeg: 90,
      },
      {
        id: "fx-np2-wcc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Bồn cầu 1 khối kháng khuẩn",
        spec: "Sứ vệ sinh Toto cao cấp",
        mx: 12.65,
        my: 4.78,
        mw: 0.48,
        md: 0.66,
        rotationDeg: 180,
      },
      {
        id: "fx-np2-wcc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Tủ Lavabo & Gương sấy sương",
        spec: "Đá nhân tạo gốc thạch anh",
        mx: 11.05,
        my: 4.95,
        mw: 1.25,
        md: 0.5,
        rotationDeg: 180,
      },
    ],
  };
}

function buildVanPhongTemplate(): RawArchetypeTemplate {
  // Văn phòng thương mại Hạng A/B 14.0m × 8.6m = 120.40 m²
  return {
    archetype: "van-phong",
    archetypeLabel: "Văn phòng Thương mại Hạng A",
    floorLabel: "Mặt bằng Nội thất Văn phòng Tiêu chuẩn Hạng A",
    baseWidthM: 14.0,
    baseDepthM: 8.6,
    entranceRoomId: "foyer",
    rooms: [
      {
        id: "foyer",
        name: "Quầy Lễ tân & Sảnh chờ",
        shortLabel: "Lễ tân & Chờ",
        note: "Quầy lễ tân đá cẩm thạch nhận diện thương hiệu kèm sofa đón tiếp đối tác",
        zone: "entry",
        floorMaterial: "travertine_stone",
        mx: 0,
        my: 5.6,
        mw: 5.8,
        md: 3.0,
      },
      {
        id: "living",
        name: "Không gian làm việc mở (Open-Space)",
        shortLabel: "Open-Space",
        note: "Sàn nâng kỹ thuật hoàn thiện thảm tiêu âm, bố trí cụm module làm việc 16–24 nhân sự",
        zone: "workspace",
        floorMaterial: "carpet_tile",
        mx: 4.4,
        my: 0,
        mw: 6.4,
        md: 5.6,
      },
      {
        id: "boardroom",
        name: "Phòng họp kính 12 chỗ",
        shortLabel: "Phòng họp 12 chỗ",
        note: "Vách kính cách âm 2 lớp tích hợp rèm sáo nhôm & hệ thống họp trực tuyến 4K",
        zone: "workspace",
        floorMaterial: "carpet_tile",
        mx: 0,
        my: 0,
        mw: 4.4,
        md: 5.6,
      },
      {
        id: "director",
        name: "Phòng Giám đốc",
        shortLabel: "Phòng Giám đốc",
        note: "Phòng điều hành góc 2 mặt kính Curtain-Wall tầm nhìn Panorama kèm sofa tiếp khách riêng",
        zone: "workspace",
        floorMaterial: "oak_herringbone",
        mx: 10.8,
        my: 0,
        mw: 3.2,
        md: 5.6,
      },
      {
        id: "kitchen",
        name: "Pantry & Lounge",
        shortLabel: "Pantry & Lounge",
        note: "Quầy cà phê, tủ lạnh đôi, máy lọc nước & bàn bar thư giãn tái tạo năng lượng",
        zone: "kitchen",
        floorMaterial: "oak_herringbone",
        mx: 5.8,
        my: 5.6,
        mw: 3.8,
        md: 3.0,
      },
      {
        id: "wc_common",
        name: "Khu WC & Kỹ thuật",
        shortLabel: "WC & Kỹ thuật",
        note: "Khu vệ sinh tiêu chuẩn cao ốc văn phòng & tủ rack Server / kỹ thuật điện nhẹ",
        zone: "wet",
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        mx: 9.6,
        my: 5.6,
        mw: 4.4,
        md: 3.0,
      },
    ],
    doors: [
      {
        id: "door-entry",
        mx: 2.6,
        my: 8.6,
        widthM: 1.6,
        orientation: "h",
        kind: "entry",
        hingeSide: "start",
        swingSign: -1,
        connects: ["exterior", "foyer"],
      },
      {
        id: "door-foyer-living",
        mx: 5.1,
        my: 5.6,
        widthM: 1.2,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "living"],
      },
      {
        id: "door-foyer-boardroom",
        mx: 2.2,
        my: 5.6,
        widthM: 0.96,
        orientation: "h",
        kind: "swing",
        hingeSide: "start",
        swingSign: -1,
        connects: ["foyer", "boardroom"],
      },
      {
        id: "door-living-boardroom",
        mx: 4.4,
        my: 4.2,
        widthM: 0.96,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: -1,
        connects: ["living", "boardroom"],
      },
      {
        id: "door-living-director",
        mx: 10.8,
        my: 4.3,
        widthM: 0.92,
        orientation: "v",
        kind: "swing",
        hingeSide: "end",
        swingSign: 1,
        connects: ["living", "director"],
      },
      {
        id: "door-living-pantry",
        mx: 7.7,
        my: 5.6,
        widthM: 1.4,
        orientation: "h",
        kind: "open",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "kitchen"],
      },
      {
        id: "door-living-wc",
        mx: 10.2,
        my: 5.6,
        widthM: 0.84,
        orientation: "h",
        kind: "swing",
        hingeSide: "start",
        swingSign: 1,
        connects: ["living", "wc_common"],
      },
    ],
    windows: [
      {
        id: "win-vp-board-n",
        roomId: "boardroom",
        mx: 2.2,
        my: 0,
        lengthM: 3.4,
        sillHeightM: 0.15,
        headHeightM: 2.65,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-vp-board-w",
        roomId: "boardroom",
        mx: 0,
        my: 2.8,
        lengthM: 3.8,
        sillHeightM: 0.15,
        headHeightM: 2.65,
        orientation: "v",
        wallSide: "west",
      },
      {
        id: "win-vp-open-n",
        roomId: "living",
        mx: 7.6,
        my: 0,
        lengthM: 5.2,
        sillHeightM: 0.15,
        headHeightM: 2.65,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-vp-dir-n",
        roomId: "director",
        mx: 12.4,
        my: 0,
        lengthM: 2.4,
        sillHeightM: 0.15,
        headHeightM: 2.65,
        orientation: "h",
        wallSide: "north",
      },
      {
        id: "win-vp-dir-e",
        roomId: "director",
        mx: 14.0,
        my: 2.6,
        lengthM: 3.6,
        sillHeightM: 0.15,
        headHeightM: 2.65,
        orientation: "v",
        wallSide: "east",
      },
    ],
    fixtures: [
      {
        id: "fx-vp-recep",
        roomId: "foyer",
        kind: "reception_desk",
        label: "Quầy Lễ tân đá cẩm thạch & Logo phát sáng",
        spec: "Đá trắng vân mây kết hợp lam gỗ óc chó dài 2,4m",
        mx: 1.45,
        my: 6.35,
        mw: 2.35,
        md: 0.78,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-wait-sofa",
        roomId: "foyer",
        kind: "sofa_sectional",
        label: "Sofa chờ đối tác bọc da bò Ý",
        spec: "Khu vực Lounge tiếp đón khách VIP",
        mx: 0.25,
        my: 6.25,
        mw: 0.85,
        md: 1.95,
        rotationDeg: 270,
      },
      {
        id: "fx-vp-wait-table",
        roomId: "foyer",
        kind: "coffee_table",
        label: "Bàn trà sảnh lễ tân",
        spec: "Mặt kính cường lực chân inox mạ PVD",
        mx: 4.35,
        my: 7.55,
        mw: 0.95,
        md: 0.62,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pod1",
        roomId: "living",
        kind: "workstation_pod",
        label: "Cụm bàn làm việc 6 chỗ (Pod A)",
        spec: "Bàn nâng hạ thông minh · Vách tiêu âm nỉ & ghế Ergonomic",
        mx: 4.85,
        my: 0.75,
        mw: 2.45,
        md: 1.45,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-pod2",
        roomId: "living",
        kind: "workstation_pod",
        label: "Cụm bàn làm việc 6 chỗ (Pod B)",
        spec: "Ổ điện âm bàn tích hợp mạng LAN Cat6A tốc độ cao",
        mx: 7.85,
        my: 0.75,
        mw: 2.45,
        md: 1.45,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-pod3",
        roomId: "living",
        kind: "workstation_pod",
        label: "Cụm bàn làm việc 6 chỗ (Pod C)",
        spec: "Đèn treo tuyến tính chống chói chuẩn văn phòng 500 Lux",
        mx: 4.85,
        my: 2.85,
        mw: 2.45,
        md: 1.45,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-pod4",
        roomId: "living",
        kind: "workstation_pod",
        label: "Cụm bàn làm việc 6 chỗ (Pod D)",
        spec: "Tủ Locker cá nhân đồng bộ dưới gầm bàn",
        mx: 7.85,
        my: 2.85,
        mw: 2.45,
        md: 1.45,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-conf",
        roomId: "boardroom",
        kind: "conference_table",
        label: "Bàn họp lớn 12 ghế da xoay",
        spec: "Gỗ óc chó nguyên tấm 3,4m × 1,35m tích hợp hộp cáp HDMI/USB-C",
        mx: 1.35,
        my: 1.15,
        mw: 1.75,
        md: 3.35,
        rotationDeg: 270,
      },
      {
        id: "fx-vp-board-tv",
        roomId: "boardroom",
        kind: "tv_console",
        label: "Màn hình hội nghị tương tác 86\" 4K",
        spec: "Camera AI tự động đóng khung người phát biểu & Micro đa hướng",
        mx: 1.25,
        my: 0.2,
        mw: 1.95,
        md: 0.38,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-dir-desk",
        roomId: "director",
        kind: "desk_chair",
        label: "Bàn Giám đốc điều hành chữ L",
        spec: "Bọc da bò Ý kết hợp gỗ óc chó & Ghế da lưng cao Herman Miller",
        mx: 11.22,
        my: 1.05,
        mw: 1.78,
        md: 0.92,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-dir-ward",
        roomId: "director",
        kind: "wardrobe",
        label: "Hệ tủ hồ sơ & Kệ cúp lưu niệm kịch trần",
        spec: "Kính khói khung nhôm đen mờ tích hợp đèn LED",
        mx: 13.28,
        my: 0.35,
        mw: 0.56,
        md: 2.65,
        rotationDeg: 90,
      },
      {
        id: "fx-vp-dir-sofa",
        roomId: "director",
        kind: "sofa_sectional",
        label: "Sofa tiếp khách riêng Giám đốc",
        spec: "Da thuộc màu Cognac sang trọng",
        mx: 11.65,
        my: 3.35,
        mw: 1.65,
        md: 0.85,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pantry-cnt",
        roomId: "kitchen",
        kind: "kitchen_counter",
        label: "Quầy Pantry đá thạch anh & Máy pha Espresso",
        spec: "Tủ ly cốc âm tường & Hệ thống lọc nước RO nóng lạnh",
        mx: 6.05,
        my: 7.78,
        mw: 2.45,
        md: 0.64,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pantry-sink",
        roomId: "kitchen",
        kind: "sink",
        label: "Chậu rửa Pantry Inox 304",
        spec: "Vòi rửa cổ cao kèm bình xà phòng âm",
        mx: 6.32,
        my: 7.86,
        mw: 0.62,
        md: 0.48,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pantry-stove",
        roomId: "kitchen",
        kind: "induction_stove",
        label: "Bếp hâm nóng Domino âm quầy Pantry",
        spec: "Phục vụ hâm nóng trà & tiệc nhẹ doanh nghiệp",
        mx: 7.35,
        my: 7.86,
        mw: 0.56,
        md: 0.48,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pantry-fridge",
        roomId: "kitchen",
        kind: "fridge_double",
        label: "Tủ lạnh đôi Pantry 580L",
        spec: "Ngăn mát dung tích lớn cho nhân sự văn phòng",
        mx: 8.65,
        my: 7.72,
        mw: 0.76,
        md: 0.7,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-pantry-table",
        roomId: "kitchen",
        kind: "dining_set",
        label: "Bàn Bar Lounge & Ghế cao",
        spec: "Không gian trao đổi nhanh & nghỉ trưa",
        mx: 6.35,
        my: 6.25,
        mw: 1.65,
        md: 0.88,
        rotationDeg: 0,
      },
      {
        id: "fx-vp-wc-toilet",
        roomId: "wc_common",
        kind: "toilet",
        label: "Buồng vệ sinh khép kín Nam / Nữ",
        spec: "Vách ngăn Compact HPL chịu nước & Thiết bị Toto cảm ứng",
        mx: 12.95,
        my: 7.82,
        mw: 0.72,
        md: 0.52,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-wc-vanity",
        roomId: "wc_common",
        kind: "vanity_sink",
        label: "Bàn đá Lavabo đôi vòi cảm ứng",
        spec: "Máy sấy tay tốc độ cao Dyson Airblade",
        mx: 10.95,
        my: 7.9,
        mw: 1.55,
        md: 0.54,
        rotationDeg: 180,
      },
      {
        id: "fx-vp-wc-shower",
        roomId: "wc_common",
        kind: "shower_glass",
        label: "Buồng tắm đứng Executive & Tủ kỹ thuật",
        spec: "Tiện ích chuẩn văn phòng xanh LEED Gold cho nhân sự đạp xe/tập gym",
        mx: 12.75,
        my: 5.82,
        mw: 1.05,
        md: 1.05,
        rotationDeg: 90,
      },
    ],
  };
}

function computeWallSpans(
  rooms: BlueprintRoom[],
  doors: BlueprintDoor[],
  widthM: number,
  depthM: number,
  originX: number,
  originY: number,
  pxPerMeter: number,
): BlueprintWallSpan[] {
  const EPS = 0.02;

  // Gom các đoạn tường ngang (y cố định) và tường dọc (x cố định) không trùng lặp
  interface RawEdge {
    orientation: "h" | "v";
    coord: number; // my cho "h", mx cho "v"
    start: number;
    end: number;
  }

  const rawEdges: RawEdge[] = [];
  for (const r of rooms) {
    const x1 = r.mx;
    const x2 = round2(r.mx + r.mw);
    const y1 = r.my;
    const y2 = round2(r.my + r.md);
    rawEdges.push({ orientation: "h", coord: y1, start: x1, end: x2 });
    rawEdges.push({ orientation: "h", coord: y2, start: x1, end: x2 });
    rawEdges.push({ orientation: "v", coord: x1, start: y1, end: y2 });
    rawEdges.push({ orientation: "v", coord: x2, start: y1, end: y2 });
  }

  // Gộp các đoạn thẳng cùng phương, cùng toạ độ và nối tiếp/chồng lấp nhau
  const mergedEdges: RawEdge[] = [];
  for (const orient of ["h", "v"] as const) {
    const bucket = rawEdges.filter((e) => e.orientation === orient);
    const groups: { coord: number; intervals: [number, number][] }[] = [];
    for (const edge of bucket) {
      const existing = groups.find((g) => Math.abs(g.coord - edge.coord) < EPS);
      if (existing) {
        existing.intervals.push([edge.start, edge.end]);
      } else {
        groups.push({ coord: edge.coord, intervals: [[edge.start, edge.end]] });
      }
    }

    for (const g of groups) {
      g.intervals.sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const [s, e] of g.intervals) {
        const last = merged[merged.length - 1];
        if (!last || s > last[1] + EPS) {
          merged.push([s, e]);
        } else {
          last[1] = Math.max(last[1], e);
        }
      }
      for (const [s, e] of merged) {
        mergedEdges.push({ orientation: orient, coord: g.coord, start: s, end: e });
      }
    }
  }

  // Trừ khoảng mở của toàn bộ cửa trên từng đoạn tường để tạo lỗ mở cửa chuẩn CAD & 3D
  const spans: BlueprintWallSpan[] = [];
  for (const edge of mergedEdges) {
    const isExterior =
      edge.orientation === "h"
        ? Math.abs(edge.coord) < EPS || Math.abs(edge.coord - depthM) < EPS
        : Math.abs(edge.coord) < EPS || Math.abs(edge.coord - widthM) < EPS;

    const matchingDoors = doors.filter((d) => {
      if (d.orientation !== edge.orientation) return false;
      const doorCoord = d.orientation === "h" ? d.my : d.mx;
      const doorCenter = d.orientation === "h" ? d.mx : d.my;
      return (
        Math.abs(doorCoord - edge.coord) < 0.06 &&
        doorCenter >= edge.start - EPS &&
        doorCenter <= edge.end + EPS
      );
    });

    let segments: [number, number][] = [[edge.start, edge.end]];
    for (const d of matchingDoors) {
      const center = d.orientation === "h" ? d.mx : d.my;
      const cutStart = center - d.widthM / 2;
      const cutEnd = center + d.widthM / 2;
      const next: [number, number][] = [];
      for (const [s, e] of segments) {
        if (cutEnd <= s + EPS || cutStart >= e - EPS) {
          next.push([s, e]);
        } else {
          if (cutStart - s > 0.04) next.push([s, cutStart]);
          if (e - cutEnd > 0.04) next.push([cutEnd, e]);
        }
      }
      segments = next;
    }

    for (const [s, e] of segments) {
      if (e - s < 0.04) continue;
      if (edge.orientation === "h") {
        const mx1 = round2(s);
        const my1 = round2(edge.coord);
        const mx2 = round2(e);
        const my2 = round2(edge.coord);
        spans.push({
          mx1,
          my1,
          mx2,
          my2,
          x1: round2(originX + mx1 * pxPerMeter),
          y1: round2(originY + my1 * pxPerMeter),
          x2: round2(originX + mx2 * pxPerMeter),
          y2: round2(originY + my2 * pxPerMeter),
          isExterior,
          orientation: "h",
        });
      } else {
        const mx1 = round2(edge.coord);
        const my1 = round2(s);
        const mx2 = round2(edge.coord);
        const my2 = round2(e);
        spans.push({
          mx1,
          my1,
          mx2,
          my2,
          x1: round2(originX + mx1 * pxPerMeter),
          y1: round2(originY + my1 * pxPerMeter),
          x2: round2(originX + mx2 * pxPerMeter),
          y2: round2(originY + my2 * pxPerMeter),
          isExterior,
          orientation: "v",
        });
      }
    }
  }

  return spans;
}

/**
 * Sinh hồ sơ thiết kế kỹ thuật BIM/CAD 2D & 3D chuẩn thực tế thị trường Việt Nam.
 * Đảm bảo 100% phòng liên thông qua hệ cửa thực tế, cửa sổ chỉ nằm trên tường bao ngoài,
 * phân tách rạch ròi từng phòng ngủ & từng phòng vệ sinh, đầy đủ thiết bị nội thất công năng.
 */
export function generateArchitecturalBlueprint(input: BlueprintInput): ArchitecturalBlueprint {
  const totalArea = Math.max(20, input.area || 65);
  const archetype = resolveBlueprintArchetype(input);
  const totalFloors =
    archetype === "nha-pho"
      ? Math.max(2, input.floors ?? 3)
      : Math.max(1, input.floors ?? 1);
  const floorLevel =
    archetype === "nha-pho"
      ? input.floorLevel === 2
        ? 2
        : 1
      : 1;

  let tpl: RawArchetypeTemplate;
  switch (archetype) {
    case "studio":
      tpl = buildStudioTemplate();
      break;
    case "can-ho-1pn":
      tpl = buildCanHo1PnTemplate();
      break;
    case "can-ho-2pn":
      tpl = buildCanHo2PnTemplate();
      break;
    case "can-ho-3pn":
      tpl = buildCanHo3PnTemplate();
      break;
    case "penthouse-villa":
      tpl = buildPenthouseVillaTemplate(input.propertyType);
      break;
    case "nha-pho":
      tpl = floorLevel === 2 ? buildNhaPhoUpperTemplate(totalFloors) : buildNhaPhoGroundTemplate();
      break;
    case "van-phong":
      tpl = buildVanPhongTemplate();
      break;
  }

  // Diện tích sàn mỗi tầng để tính kích thước mét thực tế hợp lý
  const effectiveFloorArea =
    archetype === "nha-pho"
      ? Math.min(totalArea, Math.max(55, Math.min(130, totalArea / Math.min(totalFloors, 2.5))))
      : input.propertyType === "biet-thu" && (input.floors ?? 1) >= 2
        ? Math.min(totalArea, Math.max(110, totalArea / Math.min(input.floors ?? 2, 2.2)))
        : totalArea;

  const tplBaseArea = tpl.baseWidthM * tpl.baseDepthM;
  const metricScale = Math.max(0.76, Math.min(1.48, Math.sqrt(effectiveFloorArea / tplBaseArea)));

  const widthM = round2(tpl.baseWidthM * metricScale);
  const depthM = round2(tpl.baseDepthM * metricScale);

  // Tỷ lệ đồng nhất (uniform aspect scale) để cung tròn mở cửa & thiết bị không bao giờ méo
  const innerSvgW = SVG_WIDTH - SVG_PAD_X * 2;
  const innerSvgH = SVG_HEIGHT - SVG_PAD_Y * 2;
  const pxPerMeter = round2(Math.min(innerSvgW / widthM, innerSvgH / depthM));
  const originX = round2((SVG_WIDTH - widthM * pxPerMeter) / 2);
  const originY = round2((SVG_HEIGHT - depthM * pxPerMeter) / 2);

  // Với mặt bằng tầng đơn của nhà nhiều tầng (nhà phố / biệt thự >= 2 tầng), phân bổ diện tích phòng
  // theo sàn tầng (`effectiveFloorArea`) để diện tích phòng khớp toán học với kích thước thông thuỷ (`widthM × lengthM`).
  const targetFloorArea = effectiveFloorArea < totalArea ? round1(effectiveFloorArea) : totalArea;
  const rawGeoSum = tpl.rooms.reduce((acc, r) => acc + r.mw * r.md, 0);
  let allocatedArea = 0;

  const rooms: BlueprintRoom[] = tpl.rooms.map((r, idx) => {
    const share = (r.mw * r.md) / rawGeoSum;
    const areaM2 =
      idx === tpl.rooms.length - 1
        ? round1(targetFloorArea - allocatedArea)
        : round1(targetFloorArea * share);
    allocatedArea = round1(allocatedArea + areaM2);

    const mx = round2(r.mx * metricScale);
    const my = round2(r.my * metricScale);
    const mxEnd =
      Math.abs(r.mx + r.mw - tpl.baseWidthM) < 0.001 ? widthM : round2((r.mx + r.mw) * metricScale);
    const myEnd =
      Math.abs(r.my + r.md - tpl.baseDepthM) < 0.001 ? depthM : round2((r.my + r.md) * metricScale);
    const mw = round2(mxEnd - mx);
    const md = round2(myEnd - my);

    const sx1 = round2(originX + mx * pxPerMeter);
    const sy1 = round2(originY + my * pxPerMeter);
    const sx2 = round2(originX + mxEnd * pxPerMeter);
    const sy2 = round2(originY + myEnd * pxPerMeter);

    return {
      id: r.id,
      name: r.name,
      shortLabel: r.shortLabel,
      areaM2,
      widthM: Math.max(0.8, round1(Math.min(mw, md))),
      lengthM: Math.max(1.0, round1(Math.max(mw, md))),
      note: r.note,
      zone: r.zone,
      floorMaterial: r.floorMaterial,
      isWetZone: Boolean(r.isWetZone),
      isExterior: Boolean(r.isExterior),
      mx,
      my,
      mw,
      md,
      x: sx1,
      y: sy1,
      w: round2(sx2 - sx1),
      h: round2(sy2 - sy1),
    };
  });

  const doors: BlueprintDoor[] = tpl.doors.map((d) => {
    const mx =
      Math.abs(d.mx - tpl.baseWidthM) < 0.001
        ? widthM
        : Math.abs(d.mx) < 0.001
          ? 0
          : round2(d.mx * metricScale);
    const my =
      Math.abs(d.my - tpl.baseDepthM) < 0.001
        ? depthM
        : Math.abs(d.my) < 0.001
          ? 0
          : round2(d.my * metricScale);
    // Giữ kích thước cửa trong ngưỡng nhân trắc học thực tế khi căn hộ thu nhỏ/phóng to
    const scaledDoorW = d.widthM * Math.min(metricScale, 1.12);
    const minW = d.kind === "sliding" || d.kind === "open" ? 0.95 : 0.72;
    const maxW = d.kind === "sliding" ? 3.8 : d.kind === "open" ? 2.8 : d.kind === "entry" ? 2.6 : 1.05;
    const widthMVal = round2(Math.max(minW, Math.min(maxW, scaledDoorW)));

    return {
      id: d.id,
      mx,
      my,
      widthM: widthMVal,
      x: round2(originX + mx * pxPerMeter),
      y: round2(originY + my * pxPerMeter),
      width: round2(widthMVal * pxPerMeter),
      orientation: d.orientation,
      kind: d.kind,
      hingeSide: d.hingeSide,
      swingSign: d.swingSign,
      connects: d.connects,
    };
  });

  const windows: BlueprintWindow[] = tpl.windows.map((w) => {
    const mx =
      w.wallSide === "west"
        ? 0
        : w.wallSide === "east"
          ? widthM
          : round2(w.mx * metricScale);
    const my =
      w.wallSide === "north"
        ? 0
        : w.wallSide === "south"
          ? depthM
          : round2(w.my * metricScale);
    const lengthMVal = round2(w.lengthM * metricScale);

    return {
      id: w.id,
      roomId: w.roomId,
      mx,
      my,
      lengthM: lengthMVal,
      x: round2(originX + mx * pxPerMeter),
      y: round2(originY + my * pxPerMeter),
      length: round2(lengthMVal * pxPerMeter),
      sillHeightM: w.sillHeightM,
      headHeightM: w.headHeightM,
      orientation: w.orientation,
      wallSide: w.wallSide,
    };
  });

  const fixtures: BlueprintFixture[] = tpl.fixtures.map((f) => {
    const mx = round2(f.mx * metricScale);
    const my = round2(f.my * metricScale);
    const mw = round2(f.mw * metricScale);
    const md = round2(f.md * metricScale);
    return {
      id: f.id,
      roomId: f.roomId,
      kind: f.kind,
      label: f.label,
      spec: f.spec,
      mx,
      my,
      mw,
      md,
      x: round2(originX + mx * pxPerMeter),
      y: round2(originY + my * pxPerMeter),
      w: round2(mw * pxPerMeter),
      h: round2(md * pxPerMeter),
      rotationDeg: f.rotationDeg,
    };
  });

  const wallSpans = computeWallSpans(rooms, doors, widthM, depthM, originX, originY, pxPerMeter);

  return {
    archetype,
    archetypeLabel: tpl.archetypeLabel,
    floorLevel,
    totalFloors,
    floorLabel: tpl.floorLabel,
    floorAreaM2: round1(targetFloorArea),
    totalAreaM2: round1(totalArea),
    widthM,
    depthM,
    svgWidth: SVG_WIDTH,
    svgHeight: SVG_HEIGHT,
    originX,
    originY,
    pxPerMeter,
    entranceRoomId: tpl.entranceRoomId,
    rooms,
    doors,
    windows,
    fixtures,
    wallSpans,
  };
}

/**
 * Sinh sơ đồ mặt bằng 2D tương thích ngược 100% cho các module hiện có.
 * Tổng diện tích các không gian trên tầng khớp đúng diện tích sàn tầng (`floorAreaM2`, sai số làm tròn ≤ 0,2 m²).
 */
export function generateFloorPlan(input: {
  area: number;
  bedrooms: number;
  bathrooms: number;
  propertyType?: PropertyType;
  floors?: number;
  floorLevel?: number;
}): FloorRoom[] {
  return generateArchitecturalBlueprint(input).rooms;
}

/* ============================================================================
 * Custom Uploaded 2D Blueprint Helpers:
 * - rebuildFixturesForCustomRooms() (client-safe reactive fixture builder)
 * - sanitizeCustomBlueprint() (strict runtime schema & bounds sanitizer)
 * ============================================================================ */

const VALID_ARCHETYPES = new Set<BlueprintArchetype>([
  "studio",
  "can-ho-1pn",
  "can-ho-2pn",
  "can-ho-3pn",
  "penthouse-villa",
  "nha-pho",
  "van-phong",
]);

const VALID_ZONES = new Set<BlueprintZone>([
  "entry",
  "living",
  "kitchen",
  "bedroom",
  "wet",
  "outdoor",
  "circulation",
  "workspace",
]);

const VALID_FLOOR_MATERIALS = new Set<BlueprintFloorMaterial>([
  "oak_herringbone",
  "travertine_stone",
  "porcelain_wet",
  "teak_deck",
  "granite_paver",
  "carpet_tile",
]);

const VALID_FIXTURE_KINDS = new Set<BlueprintFixtureKind>([
  "shoe_cabinet",
  "sofa_sectional",
  "coffee_table",
  "tv_console",
  "dining_set",
  "kitchen_counter",
  "kitchen_island",
  "sink",
  "induction_stove",
  "fridge_double",
  "washer_dryer",
  "bed_king",
  "bed_queen",
  "wardrobe",
  "nightstand",
  "desk_chair",
  "toilet",
  "vanity_sink",
  "shower_glass",
  "bathtub",
  "staircase",
  "car_sedan",
  "pool_deck",
  "reception_desk",
  "workstation_pod",
  "conference_table",
]);

const VALID_DOOR_KINDS = new Set<BlueprintDoor["kind"]>(["entry", "swing", "sliding", "open"]);
const VALID_WALL_SIDES = new Set<BlueprintWindow["wallSide"]>(["north", "south", "east", "west"]);
const VALID_WALL_SENSITIVITIES = new Set<BlueprintWallSensitivity>([
  "auto",
  "bold-cad",
  "light-lines",
  "autocad-gray",
]);
const MAX_BLUEPRINT_LEVELS = 6;

export function getZoneDefaults(zone: BlueprintZone): {
  floorMaterial: BlueprintFloorMaterial;
  isWetZone: boolean;
  isExterior: boolean;
  defaultNote: string;
} {
  switch (zone) {
    case "living":
      return {
        floorMaterial: "oak_herringbone",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Không gian sinh hoạt chung trích xuất từ bản vẽ gốc, bố trí sofa & kệ TV tỷ lệ thực",
      };
    case "bedroom":
      return {
        floorMaterial: "oak_herringbone",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Phòng ngủ riêng tư với sàn gỗ sồi, giường ngủ & tủ áo âm tường tối ưu lối đi",
      };
    case "kitchen":
      return {
        floorMaterial: "travertine_stone",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Khu bếp nấu & bàn ăn lát đá Travertine dễ vệ sinh, đầy đủ chậu rửa, bếp từ & tủ lạnh",
      };
    case "wet":
      return {
        floorMaterial: "porcelain_wet",
        isWetZone: true,
        isExterior: false,
        defaultNote: "Phòng tắm – WC lát gạch Porcelain chống trượt, phân khu khô – ướt tách biệt",
      };
    case "outdoor":
      return {
        floorMaterial: "teak_deck",
        isWetZone: true,
        isExterior: true,
        defaultNote: "Ban công / Logia thoáng sáng lát gỗ Teak ngoài trời kèm vị trí máy giặt sấy",
      };
    case "workspace":
      return {
        floorMaterial: "carpet_tile",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Không gian làm việc / đa năng yên tĩnh với sàn tiêu âm và bàn làm việc chuẩn công thái học",
      };
    case "entry":
      return {
        floorMaterial: "travertine_stone",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Sảnh đón tách biệt tạo khoảng đệm riêng tư, tích hợp tủ giày sát tường",
      };
    case "circulation":
    default:
      return {
        floorMaterial: "travertine_stone",
        isWetZone: false,
        isExterior: false,
        defaultNote: "Hành lang giao thông kết nối liền mạch các không gian công năng",
      };
  }
}

export function deriveShortRoomLabel(name: string): string {
  const clean = name.trim();
  if (!clean) return "Phòng";
  const abbreviated = clean
    .replace(/^Phòng ngủ\s+/i, "PN ")
    .replace(/^Phòng tắm\s*(?:[&–-]\s*)?WC\b\s*/i, "WC ")
    .replace(/^Phòng tắm\s*/i, "WC ")
    .replace(/^Nhà vệ sinh\s*(?:[&–-]\s*)?(?:WC\b\s*)?/i, "WC ")
    .replace(/^Phòng vệ sinh\s*(?:[&–-]\s*)?(?:WC\b\s*)?/i, "WC ")
    .replace(/^Phòng làm việc/i, "Làm việc")
    .replace(/^Khu vực\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (abbreviated.length <= 16) return abbreviated;
  return `${abbreviated.slice(0, 15).trim()}…`;
}

export function computeSvgTransform(widthM: number, depthM: number): {
  svgWidth: number;
  svgHeight: number;
  pxPerMeter: number;
  originX: number;
  originY: number;
} {
  const safeW = Math.max(2, widthM);
  const safeD = Math.max(2, depthM);
  const innerSvgW = SVG_WIDTH - SVG_PAD_X * 2;
  const innerSvgH = SVG_HEIGHT - SVG_PAD_Y * 2;
  const pxPerMeter = round2(Math.min(innerSvgW / safeW, innerSvgH / safeD));
  const originX = round2((SVG_WIDTH - safeW * pxPerMeter) / 2);
  const originY = round2((SVG_HEIGHT - safeD * pxPerMeter) / 2);
  return {
    svgWidth: SVG_WIDTH,
    svgHeight: SVG_HEIGHT,
    pxPerMeter,
    originX,
    originY,
  };
}

export function buildWallSpansFromCustomWalls(
  customWalls: BlueprintWallSegment[],
  originX: number,
  originY: number,
  pxPerMeter: number,
): BlueprintWallSpan[] {
  return customWalls
    .filter((seg) => Math.hypot(seg.x2M - seg.x1M, seg.y2M - seg.y1M) >= 0.06)
    .map((seg) => {
      const dx = Math.abs(seg.x2M - seg.x1M);
      const dy = Math.abs(seg.y2M - seg.y1M);
      const orientation: "h" | "v" = dx >= dy ? "h" : "v";
      const mx1 = round2(orientation === "h" ? Math.min(seg.x1M, seg.x2M) : seg.x1M);
      const mx2 = round2(orientation === "h" ? Math.max(seg.x1M, seg.x2M) : seg.x2M);
      const my1 = round2(orientation === "v" ? Math.min(seg.y1M, seg.y2M) : seg.y1M);
      const my2 = round2(orientation === "v" ? Math.max(seg.y1M, seg.y2M) : seg.y2M);
      return {
        mx1,
        my1,
        mx2,
        my2,
        x1: round2(originX + mx1 * pxPerMeter),
        y1: round2(originY + my1 * pxPerMeter),
        x2: round2(originX + mx2 * pxPerMeter),
        y2: round2(originY + my2 * pxPerMeter),
        isExterior: Boolean(seg.isExterior),
        orientation,
      };
    });
}

interface MetricRect {
  mx: number;
  my: number;
  mw: number;
  md: number;
}

/**
 * Tính diện tích đa giác 2D (m²) theo công thức Shoelace.
 */
export function computePolygonAreaM2(polygon: BlueprintPoint2D[]): number {
  if (!polygon || polygon.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function pointOnSegment(
  p: BlueprintPoint2D,
  a: BlueprintPoint2D,
  b: BlueprintPoint2D,
  eps = 1e-4,
): boolean {
  const cross = (p.y - a.y) * (b.x - a.x) - (p.x - a.x) * (b.y - a.y);
  const segLen = Math.hypot(b.x - a.x, b.y - a.y);
  if (segLen < eps) return Math.hypot(p.x - a.x, p.y - a.y) <= eps;
  if (Math.abs(cross) > eps * segLen) return false;
  const dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
  return dot >= -eps * segLen && dot <= segLen * segLen + eps * segLen;
}

/**
 * Kiểm tra điểm 2D nằm bên trong hoặc trên biên đa giác (ray-casting).
 */
export function pointInPolygon(
  pt: BlueprintPoint2D,
  polygon: BlueprintPoint2D[],
  includeBoundary = true,
): boolean {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    if (includeBoundary && pointOnSegment(pt, a, b, 1e-3)) {
      return true;
    }
    const intersects =
      a.y > pt.y !== b.y > pt.y &&
      pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y + 1e-12) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function segmentIntersectsRectInterior(
  a: BlueprintPoint2D,
  b: BlueprintPoint2D,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): boolean {
  const EPS = 1e-3;
  const x0 = minX + EPS;
  const y0 = minY + EPS;
  const x1 = maxX - EPS;
  const y1 = maxY - EPS;
  if (x1 <= x0 || y1 <= y0) return false;
  if (Math.max(a.x, b.x) <= x0 || Math.min(a.x, b.x) >= x1) return false;
  if (Math.max(a.y, b.y) <= y0 || Math.min(a.y, b.y) >= y1) return false;

  // Liang-Barsky clipping against strictly shrunk interior box
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q <= 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t1 > t0 + 1e-4;
}

/**
 * Tìm hình chữ nhật trục-căn (axis-aligned) LỚN NHẤT nằm hoàn toàn bên trong `polygon`.
 * Dùng để đặt nội thất 3D & nhãn phòng an toàn tuyệt đối trong phòng chữ L hoặc phòng ôm hốc WC!
 */
export function computeLargestInscribedRect(
  polygon: BlueprintPoint2D[] | undefined,
  fallback: MetricRect,
): MetricRect {
  if (!polygon || polygon.length < 3) return fallback;

  const xsSet = new Set<number>();
  const ysSet = new Set<number>();
  for (const pt of polygon) {
    xsSet.add(round2(pt.x));
    ysSet.add(round2(pt.y));
  }
  const xs = Array.from(xsSet).sort((a, b) => a - b);
  const ys = Array.from(ysSet).sort((a, b) => a - b);
  if (xs.length < 2 || ys.length < 2) return fallback;

  const cols = xs.length - 1;
  const rows = ys.length - 1;

  // Kiểm tra từng ô lưới cơ sở có nằm trọn trong polygon hay không
  const cellIn = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const y0 = ys[r];
    const y1 = ys[r + 1];
    if (y1 - y0 < 0.02) continue;
    const cy = (y0 + y1) / 2;
    for (let c = 0; c < cols; c++) {
      const x0 = xs[c];
      const x1 = xs[c + 1];
      if (x1 - x0 < 0.02) continue;
      const cx = (x0 + x1) / 2;
      if (!pointInPolygon({ x: cx, y: cy }, polygon, false)) continue;

      let crossesEdge = false;
      for (let i = 0; i < polygon.length; i++) {
        const pa = polygon[i];
        const pb = polygon[(i + 1) % polygon.length];
        if (segmentIntersectsRectInterior(pa, pb, x0, y0, x1, y1)) {
          crossesEdge = true;
          break;
        }
      }
      if (!crossesEdge) {
        cellIn[r * cols + c] = 1;
      }
    }
  }

  // Prefix sum đếm số ô NGOÀI đa giác để kiểm tra hình chữ nhật bất kỳ trong O(1)
  const stride = cols + 1;
  const badPref = new Int32Array((rows + 1) * stride);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bad = cellIn[r * cols + c] ? 0 : 1;
      badPref[(r + 1) * stride + (c + 1)] =
        bad +
        badPref[r * stride + (c + 1)] +
        badPref[(r + 1) * stride + c] -
        badPref[r * stride + c];
    }
  }

  let bestArea = 0;
  let bestMinSide = 0;
  let bestRect: MetricRect | null = null;

  for (let r1 = 0; r1 < rows; r1++) {
    for (let r2 = r1 + 1; r2 <= rows; r2++) {
      const h = ys[r2] - ys[r1];
      if (h < 0.35) continue;
      for (let c1 = 0; c1 < cols; c1++) {
        for (let c2 = c1 + 1; c2 <= cols; c2++) {
          const badCount =
            badPref[r2 * stride + c2] -
            badPref[r1 * stride + c2] -
            badPref[r2 * stride + c1] +
            badPref[r1 * stride + c1];
          if (badCount > 0) continue;
          const w = xs[c2] - xs[c1];
          if (w < 0.35) continue;
          const area = w * h;
          const minSide = Math.min(w, h);
          if (
            area > bestArea + 0.04 ||
            (Math.abs(area - bestArea) <= 0.04 && minSide > bestMinSide)
          ) {
            bestArea = area;
            bestMinSide = minSide;
            bestRect = {
              mx: round2(xs[c1]),
              my: round2(ys[r1]),
              mw: round2(w),
              md: round2(h),
            };
          }
        }
      }
    }
  }

  return bestRect ?? fallback;
}

function rectInsidePolygon(rect: MetricRect, polygon: BlueprintPoint2D[]): boolean {
  const inset = Math.min(0.03, rect.mw * 0.1, rect.md * 0.1);
  const x0 = rect.mx + inset;
  const y0 = rect.my + inset;
  const x1 = rect.mx + rect.mw - inset;
  const y1 = rect.my + rect.md - inset;
  const cx = rect.mx + rect.mw / 2;
  const cy = rect.my + rect.md / 2;
  const samples: BlueprintPoint2D[] = [
    { x: cx, y: cy },
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  for (const pt of samples) {
    if (!pointInPolygon(pt, polygon, true)) return false;
  }
  for (let i = 0; i < polygon.length; i++) {
    if (segmentIntersectsRectInterior(polygon[i], polygon[(i + 1) % polygon.length], x0, y0, x1, y1)) {
      return false;
    }
  }
  return true;
}

function rectsOverlap(a: MetricRect, b: MetricRect, margin = 0.05): boolean {
  return (
    a.mx < b.mx + b.mw + margin &&
    a.mx + a.mw + margin > b.mx &&
    a.my < b.my + b.md + margin &&
    a.my + a.md + margin > b.my
  );
}

type WallSide = "north" | "south" | "east" | "west";

function rankSolidWalls(room: BlueprintRoom, doors: BlueprintDoor[]): WallSide[] {
  const sides: WallSide[] = ["north", "south", "west", "east"];
  const scored = sides.map((side) => {
    const length = side === "north" || side === "south" ? room.mw : room.md;
    let penalty = 0;
    for (const d of doors) {
      if (side === "north" && d.orientation === "h" && Math.abs(d.my - room.my) < 0.25) {
        if (d.mx >= room.mx - 0.2 && d.mx <= room.mx + room.mw + 0.2) penalty += d.widthM + 0.6;
      } else if (side === "south" && d.orientation === "h" && Math.abs(d.my - (room.my + room.md)) < 0.25) {
        if (d.mx >= room.mx - 0.2 && d.mx <= room.mx + room.mw + 0.2) penalty += d.widthM + 0.6;
      } else if (side === "west" && d.orientation === "v" && Math.abs(d.mx - room.mx) < 0.25) {
        if (d.my >= room.my - 0.2 && d.my <= room.my + room.md + 0.2) penalty += d.widthM + 0.6;
      } else if (side === "east" && d.orientation === "v" && Math.abs(d.mx - (room.mx + room.mw)) < 0.25) {
        if (d.my >= room.my - 0.2 && d.my <= room.my + room.md + 0.2) penalty += d.widthM + 0.6;
      }
    }
    return { side, score: length - penalty * 1.4 };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.side);
}

function oppositeWall(side: WallSide): WallSide {
  switch (side) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "west":
      return "east";
    case "east":
      return "west";
  }
}

function wallToRotation(side: WallSide): 0 | 90 | 180 | 270 {
  switch (side) {
    case "north":
      return 0;
    case "east":
      return 90;
    case "south":
      return 180;
    case "west":
      return 270;
  }
}

/**
 * Đặt fixture theo tường đích (tự xoay kích thước theo hướng tường) đảm bảo nằm gọn trong phòng.
 */
function placeAgainstWall(
  room: BlueprintRoom,
  side: WallSide,
  frontWidth: number,
  depthFromWall: number,
  pad: number,
  alongRatio = 0.5,
): { mx: number; my: number; mw: number; md: number; rotationDeg: 0 | 90 | 180 | 270 } {
  const rot = wallToRotation(side);
  if (side === "north" || side === "south") {
    const availW = Math.max(0.24, room.mw - pad * 2);
    const availD = Math.max(0.24, room.md - pad * 2);
    const mw = round2(Math.min(frontWidth, availW));
    const md = round2(Math.min(depthFromWall, availD));
    const mx = round2(room.mx + pad + (availW - mw) * Math.max(0, Math.min(1, alongRatio)));
    const my = round2(side === "north" ? room.my + pad : room.my + room.md - pad - md);
    return { mx, my, mw, md, rotationDeg: rot };
  }
  const availH = Math.max(0.24, room.md - pad * 2);
  const availW = Math.max(0.24, room.mw - pad * 2);
  const md = round2(Math.min(frontWidth, availH));
  const mw = round2(Math.min(depthFromWall, availW));
  const my = round2(room.my + pad + (availH - md) * Math.max(0, Math.min(1, alongRatio)));
  const mx = round2(side === "west" ? room.mx + pad : room.mx + room.mw - pad - mw);
  return { mx, my, mw, md, rotationDeg: rot };
}

function rebuildFloorGeometry(input: {
  widthM: number;
  depthM: number;
  rooms: BlueprintRoom[];
  doors: BlueprintDoor[];
  windows: BlueprintWindow[];
  customWalls?: BlueprintWallSegment[];
}): {
  svgWidth: number;
  svgHeight: number;
  pxPerMeter: number;
  originX: number;
  originY: number;
  rooms: BlueprintRoom[];
  doors: BlueprintDoor[];
  windows: BlueprintWindow[];
  fixtures: BlueprintFixture[];
  wallSpans: BlueprintWallSpan[];
} {
  const { svgWidth, svgHeight, pxPerMeter, originX, originY } = computeSvgTransform(
    input.widthM,
    input.depthM,
  );

  const updatedRooms: BlueprintRoom[] = input.rooms.map((room) => {
    const defaults = getZoneDefaults(room.zone);
    const cleanName = room.name.trim() || "Phòng chức năng";
    const shortLabel = deriveShortRoomLabel(cleanName);
    const sx1 = round2(originX + room.mx * pxPerMeter);
    const sy1 = round2(originY + room.my * pxPerMeter);
    const sx2 = round2(originX + (room.mx + room.mw) * pxPerMeter);
    const sy2 = round2(originY + (room.my + room.md) * pxPerMeter);

    return {
      ...room,
      name: cleanName,
      shortLabel,
      floorMaterial: defaults.floorMaterial,
      isWetZone: defaults.isWetZone,
      isExterior: defaults.isExterior,
      note: defaults.defaultNote,
      widthM: Math.max(0.6, round1(Math.min(room.mw, room.md))),
      lengthM: Math.max(0.8, round1(Math.max(room.mw, room.md))),
      x: sx1,
      y: sy1,
      w: Math.max(8, round2(sx2 - sx1)),
      h: Math.max(8, round2(sy2 - sy1)),
    };
  });

  const fixtures: BlueprintFixture[] = [];
  let fxSeq = 1;

  for (const room of updatedRooms) {
    const safeBox = computeLargestInscribedRect(room.polygon, {
      mx: room.mx,
      my: room.my,
      mw: room.mw,
      md: room.md,
    });
    const placeRoom: BlueprintRoom = {
      ...room,
      mx: safeBox.mx,
      my: safeBox.my,
      mw: safeBox.mw,
      md: safeBox.md,
    };

    const pad = Math.min(0.14, Math.min(placeRoom.mw, placeRoom.md) * 0.08);
    const innerLeft = placeRoom.mx + pad;
    const innerRight = placeRoom.mx + placeRoom.mw - pad;
    const innerTop = placeRoom.my + pad;
    const innerBottom = placeRoom.my + placeRoom.md - pad;

    if (innerRight - innerLeft < 0.55 || innerBottom - innerTop < 0.55) {
      continue;
    }

    // Vùng giữ khoảng trống cánh cửa để không đặt nội thất chặn lối ra vào
    const roomDoors = input.doors.filter(
      (d) =>
        d.connects.includes(room.id) ||
        (d.mx >= placeRoom.mx - 0.2 &&
          d.mx <= placeRoom.mx + placeRoom.mw + 0.2 &&
          d.my >= placeRoom.my - 0.2 &&
          d.my <= placeRoom.my + placeRoom.md + 0.2),
    );
    const doorClearances: MetricRect[] = roomDoors.map((d) => {
      const span = Math.max(0.75, Math.min(1.5, d.widthM * 0.92));
      const depth = 0.78;
      if (d.orientation === "h") {
        return {
          mx: d.mx - span / 2,
          my: d.my - depth,
          mw: span,
          md: depth * 2,
        };
      }
      return {
        mx: d.mx - depth,
        my: d.my - span / 2,
        mw: depth * 2,
        md: span,
      };
    });

    const placedSolid: MetricRect[] = [];

    const tryAddFixture = (
      spec: {
        kind: BlueprintFixtureKind;
        label: string;
        desc: string;
        mx: number;
        my: number;
        mw: number;
        md: number;
        rotationDeg: 0 | 90 | 180 | 270;
      },
      opts?: { allowOverlapParent?: boolean; relaxDoorCheck?: boolean },
    ): BlueprintFixture | null => {
      const rect: MetricRect = {
        mx: round2(spec.mx),
        my: round2(spec.my),
        mw: round2(spec.mw),
        md: round2(spec.md),
      };
      if (rect.mw < 0.24 || rect.md < 0.24) return null;
      if (
        rect.mx < innerLeft - 0.02 ||
        rect.my < innerTop - 0.02 ||
        rect.mx + rect.mw > innerRight + 0.02 ||
        rect.my + rect.md > innerBottom + 0.02
      ) {
        return null;
      }
      if (room.polygon && room.polygon.length >= 3 && !rectInsidePolygon(rect, room.polygon)) {
        return null;
      }
      if (!opts?.relaxDoorCheck && !opts?.allowOverlapParent) {
        if (doorClearances.some((dc) => rectsOverlap(rect, dc, 0.02))) {
          return null;
        }
      }
      if (!opts?.allowOverlapParent) {
        if (placedSolid.some((p) => rectsOverlap(rect, p, 0.05))) {
          return null;
        }
        placedSolid.push(rect);
      }

      const item: BlueprintFixture = {
        id: `fx-custom-${room.id}-${fxSeq++}`,
        roomId: room.id,
        kind: spec.kind,
        label: spec.label,
        spec: spec.desc,
        mx: rect.mx,
        my: rect.my,
        mw: rect.mw,
        md: rect.md,
        x: round2(originX + rect.mx * pxPerMeter),
        y: round2(originY + rect.my * pxPerMeter),
        w: round2(rect.mw * pxPerMeter),
        h: round2(rect.md * pxPerMeter),
        rotationDeg: spec.rotationDeg,
      };
      fixtures.push(item);
      return item;
    };

    const tryOnRankedWalls = (
      walls: WallSide[],
      frontW: number,
      depth: number,
      kind: BlueprintFixtureKind,
      label: string,
      desc: string,
      ratios: number[] = [0.5, 0.2, 0.8],
      allowRelaxFallback = false,
    ): { fx: BlueprintFixture; wall: WallSide } | null => {
      for (const relax of allowRelaxFallback ? [false, true] : [false]) {
        for (const wall of walls) {
          for (const ratio of ratios) {
            const p = placeAgainstWall(placeRoom, wall, frontW, depth, pad, ratio);
            const fx = tryAddFixture(
              { kind, label, desc, ...p },
              { relaxDoorCheck: relax },
            );
            if (fx) return { fx, wall };
          }
        }
      }
      return null;
    };

    const walls = rankSolidWalls(placeRoom, roomDoors);
    const areaRoom = placeRoom.mw * placeRoom.md;

    if (room.zone === "living") {
      const sofaTargetW = Math.min(2.35, Math.max(1.4, Math.max(placeRoom.mw, placeRoom.md) * 0.56));
      const sofaHit = tryOnRankedWalls(
        walls,
        sofaTargetW,
        Math.min(0.86, Math.min(placeRoom.mw, placeRoom.md) * 0.34),
        "sofa_sectional",
        "Sofa băng Bouclé Ý cao cấp",
        "Khung gỗ tần bì & vải nỉ Bouclé chống bám bẩn",
        [0.5, 0.25, 0.75],
        true,
      );

      if (sofaHit) {
        const opp = oppositeWall(sofaHit.wall);
        const tvTargetW = Math.min(1.85, Math.max(1.1, sofaHit.fx.mw * 0.82));
        tryOnRankedWalls(
          [opp, ...walls.filter((w) => w !== sofaHit.wall && w !== opp)],
          tvTargetW,
          0.38,
          "tv_console",
          "Kệ TV treo tường & Smart TV 65\"",
          "Lam gỗ óc chó Bắc Mỹ & màn hình OLED siêu mỏng",
          [0.5, 0.25, 0.75],
        );

        // Bàn trà đặt phía trước sofa
        const s = sofaHit.fx;
        const gap = 0.38;
        const ctW = s.rotationDeg === 0 || s.rotationDeg === 180 ? Math.min(1.05, s.mw * 0.56) : 0.52;
        const ctD = s.rotationDeg === 0 || s.rotationDeg === 180 ? 0.52 : Math.min(1.05, s.md * 0.56);
        const ctPos =
          s.rotationDeg === 0
            ? { mx: s.mx + (s.mw - ctW) / 2, my: s.my + s.md + gap }
            : s.rotationDeg === 180
              ? { mx: s.mx + (s.mw - ctW) / 2, my: s.my - gap - ctD }
              : s.rotationDeg === 270
                ? { mx: s.mx + s.mw + gap, my: s.my + (s.md - ctD) / 2 }
                : { mx: s.mx - gap - ctW, my: s.my + (s.md - ctD) / 2 };

        tryAddFixture({
          kind: "coffee_table",
          label: "Bàn trà đá Travertine nguyên khối",
          desc: "Mặt đá Travertine bo tròn an toàn kết hợp chân đồng xước",
          mx: ctPos.mx,
          my: ctPos.my,
          mw: ctW,
          md: ctD,
          rotationDeg: s.rotationDeg,
        });
      }

      if (areaRoom >= 20) {
        tryOnRankedWalls(
          walls.slice(1),
          Math.min(1.6, Math.max(1.15, placeRoom.mw * 0.42)),
          0.88,
          "dining_set",
          "Bộ bàn ăn đá Calacatta 6 ghế",
          "Mặt đá cẩm thạch chống ố kết hợp ghế bọc nệm",
          [0.82, 0.18, 0.5],
        );
      }
    } else if (room.zone === "bedroom") {
      const isMaster = areaRoom >= 12.5 && Math.min(placeRoom.mw, placeRoom.md) >= 2.7;
      const bedFrontW = isMaster ? Math.min(1.88, placeRoom.mw * 0.56) : Math.min(1.58, Math.min(placeRoom.mw, placeRoom.md) * 0.62);
      const bedDepth = Math.min(2.05, Math.max(1.65, Math.min(placeRoom.mw, placeRoom.md) * 0.66));
      const bedHit = tryOnRankedWalls(
        walls,
        bedFrontW,
        bedDepth,
        isMaster ? "bed_king" : "bed_queen",
        isMaster ? "Giường King bọc nệm Suite" : "Giường Queen gỗ sồi tự nhiên",
        "Khung gỗ sồi tiêu chuẩn E0 & đệm lò xo túi độc lập",
        [0.5, 0.35, 0.65],
        true,
      );

      if (bedHit) {
        const b = bedHit.fx;
        const nsSize = 0.44;
        // Tab đầu giường bên cạnh giường
        const nsCandidates =
          bedHit.wall === "north"
            ? [
                { mx: b.mx - nsSize - 0.08, my: b.my },
                { mx: b.mx + b.mw + 0.08, my: b.my },
              ]
            : bedHit.wall === "south"
              ? [
                  { mx: b.mx - nsSize - 0.08, my: b.my + b.md - nsSize },
                  { mx: b.mx + b.mw + 0.08, my: b.my + b.md - nsSize },
                ]
              : bedHit.wall === "west"
                ? [
                    { mx: b.mx, my: b.my - nsSize - 0.08 },
                    { mx: b.mx, my: b.my + b.md + 0.08 },
                  ]
                : [
                    { mx: b.mx + b.mw - nsSize, my: b.my - nsSize - 0.08 },
                    { mx: b.mx + b.mw - nsSize, my: b.my + b.md + 0.08 },
                  ];

        for (const cand of nsCandidates) {
          tryAddFixture({
            kind: "nightstand",
            label: "Tab đầu giường & Đèn ngủ 2700K",
            desc: "Gỗ óc chó tự nhiên tích hợp sạc không dây",
            mx: cand.mx,
            my: cand.my,
            mw: nsSize,
            md: nsSize,
            rotationDeg: b.rotationDeg,
          });
        }

        // Tủ áo kịch trần trên tường kề/đối diện
        const otherWalls = walls.filter((w) => w !== bedHit.wall);
        tryOnRankedWalls(
          otherWalls,
          Math.min(1.75, Math.max(1.05, Math.max(placeRoom.mw, placeRoom.md) * 0.46)),
          0.54,
          "wardrobe",
          "Tủ áo cánh kính khói kịch trần",
          "Khung nhôm Anode Champagne tích hợp LED cảm biến",
          [0.15, 0.85, 0.5],
        );

        if (areaRoom >= 14) {
          tryOnRankedWalls(
            otherWalls,
            1.08,
            0.52,
            "desk_chair",
            "Bàn trang điểm / Làm việc",
            "Gỗ óc chó kết hợp gương tròn viền đồng",
            [0.85, 0.15, 0.5],
          );
        }
      }
    } else if (room.zone === "kitchen") {
      const counterW = Math.min(2.65, Math.max(1.35, Math.max(placeRoom.mw, placeRoom.md) * 0.7));
      const counterHit = tryOnRankedWalls(
        walls,
        counterW,
        0.6,
        "kitchen_counter",
        "Hệ tủ bếp đá thạch anh kịch trần",
        "Mặt đá Vicostone trắng vân mây · Phụ kiện Blum giảm chấn",
        [0.18, 0.82, 0.5],
        true,
      );

      if (counterHit) {
        const c = counterHit.fx;
        const horiz = c.rotationDeg === 0 || c.rotationDeg === 180;
        const sinkW = horiz ? Math.min(0.56, c.mw * 0.28) : Math.min(0.46, c.mw * 0.76);
        const sinkD = horiz ? Math.min(0.46, c.md * 0.76) : Math.min(0.56, c.md * 0.28);

        // Chậu rửa & bếp từ đặt âm ngay trên mặt bàn bếp
        tryAddFixture(
          {
            kind: "sink",
            label: "Chậu rửa Inox 304 âm bàn",
            desc: "Phủ Nano chống ồn & vòi nóng lạnh rút dây",
            mx: horiz ? c.mx + c.mw * 0.14 : c.mx + (c.mw - sinkW) / 2,
            my: horiz ? c.my + (c.md - sinkD) / 2 : c.my + c.md * 0.14,
            mw: sinkW,
            md: sinkD,
            rotationDeg: c.rotationDeg,
          },
          { allowOverlapParent: true },
        );

        tryAddFixture(
          {
            kind: "induction_stove",
            label: "Bếp từ đôi âm & Hút mùi",
            desc: "Mặt kính Schott Ceran Đức · Công suất 4.200W",
            mx: horiz ? c.mx + c.mw * 0.62 : c.mx + (c.mw - sinkW) / 2,
            my: horiz ? c.my + (c.md - sinkD) / 2 : c.my + c.md * 0.62,
            mw: sinkW,
            md: sinkD,
            rotationDeg: c.rotationDeg,
          },
          { allowOverlapParent: true },
        );

        // Tủ lạnh đôi
        tryOnRankedWalls(
          [...walls.filter((w) => w !== counterHit.wall), counterHit.wall],
          0.72,
          0.66,
          "fridge_double",
          "Tủ lạnh Side-by-Side Inverter",
          "Thiết kế mặt kính phẳng đồng bộ hệ tủ bếp",
          [0.92, 0.08, 0.5],
        );

        if (Math.min(placeRoom.mw, placeRoom.md) >= 2.4 && areaRoom >= 8.5) {
          tryOnRankedWalls(
            [oppositeWall(counterHit.wall), ...walls.filter((w) => w !== counterHit.wall)],
            Math.min(1.45, Math.max(1.0, placeRoom.mw * 0.5)),
            0.78,
            "dining_set",
            "Bàn ăn gia đình 4 ghế",
            "Mặt đá cẩm thạch & ghế gỗ sồi bọc nỉ",
            [0.5, 0.25, 0.75],
          );
        }
      }
    } else if (room.zone === "wet") {
      const useBathtub = areaRoom >= 6.8 && Math.max(placeRoom.mw, placeRoom.md) >= 2.5;
      tryOnRankedWalls(
        walls,
        useBathtub ? 1.52 : Math.min(0.96, Math.min(placeRoom.mw, placeRoom.md) * 0.54),
        useBathtub ? 0.72 : Math.min(0.96, Math.min(placeRoom.mw, placeRoom.md) * 0.54),
        useBathtub ? "bathtub" : "shower_glass",
        useBathtub ? "Bồn tắm nằm Solid Surface" : "Buồng tắm kính cường lực 10mm",
        useBathtub ? "Đá nhân tạo đúc nguyên khối & sen đứng mạ đồng" : "Sen tắm mưa âm trần Hansgrohe · Sàn chống trượt",
        [0.05, 0.95, 0.5],
        true,
      );

      tryOnRankedWalls(
        walls,
        Math.min(1.02, Math.max(0.62, Math.max(placeRoom.mw, placeRoom.md) * 0.42)),
        0.46,
        "vanity_sink",
        "Tủ Lavabo mặt đá & Gương LED",
        "Đá Calacatta chống thấm · Gương sấy sương cảm ứng",
        [0.92, 0.08, 0.5],
        true,
      );

      tryOnRankedWalls(
        walls,
        0.44,
        0.64,
        "toilet",
        "Bồn cầu treo tường két âm",
        "Sứ kháng khuẩn Toto CeFiONtect & nắp rửa điện tử",
        [0.5, 0.85, 0.15],
        true,
      );
    } else if (room.zone === "outdoor") {
      if (areaRoom >= 24 && Math.min(placeRoom.mw, placeRoom.md) >= 3.2) {
        tryOnRankedWalls(
          walls,
          Math.min(4.2, placeRoom.mw * 0.65),
          Math.min(2.2, placeRoom.md * 0.55),
          "pool_deck",
          "Hồ bơi thư giãn & Sàn gỗ Teak",
          "Ốp đá Mosaic khoáng mặn kết hợp sàn gỗ Teak ngoài trời",
          [0.5],
          true,
        );
      } else {
        tryOnRankedWalls(
          walls,
          0.64,
          0.64,
          "washer_dryer",
          "Tháp máy giặt sấy lồng ngang",
          "Máy giặt sấy bơm nhiệt đặt gọn tại đầu logia",
          [0.06, 0.94],
          true,
        );
        tryOnRankedWalls(
          walls,
          0.66,
          0.56,
          "coffee_table",
          "Bàn trà ban công & Tiểu cảnh xanh",
          "Gỗ Teak chịu thời tiết ngoài trời",
          [0.92, 0.08, 0.5],
        );
      }
    } else if (room.zone === "workspace") {
      const isLargeOffice = areaRoom >= 16;
      tryOnRankedWalls(
        walls,
        isLargeOffice ? Math.min(2.2, Math.max(placeRoom.mw, placeRoom.md) * 0.55) : Math.min(1.45, Math.max(placeRoom.mw, placeRoom.md) * 0.52),
        isLargeOffice ? 1.05 : 0.68,
        isLargeOffice ? "conference_table" : "desk_chair",
        isLargeOffice ? "Bàn họp / Làm việc nhóm Executive" : "Bàn làm việc gỗ óc chó & Ghế công thái học",
        "Thiết kế tiêu âm tích hợp ổ điện âm bàn thông minh",
        [0.5, 0.25, 0.75],
        true,
      );
      tryOnRankedWalls(
        walls.slice(1),
        Math.min(1.5, Math.max(placeRoom.mw, placeRoom.md) * 0.44),
        0.48,
        "wardrobe",
        "Hệ tủ sách & Hồ sơ kịch trần",
        "Kính khói khung nhôm mờ kết hợp LED hắt kệ",
        [0.15, 0.85, 0.5],
      );
    } else if (room.zone === "entry") {
      if (/gara|garage|đỗ xe|ô tô/i.test(room.name) && Math.max(placeRoom.mw, placeRoom.md) >= 3.2 && Math.min(placeRoom.mw, placeRoom.md) >= 2.0) {
        const longAxisWalls: WallSide[] =
          placeRoom.mw >= placeRoom.md ? ["north", "south", "west", "east"] : ["west", "east", "north", "south"];
        tryOnRankedWalls(
          longAxisWalls,
          Math.min(4.2, Math.max(placeRoom.mw, placeRoom.md) * 0.72),
          Math.min(1.85, Math.min(placeRoom.mw, placeRoom.md) * 0.68),
          "car_sedan",
          "Khoang Gara đỗ ô tô trong nhà",
          "Sàn đá Granite nhám chống trượt chịu tải trọng cao",
          [0.5],
          true,
        );
      } else {
        tryOnRankedWalls(
          walls,
          Math.min(1.35, Math.max(0.75, Math.max(placeRoom.mw, placeRoom.md) * 0.5)),
          0.38,
          "shoe_cabinet",
          "Tủ giày kịch trần & Ghế thay giày",
          "Gỗ chống ẩm phủ Melamine vân sồi tích hợp LED hắt chân",
          [0.5, 0.2, 0.8],
          true,
        );
      }
    } else if (room.zone === "circulation") {
      const isPureStairLobby =
        /sảnh\s*thang/i.test(room.name) && !/cầu\s*thang/i.test(room.name) && !/stair/i.test(room.id);
      const isStairRoom =
        !isPureStairLobby &&
        (/cầu thang|stair|thang bộ|hopper/i.test(room.name) || /stair/i.test(room.id));
      if (isStairRoom && Math.min(placeRoom.mw, placeRoom.md) >= 0.85) {
        const longAxisWalls: WallSide[] =
          placeRoom.mw >= placeRoom.md ? ["north", "south"] : ["west", "east"];
        const shortAxisWalls: WallSide[] =
          placeRoom.mw >= placeRoom.md ? ["west", "east"] : ["north", "south"];
        const longSide = Math.max(placeRoom.mw, placeRoom.md);
        const shortSide = Math.min(placeRoom.mw, placeRoom.md);
        const stairFrontW = Math.min(3.6, Math.max(1.2, longSide * 0.82));
        const stairDepth = Math.min(1.8, Math.max(0.82, shortSide * 0.76));
        const placedLong = tryOnRankedWalls(
          longAxisWalls,
          stairFrontW,
          stairDepth,
          "staircase",
          "Cầu thang bộ liên tầng & Lan can kính",
          "Bậc gỗ sồi tự nhiên 38mm & lan can kính cường lực tay vịn gỗ",
          [0.5, 0.15, 0.85],
          true,
        );
        if (!placedLong) {
          tryOnRankedWalls(
            shortAxisWalls,
            stairFrontW,
            stairDepth,
            "staircase",
            "Cầu thang bộ liên tầng & Lan can kính",
            "Bậc gỗ sồi tự nhiên 38mm & lan can kính cường lực tay vịn gỗ",
            [0.5, 0.2, 0.8],
            true,
          );
        }
      } else if (Math.min(placeRoom.mw, placeRoom.md) >= 1.8) {
        tryOnRankedWalls(
          walls,
          Math.min(1.1, Math.max(placeRoom.mw, placeRoom.md) * 0.36),
          0.36,
          "shoe_cabinet",
          "Tủ trang trí sảnh hành lang",
          "Tủ âm tường tối ưu không gian lưu trữ",
          [0.5, 0.2, 0.8],
        );
      }
    }
  }

  const doors: BlueprintDoor[] = input.doors.map((d) => ({
    ...d,
    x: round2(originX + d.mx * pxPerMeter),
    y: round2(originY + d.my * pxPerMeter),
    width: round2(d.widthM * pxPerMeter),
  }));

  const windows: BlueprintWindow[] = input.windows.map((w) => {
    const resolvedLen =
      typeof w.lengthM === "number" && Number.isFinite(w.lengthM) && w.lengthM > 0
        ? w.lengthM
        : typeof w.widthM === "number" && Number.isFinite(w.widthM) && w.widthM > 0
          ? w.widthM
          : 1.2;
    const resolvedOrient: "h" | "v" =
      w.orientation === "v" || w.wallOrientation === "v" ? "v" : "h";
    return {
      ...w,
      lengthM: round2(resolvedLen),
      widthM: round2(resolvedLen),
      orientation: resolvedOrient,
      wallOrientation: resolvedOrient,
      x: round2(originX + w.mx * pxPerMeter),
      y: round2(originY + w.my * pxPerMeter),
      length: round2(resolvedLen * pxPerMeter),
    };
  });

  const wallSpans =
    input.customWalls && input.customWalls.length > 0
      ? buildWallSpansFromCustomWalls(input.customWalls, originX, originY, pxPerMeter)
      : computeWallSpans(
          updatedRooms,
          doors,
          input.widthM,
          input.depthM,
          originX,
          originY,
          pxPerMeter,
        );

  return {
    svgWidth,
    svgHeight,
    pxPerMeter,
    originX,
    originY,
    rooms: updatedRooms,
    doors,
    windows,
    fixtures,
    wallSpans,
  };
}

/**
 * Helper thuần phía client & server: cập nhật vật liệu sàn, toạ độ SVG và bố trí lại nội thất 3D
 * không va chạm cho một tầng riêng lẻ trong bản vẽ nhiều tầng (`BlueprintFloorLevel`).
 */
export function rebuildFixturesForLevel(level: BlueprintFloorLevel): BlueprintFloorLevel {
  const rebuilt = rebuildFloorGeometry({
    widthM: level.widthM,
    depthM: level.depthM,
    rooms: level.rooms,
    doors: level.doors,
    windows: level.windows,
    customWalls: level.customWalls,
  });
  const areaSum = round1(rebuilt.rooms.reduce((sum, r) => sum + r.areaM2, 0));
  return {
    ...level,
    areaM2: areaSum > 0 ? areaSum : level.areaM2,
    rooms: rebuilt.rooms,
    doors: rebuilt.doors,
    windows: rebuilt.windows,
    fixtures: rebuilt.fixtures,
  };
}

function hasUnsyncedRoomEdits(rooms: BlueprintRoom[]): boolean {
  return rooms.some((r) => {
    const defs = getZoneDefaults(r.zone);
    return (
      r.floorMaterial !== defs.floorMaterial ||
      r.isWetZone !== defs.isWetZone ||
      r.isExterior !== defs.isExterior ||
      r.shortLabel !== deriveShortRoomLabel(r.name)
    );
  });
}

function roomsDiffer(a: BlueprintRoom[], b: BlueprintRoom[]): boolean {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].id !== b[i].id ||
      a[i].name !== b[i].name ||
      a[i].zone !== b[i].zone ||
      a[i].areaM2 !== b[i].areaM2 ||
      a[i].mx !== b[i].mx ||
      a[i].my !== b[i].my ||
      a[i].mw !== b[i].mw ||
      a[i].md !== b[i].md ||
      (a[i].polygon?.length ?? 0) !== (b[i].polygon?.length ?? 0)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Helper thuần phía client & server: khi người dùng đổi tên hoặc đổi loại không gian (`zone`)
 * của một phòng được nhận diện từ bản vẽ tải lên (1 tầng hoặc nhiều tầng), tự động đồng bộ
 * `floorMaterial`, `isWetZone`, `isExterior` và bố trí lại nội thất 3D không va chạm!
 */
export function rebuildFixturesForCustomRooms(
  blueprint: ArchitecturalBlueprint,
): ArchitecturalBlueprint {
  if (blueprint.levels && blueprint.levels.length > 0) {
    const lvl0 = blueprint.levels[0];
    const topEdited = hasUnsyncedRoomEdits(blueprint.rooms);
    const lvl0Edited = hasUnsyncedRoomEdits(lvl0.rooms);
    const preferTopLevel =
      (topEdited && !lvl0Edited) ||
      (!lvl0Edited && roomsDiffer(blueprint.rooms, lvl0.rooms) && lvl0.fixtures === blueprint.fixtures);

    const rebuiltLevels = blueprint.levels.map((lvl, idx) => {
      if (idx === 0 && preferTopLevel) {
        return rebuildFixturesForLevel({
          ...lvl,
          widthM: blueprint.widthM,
          depthM: blueprint.depthM,
          rooms: blueprint.rooms,
          doors: blueprint.doors,
          windows: blueprint.windows,
          customWalls: blueprint.customWalls ?? lvl.customWalls,
          wallHeightM: blueprint.wallHeightM ?? lvl.wallHeightM,
        });
      }
      return rebuildFixturesForLevel(lvl);
    });

    const primary = rebuiltLevels[0];
    const primaryGeom = computeSvgTransform(primary.widthM, primary.depthM);
    const primaryWallSpans =
      primary.customWalls.length > 0
        ? buildWallSpansFromCustomWalls(
            primary.customWalls,
            primaryGeom.originX,
            primaryGeom.originY,
            primaryGeom.pxPerMeter,
          )
        : computeWallSpans(
            primary.rooms,
            primary.doors,
            primary.widthM,
            primary.depthM,
            primaryGeom.originX,
            primaryGeom.originY,
            primaryGeom.pxPerMeter,
          );

    return {
      ...blueprint,
      widthM: primary.widthM,
      depthM: primary.depthM,
      svgWidth: primaryGeom.svgWidth,
      svgHeight: primaryGeom.svgHeight,
      originX: primaryGeom.originX,
      originY: primaryGeom.originY,
      pxPerMeter: primaryGeom.pxPerMeter,
      rooms: primary.rooms,
      doors: primary.doors,
      windows: primary.windows,
      fixtures: primary.fixtures,
      customWalls: primary.customWalls,
      wallSpans: primaryWallSpans,
      levels: rebuiltLevels,
      floorCount: rebuiltLevels.length,
      totalFloors: Math.max(blueprint.totalFloors, rebuiltLevels.length),
      ...(primary.sourceImageUrl ? { sourceImageUrl: blueprint.sourceImageUrl ?? primary.sourceImageUrl } : {}),
      ...(primary.cropBox ? { cropBox: primary.cropBox } : {}),
    };
  }

  const rebuilt = rebuildFloorGeometry({
    widthM: blueprint.widthM,
    depthM: blueprint.depthM,
    rooms: blueprint.rooms,
    doors: blueprint.doors,
    windows: blueprint.windows,
    customWalls: blueprint.customWalls,
  });

  return {
    ...blueprint,
    svgWidth: rebuilt.svgWidth,
    svgHeight: rebuilt.svgHeight,
    originX: rebuilt.originX,
    originY: rebuilt.originY,
    pxPerMeter: rebuilt.pxPerMeter,
    rooms: rebuilt.rooms,
    doors: rebuilt.doors,
    windows: rebuilt.windows,
    fixtures: rebuilt.fixtures,
    wallSpans: rebuilt.wallSpans,
  };
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLen);
}

function sanitizeCropBox(raw: unknown): BlueprintCropBox | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const x = asFiniteNumber(r.x);
  const y = asFiniteNumber(r.y);
  const w = asFiniteNumber(r.w);
  const h = asFiniteNumber(r.h);
  if (x === null || y === null || w === null || h === null) return undefined;
  if (x < -0.01 || y < -0.01 || x >= 0.99 || y >= 0.99 || w < 0.04 || h < 0.04) return undefined;
  const cx = round2(clampNum(x, 0, 0.96));
  const cy = round2(clampNum(y, 0, 0.96));
  const cw = round2(clampNum(w, 0.04, 1 - cx));
  const ch = round2(clampNum(h, 0.04, 1 - cy));
  return { x: cx, y: cy, w: cw, h: ch };
}

function sanitizeFootprintMask(raw: unknown): number[][] | undefined {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 64) return undefined;
  const rows: number[][] = [];
  let expectedCols = 0;
  for (const row of raw) {
    if (!Array.isArray(row) || row.length === 0 || row.length > 64) return undefined;
    if (expectedCols === 0) expectedCols = row.length;
    else if (row.length !== expectedCols) return undefined;
    const cleanRow: number[] = [];
    for (const cell of row) {
      const v = asFiniteNumber(cell);
      cleanRow.push(v !== null && v > 0 ? 1 : 0);
    }
    rows.push(cleanRow);
  }
  return rows.length >= 2 && expectedCols >= 2 ? rows : undefined;
}

interface SanitizedFloorData {
  widthM: number;
  depthM: number;
  svgWidth: number;
  svgHeight: number;
  pxPerMeter: number;
  originX: number;
  originY: number;
  rooms: BlueprintRoom[];
  seenRoomIds: Set<string>;
  customWalls: BlueprintWallSegment[];
  doors: BlueprintDoor[];
  windows: BlueprintWindow[];
  fixtures: BlueprintFixture[];
  wallSpans: BlueprintWallSpan[];
  sourceImageUrl?: string;
  cropBox?: BlueprintCropBox;
  footprintMask?: number[][];
}

function sanitizeRoomPolygon(
  raw: unknown,
  widthM: number,
  depthM: number,
): BlueprintPoint2D[] | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const pts: BlueprintPoint2D[] = [];
  for (const item of raw.slice(0, 32)) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    const x = asFiniteNumber(p.x);
    const y = asFiniteNumber(p.y);
    if (x === null || y === null) continue;
    if (x < -0.5 || x > widthM + 0.5 || y < -0.5 || y > depthM + 0.5) continue;
    const cx = round2(clampNum(x, 0, widthM));
    const cy = round2(clampNum(y, 0, depthM));
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(cx - prev.x, cy - prev.y) >= 0.02) {
      pts.push({ x: cx, y: cy });
    }
  }
  if (pts.length >= 3) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.02) {
      pts.pop();
    }
  }
  if (pts.length < 3 || computePolygonAreaM2(pts) < 0.25) return undefined;
  return pts;
}

function sanitizeFloorPayload(rec: Record<string, unknown>): SanitizedFloorData | undefined {
  const rawWidthM = asFiniteNumber(rec.widthM);
  const rawDepthM = asFiniteNumber(rec.depthM);
  if (rawWidthM === null || rawDepthM === null || rawWidthM < 2 || rawWidthM > 80 || rawDepthM < 2 || rawDepthM > 80) {
    return undefined;
  }
  const widthM = round2(rawWidthM);
  const depthM = round2(rawDepthM);
  const { svgWidth, svgHeight, pxPerMeter, originX, originY } = computeSvgTransform(widthM, depthM);

  const rawRooms = rec.rooms;
  if (!Array.isArray(rawRooms) || rawRooms.length === 0) {
    return undefined;
  }

  const seenRoomIds = new Set<string>();
  const rooms: BlueprintRoom[] = [];
  for (const item of rawRooms.slice(0, 24)) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const rawId = sanitizeText(r.id, 48).replace(/[^a-zA-Z0-9_-]/g, "");
    const id = rawId && !seenRoomIds.has(rawId) ? rawId : `room_${rooms.length + 1}`;
    const name = sanitizeText(r.name, 80);
    const mx = asFiniteNumber(r.mx);
    const my = asFiniteNumber(r.my);
    const mw = asFiniteNumber(r.mw);
    const md = asFiniteNumber(r.md);
    if (!name || mx === null || my === null || mw === null || md === null) continue;
    if (mw < 0.4 || md < 0.4 || mx < -0.2 || my < -0.2) continue;

    const cleanMx = round2(clampNum(mx, 0, Math.max(0, widthM - 0.4)));
    const cleanMy = round2(clampNum(my, 0, Math.max(0, depthM - 0.4)));
    const cleanMw = round2(clampNum(mw, 0.4, Math.max(0.4, widthM - cleanMx)));
    const cleanMd = round2(clampNum(md, 0.4, Math.max(0.4, depthM - cleanMy)));

    const zone: BlueprintZone =
      typeof r.zone === "string" && VALID_ZONES.has(r.zone as BlueprintZone)
        ? (r.zone as BlueprintZone)
        : "living";
    const zoneDefaults = getZoneDefaults(zone);
    const floorMaterial: BlueprintFloorMaterial =
      typeof r.floorMaterial === "string" &&
      VALID_FLOOR_MATERIALS.has(r.floorMaterial as BlueprintFloorMaterial)
        ? (r.floorMaterial as BlueprintFloorMaterial)
        : zoneDefaults.floorMaterial;

    const rawArea = asFiniteNumber(r.areaM2);
    const areaM2 = round1(
      rawArea !== null && rawArea >= 0.5 && rawArea <= 2500
        ? rawArea
        : Math.max(0.5, cleanMw * cleanMd),
    );
    const shortLabel = sanitizeText(r.shortLabel, 32) || deriveShortRoomLabel(name);
    const note = sanitizeText(r.note, 240) || zoneDefaults.defaultNote;

    const polygon = sanitizeRoomPolygon(r.polygon, widthM, depthM);

    const sx1 = round2(originX + cleanMx * pxPerMeter);
    const sy1 = round2(originY + cleanMy * pxPerMeter);
    const sx2 = round2(originX + (cleanMx + cleanMw) * pxPerMeter);
    const sy2 = round2(originY + (cleanMy + cleanMd) * pxPerMeter);

    seenRoomIds.add(id);
    rooms.push({
      id,
      name,
      shortLabel,
      note,
      zone,
      floorMaterial,
      isWetZone: typeof r.isWetZone === "boolean" ? r.isWetZone : zoneDefaults.isWetZone,
      isExterior: typeof r.isExterior === "boolean" ? r.isExterior : zoneDefaults.isExterior,
      areaM2,
      widthM: Math.max(0.6, round1(Math.min(cleanMw, cleanMd))),
      lengthM: Math.max(0.8, round1(Math.max(cleanMw, cleanMd))),
      mx: cleanMx,
      my: cleanMy,
      mw: cleanMw,
      md: cleanMd,
      x: sx1,
      y: sy1,
      w: Math.max(8, round2(sx2 - sx1)),
      h: Math.max(8, round2(sy2 - sy1)),
      ...(polygon ? { polygon } : {}),
    });
  }

  if (rooms.length === 0) {
    return undefined;
  }

  // Validate customWalls (optional)
  const customWalls: BlueprintWallSegment[] = [];
  if (Array.isArray(rec.customWalls)) {
    for (const item of rec.customWalls.slice(0, 220)) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const w = item as Record<string, unknown>;
      const x1M = asFiniteNumber(w.x1M);
      const y1M = asFiniteNumber(w.y1M);
      const x2M = asFiniteNumber(w.x2M);
      const y2M = asFiniteNumber(w.y2M);
      const thicknessM = asFiniteNumber(w.thicknessM);
      if (x1M === null || y1M === null || x2M === null || y2M === null) continue;
      const cx1 = round2(clampNum(x1M, 0, widthM));
      const cy1 = round2(clampNum(y1M, 0, depthM));
      const cx2 = round2(clampNum(x2M, 0, widthM));
      const cy2 = round2(clampNum(y2M, 0, depthM));
      if (Math.hypot(cx2 - cx1, cy2 - cy1) < 0.08) continue;
      const wid = sanitizeText(w.id, 48).replace(/[^a-zA-Z0-9_-]/g, "") || `wall_${customWalls.length + 1}`;
      customWalls.push({
        id: wid,
        x1M: cx1,
        y1M: cy1,
        x2M: cx2,
        y2M: cy2,
        thicknessM: round2(clampNum(thicknessM ?? (w.isExterior ? 0.2 : 0.11), 0.06, 0.6)),
        isExterior: Boolean(w.isExterior),
      });
    }
  }

  // Validate doors
  const doors: BlueprintDoor[] = [];
  if (Array.isArray(rec.doors)) {
    for (const item of rec.doors.slice(0, 60)) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const d = item as Record<string, unknown>;
      const mx = asFiniteNumber(d.mx);
      const my = asFiniteNumber(d.my);
      const dw = asFiniteNumber(d.widthM);
      if (mx === null || my === null || dw === null) continue;
      const orientation: "h" | "v" = d.orientation === "v" ? "v" : "h";
      const kind: BlueprintDoor["kind"] =
        typeof d.kind === "string" && VALID_DOOR_KINDS.has(d.kind as BlueprintDoor["kind"])
          ? (d.kind as BlueprintDoor["kind"])
          : "swing";
      const hingeSide: "start" | "end" = d.hingeSide === "end" ? "end" : "start";
      const swingSign: 1 | -1 = d.swingSign === -1 ? -1 : 1;
      const cleanMx = round2(clampNum(mx, 0, widthM));
      const cleanMy = round2(clampNum(my, 0, depthM));
      const cleanW = round2(clampNum(dw, 0.55, 4.5));

      let connects: [string, string] = ["exterior", rooms[0].id];
      if (Array.isArray(d.connects) && d.connects.length === 2) {
        const c0 = sanitizeText(d.connects[0], 48);
        const c1 = sanitizeText(d.connects[1], 48);
        const valid0 = c0 === "exterior" || seenRoomIds.has(c0);
        const valid1 = c1 === "exterior" || seenRoomIds.has(c1);
        if (valid0 && valid1) {
          connects = [c0, c1];
        }
      }

      const did = sanitizeText(d.id, 48).replace(/[^a-zA-Z0-9_-]/g, "") || `door_${doors.length + 1}`;
      doors.push({
        id: did,
        mx: cleanMx,
        my: cleanMy,
        widthM: cleanW,
        x: round2(originX + cleanMx * pxPerMeter),
        y: round2(originY + cleanMy * pxPerMeter),
        width: round2(cleanW * pxPerMeter),
        orientation,
        kind,
        hingeSide,
        swingSign,
        connects,
      });
    }
  }

  // Validate windows
  const windows: BlueprintWindow[] = [];
  if (Array.isArray(rec.windows)) {
    for (const item of rec.windows.slice(0, 60)) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const w = item as Record<string, unknown>;
      const roomId = sanitizeText(w.roomId, 48);
      if (!seenRoomIds.has(roomId)) continue;
      const mx = asFiniteNumber(w.mx);
      const my = asFiniteNumber(w.my);
      const lengthM = asFiniteNumber(w.lengthM) ?? asFiniteNumber(w.widthM);
      if (mx === null || my === null || lengthM === null) continue;
      const cleanMx = round2(clampNum(mx, 0, widthM));
      const cleanMy = round2(clampNum(my, 0, depthM));
      const cleanLen = round2(clampNum(lengthM, 0.3, 12));
      const sillHeightM = round2(clampNum(asFiniteNumber(w.sillHeightM) ?? 0.45, 0, 2.2));
      const headHeightM = round2(clampNum(asFiniteNumber(w.headHeightM) ?? 2.35, sillHeightM + 0.3, 4.5));
      const orientation: "h" | "v" =
        w.orientation === "v" || w.wallOrientation === "v" ? "v" : "h";
      const wallSide: BlueprintWindow["wallSide"] =
        typeof w.wallSide === "string" && VALID_WALL_SIDES.has(w.wallSide as BlueprintWindow["wallSide"])
          ? (w.wallSide as BlueprintWindow["wallSide"])
          : orientation === "h"
            ? cleanMy <= depthM / 2
              ? "north"
              : "south"
            : cleanMx <= widthM / 2
              ? "west"
              : "east";
      const wid = sanitizeText(w.id, 48).replace(/[^a-zA-Z0-9_-]/g, "") || `win_${windows.length + 1}`;
      windows.push({
        id: wid,
        roomId,
        mx: cleanMx,
        my: cleanMy,
        lengthM: cleanLen,
        widthM: cleanLen,
        x: round2(originX + cleanMx * pxPerMeter),
        y: round2(originY + cleanMy * pxPerMeter),
        length: round2(cleanLen * pxPerMeter),
        sillHeightM,
        headHeightM,
        orientation,
        wallOrientation: orientation,
        wallSide,
      });
    }
  }

  // Validate fixtures
  const fixtures: BlueprintFixture[] = [];
  if (Array.isArray(rec.fixtures)) {
    for (const item of rec.fixtures.slice(0, 160)) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const f = item as Record<string, unknown>;
      const roomId = sanitizeText(f.roomId, 48);
      if (!seenRoomIds.has(roomId)) continue;
      if (typeof f.kind !== "string" || !VALID_FIXTURE_KINDS.has(f.kind as BlueprintFixtureKind)) {
        continue;
      }
      const mx = asFiniteNumber(f.mx);
      const my = asFiniteNumber(f.my);
      const mw = asFiniteNumber(f.mw);
      const md = asFiniteNumber(f.md);
      if (mx === null || my === null || mw === null || md === null) continue;
      if (mw < 0.18 || md < 0.18) continue;

      const cleanMx = round2(clampNum(mx, 0, Math.max(0, widthM - 0.18)));
      const cleanMy = round2(clampNum(my, 0, Math.max(0, depthM - 0.18)));
      const cleanMw = round2(clampNum(mw, 0.18, Math.max(0.18, widthM - cleanMx)));
      const cleanMd = round2(clampNum(md, 0.18, Math.max(0.18, depthM - cleanMy)));
      const rotRaw = asFiniteNumber(f.rotationDeg);
      const rotationDeg: 0 | 90 | 180 | 270 =
        rotRaw === 90 || rotRaw === 180 || rotRaw === 270 ? rotRaw : 0;
      const label = sanitizeText(f.label, 100) || "Nội thất chuẩn bàn giao";
      const spec = sanitizeText(f.spec, 200) || "Vật liệu hoàn thiện cao cấp";
      const fid = sanitizeText(f.id, 48).replace(/[^a-zA-Z0-9_-]/g, "") || `fx_${fixtures.length + 1}`;
      fixtures.push({
        id: fid,
        roomId,
        kind: f.kind as BlueprintFixtureKind,
        label,
        spec,
        mx: cleanMx,
        my: cleanMy,
        mw: cleanMw,
        md: cleanMd,
        x: round2(originX + cleanMx * pxPerMeter),
        y: round2(originY + cleanMy * pxPerMeter),
        w: round2(cleanMw * pxPerMeter),
        h: round2(cleanMd * pxPerMeter),
        rotationDeg,
      });
    }
  }

  const rawSourceUrl = typeof rec.sourceImageUrl === "string" ? rec.sourceImageUrl.trim() : "";
  const sourceImageUrl =
    rawSourceUrl && isSafeLocalMediaUrl(rawSourceUrl) ? rawSourceUrl : undefined;
  const cropBox = sanitizeCropBox(rec.cropBox);
  const footprintMask = sanitizeFootprintMask(rec.footprintMask);

  const wallSpans =
    customWalls.length > 0
      ? buildWallSpansFromCustomWalls(customWalls, originX, originY, pxPerMeter)
      : computeWallSpans(rooms, doors, widthM, depthM, originX, originY, pxPerMeter);

  return {
    widthM,
    depthM,
    svgWidth,
    svgHeight,
    pxPerMeter,
    originX,
    originY,
    rooms,
    seenRoomIds,
    customWalls,
    doors,
    windows,
    fixtures,
    wallSpans,
    ...(sourceImageUrl ? { sourceImageUrl } : {}),
    ...(cropBox ? { cropBox } : {}),
    ...(footprintMask ? { footprintMask } : {}),
  };
}

/**
 * Xác thực nghiêm ngặt cấu trúc JSON `customBlueprint` gửi từ client trước khi lưu trữ hoặc dựng 3D.
 * Chặn tuyệt đối dữ liệu thiếu trường, số NaN/Infinity, toạ độ vượt biên và URL không an toàn.
 * Hỗ trợ bản vẽ 1 tầng và bản vẽ nhiều tầng (`levels` tối đa 6 tầng).
 */
export function sanitizeCustomBlueprint(raw: unknown): ArchitecturalBlueprint | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const rec = raw as Record<string, unknown>;
  const primary = sanitizeFloorPayload(rec);
  if (!primary) {
    return undefined;
  }

  const archetype: BlueprintArchetype =
    typeof rec.archetype === "string" && VALID_ARCHETYPES.has(rec.archetype as BlueprintArchetype)
      ? (rec.archetype as BlueprintArchetype)
      : "can-ho-2pn";

  const rawEntrance = sanitizeText(rec.entranceRoomId, 48);
  const entranceRoomId = primary.seenRoomIds.has(rawEntrance) ? rawEntrance : primary.rooms[0].id;

  const rawWallH = asFiniteNumber(rec.wallHeightM);
  const wallHeightM = rawWallH !== null ? round2(clampNum(rawWallH, 2.2, 5.5)) : undefined;

  const rawConfidence = asFiniteNumber(rec.extractionConfidence);
  const extractionConfidence =
    rawConfidence !== null ? Math.round(clampNum(rawConfidence, 0, 100)) : undefined;

  const extractionSummary = sanitizeText(rec.extractionSummary, 280) || undefined;

  const wallSensitivity: BlueprintWallSensitivity | undefined =
    typeof rec.wallSensitivity === "string" &&
    VALID_WALL_SENSITIVITIES.has(rec.wallSensitivity as BlueprintWallSensitivity)
      ? (rec.wallSensitivity as BlueprintWallSensitivity)
      : undefined;

  // Validate multi-floor `levels` (up to 6 floors)
  const levels: BlueprintFloorLevel[] = [];
  if (Array.isArray(rec.levels)) {
    for (const rawLvl of rec.levels.slice(0, MAX_BLUEPRINT_LEVELS)) {
      if (typeof rawLvl !== "object" || rawLvl === null || Array.isArray(rawLvl)) continue;
      const lvlRec = rawLvl as Record<string, unknown>;
      const floorData = sanitizeFloorPayload(lvlRec);
      if (!floorData) continue;

      const idx = levels.length;
      const levelNum = idx + 1;
      const defaultLabel =
        levelNum === 1 ? "Tầng 1 (Tầng trệt)" : levelNum === 2 ? "Tầng 2 (Tầng lầu)" : `Tầng ${levelNum}`;
      const label = sanitizeText(lvlRec.label, 80) || defaultLabel;
      const rawLvlWallH = asFiniteNumber(lvlRec.wallHeightM);
      const lvlWallH = round2(clampNum(rawLvlWallH ?? wallHeightM ?? 3.0, 2.2, 5.5));
      const rawAreaM2 = asFiniteNumber(lvlRec.areaM2);
      const sumRoomArea = round1(floorData.rooms.reduce((acc, r) => acc + r.areaM2, 0));
      const areaM2 =
        rawAreaM2 !== null && rawAreaM2 >= 1 && rawAreaM2 <= 5000
          ? round1(rawAreaM2)
          : Math.max(1, sumRoomArea);

      const hasExplicitLvlSource =
        lvlRec.sourceImageUrl !== undefined && lvlRec.sourceImageUrl !== null;
      const lvlSourceImageUrl = hasExplicitLvlSource
        ? floorData.sourceImageUrl
        : (floorData.sourceImageUrl ?? primary.sourceImageUrl);

      levels.push({
        level: levelNum,
        label,
        widthM: floorData.widthM,
        depthM: floorData.depthM,
        areaM2,
        wallHeightM: lvlWallH,
        rooms: floorData.rooms,
        doors: floorData.doors,
        windows: floorData.windows,
        fixtures: floorData.fixtures,
        customWalls: floorData.customWalls,
        ...(lvlSourceImageUrl ? { sourceImageUrl: lvlSourceImageUrl } : {}),
        ...(floorData.cropBox ? { cropBox: floorData.cropBox } : {}),
        ...(floorData.footprintMask ? { footprintMask: floorData.footprintMask } : {}),
      });
    }
  }

  const floorCountRaw = asFiniteNumber(rec.floorCount);
  const floorCount =
    levels.length > 0
      ? levels.length
      : floorCountRaw !== null
        ? Math.round(clampNum(floorCountRaw, 1, MAX_BLUEPRINT_LEVELS))
        : undefined;

  const floorLevel = Math.round(clampNum(asFiniteNumber(rec.floorLevel) ?? 1, 1, 60));
  const totalFloors = Math.round(
    clampNum(asFiniteNumber(rec.totalFloors) ?? floorCount ?? 1, Math.max(floorLevel, levels.length || 1), 60),
  );

  const hasExplicitTopSource = rec.sourceImageUrl !== undefined && rec.sourceImageUrl !== null;
  const topSourceImageUrl = hasExplicitTopSource
    ? primary.sourceImageUrl
    : (primary.sourceImageUrl ?? levels[0]?.sourceImageUrl);
  const topCropBox = primary.cropBox ?? levels[0]?.cropBox;

  return {
    archetype,
    archetypeLabel: sanitizeText(rec.archetypeLabel, 120) || "Bản vẽ mặt bằng tùy chỉnh",
    floorLevel,
    totalFloors,
    floorLabel: sanitizeText(rec.floorLabel, 120) || "Mặt bằng trích xuất từ bản vẽ tải lên",
    widthM: primary.widthM,
    depthM: primary.depthM,
    svgWidth: primary.svgWidth,
    svgHeight: primary.svgHeight,
    originX: primary.originX,
    originY: primary.originY,
    pxPerMeter: primary.pxPerMeter,
    entranceRoomId,
    rooms: primary.rooms,
    doors: primary.doors,
    windows: primary.windows,
    fixtures: primary.fixtures,
    wallSpans: primary.wallSpans,
    ...(primary.customWalls.length > 0 ? { customWalls: primary.customWalls } : {}),
    ...(topSourceImageUrl ? { sourceImageUrl: topSourceImageUrl } : {}),
    ...(wallHeightM !== undefined ? { wallHeightM } : {}),
    isCustomUploaded: typeof rec.isCustomUploaded === "boolean" ? rec.isCustomUploaded : true,
    ...(extractionConfidence !== undefined ? { extractionConfidence } : {}),
    ...(extractionSummary ? { extractionSummary } : {}),
    ...(levels.length > 0 ? { levels } : {}),
    ...(floorCount !== undefined ? { floorCount } : {}),
    ...(wallSensitivity ? { wallSensitivity } : {}),
    ...(topCropBox ? { cropBox: topCropBox } : {}),
  };
}
