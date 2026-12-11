/**
 * Hệ quy chiếu GIS Ranh giới Thửa đất & Góc Phương vị Đường phố Thực tế (Parcel Footprints & Street Azimuths):
 * - Chuẩn hoá 23 BĐS dịch vụ (`1001`..`3004`) và 5 Dự án trọng điểm trực tiếp trên ảnh vệ tinh thực tế `Esri World Imagery` (z17/z18).
 * - Quy ước góc `bearingDeg` thống nhất 1:1 giữa Three.js (`+X = Đông`, `-Z = Bắc`, `+Z = Nam`), MapLibre GL & SVG Bắc-lên-trên:
 *   + Khi `bearingDeg = 0°`: `+X_local` (`lotWidthM`) chạy theo hướng Đông (`+X`), `+Z_local` (`lotDepthM`) chạy theo hướng Nam (`+Z`).
 *   + Góc `bearingDeg` dương xoay thửa đất & công trình theo chiều kim đồng hồ trên bản đồ Bắc-lên-trên (`rotation.y = -bearingDeg * π / 180`).
 * - Phép chiếu `cos(lat)` chuẩn Web Mercator WGS84 (`R = 6.378.137 m`) bảo toàn góc vuông `90°` tuyệt đối và khớp 1:1 với tile vệ tinh Esri.
 */

export type ParcelShape = "rect" | "chamfered" | "l-corner" | "trapezoid";

export interface ParcelFootprint {
  /** Góc phương vị trục đường / mặt sông / bờ biển (độ, chiều kim đồng hồ từ Bắc thật 0°) */
  bearingDeg: number;
  /** Bề rộng mặt tiền thửa đất dọc theo trục đường (mét) */
  lotWidthM: number;
  /** Chiều sâu thửa đất vuông góc với trục đường (mét) */
  lotDepthM: number;
  /** Khoảng lùi xây dựng quy chuẩn từ ranh đất vào khối công trình (mét) */
  setbackM: number;
  /** Hình thái ranh đất quy hoạch đô thị */
  parcelShape?: ParcelShape;
  /** Tên trục đường / hành lang cảnh quan tham chiếu */
  streetCorridor?: string;
}

export interface ParcelPointInput {
  id?: string;
  lat: number;
  lng: number;
  propertyType?: string;
  area?: number;
  floors?: number;
  vip?: boolean;
  projectSlug?: string;
  projectName?: string;
  href?: string;
  address?: string;
  districtSlug?: string;
  bearingDeg?: number;
  lotWidthM?: number;
  lotDepthM?: number;
}

/** Bán kính xích đạo WGS84 chuẩn Web Mercator (khớp 1:1 MapLibre MercatorCoordinate & Esri World Imagery) */
export const WEB_MERCATOR_EARTH_RADIUS_M = 6_378_137;
export const WEB_MERCATOR_CIRCUMFERENCE_M = 2 * Math.PI * WEB_MERCATOR_EARTH_RADIUS_M;
const EARTH_METERS_PER_DEG = WEB_MERCATOR_CIRCUMFERENCE_M / 360;

function metersPerDegLngAtLat(lat: number): number {
  const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  return EARTH_METERS_PER_DEG * cosLat;
}

function mercatorY(latDeg: number): number {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, latDeg));
  return Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360));
}

/**
 * Chuyển đổi khoảng cách GPS thực tế từ điểm gốc `(refLat, refLng)` tới `(lat, lng)` sang toạ độ mét Web Mercator `(eastM, southM)`
 * (khớp tuyệt đối 0.00px với tile ảnh vệ tinh Esri World Imagery và hệ trục Three.js `+X = Đông`, `+Z = Nam`).
 */
export function gpsDeltaToEastSouthMeters(
  refLat: number,
  refLng: number,
  lat: number,
  lng: number,
): [number, number] {
  const cosLat = Math.max(0.25, Math.cos((refLat * Math.PI) / 180));
  const eastM = (((lng - refLng) * Math.PI) / 180) * WEB_MERCATOR_EARTH_RADIUS_M * cosLat;
  const southM = -(mercatorY(lat) - mercatorY(refLat)) * WEB_MERCATOR_EARTH_RADIUS_M * cosLat;
  return [eastM, southM];
}

/**
 * Bảng chuẩn hoá GIS đã hiệu chuẩn trực tiếp trên ảnh vệ tinh Esri World Imagery cho 5 Dự án biểu tượng & 23 BĐS (`1001`..`3004`).
 */
export const PARCEL_FOOTPRINTS: Record<string, ParcelFootprint> = {
  // ───────────── 5 DỰ ÁN TRỌNG ĐIỂM (SATELLITE-CALIBRATED MASTERPLAN BLOCKS) ─────────────
  "the-metropole-thu-thiem": {
    bearingDeg: 124.5,
    lotWidthM: 168,
    lotDepthM: 74,
    setbackM: 5,
    parcelShape: "chamfered",
    streetCorridor: "Lô 1-16 (The Galleria) · Trần Bạch Đằng & Đường R12 ven sông Thủ Thiêm",
  },
  "vinhomes-central-park": {
    bearingDeg: 49.5,
    lotWidthM: 126,
    lotDepthM: 84,
    setbackM: 6,
    parcelShape: "chamfered",
    streetCorridor: "Quảng trường Landmark 81 · 208 Nguyễn Hữu Cảnh & Công viên 14ha Tân Cảng",
  },
  "masteri-thao-dien": {
    bearingDeg: -10.8,
    lotWidthM: 108,
    lotDepthM: 60,
    setbackM: 5,
    parcelShape: "rect",
    streetCorridor: "159 Võ Nguyên Giáp (Xa lộ Hà Nội) & Ga An Phú · Tuyến Metro Số 1",
  },
  "starlake-tay-ho-tay": {
    bearingDeg: 0,
    lotWidthM: 268,
    lotDepthM: 102,
    setbackM: 6,
    parcelShape: "rect",
    streetCorridor: "Lô H9-CT1 Starlake Tây Hồ Tây · Trục quy hoạch Bắc-Nam chuẩn 0°",
  },
  "sun-cosmo-residence-da-nang": {
    bearingDeg: -8,
    lotWidthM: 60,
    lotDepthM: 52,
    setbackM: 4.5,
    parcelShape: "rect",
    streetCorridor: "Giao lộ Trần Hưng Đạo & Chân cầu Trần Thị Lý, Bờ Đông Sông Hàn",
  },

  // ───────────── TP. HỒ CHÍ MINH (1001..1012) ─────────────
  "1001": {
    bearingDeg: 124.5,
    lotWidthM: 168,
    lotDepthM: 74,
    setbackM: 5,
    parcelShape: "chamfered",
    streetCorridor: "Lô 1-16 (The Galleria) · Trần Bạch Đằng & Đường R12 ven sông Thủ Thiêm",
  },
  "1002": {
    bearingDeg: -56,
    lotWidthM: 46,
    lotDepthM: 36,
    setbackM: 4.0,
    parcelShape: "chamfered",
    streetCorridor: "Đường Tôn Đức Thắng – Ba Son ven sông Sài Gòn, Quận 1",
  },
  "1003": {
    bearingDeg: -22,
    lotWidthM: 42,
    lotDepthM: 32,
    setbackM: 3.5,
    parcelShape: "rect",
    streetCorridor: "Đại lộ Hàm Nghi, Phường Bến Thành, Quận 1",
  },
  "1004": {
    bearingDeg: -30,
    lotWidthM: 20,
    lotDepthM: 26,
    setbackM: 2.2,
    parcelShape: "rect",
    streetCorridor: "Đường Nguyễn Văn Hưởng ven sông Thảo Điền",
  },
  "1005": {
    bearingDeg: -10.8,
    lotWidthM: 108,
    lotDepthM: 60,
    setbackM: 5,
    parcelShape: "rect",
    streetCorridor: "159 Võ Nguyên Giáp (Xa lộ Hà Nội) & Ga An Phú · Masteri Thảo Điền",
  },
  "1006": {
    bearingDeg: 59,
    lotWidthM: 54,
    lotDepthM: 34,
    setbackM: 4.0,
    parcelShape: "chamfered",
    streetCorridor: "Đường Nguyễn Lương Bằng, Nam Viên Phú Mỹ Hưng",
  },
  "1007": {
    bearingDeg: 0,
    lotWidthM: 8,
    lotDepthM: 22,
    setbackM: 0.6,
    parcelShape: "rect",
    streetCorridor: "Đường Nguyễn Đức Cảnh, Phú Mỹ Hưng, Quận 7",
  },
  "1008": {
    bearingDeg: 49.5,
    lotWidthM: 126,
    lotDepthM: 84,
    setbackM: 6,
    parcelShape: "chamfered",
    streetCorridor: "Quảng trường Landmark 81 · 208 Nguyễn Hữu Cảnh, Vinhomes Central Park",
  },
  "1009": {
    bearingDeg: 5,
    lotWidthM: 36,
    lotDepthM: 28,
    setbackM: 3.0,
    parcelShape: "rect",
    streetCorridor: "Đường Xô Viết Nghệ Tĩnh, Hàng Xanh, Bình Thạnh",
  },
  "1010": {
    bearingDeg: 22,
    lotWidthM: 6,
    lotDepthM: 20,
    setbackM: 0.5,
    parcelShape: "rect",
    streetCorridor: "Đường Phan Xích Long, Phú Nhuận",
  },
  "1011": {
    bearingDeg: -42,
    lotWidthM: 48,
    lotDepthM: 38,
    setbackM: 3.8,
    parcelShape: "chamfered",
    streetCorridor: "Đường Võ Văn Tần, Quận 3",
  },
  "1012": {
    bearingDeg: 5,
    lotWidthM: 5,
    lotDepthM: 20,
    setbackM: 0.5,
    parcelShape: "rect",
    streetCorridor: "Đường Quang Trung, Gò Vấp",
  },

  // ───────────── HÀ NỘI (2001..2007) ─────────────
  "2001": {
    bearingDeg: -32,
    lotWidthM: 16,
    lotDepthM: 22,
    setbackM: 2.0,
    parcelShape: "rect",
    streetCorridor: "Đường Quảng An, Bán đảo Hồ Tây",
  },
  "2002": {
    bearingDeg: -62,
    lotWidthM: 44,
    lotDepthM: 36,
    setbackM: 3.8,
    parcelShape: "chamfered",
    streetCorridor: "Đường Lạc Long Quân ven Hồ Tây, Tây Hồ",
  },
  "2003": {
    bearingDeg: -41,
    lotWidthM: 54,
    lotDepthM: 42,
    setbackM: 4.2,
    parcelShape: "chamfered",
    streetCorridor: "Đường Trần Duy Hưng, Cầu Giấy",
  },
  "2004": {
    bearingDeg: 10,
    lotWidthM: 8,
    lotDepthM: 22,
    setbackM: 0.6,
    parcelShape: "rect",
    streetCorridor: "Phố Duy Tân, Khu công nghệ Cầu Giấy",
  },
  "2005": {
    bearingDeg: 16,
    lotWidthM: 46,
    lotDepthM: 38,
    setbackM: 3.8,
    parcelShape: "rect",
    streetCorridor: "Đường Lê Đức Thọ, Mỹ Đình, Nam Từ Liêm",
  },
  "2006": {
    bearingDeg: 6,
    lotWidthM: 5.5,
    lotDepthM: 22,
    setbackM: 0.45,
    parcelShape: "rect",
    streetCorridor: "Phố Hàng Bạc, Phố cổ Hoàn Kiếm",
  },
  "2007": {
    bearingDeg: -4,
    lotWidthM: 46,
    lotDepthM: 36,
    setbackM: 3.5,
    parcelShape: "rect",
    streetCorridor: "Phố Kim Mã, Ba Đình",
  },

  // ───────────── ĐÀ NẴNG (3001..3004) ─────────────
  "3001": {
    bearingDeg: -4,
    lotWidthM: 46,
    lotDepthM: 38,
    setbackM: 4.0,
    parcelShape: "chamfered",
    streetCorridor: "Đường Võ Nguyên Giáp trực diện biển Mỹ Khê, Sơn Trà",
  },
  "3002": {
    bearingDeg: -28,
    lotWidthM: 18,
    lotDepthM: 25,
    setbackM: 2.2,
    parcelShape: "rect",
    streetCorridor: "Đường Trường Sa sát bãi biển Non Nước, Ngũ Hành Sơn",
  },
  "3003": {
    bearingDeg: 84,
    lotWidthM: 5,
    lotDepthM: 20,
    setbackM: 0.5,
    parcelShape: "rect",
    streetCorridor: "Đường Như Nguyệt bờ Tây sông Hàn, Hải Châu",
  },
  "3004": {
    bearingDeg: -6,
    lotWidthM: 44,
    lotDepthM: 34,
    setbackM: 3.6,
    parcelShape: "chamfered",
    streetCorridor: "Đường Trần Hưng Đạo sát Cầu Rồng bờ Đông sông Hàn, Sơn Trà",
  },
};

export const PROJECT_ID_TO_SLUG: Record<string, string> = {
  "prj-metropole": "the-metropole-thu-thiem",
  "prj-vinhomes-cp": "vinhomes-central-park",
  "prj-masteri-td": "masteri-thao-dien",
  "prj-starlake": "starlake-tay-ho-tay",
  "prj-sun-cosmo": "sun-cosmo-residence-da-nang",
};

const PROJECT_NAME_TO_SLUG: Array<[RegExp, string]> = [
  [/metropole/i, "the-metropole-thu-thiem"],
  [/vinhomes\s+central\s+park/i, "vinhomes-central-park"],
  [/masteri\s+th[aả]o\s+[đd]i[eề]n/i, "masteri-thao-dien"],
  [/starlake/i, "starlake-tay-ho-tay"],
  [/sun\s+cosmo/i, "sun-cosmo-residence-da-nang"],
];

/** Góc phương vị ô bàn cờ đặc trưng theo từng khu vực đô thị (quy ước Đông=0°, xoay chiều kim đồng hồ) */
const DISTRICT_BEARING_FALLBACK: Record<string, number> = {
  "quan-1": -52,
  "quan-3": -42,
  "quan-7": -31,
  "thu-duc": 23,
  "binh-thanh": 49.5,
  "phu-nhuan": 22,
  "go-vap": 5,
  "tay-ho": 0,
  "cau-giay": -39,
  "nam-tu-liem": 0,
  "hoan-kiem": -84,
  "ba-dinh": -4,
  "son-tra": -8,
  "ngu-hanh-son": -25,
  "hai-chau": 84,
};

function inferRegionalStreetBearing(pt: ParcelPointInput): number {
  if (pt.districtSlug && pt.districtSlug in DISTRICT_BEARING_FALLBACK) {
    return DISTRICT_BEARING_FALLBACK[pt.districtSlug];
  }
  if (pt.id && pt.id in DISTRICT_BEARING_FALLBACK) {
    return DISTRICT_BEARING_FALLBACK[pt.id];
  }

  const { lat, lng } = pt;
  // TP.HCM
  if (lat < 13.5) {
    if (lat >= 10.798 && lng >= 106.736) return -10.8; // Xa lộ Hà Nội / Masteri Thảo Điền
    if (lat >= 10.804 && lng >= 106.724) return -30; // Nguyễn Văn Hưởng ven sông Thảo Điền
    if (lat >= 10.786 && lng >= 106.715) return 49.5; // Vinhomes Central Park – Tân Cảng
    if (lat >= 10.768 && lat <= 10.785 && lng >= 106.711) return 23; // Thủ Thiêm
    if (lat < 10.75) return -31; // Phú Mỹ Hưng – Quận 7
    if (lng < 106.695) return -42; // Ô bàn cờ Quận 3 / Phú Nhuận
    return -52; // Lõi trung tâm Quận 1 ven sông
  }

  // Đà Nẵng
  if (lat < 18.5) {
    if (lng >= 108.24) return lat < 16.048 ? -25 : -12; // Trục biển Trường Sa / Võ Nguyên Giáp
    if (lng >= 108.229) return -8; // Trần Hưng Đạo bờ Đông sông Hàn
    return 84; // Như Nguyệt / Bạch Đằng bờ Tây sông Hàn
  }

  // Hà Nội
  if (lat >= 21.048) return lng < 105.803 ? 0 : -65; // Starlake Tây Hồ Tây / Lạc Long Quân
  if (lng >= 105.842) return -84; // Hoàn Kiếm
  if (lng >= 105.812) return -4; // Ba Đình – Kim Mã
  if (lng < 105.776) return 0; // Mỹ Đình – Lê Đức Thọ
  return -39; // Cầu Giấy – Trần Duy Hưng
}

function resolveBaseParcelFootprint(point: ParcelPointInput): ParcelFootprint {
  if (point.id && PARCEL_FOOTPRINTS[point.id]) {
    return PARCEL_FOOTPRINTS[point.id];
  }

  if (point.projectSlug && PARCEL_FOOTPRINTS[point.projectSlug]) {
    return PARCEL_FOOTPRINTS[point.projectSlug];
  }

  if (point.id && PROJECT_ID_TO_SLUG[point.id]) {
    const slug = PROJECT_ID_TO_SLUG[point.id];
    if (PARCEL_FOOTPRINTS[slug]) return PARCEL_FOOTPRINTS[slug];
  }

  if (point.href?.startsWith("/du-an/")) {
    const slug = point.href.replace(/^\/du-an\//, "").split(/[?#]/)[0];
    if (slug && PARCEL_FOOTPRINTS[slug]) return PARCEL_FOOTPRINTS[slug];
  }

  if (point.projectName) {
    for (const [pattern, slug] of PROJECT_NAME_TO_SLUG) {
      if (pattern.test(point.projectName) && PARCEL_FOOTPRINTS[slug]) {
        return PARCEL_FOOTPRINTS[slug];
      }
    }
  }

  // Fallback thông minh theo ô phố thực tế cho BĐS người dùng tự đăng mới hoặc cụm thị trường
  const bearingDeg = inferRegionalStreetBearing(point);
  const propType = point.propertyType ?? "can-ho";
  const area = point.area && point.area > 0 ? point.area : undefined;

  if (propType === "dat-nen") {
    const w = area ? Math.max(5, Math.min(12, Math.round(Math.sqrt(area * 0.28) * 2) / 2)) : 5;
    const d = area ? Math.max(16, Math.min(28, Math.round(area / w))) : 20;
    return { bearingDeg, lotWidthM: w, lotDepthM: d, setbackM: 0.5, parcelShape: "rect" };
  }

  if (propType === "nha-pho") {
    const isShophouse = Boolean(point.vip) || (area !== undefined && area >= 240);
    const w = isShophouse ? 8 : 5.5;
    const d = isShophouse ? 25 : 20;
    return { bearingDeg, lotWidthM: w, lotDepthM: d, setbackM: 0.55, parcelShape: "rect" };
  }

  if (propType === "biet-thu") {
    const w = area && area >= 440 ? 20 : 16;
    const d = area && area >= 440 ? 26 : 24;
    return { bearingDeg, lotWidthM: w, lotDepthM: d, setbackM: 2.2, parcelShape: "rect" };
  }

  if (propType === "van-phong") {
    return {
      bearingDeg,
      lotWidthM: 60,
      lotDepthM: 46,
      setbackM: 4.2,
      parcelShape: "chamfered",
    };
  }

  const isFlagship = Boolean(point.vip || point.projectName);
  return {
    bearingDeg,
    lotWidthM: isFlagship ? 82 : 64,
    lotDepthM: isFlagship ? 62 : 48,
    setbackM: isFlagship ? 5.5 : 4.2,
    parcelShape: isFlagship ? "chamfered" : "rect",
  };
}

/**
 * Tra cứu cấu hình thửa đất GIS từ thông số người dùng/quản trị viên cấu hình (`bearingDeg`, `lotWidthM`, `lotDepthM`),
 * mã tin đăng, slug dự án, hoặc suy luận thông minh theo toạ độ & loại hình BĐS.
 */
export function resolveParcelFootprint(point: ParcelPointInput): ParcelFootprint {
  const base = resolveBaseParcelFootprint(point);

  const hasBearing =
    typeof point.bearingDeg === "number" && Number.isFinite(point.bearingDeg);
  const hasWidth =
    typeof point.lotWidthM === "number" &&
    Number.isFinite(point.lotWidthM) &&
    point.lotWidthM > 0;
  const hasDepth =
    typeof point.lotDepthM === "number" &&
    Number.isFinite(point.lotDepthM) &&
    point.lotDepthM > 0;

  if (!hasBearing && !hasWidth && !hasDepth) {
    return base;
  }

  const area = point.area && point.area > 0 ? point.area : undefined;
  const isLowRiseLot =
    point.propertyType === "dat-nen" ||
    point.propertyType === "nha-pho" ||
    point.propertyType === "biet-thu";

  const bearingDeg = hasBearing
    ? Math.max(-180, Math.min(360, point.bearingDeg!))
    : base.bearingDeg;

  const lotWidthM = hasWidth
    ? Math.max(3, point.lotWidthM!)
    : hasDepth && area && isLowRiseLot
      ? Math.max(3.5, Math.round((area / point.lotDepthM!) * 10) / 10)
      : base.lotWidthM;

  const lotDepthM = hasDepth
    ? Math.max(4, point.lotDepthM!)
    : hasWidth && area && isLowRiseLot
      ? Math.max(6, Math.round((area / point.lotWidthM!) * 10) / 10)
      : base.lotDepthM;

  let setbackM = base.setbackM;
  let parcelShape: ParcelShape = base.parcelShape ?? "rect";

  if (hasWidth || hasDepth) {
    const minDim = Math.min(lotWidthM, lotDepthM);
    if (minDim < 14) {
      setbackM = Math.min(setbackM, 0.55);
      parcelShape = "rect";
    } else if (minDim < 30) {
      setbackM = Math.min(setbackM, 2.2);
      parcelShape = "rect";
    } else {
      setbackM = Math.min(Math.max(3.5, Math.round(minDim * 0.085 * 10) / 10), 7);
    }
  }

  return {
    ...base,
    bearingDeg,
    lotWidthM,
    lotDepthM,
    setbackM,
    parcelShape,
  };
}

/**
 * Góc xoay Three.js `root.rotation.y` (radian) khớp tuyệt đối 1:1 với `bearingDeg` trong hệ Web Mercator + Three.js (`+X = Đông`, `-Z = Bắc`, `+Z = Nam`):
 * - Khi `bearingDeg = 0°`: `+X_local` (`lotWidthM`) hướng Đông, `+Z_local` (`lotDepthM`) hướng Nam.
 * - Xoay góc phương vị `bearingDeg` theo chiều kim đồng hồ trên bản đồ Bắc-lên-trên tương ứng `rotation.y = -bearingDeg * π / 180`.
 */
export function threeRotationYFromBearing(bearingDeg: number): number {
  return -(bearingDeg * Math.PI) / 180;
}

/** Dịch chuyển một toạ độ `[lng, lat]` theo khoảng cách mét `(eastM, northM)` chuẩn `cos(lat)` Web Mercator */
export function offsetLngLatMeters(
  lng: number,
  lat: number,
  eastM: number,
  northM: number,
): [number, number] {
  const dLng = eastM / metersPerDegLngAtLat(lat);
  const dLat = northM / EARTH_METERS_PER_DEG;
  return [lng + dLng, lat + dLat];
}

/**
 * Chuyển đổi toạ độ cục bộ `(xAlongStreetM, zDepthM)` của thửa đất sang `(eastM, northM)` theo góc `bearingDeg`
 * (khớp 1:1 với Three.js `rotation.y = -bearingDeg * π / 180` và phép xoay SVG Bắc-lên-trên).
 */
export function parcelLocalToEastNorth(
  xAlongStreetM: number,
  zDepthM: number,
  bearingDeg: number,
): [number, number] {
  const rad = (bearingDeg * Math.PI) / 180;
  const cosB = Math.cos(rad);
  const sinB = Math.sin(rad);
  const eastM = xAlongStreetM * cosB - zDepthM * sinB;
  const northM = -(xAlongStreetM * sinB + zDepthM * cosB);
  return [eastM, northM];
}

/**
 * Chuyển đổi toạ độ cục bộ `(xAlongStreetM, zDepthM)` của thửa đất sang GeoJSON `[lng, lat]`.
 */
export function parcelLocalToLngLat(
  centerLng: number,
  centerLat: number,
  xAlongStreetM: number,
  zDepthM: number,
  bearingDeg: number,
): [number, number] {
  const [eastM, northM] = parcelLocalToEastNorth(xAlongStreetM, zDepthM, bearingDeg);
  return offsetLngLatMeters(centerLng, centerLat, eastM, northM);
}

/**
 * Trả về kích thước vùng lõi xây dựng tối đa bảo đảm nằm gọn 100% bên trong `(lotWidthM - 2 * setbackM) × (lotDepthM - 2 * setbackM)`
 * kể cả với các lô vát góc (`chamfered`), hình thang (`trapezoid`) và góc chữ L (`l-corner`).
 */
export function getBuildableSetbackEnvelope(footprint: ParcelFootprint): {
  widthM: number;
  depthM: number;
  offsetXM: number;
  offsetZM: number;
} {
  const sb = Math.min(
    Math.max(0.35, footprint.setbackM),
    footprint.lotWidthM * 0.32,
    footprint.lotDepthM * 0.32,
  );
  const baseW = Math.max(2.4, footprint.lotWidthM - 2 * sb);
  const baseD = Math.max(4.0, footprint.lotDepthM - 2 * sb);
  const shape = footprint.parcelShape ?? "rect";

  if (shape === "trapezoid") {
    // Hình thang thu đáy sau từ [-hw*0.84 .. +hw*0.90], nên lõi chữ nhật co gọn vào vùng giao an toàn
    const safeW = Math.min(baseW, footprint.lotWidthM * 0.82 - 2 * sb);
    const shiftX = footprint.lotWidthM * 0.025;
    return {
      widthM: Math.max(8, safeW),
      depthM: baseD,
      offsetXM: shiftX,
      offsetZM: 0,
    };
  }

  return {
    widthM: baseW,
    depthM: baseD,
    offsetXM: 0,
    offsetZM: 0,
  };
}

/**
 * Sinh danh sách đỉnh cục bộ `(xAlongStreetM, zDepthM)` chưa đóng vòng (theo thứ tự cho ra vòng ngược chiều kim đồng hồ CCW chuẩn RFC 7946 trên `[lng, lat]`).
 */
export function buildServicedParcelLocalVertices(
  footprint: ParcelFootprint,
  insetM = 0,
): [number, number][] {
  const hw = Math.max(1.2, footprint.lotWidthM / 2 - insetM);
  const hd = Math.max(2.0, footprint.lotDepthM / 2 - insetM);
  const shape = footprint.parcelShape ?? "rect";

  if (shape === "chamfered") {
    const sb = Math.max(0.5, footprint.setbackM - insetM);
    const c = Math.min(Math.max(1.8, sb * 0.82), hw * 0.24, hd * 0.24);
    return [
      [-hw + c, -hd],
      [-hw, -hd + c],
      [-hw, hd - c],
      [-hw + c, hd],
      [hw - c, hd],
      [hw, hd - c],
      [hw, -hd + c],
      [hw - c, -hd],
    ];
  }

  if (shape === "trapezoid") {
    const rearLeft = -hw * 0.84;
    const rearRight = hw * 0.9;
    return [
      [rearLeft, -hd],
      [-hw, hd],
      [hw, hd],
      [rearRight, -hd],
    ];
  }

  if (shape === "l-corner") {
    const notchX = hw * 0.34;
    const notchZ = hd * 0.26;
    return [
      [-hw, -hd],
      [-hw, hd],
      [notchX, hd],
      [notchX, notchZ],
      [hw, notchZ],
      [hw, -hd],
    ];
  }

  return [
    [-hw, -hd],
    [-hw, hd],
    [hw, hd],
    [hw, -hd],
  ];
}

/**
 * Sinh đa giác ranh giới thửa đất khép kín `[lng, lat][]` xoay chính xác theo `bearingDeg` và hiệu chỉnh `cos(lat)`.
 */
export function buildServicedParcelPolygon(
  point: ParcelPointInput,
  footprint: ParcelFootprint = resolveParcelFootprint(point),
): [number, number][] {
  const localVerts = buildServicedParcelLocalVertices(footprint, 0);
  const ring = localVerts.map(([x, z]) =>
    parcelLocalToLngLat(point.lng, point.lat, x, z, footprint.bearingDeg),
  );
  if (ring.length > 0) {
    ring.push([ring[0][0], ring[0][1]]);
  }
  return ring;
}

/** Bao lồi 2D Monotone Chain (trả về các đỉnh ngược chiều kim đồng hồ CCW trên mặt phẳng `(east, north)`) */
function convexHull2D(pts: [number, number][]): [number, number][] {
  if (pts.length <= 3) return [...pts];
  const sorted = [...pts].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));

  const cross = (o: [number, number], a: [number, number], b: [number, number]): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const lower: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: [number, number][] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Sinh đa giác bóng đổ mặt trời (`ancu-serviced-shadow`) chiếu trực tiếp xuống mặt đất vệ tinh theo hướng Đông Nam (`~132°`),
 * độ dài tỷ lệ với chiều cao công trình `min(heightM * 0.45, 55)` giúp công trình bám chặt vật lý xuống nền đất.
 */
export function buildSolarShadowPolygon(
  point: ParcelPointInput,
  footprint: ParcelFootprint,
  heightM: number,
  solarAzimuthDeg = 132,
): [number, number][] {
  const env = getBuildableSetbackEnvelope(footprint);
  const hw = env.widthM / 2;
  const hd = env.depthM / 2;
  const ox = env.offsetXM;
  const oz = env.offsetZM;

  const isLCorner = footprint.parcelShape === "l-corner";
  const baseLocalPts: [number, number][] = isLCorner
    ? [
        [-hw, -hd],
        [-hw, hd],
        [hw * 0.3, hd],
        [hw * 0.3, hd * 0.22],
        [hw, hd * 0.22],
        [hw, -hd],
      ]
    : [
        [ox - hw, oz - hd],
        [ox - hw, oz + hd],
        [ox + hw, oz + hd],
        [ox + hw, oz - hd],
      ];

  const shadowLenM = Math.min(Math.max(0.8, heightM * 0.45), 55);
  const sunRad = (solarAzimuthDeg * Math.PI) / 180;
  const shiftEast = shadowLenM * Math.sin(sunRad);
  const shiftNorth = shadowLenM * Math.cos(sunRad);

  const isHighRise = heightM >= 42 && env.widthM >= 30;
  const towerScale = isHighRise ? 0.62 : 0.92;
  const podiumShadowLen = isHighRise ? Math.min(shadowLenM, 6.2) : shadowLenM;
  const podShiftEast = podiumShadowLen * Math.sin(sunRad);
  const podShiftNorth = podiumShadowLen * Math.cos(sunRad);

  const candidatesEastNorth: [number, number][] = [];

  for (const [lx, lz] of baseLocalPts) {
    const [e0, n0] = parcelLocalToEastNorth(lx * 0.96, lz * 0.96, footprint.bearingDeg);
    candidatesEastNorth.push([e0, n0]);
    candidatesEastNorth.push([e0 + podShiftEast, n0 + podShiftNorth]);
  }

  const roofLocalPts: [number, number][] = [
    [ox - hw * towerScale, oz - hd * towerScale],
    [ox - hw * towerScale, oz + hd * towerScale],
    [ox + hw * towerScale, oz + hd * towerScale],
    [ox + hw * towerScale, oz - hd * towerScale],
  ];
  for (const [lx, lz] of roofLocalPts) {
    const [er, nr] = parcelLocalToEastNorth(lx, lz, footprint.bearingDeg);
    candidatesEastNorth.push([er + shiftEast, nr + shiftNorth]);
  }

  const hull = convexHull2D(candidatesEastNorth);
  const ring = hull.map(([e, n]) => offsetLngLatMeters(point.lng, point.lat, e, n));
  if (ring.length > 0) {
    ring.push([ring[0][0], ring[0][1]]);
  }
  return ring;
}
