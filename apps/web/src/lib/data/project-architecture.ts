import type { Project, ProjectTowerSpec as CustomTowerInput } from "../types";
import { PROJECT_ID_TO_SLUG, resolveParcelFootprint } from "./parcel-footprints";

/**
 * SINGLE SOURCE OF TRUTH — KIẾN TRÚC TỔNG THỂ DỰ ÁN (2026–2027)
 * Đồng bộ tuyệt đối 1:1 giữa:
 *  1. Tower3DExplorer (Mô hình kiến trúc WebGL & Cắt lớp cao độ)
 *  2. ServicedWebGL3DLayer / ListingMap (Sa bàn 3D vệ tinh Esri GIS)
 *  3. ProjectUnitMatrix / project-units.ts (Bảng hàng trực quan theo Tòa, Tầng & Loại căn)
 */

export type UnitTypeCode = "1pn" | "2pn" | "3pn" | "penthouse";
export type FloorQuadrant = "NW" | "NE" | "SW" | "SE" | "FULL";
export type TowerFacadeStyle =
  | "low-e-glass"
  | "travertine-glass"
  | "champagne-bronze"
  | "coastal-glass";
export type TowerCrownType =
  | "sky-lounge"
  | "penthouse-terrace"
  | "louver-crown"
  | "helipad-spire";

export interface TowerUnitTypeSpec {
  id: string;
  code: UnitTypeCode;
  label: string;
  shortLabel: string;
  bedrooms: number;
  bathrooms: number;
  areaM2: number;
  priceFactor: number;
  floorMin: number;
  floorMax: number;
  quadrant: FloorQuadrant;
  color: string;
  viewNote: string;
  propertySetId?: string;
}

export interface ProjectTowerSpec {
  id: string;
  code: string;
  name: string;
  floors: number;
  podiumFloors: number;
  widthM: number;
  depthM: number;
  offsetXM: number;
  offsetZM: number;
  rotationDeg?: number;
  facade: TowerFacadeStyle;
  crownType: TowerCrownType;
  viewSummary: string;
  unitTypes: TowerUnitTypeSpec[];
}

export interface ProjectLandmarkPin {
  id: string;
  label: string;
  detail: string;
  lat: number;
  lng: number;
}

export interface ProjectPoolPlacement {
  xM: number;
  zM: number;
  widthM: number;
  depthM: number;
}

export interface ProjectSurroundingsContext {
  waterBody?: {
    label: string;
    side: "north" | "south" | "east" | "west" | "northwest" | "northeast";
    distanceM: number;
    widthM: number;
  };
  bridge?: {
    label: string;
    side: "northwest" | "northeast" | "east" | "west";
    angleDeg: number;
  };
  hasMetroViaduct?: boolean;
  metroLabel?: string;
  /** Địa danh vệ tinh định vị theo toạ độ GPS thật (hiển thị ghim nổi chuẩn Web Mercator trên nền ảnh vệ tinh) */
  landmarks?: ProjectLandmarkPin[];
  mainBoulevards: {
    label: string;
    orientation: "ew" | "ns";
    offsetM: number;
    widthM: number;
  }[];
  greenParks: {
    label: string;
    xM: number;
    zM: number;
    wM: number;
    dM: number;
  }[];
  lowRiseContextBlocks: {
    xM: number;
    zM: number;
    wM: number;
    dM: number;
    hM: number;
  }[];
}

export interface ProjectArchitectureSpec {
  slug: string;
  lat: number;
  lng: number;
  bearingDeg: number;
  podiumWidthM: number;
  podiumDepthM: number;
  podiumHeightM: number;
  /** Vị trí & kích thước hồ bơi trên khối đế khớp trực tiếp ảnh vệ tinh (toạ độ cục bộ mét) */
  poolPlacement?: ProjectPoolPlacement;
  towers: ProjectTowerSpec[];
  surroundings: ProjectSurroundingsContext;
}

export type ProjectArchitectureInput = Pick<Project, "slug"> &
  Partial<
    Pick<
      Project,
      | "name"
      | "lat"
      | "lng"
      | "bearingDeg"
      | "lotWidthM"
      | "lotDepthM"
      | "customTowers"
      | "priceFromPerM2"
      | "citySlug"
    >
  >;

interface UnitTypeTemplate {
  code: UnitTypeCode;
  label: string;
  shortLabel: string;
  bedrooms: number;
  bathrooms: number;
  areaM2: number;
  priceFactor: number;
  quadrant: FloorQuadrant;
  color: string;
  viewNote: string;
  propertySetId?: string;
}

function buildTowerUnitTypes(
  towerId: string,
  floors: number,
  podiumFloors: number,
  templates: readonly UnitTypeTemplate[],
): TowerUnitTypeSpec[] {
  const safeFloors = Math.max(3, floors);
  const resMin = Math.min(safeFloors, Math.max(1, podiumFloors + 1));
  const typicalMax = Math.max(resMin, safeFloors - 1);

  return templates.map((tpl) => {
    const isPenthouse = tpl.code === "penthouse";
    return {
      id: `${towerId}-${tpl.code}`,
      code: tpl.code,
      label: tpl.label,
      shortLabel: tpl.shortLabel,
      bedrooms: tpl.bedrooms,
      bathrooms: tpl.bathrooms,
      areaM2: tpl.areaM2,
      priceFactor: tpl.priceFactor,
      floorMin: isPenthouse ? safeFloors : resMin,
      floorMax: isPenthouse ? safeFloors : typicalMax,
      quadrant: tpl.quadrant,
      color: tpl.color,
      viewNote: tpl.viewNote,
      propertySetId: tpl.propertySetId,
    };
  });
}

const METROPOLE_UNIT_TEMPLATES: readonly UnitTypeTemplate[] = [
  {
    code: "1pn",
    label: "Căn 1PN · 56m²",
    shortLabel: "1PN · 56m²",
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 56,
    priceFactor: 1.0,
    quadrant: "SW",
    color: "#38BDF8",
    viewNote: "View vườn nội khu Thủ Thiêm & trục Đại lộ Vòng Cung",
    propertySetId: "set-mtp-1br",
  },
  {
    code: "2pn",
    label: "Căn 2PN Góc · 92m²",
    shortLabel: "2PN Góc · 92m²",
    bedrooms: 2,
    bathrooms: 2,
    areaM2: 92,
    priceFactor: 1.04,
    quadrant: "NE",
    color: "#34D399",
    viewNote: "Căn góc 2 mặt thoáng · View công viên ven sông & Nhà hát Giao hưởng",
    propertySetId: "set-mtp-2br-corner",
  },
  {
    code: "3pn",
    label: "Căn 3PN Panorama · 128m²",
    shortLabel: "3PN Panorama · 128m²",
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 128,
    priceFactor: 1.1,
    quadrant: "NW",
    color: "#F59E0B",
    viewNote: "Kính cong Low-E trực diện sông Sài Gòn, cầu Ba Son & lõi Quận 1",
    propertySetId: "set-mtp-2br-corner",
  },
  {
    code: "penthouse",
    label: "Sky Penthouse · 260m²",
    shortLabel: "Sky Penthouse · 260m²",
    bedrooms: 4,
    bathrooms: 3,
    areaM2: 260,
    priceFactor: 1.38,
    quadrant: "FULL",
    color: "#D4B06A",
    viewNote: "Đỉnh tháp 360° ôm trọn sông Sài Gòn, cầu Ba Son & Quận 1 · Hồ bơi & sân vườn riêng",
    propertySetId: "set-mtp-penthouse",
  },
];

const VINHOMES_UNIT_TEMPLATES: readonly UnitTypeTemplate[] = [
  {
    code: "1pn",
    label: "Căn 1PN · 52m²",
    shortLabel: "1PN · 52m²",
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 52,
    priceFactor: 1.0,
    quadrant: "SW",
    color: "#38BDF8",
    viewNote: "View thảm xanh nội khu & trục Nguyễn Hữu Cảnh",
    propertySetId: "set-vcp-1br",
  },
  {
    code: "2pn",
    label: "Căn 2PN Góc · 82m²",
    shortLabel: "2PN Góc · 82m²",
    bedrooms: 2,
    bathrooms: 2,
    areaM2: 82,
    priceFactor: 1.05,
    quadrant: "NE",
    color: "#34D399",
    viewNote: "Căn góc hướng trực diện Landmark 81 & hồ cảnh quan",
    propertySetId: "set-vcp-2br-landmark",
  },
  {
    code: "3pn",
    label: "Căn 3PN Panorama · 118m²",
    shortLabel: "3PN Panorama · 118m²",
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 118,
    priceFactor: 1.12,
    quadrant: "NW",
    color: "#F59E0B",
    viewNote: "Trực diện đại công viên 14 ha Central Park & bến du thuyền sông Sài Gòn",
    propertySetId: "set-vcp-3br-park",
  },
  {
    code: "penthouse",
    label: "Sky Penthouse · 280m²",
    shortLabel: "Sky Penthouse · 280m²",
    bedrooms: 4,
    bathrooms: 4,
    areaM2: 280,
    priceFactor: 1.42,
    quadrant: "FULL",
    color: "#D4B06A",
    viewNote: "Tầm nhìn Panorama 360° sông Sài Gòn, Landmark 81 & đường chân trời TP.HCM",
    propertySetId: "set-vcp-3br-park",
  },
];

const MASTERI_UNIT_TEMPLATES: readonly UnitTypeTemplate[] = [
  {
    code: "1pn",
    label: "Căn 1PN · 52m²",
    shortLabel: "1PN · 52m²",
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 52,
    priceFactor: 1.0,
    quadrant: "SW",
    color: "#38BDF8",
    viewNote: "Kết nối trực tiếp ga An Phú – Tuyến Metro Số 1 & Vincom Mega Mall",
    propertySetId: "set-mtd-1br",
  },
  {
    code: "2pn",
    label: "Căn 2PN Góc · 75m²",
    shortLabel: "2PN Góc · 75m²",
    bedrooms: 2,
    bathrooms: 2,
    areaM2: 75,
    priceFactor: 1.04,
    quadrant: "NE",
    color: "#34D399",
    viewNote: "View hồ bơi resort nội khu & khu biệt thự Thảo Điền",
    propertySetId: "set-mtd-2br",
  },
  {
    code: "3pn",
    label: "Căn 3PN Panorama · 98m²",
    shortLabel: "3PN Panorama · 98m²",
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 98,
    priceFactor: 1.1,
    quadrant: "NW",
    color: "#F59E0B",
    viewNote: "Góc nhìn toàn cảnh bán đảo Thảo Điền, sông Sài Gòn & đại lộ Võ Nguyên Giáp",
    propertySetId: "set-mtd-3br-nordic",
  },
  {
    code: "penthouse",
    label: "Sky Penthouse · 240m²",
    shortLabel: "Sky Penthouse · 240m²",
    bedrooms: 4,
    bathrooms: 3,
    areaM2: 240,
    priceFactor: 1.36,
    quadrant: "FULL",
    color: "#D4B06A",
    viewNote: "Penthouse thông tầng đỉnh tháp Thảo Điền với vườn treo & tầm nhìn 360°",
    propertySetId: "set-mtd-3br-nordic",
  },
];

const STARLAKE_UNIT_TEMPLATES: readonly UnitTypeTemplate[] = [
  {
    code: "1pn",
    label: "Căn 1PN · 58m²",
    shortLabel: "1PN · 58m²",
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 58,
    priceFactor: 1.0,
    quadrant: "SW",
    color: "#38BDF8",
    viewNote: "View trục cảnh quan nội khu & quảng trường Starlake",
    propertySetId: "set-stl-2br-lake",
  },
  {
    code: "2pn",
    label: "Căn 2PN Góc · 85m²",
    shortLabel: "2PN Góc · 85m²",
    bedrooms: 2,
    bathrooms: 2,
    areaM2: 85,
    priceFactor: 1.04,
    quadrant: "NE",
    color: "#34D399",
    viewNote: "View hồ điều hoà trung tâm 4,5 ha & hướng gió Đông Nam",
    propertySetId: "set-stl-2br-lake",
  },
  {
    code: "3pn",
    label: "Căn 3PN Panorama · 112m²",
    shortLabel: "3PN Panorama · 112m²",
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 112,
    priceFactor: 1.11,
    quadrant: "NW",
    color: "#F59E0B",
    viewNote: "3 mặt thoáng nhìn trọn Hồ Tây, Ngoại giao đoàn & khu biệt thự Starlake",
    propertySetId: "set-stl-3br-diplomat",
  },
  {
    code: "penthouse",
    label: "Sky Penthouse · 260m²",
    shortLabel: "Sky Penthouse · 260m²",
    bedrooms: 4,
    bathrooms: 4,
    areaM2: 260,
    priceFactor: 1.38,
    quadrant: "FULL",
    color: "#D4B06A",
    viewNote: "Sky Villa đỉnh tháp chuẩn Hàn Quốc ôm trọn Hồ Tây & hồ điều hoà Starlake",
    propertySetId: "set-stl-villa-indochine",
  },
];

const SUN_COSMO_UNIT_TEMPLATES: readonly UnitTypeTemplate[] = [
  {
    code: "1pn",
    label: "Studio/1PN · 50m²",
    shortLabel: "Studio/1PN · 50m²",
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 50,
    priceFactor: 1.0,
    quadrant: "SW",
    color: "#38BDF8",
    viewNote: "Ban công kính ngắm sông Hàn, Cầu Rồng & pháo hoa quốc tế",
    propertySetId: "set-scr-1br-river",
  },
  {
    code: "2pn",
    label: "Căn 2PN Góc · 78m²",
    shortLabel: "2PN Góc · 78m²",
    bedrooms: 2,
    bathrooms: 2,
    areaM2: 78,
    priceFactor: 1.05,
    quadrant: "NE",
    color: "#34D399",
    viewNote: "Kính cong trực diện biển Mỹ Khê & bán đảo Sơn Trà",
    propertySetId: "set-scr-2br-ocean",
  },
  {
    code: "3pn",
    label: "Căn 3PN Panorama · 112m²",
    shortLabel: "3PN Panorama · 112m²",
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 112,
    priceFactor: 1.12,
    quadrant: "NW",
    color: "#F59E0B",
    viewNote: "Tầm nhìn kép 2 mặt nước: Sông Hàn – Cầu Trần Thị Lý & Biển Mỹ Khê",
    propertySetId: "set-scr-2br-ocean",
  },
  {
    code: "penthouse",
    label: "Sky Penthouse · 245m²",
    shortLabel: "Sky Penthouse · 245m²",
    bedrooms: 4,
    bathrooms: 3,
    areaM2: 245,
    priceFactor: 1.38,
    quadrant: "FULL",
    color: "#D4B06A",
    viewNote: "Đỉnh tháp Panoma 360° nhìn trọn sông Hàn, cầu Trần Thị Lý & đại dương",
    propertySetId: "set-scr-2br-ocean",
  },
];

export const FLAGSHIP_PROJECT_ARCHITECTURES: Record<string, ProjectArchitectureSpec> = {
  "the-metropole-thu-thiem": {
    slug: "the-metropole-thu-thiem",
    lat: 10.77894,
    lng: 106.71333,
    bearingDeg: 124.5,
    podiumWidthM: 156,
    podiumDepthM: 62,
    podiumHeightM: 10.5,
    poolPlacement: { xM: 2, zM: 21, widthM: 46, depthM: 13 },
    towers: [
      {
        id: "metropole-tower-a",
        code: "A",
        name: "Tháp A (Signature)",
        floors: 28,
        podiumFloors: 3,
        widthM: 30,
        depthM: 46,
        offsetXM: 56,
        offsetZM: -2,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "penthouse-terrace",
        viewSummary: "Trực diện sông Sài Gòn, cầu Ba Son & trung tâm Quận 1",
        unitTypes: buildTowerUnitTypes("metropole-tower-a", 28, 3, METROPOLE_UNIT_TEMPLATES),
      },
      {
        id: "metropole-tower-b",
        code: "B",
        name: "Tháp B (Parkview)",
        floors: 24,
        podiumFloors: 3,
        widthM: 34,
        depthM: 32,
        offsetXM: 0,
        offsetZM: -8,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "sky-lounge",
        viewSummary: "View Nhà hát Giao hưởng & công viên ven sông Thủ Thiêm",
        unitTypes: buildTowerUnitTypes("metropole-tower-b", 24, 3, METROPOLE_UNIT_TEMPLATES),
      },
      {
        id: "metropole-tower-c",
        code: "C",
        name: "Tháp C (Opera)",
        floors: 21,
        podiumFloors: 3,
        widthM: 30,
        depthM: 44,
        offsetXM: -54,
        offsetZM: -2,
        rotationDeg: 0,
        facade: "champagne-bronze",
        crownType: "louver-crown",
        viewSummary: "View lõi Tài chính Thủ Thiêm, Đại lộ Vòng Cung & Lô công viên 1-10",
        unitTypes: buildTowerUnitTypes("metropole-tower-c", 21, 3, METROPOLE_UNIT_TEMPLATES),
      },
    ],
    surroundings: {
      waterBody: {
        label: "Sông Sài Gòn",
        side: "northwest",
        distanceM: 160,
        widthM: 145,
      },
      bridge: {
        label: "Cầu Ba Son",
        side: "northwest",
        angleDeg: -24,
      },
      hasMetroViaduct: false,
      landmarks: [
        {
          id: "saigon-river",
          label: "Sông Sài Gòn",
          detail: "Mặt nước Sông Sài Gòn nhìn thẳng sang lõi trung tâm Quận 1 không bị che chắn",
          lat: 10.78015,
          lng: 106.71165,
        },
        {
          id: "ba-son-bridge",
          label: "Cầu Ba Son",
          detail: "Kết nối trực tiếp Quận 1 chỉ 2 phút qua Cầu Ba Son (Thủ Thiêm 2)",
          lat: 10.78055,
          lng: 106.71195,
        },
        {
          id: "thu-thiem-river-park",
          label: "Công viên ven sông Thủ Thiêm",
          detail: "Đại công viên cây xanh ven sông ngay trước mặt tiền Lô 1-16 The Metropole",
          lat: 10.7796,
          lng: 106.7124,
        },
        {
          id: "tran-bach-dang",
          label: "Đại lộ Trần Bạch Đằng",
          detail: "Trục Đại lộ Vòng Cung kết nối lõi Trung tâm Tài chính Thủ Thiêm",
          lat: 10.77805,
          lng: 106.71305,
        },
      ],
      mainBoulevards: [
        { label: "Trần Bạch Đằng (Đại lộ Vòng Cung)", orientation: "ew", offsetM: 46, widthM: 18 },
        { label: "Đường Tố Hữu (D1)", orientation: "ew", offsetM: -54, widthM: 15 },
        { label: "Đường R12 (Ven sông Thủ Thiêm)", orientation: "ns", offsetM: -68, widthM: 14 },
      ],
      greenParks: [
        { label: "Lô 1-7 · Công viên ven sông", xM: -64, zM: -26, wM: 38, dM: 34 },
        { label: "Lô 1-10 · Quỹ đất cây xanh Thủ Thiêm", xM: 68, zM: -28, wM: 42, dM: 36 },
      ],
      lowRiseContextBlocks: [
        { xM: -22, zM: -86, wM: 28, dM: 20, hM: 16 },
        { xM: 26, zM: -90, wM: 24, dM: 18, hM: 14 },
      ],
    },
  },

  "vinhomes-central-park": {
    slug: "vinhomes-central-park",
    lat: 10.79489,
    lng: 106.72159,
    bearingDeg: 49.5,
    podiumWidthM: 112,
    podiumDepthM: 70,
    podiumHeightM: 11.5,
    poolPlacement: { xM: -6, zM: 18, widthM: 24, depthM: 12 },
    towers: [
      {
        id: "vcp-landmark-81",
        code: "L81",
        name: "Landmark 81 Signature",
        floors: 45,
        podiumFloors: 4,
        widthM: 32,
        depthM: 32,
        offsetXM: 8,
        offsetZM: -11,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "helipad-spire",
        viewSummary: "Tháp biểu tượng giật cấp Landmark · Toàn cảnh sông Sài Gòn & công viên 14ha",
        unitTypes: buildTowerUnitTypes("vcp-landmark-81", 45, 4, VINHOMES_UNIT_TEMPLATES),
      },
      {
        id: "vcp-park-6",
        code: "P6",
        name: "Park 6",
        floors: 36,
        podiumFloors: 3,
        widthM: 22,
        depthM: 18,
        offsetXM: 34,
        offsetZM: 12,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "sky-lounge",
        viewSummary: "Trực diện Công viên 14ha Central Park & bến du thuyền",
        unitTypes: buildTowerUnitTypes("vcp-park-6", 36, 3, VINHOMES_UNIT_TEMPLATES),
      },
      {
        id: "vcp-central-3",
        code: "C3",
        name: "Central 3",
        floors: 34,
        podiumFloors: 3,
        widthM: 22,
        depthM: 18,
        offsetXM: -35,
        offsetZM: -5,
        rotationDeg: 0,
        facade: "champagne-bronze",
        crownType: "louver-crown",
        viewSummary: "View trục Nguyễn Hữu Cảnh, cầu Sài Gòn & hồ cảnh quan nội khu",
        unitTypes: buildTowerUnitTypes("vcp-central-3", 34, 3, VINHOMES_UNIT_TEMPLATES),
      },
    ],
    surroundings: {
      waterBody: {
        label: "Sông Sài Gòn",
        side: "east",
        distanceM: 155,
        widthM: 140,
      },
      hasMetroViaduct: false,
      landmarks: [
        {
          id: "central-park-14ha",
          label: "Công viên 14ha Central Park",
          detail: "Đại công viên ven sông 14 ha lớn bậc nhất nội đô TP.HCM kết nối qua cầu đi bộ",
          lat: 10.7944,
          lng: 106.72295,
        },
        {
          id: "tan-cang-boulevard",
          label: "Trục Công viên Tân Cảng",
          detail: "Trục giao thông nội khu ven công viên kết nối bến du thuyền & Sông Sài Gòn",
          lat: 10.795,
          lng: 106.72245,
        },
        {
          id: "saigon-river-vcp",
          label: "Sông Sài Gòn",
          detail: "Hơn 1 km mặt tiền bờ sông Sài Gòn ôm trọn phía Đông khu đô thị",
          lat: 10.7939,
          lng: 106.72315,
        },
      ],
      mainBoulevards: [
        { label: "Đường Nguyễn Hữu Cảnh", orientation: "ns", offsetM: -68, widthM: 18 },
        { label: "Trục Công viên Tân Cảng", orientation: "ew", offsetM: 52, widthM: 14 },
      ],
      greenParks: [
        { label: "Công viên 14ha Central Park", xM: 76, zM: 8, wM: 52, dM: 96 },
      ],
      lowRiseContextBlocks: [
        { xM: 46, zM: 48, wM: 14, dM: 12, hM: 11 },
        { xM: -58, zM: -46, wM: 22, dM: 16, hM: 18 },
      ],
    },
  },

  "masteri-thao-dien": {
    slug: "masteri-thao-dien",
    lat: 10.80256,
    lng: 106.74238,
    bearingDeg: -10.8,
    podiumWidthM: 96,
    podiumDepthM: 48,
    podiumHeightM: 11.2,
    poolPlacement: { xM: 2, zM: 12, widthM: 28, depthM: 11 },
    towers: [
      {
        id: "masteri-t1",
        code: "T1",
        name: "Tháp T1",
        floors: 39,
        podiumFloors: 4,
        widthM: 22,
        depthM: 18,
        offsetXM: -31,
        offsetZM: -4,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "louver-crown",
        viewSummary: "View trực diện Tuyến Metro Số 1 · Ga An Phú & Vincom Mega Mall",
        unitTypes: buildTowerUnitTypes("masteri-t1", 39, 4, MASTERI_UNIT_TEMPLATES),
      },
      {
        id: "masteri-t2",
        code: "T2",
        name: "Tháp T2",
        floors: 41,
        podiumFloors: 4,
        widthM: 22,
        depthM: 18,
        offsetXM: 0,
        offsetZM: -8,
        rotationDeg: 0,
        facade: "low-e-glass",
        crownType: "sky-lounge",
        viewSummary: "View hồ bơi nội khu resort & toàn cảnh trung tâm TP.HCM",
        unitTypes: buildTowerUnitTypes("masteri-t2", 41, 4, MASTERI_UNIT_TEMPLATES),
      },
      {
        id: "masteri-t5",
        code: "T5",
        name: "Tháp T5 (Masteri)",
        floors: 42,
        podiumFloors: 4,
        widthM: 22,
        depthM: 18,
        offsetXM: 31,
        offsetZM: -4,
        rotationDeg: 0,
        facade: "champagne-bronze",
        crownType: "penthouse-terrace",
        viewSummary: "View bán đảo biệt thự Thảo Điền & khúc uốn sông Sài Gòn",
        unitTypes: buildTowerUnitTypes("masteri-t5", 42, 4, MASTERI_UNIT_TEMPLATES),
      },
    ],
    surroundings: {
      waterBody: {
        label: "Sông Sài Gòn (Bán đảo Thảo Điền)",
        side: "north",
        distanceM: 185,
        widthM: 130,
      },
      hasMetroViaduct: true,
      metroLabel: "Tuyến Metro Số 1 · Ga An Phú",
      landmarks: [
        {
          id: "metro-an-phu",
          label: "Tuyến Metro Số 1 · Ga An Phú",
          detail: "Cầu đi bộ kết nối trực tiếp từ khối đế Masteri Thảo Điền lên Ga An Phú (Metro Số 1)",
          lat: 10.80212,
          lng: 106.74225,
        },
        {
          id: "vincom-mega-mall",
          label: "Vincom Mega Mall Thảo Điền",
          detail: "Trung tâm thương mại Vincom Mega Mall ngay liền kề khối đế dự án",
          lat: 10.80235,
          lng: 106.74135,
        },
        {
          id: "thao-dien-lake",
          label: "Hồ điều hoà & Công viên Thảo Điền",
          detail: "Hồ điều hoà sinh thái và vườn nhiệt đới nội khu phía Bắc bán đảo Thảo Điền",
          lat: 10.80375,
          lng: 106.74215,
        },
      ],
      mainBoulevards: [
        { label: "Xa lộ Hà Nội (Võ Nguyên Giáp)", orientation: "ew", offsetM: 48, widthM: 22 },
        { label: "Đường Thảo Điền", orientation: "ns", offsetM: -62, widthM: 14 },
      ],
      greenParks: [
        { label: "Công viên nội khu & Hồ điều hoà Thảo Điền", xM: -46, zM: -44, wM: 36, dM: 28 },
      ],
      lowRiseContextBlocks: [
        { xM: -34, zM: -74, wM: 14, dM: 12, hM: 10 },
        { xM: 8, zM: -76, wM: 14, dM: 12, hM: 10 },
      ],
    },
  },

  "starlake-tay-ho-tay": {
    slug: "starlake-tay-ho-tay",
    lat: 21.0525,
    lng: 105.79156,
    bearingDeg: 0,
    podiumWidthM: 250,
    podiumDepthM: 86,
    podiumHeightM: 10.2,
    poolPlacement: { xM: -2, zM: 29, widthM: 40, depthM: 15 },
    towers: [
      {
        id: "starlake-k3",
        code: "K3",
        name: "Tháp K3",
        floors: 24,
        podiumFloors: 3,
        widthM: 44,
        depthM: 42,
        offsetXM: -96,
        offsetZM: 3,
        rotationDeg: 0,
        facade: "travertine-glass",
        crownType: "sky-lounge",
        viewSummary: "View hồ điều hoà trung tâm 4,5 ha & Hồ Tây",
        unitTypes: buildTowerUnitTypes("starlake-k3", 24, 3, STARLAKE_UNIT_TEMPLATES),
      },
      {
        id: "starlake-k5",
        code: "K5",
        name: "Tháp K5",
        floors: 24,
        podiumFloors: 3,
        widthM: 44,
        depthM: 34,
        offsetXM: -2,
        offsetZM: -8,
        rotationDeg: 0,
        facade: "travertine-glass",
        crownType: "penthouse-terrace",
        viewSummary: "View trục đại lộ Nguyễn Văn Huyên kéo dài & công viên Ngoại giao đoàn",
        unitTypes: buildTowerUnitTypes("starlake-k5", 24, 3, STARLAKE_UNIT_TEMPLATES),
      },
      {
        id: "starlake-h9",
        code: "H9",
        name: "Tháp H9",
        floors: 20,
        podiumFloors: 3,
        widthM: 44,
        depthM: 42,
        offsetXM: 96,
        offsetZM: 3,
        rotationDeg: 0,
        facade: "travertine-glass",
        crownType: "louver-crown",
        viewSummary: "View khu biệt thự đơn lập Starlake & quảng trường cảnh quan",
        unitTypes: buildTowerUnitTypes("starlake-h9", 20, 3, STARLAKE_UNIT_TEMPLATES),
      },
    ],
    surroundings: {
      waterBody: {
        label: "Hồ Tây / Hồ điều hoà Starlake",
        side: "east",
        distanceM: 190,
        widthM: 110,
      },
      hasMetroViaduct: false,
      landmarks: [
        {
          id: "starlake-villas",
          label: "Khu Biệt thự Starlake",
          detail: "Phân khu biệt thự compound thấp tầng H7–H10 chuẩn quy hoạch Hàn Quốc ngay phía Bắc",
          lat: 21.05355,
          lng: 105.7916,
        },
        {
          id: "starlake-lake-direction",
          label: "Hồ Tây / Starlake 4,5 ha",
          detail: "Hướng nhìn trực diện hồ điều hoà trung tâm Starlake 4,5 ha và Hồ Tây",
          lat: 21.0533,
          lng: 105.7936,
        },
        {
          id: "starlake-avenue",
          label: "Trục nội khu Starlake",
          detail: "Đại lộ quy hoạch chuẩn bàn cờ 0° kết nối trục Nguyễn Văn Huyên kéo dài",
          lat: 21.05192,
          lng: 105.79156,
        },
      ],
      mainBoulevards: [
        { label: "Đường Nguyễn Văn Huyên kéo dài", orientation: "ns", offsetM: -64, widthM: 18 },
        { label: "Trục Trung tâm Tây Hồ Tây", orientation: "ew", offsetM: 46, widthM: 16 },
      ],
      greenParks: [
        { label: "Công viên Ngoại giao đoàn", xM: -58, zM: -46, wM: 40, dM: 34 },
      ],
      lowRiseContextBlocks: [
        { xM: -44, zM: 58, wM: 14, dM: 11, hM: 12 },
        { xM: 26, zM: 60, wM: 15, dM: 12, hM: 13 },
      ],
    },
  },

  "sun-cosmo-residence-da-nang": {
    slug: "sun-cosmo-residence-da-nang",
    lat: 16.05141,
    lng: 108.23359,
    bearingDeg: -8,
    podiumWidthM: 50,
    podiumDepthM: 42,
    podiumHeightM: 10.5,
    poolPlacement: { xM: 0, zM: 13, widthM: 22, depthM: 8 },
    towers: [
      {
        id: "sun-cosmo-panoma-1",
        code: "P1",
        name: "Panoma 1 (Sông Hàn)",
        floors: 33,
        podiumFloors: 3,
        widthM: 17,
        depthM: 21,
        offsetXM: -13,
        offsetZM: -3,
        rotationDeg: 0,
        facade: "coastal-glass",
        crownType: "penthouse-terrace",
        viewSummary: "Trực diện sông Hàn, cầu Trần Thị Lý & Cầu Rồng trung tâm Đà Nẵng",
        unitTypes: buildTowerUnitTypes("sun-cosmo-panoma-1", 33, 3, SUN_COSMO_UNIT_TEMPLATES),
      },
      {
        id: "sun-cosmo-panoma-2",
        code: "P2",
        name: "Panoma 2 (Biển Mỹ Khê)",
        floors: 27,
        podiumFloors: 3,
        widthM: 17,
        depthM: 21,
        offsetXM: 13,
        offsetZM: -3,
        rotationDeg: 0,
        facade: "coastal-glass",
        crownType: "sky-lounge",
        viewSummary: "Tầm nhìn biển Mỹ Khê, bán đảo Sơn Trà & đại lộ ven sông Trần Hưng Đạo",
        unitTypes: buildTowerUnitTypes("sun-cosmo-panoma-2", 27, 3, SUN_COSMO_UNIT_TEMPLATES),
      },
    ],
    surroundings: {
      waterBody: {
        label: "Sông Hàn",
        side: "west",
        distanceM: 130,
        widthM: 145,
      },
      bridge: {
        label: "Cầu Trần Thị Lý",
        side: "northwest",
        angleDeg: 18,
      },
      hasMetroViaduct: false,
      landmarks: [
        {
          id: "han-river",
          label: "Sông Hàn",
          detail: "Tầm nhìn trực diện mặt nước Sông Hàn & công viên dạo bộ bờ Đông",
          lat: 16.0504,
          lng: 108.23235,
        },
        {
          id: "tran-thi-ly-bridge",
          label: "Cầu Trần Thị Lý",
          detail: "Vị trí giao điểm vàng ngay chân Cầu Trần Thị Lý kết nối Hải Châu – Sơn Trà – Mỹ Khê",
          lat: 16.05092,
          lng: 108.2335,
        },
        {
          id: "tran-hung-dao",
          label: "Đường Trần Hưng Đạo",
          detail: "Mặt tiền trục lễ hội pháo hoa quốc tế Trần Hưng Đạo ven bờ Đông Sông Hàn",
          lat: 16.0516,
          lng: 108.23322,
        },
      ],
      mainBoulevards: [
        { label: "Đường Trần Hưng Đạo (Bờ Đông sông Hàn)", orientation: "ns", offsetM: -56, widthM: 16 },
        { label: "Đại lộ Nguyễn Văn Thoại (Ra biển Mỹ Khê)", orientation: "ew", offsetM: 48, widthM: 18 },
      ],
      greenParks: [
        { label: "Công viên bờ Đông sông Hàn", xM: -52, zM: 32, wM: 28, dM: 46 },
      ],
      lowRiseContextBlocks: [
        { xM: 46, zM: 20, wM: 12, dM: 18, hM: 18 },
        { xM: 46, zM: -2, wM: 12, dM: 18, hM: 18 },
      ],
    },
  },
};

/**
 * Toạ độ seed ban đầu trong `projects.ts` — dùng để tự động hiệu chuẩn sang toạ độ vệ tinh thực tế
 * của 5 dự án trọng điểm mà vẫn tôn trọng toạ độ tuỳ chỉnh khi quản trị viên tạo/sửa dự án mới.
 */
const FLAGSHIP_LEGACY_SEED_COORDS: Record<string, { lat: number; lng: number }> = {
  "the-metropole-thu-thiem": { lat: 10.7758, lng: 106.7155 },
  "vinhomes-central-park": { lat: 10.7948, lng: 106.7212 },
  "masteri-thao-dien": { lat: 10.8025, lng: 106.7425 },
  "starlake-tay-ho-tay": { lat: 21.0548, lng: 105.7985 },
  "sun-cosmo-residence-da-nang": { lat: 16.0518, lng: 108.2345 },
};

function isNearLegacySeedCoord(slug: string, lat?: number, lng?: number): boolean {
  const seed = FLAGSHIP_LEGACY_SEED_COORDS[slug];
  if (!seed || typeof lat !== "number" || typeof lng !== "number") return false;
  return Math.abs(lat - seed.lat) < 0.0005 && Math.abs(lng - seed.lng) < 0.0005;
}

/**
 * Chuẩn hoá toạ độ GPS của điểm dự án trọng điểm (MapLibre Marker / Sa bàn 3D / Tower3DExplorer)
 * về đúng tâm thửa đất đã hiệu chuẩn trên ảnh vệ tinh Esri World Imagery.
 */
export function resolveCalibratedFlagshipCoords(input: {
  id?: string;
  slug?: string;
  projectSlug?: string;
  projectName?: string;
  name?: string;
  href?: string;
  lat: number;
  lng: number;
  bearingDeg?: number;
  lotWidthM?: number;
  lotDepthM?: number;
  customTowers?: CustomTowerInput[];
}): { lat: number; lng: number } {
  const hasExplicitOverride =
    typeof input.bearingDeg === "number" ||
    typeof input.lotWidthM === "number" ||
    typeof input.lotDepthM === "number" ||
    (Array.isArray(input.customTowers) && input.customTowers.length > 0);
  if (hasExplicitOverride) {
    return { lat: input.lat, lng: input.lng };
  }

  const isFlagshipProjectPoint =
    Boolean(input.id && input.id in PROJECT_ID_TO_SLUG) ||
    Boolean(input.href && input.href.startsWith("/du-an/"));
  if (!isFlagshipProjectPoint) {
    return { lat: input.lat, lng: input.lng };
  }

  const matchedSlug = matchFlagshipProjectSlug(input);
  if (!matchedSlug) {
    return { lat: input.lat, lng: input.lng };
  }

  const base = FLAGSHIP_PROJECT_ARCHITECTURES[matchedSlug];
  if (base && isNearLegacySeedCoord(matchedSlug, input.lat, input.lng)) {
    return { lat: base.lat, lng: base.lng };
  }
  return { lat: input.lat, lng: input.lng };
}

const NAME_TO_FLAGSHIP_SLUG: Array<[RegExp, string]> = [
  [/metropole/i, "the-metropole-thu-thiem"],
  [/vinhomes\s+central\s+park/i, "vinhomes-central-park"],
  [/masteri\s+th[aả]o\s+[đd]i[eề]n/i, "masteri-thao-dien"],
  [/starlake/i, "starlake-tay-ho-tay"],
  [/sun\s+cosmo/i, "sun-cosmo-residence-da-nang"],
];

export function matchFlagshipProjectSlug(input: {
  id?: string;
  slug?: string;
  projectSlug?: string;
  projectName?: string;
  name?: string;
  href?: string;
}): string | undefined {
  const candidates = [input.slug, input.projectSlug];
  for (const cand of candidates) {
    if (cand && cand in FLAGSHIP_PROJECT_ARCHITECTURES) {
      return cand;
    }
  }
  if (input.id && input.id in PROJECT_ID_TO_SLUG) {
    const mapped = PROJECT_ID_TO_SLUG[input.id];
    if (mapped in FLAGSHIP_PROJECT_ARCHITECTURES) return mapped;
  }
  if (input.href?.startsWith("/du-an/")) {
    const slug = input.href.replace(/^\/du-an\//, "").split(/[?#]/)[0];
    if (slug && slug in FLAGSHIP_PROJECT_ARCHITECTURES) return slug;
  }
  const textToMatch = `${input.slug ?? ""} ${input.projectSlug ?? ""} ${input.projectName ?? ""} ${input.name ?? ""}`;
  for (const [pattern, slug] of NAME_TO_FLAGSHIP_SLUG) {
    if (pattern.test(textToMatch)) return slug;
  }
  return undefined;
}

const CUSTOM_TOWER_VIEWS = [
  "Tầm nhìn trực diện mặt nước & công viên trung tâm",
  "View hồ bơi vô cực & vườn cảnh quan nội khu",
  "View đại lộ thương mại & đường chân trời đô thị",
  "View toàn cảnh khu đô thị & vườn treo Sky Garden",
] as const;

function buildDynamicTowersFromCustom(
  slug: string,
  customTowers: CustomTowerInput[],
  podiumWidthM: number,
  podiumDepthM: number,
  baseFacade: TowerFacadeStyle,
  templates: readonly UnitTypeTemplate[],
): ProjectTowerSpec[] {
  const valid = customTowers
    .map((t, idx) => ({
      name: (t.name ?? "").trim() || `Tháp ${String.fromCharCode(65 + idx)}`,
      floors: Math.max(3, Math.min(88, Math.round(Number(t.floors) || 24))),
    }))
    .filter((t) => t.floors > 0);

  const count = valid.length;
  if (count === 0) return [];

  const usableSpanX = Math.max(24, podiumWidthM - 10);
  const slotWidth = Math.min(22, Math.max(12, (usableSpanX - (count - 1) * 4.5) / count));
  const slotDepth = Math.min(17, Math.max(11, podiumDepthM * 0.34));

  return valid.map((spec, idx) => {
    const code = idx < 26 ? String.fromCharCode(65 + idx) : `T${idx + 1}`;
    const norm = count > 1 ? (idx / (count - 1)) * 2 - 1 : 0;
    const halfSpread = Math.max(0, (usableSpanX - slotWidth) / 2);
    const offsetXM = Math.round(norm * halfSpread * 10) / 10;
    const offsetZM = Math.round((-podiumDepthM * 0.14 + Math.abs(norm) * 3.5) * 10) / 10;
    const podiumFloors = spec.floors <= 6 ? 1 : spec.floors <= 12 ? 2 : 3;
    const crownType: TowerCrownType =
      spec.floors >= 40 && idx === 0
        ? "helipad-spire"
        : idx % 3 === 0
          ? "penthouse-terrace"
          : idx % 3 === 1
            ? "sky-lounge"
            : "louver-crown";
    const towerId = `${slug}-tower-${code.toLowerCase()}`;

    return {
      id: towerId,
      code,
      name: spec.name,
      floors: spec.floors,
      podiumFloors,
      widthM: Math.round(slotWidth * 10) / 10,
      depthM: Math.round(slotDepth * 10) / 10,
      offsetXM,
      offsetZM,
      rotationDeg: Math.round(-norm * 6),
      facade: baseFacade,
      crownType,
      viewSummary: CUSTOM_TOWER_VIEWS[idx % CUSTOM_TOWER_VIEWS.length],
      unitTypes: buildTowerUnitTypes(towerId, spec.floors, podiumFloors, templates),
    };
  });
}

function buildFallbackSurroundings(
  lat: number,
  citySlug?: string,
): ProjectSurroundingsContext {
  const isDanang = citySlug === "da-nang" || (lat >= 13.5 && lat < 18.5);
  const isHanoi = citySlug === "ha-noi" || lat >= 18.5;

  if (isDanang) {
    return {
      waterBody: { label: "Sông Hàn & Biển Mỹ Khê", side: "east", distanceM: 140, widthM: 140 },
      hasMetroViaduct: false,
      mainBoulevards: [
        { label: "Đại lộ ven biển", orientation: "ns", offsetM: -56, widthM: 16 },
        { label: "Đường kết nối trung tâm", orientation: "ew", offsetM: 48, widthM: 14 },
      ],
      greenParks: [{ label: "Công viên cảnh quan ven biển", xM: 52, zM: -20, wM: 34, dM: 42 }],
      lowRiseContextBlocks: [{ xM: -54, zM: -48, wM: 16, dM: 14, hM: 14 }],
    };
  }

  if (isHanoi) {
    return {
      waterBody: { label: "Hồ cảnh quan khu đô thị", side: "south", distanceM: 110, widthM: 90 },
      hasMetroViaduct: false,
      mainBoulevards: [
        { label: "Trục đại lộ trung tâm", orientation: "ew", offsetM: 46, widthM: 18 },
        { label: "Đường quy hoạch nội khu", orientation: "ns", offsetM: -60, widthM: 14 },
      ],
      greenParks: [{ label: "Công viên cây xanh đô thị", xM: -52, zM: -36, wM: 36, dM: 32 }],
      lowRiseContextBlocks: [
        { xM: 50, zM: -48, wM: 16, dM: 13, hM: 14 },
        { xM: -46, zM: 52, wM: 15, dM: 12, hM: 12 },
      ],
    };
  }

  return {
    waterBody: { label: "Sông cảnh quan", side: "northwest", distanceM: 145, widthM: 130 },
    hasMetroViaduct: false,
    mainBoulevards: [
      { label: "Đại lộ chính dự án", orientation: "ew", offsetM: 46, widthM: 18 },
      { label: "Đường cảnh quan ven sông", orientation: "ns", offsetM: -62, widthM: 14 },
    ],
    greenParks: [
      { label: "Công viên ven sông", xM: -54, zM: -28, wM: 36, dM: 32 },
      { label: "Quảng trường cây xanh", xM: 56, zM: 34, wM: 36, dM: 28 },
    ],
    lowRiseContextBlocks: [{ xM: 48, zM: -62, wM: 20, dM: 15, hM: 15 }],
  };
}

/**
 * Single Source of Truth resolver:
 * Trả về cấu hình kiến trúc đồng bộ cho 5 dự án trọng điểm và mọi dự án tạo từ Admin Studio.
 */
export function resolveProjectArchitecture(
  project: ProjectArchitectureInput,
): ProjectArchitectureSpec {
  const matchedSlug = matchFlagshipProjectSlug({
    slug: project.slug,
    name: project.name,
  });
  const base = matchedSlug ? FLAGSHIP_PROJECT_ARCHITECTURES[matchedSlug] : undefined;

  const hasExplicitGeoOverride =
    typeof project.bearingDeg === "number" ||
    typeof project.lotWidthM === "number" ||
    typeof project.lotDepthM === "number" ||
    (Array.isArray(project.customTowers) && project.customTowers.length > 0);

  const snapToCalibratedBase =
    Boolean(base && matchedSlug && !hasExplicitGeoOverride) &&
    (typeof project.lat !== "number" ||
      typeof project.lng !== "number" ||
      !Number.isFinite(project.lat) ||
      !Number.isFinite(project.lng) ||
      isNearLegacySeedCoord(matchedSlug!, project.lat, project.lng));

  const lat = snapToCalibratedBase
    ? base!.lat
    : typeof project.lat === "number" && Number.isFinite(project.lat)
      ? project.lat
      : (base?.lat ?? 10.77894);
  const lng = snapToCalibratedBase
    ? base!.lng
    : typeof project.lng === "number" && Number.isFinite(project.lng)
      ? project.lng
      : (base?.lng ?? 106.71333);

  const parcel = resolveParcelFootprint({
    projectSlug: matchedSlug ?? project.slug,
    projectName: project.name,
    lat,
    lng,
    propertyType: "can-ho",
    vip: true,
    bearingDeg: project.bearingDeg,
    lotWidthM: project.lotWidthM,
    lotDepthM: project.lotDepthM,
  });

  const bearingDeg =
    typeof project.bearingDeg === "number" && Number.isFinite(project.bearingDeg)
      ? project.bearingDeg
      : (base?.bearingDeg ?? parcel.bearingDeg);

  const hasLotWidthOverride =
    typeof project.lotWidthM === "number" &&
    Number.isFinite(project.lotWidthM) &&
    project.lotWidthM > 0;
  const hasLotDepthOverride =
    typeof project.lotDepthM === "number" &&
    Number.isFinite(project.lotDepthM) &&
    project.lotDepthM > 0;

  const podiumWidthM = hasLotWidthOverride
    ? Math.max(30, Math.round((project.lotWidthM! - parcel.setbackM * 2) * 0.92 * 10) / 10)
    : (base?.podiumWidthM ?? Math.max(46, Math.round((parcel.lotWidthM - parcel.setbackM * 2) * 0.9)));
  const podiumDepthM = hasLotDepthOverride
    ? Math.max(26, Math.round((project.lotDepthM! - parcel.setbackM * 2) * 0.88 * 10) / 10)
    : (base?.podiumDepthM ?? Math.max(38, Math.round((parcel.lotDepthM - parcel.setbackM * 2) * 0.88)));
  const podiumHeightM = base?.podiumHeightM ?? 10.5;

  const hasCustomTowers = Array.isArray(project.customTowers) && project.customTowers.length > 0;

  if (base && !hasCustomTowers) {
    return {
      ...base,
      slug: project.slug || base.slug,
      lat,
      lng,
      bearingDeg,
      podiumWidthM,
      podiumDepthM,
      podiumHeightM,
    };
  }

  const baseFacade: TowerFacadeStyle =
    base?.towers[0]?.facade ??
    (project.citySlug === "da-nang"
      ? "coastal-glass"
      : project.citySlug === "ha-noi"
        ? "travertine-glass"
        : "low-e-glass");

  const unitTemplates: readonly UnitTypeTemplate[] =
    matchedSlug === "vinhomes-central-park"
      ? VINHOMES_UNIT_TEMPLATES
      : matchedSlug === "masteri-thao-dien"
        ? MASTERI_UNIT_TEMPLATES
        : matchedSlug === "starlake-tay-ho-tay"
          ? STARLAKE_UNIT_TEMPLATES
          : matchedSlug === "sun-cosmo-residence-da-nang"
            ? SUN_COSMO_UNIT_TEMPLATES
            : METROPOLE_UNIT_TEMPLATES;

  const dynamicSpecs: CustomTowerInput[] = hasCustomTowers
    ? project.customTowers!
    : [
        { name: "Tháp A (Signature)", floors: 28 },
        { name: "Tháp B (Parkview)", floors: 24 },
      ];

  const towers = buildDynamicTowersFromCustom(
    project.slug || "du-an",
    dynamicSpecs,
    podiumWidthM,
    podiumDepthM,
    baseFacade,
    unitTemplates,
  );

  return {
    slug: project.slug || "du-an",
    lat,
    lng,
    bearingDeg,
    podiumWidthM,
    podiumDepthM,
    podiumHeightM,
    towers,
    surroundings: base?.surroundings ?? buildFallbackSurroundings(lat, project.citySlug),
  };
}

export type FloorZoneKind = "podium" | "typical" | "penthouse";

export function getFloorZoneKind(tower: ProjectTowerSpec, floor: number): FloorZoneKind {
  const clamped = Math.max(1, Math.min(tower.floors, Math.round(floor)));
  if (clamped <= tower.podiumFloors) return "podium";
  if (clamped >= tower.floors) return "penthouse";
  return "typical";
}

export function getUnitTypesForFloor(
  tower: ProjectTowerSpec,
  floor: number,
): TowerUnitTypeSpec[] {
  const clamped = Math.max(1, Math.min(tower.floors, Math.round(floor)));
  return tower.unitTypes.filter((u) => clamped >= u.floorMin && clamped <= u.floorMax);
}

export function getRepresentativeFloorForUnitType(
  tower: ProjectTowerSpec,
  unitType: TowerUnitTypeSpec,
  currentFloor?: number,
): number {
  if (
    typeof currentFloor === "number" &&
    currentFloor >= unitType.floorMin &&
    currentFloor <= unitType.floorMax
  ) {
    return currentFloor;
  }
  if (unitType.code === "penthouse") {
    return unitType.floorMax;
  }
  const preferred = Math.min(15, Math.round((unitType.floorMin + unitType.floorMax) / 2));
  return Math.max(unitType.floorMin, Math.min(unitType.floorMax, preferred));
}

export function computeUnitTypePricing(
  priceFromPerM2: number,
  unitType: TowerUnitTypeSpec,
  floor: number,
  towerMaxFloors: number,
): { pricePerM2Vnd: number; totalPriceVnd: number } {
  const safeBase = priceFromPerM2 > 0 ? priceFromPerM2 : 85_000_000;
  const clampedFloor = Math.max(1, Math.min(towerMaxFloors, floor));
  const floorPremium = 1 + Math.max(0, clampedFloor - 6) * 0.0045;
  const pricePerM2Vnd =
    Math.round((safeBase * unitType.priceFactor * floorPremium) / 1_000_000) * 1_000_000;
  const totalPriceVnd =
    Math.round((pricePerM2Vnd * unitType.areaM2) / 10_000_000) * 10_000_000;
  return { pricePerM2Vnd, totalPriceVnd };
}
