export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export type PoiCategory = "education" | "health" | "transit" | "lifestyle";

export interface PoiPlace {
  id: string;
  name: string;
  category: PoiCategory;
  citySlug: string;
  lat: number;
  lng: number;
}

export interface NearbyPoi extends PoiPlace {
  distanceKm: number;
  driveMinutes: number;
}

export const POI_CATEGORY_LABEL: Record<PoiCategory, string> = {
  education: "Trường học",
  health: "Bệnh viện",
  transit: "Metro / Giao thông",
  lifestyle: "Công viên & TTTM",
};

const POIS: PoiPlace[] = [
  // TP.HCM
  { id: "hcm-1", name: "Ga Metro Bến Thành (Tuyến số 1)", category: "transit", citySlug: "ho-chi-minh", lat: 10.7716, lng: 106.698 },
  { id: "hcm-2", name: "Ga Metro Thảo Điền", category: "transit", citySlug: "ho-chi-minh", lat: 10.8007, lng: 106.7336 },
  { id: "hcm-3", name: "Trường Quốc tế Anh (BIS Thảo Điền)", category: "education", citySlug: "ho-chi-minh", lat: 10.8065, lng: 106.7365 },
  { id: "hcm-4", name: "Bệnh viện Quốc tế Vinmec Central Park", category: "health", citySlug: "ho-chi-minh", lat: 10.7942, lng: 106.7204 },
  { id: "hcm-5", name: "Công viên Vinhomes Central Park 14ha", category: "lifestyle", citySlug: "ho-chi-minh", lat: 10.7932, lng: 106.7235 },
  { id: "hcm-6", name: "Cầu Ba Son – Lõi Thủ Thiêm", category: "transit", citySlug: "ho-chi-minh", lat: 10.7815, lng: 106.7105 },
  { id: "hcm-7", name: "TTTM Takashimaya – Saigon Centre", category: "lifestyle", citySlug: "ho-chi-minh", lat: 10.7731, lng: 106.701 },
  { id: "hcm-8", name: "Bệnh viện Pháp Việt (FV Hospital)", category: "health", citySlug: "ho-chi-minh", lat: 10.7323, lng: 106.7191 },
  { id: "hcm-9", name: "Trường Quốc tế Canada (CIS Phú Mỹ Hưng)", category: "education", citySlug: "ho-chi-minh", lat: 10.7254, lng: 106.729 },
  { id: "hcm-10", name: "TTTM Crescent Mall & Hồ Bán Nguyệt", category: "lifestyle", citySlug: "ho-chi-minh", lat: 10.729, lng: 106.7185 },
  { id: "hcm-11", name: "Sân bay Quốc tế Tân Sơn Nhất", category: "transit", citySlug: "ho-chi-minh", lat: 10.8188, lng: 106.6519 },
  { id: "hcm-12", name: "Bệnh viện Đa khoa Tâm Anh", category: "health", citySlug: "ho-chi-minh", lat: 10.8031, lng: 106.6664 },

  // Hà Nội
  { id: "hn-1", name: "TTTM Lotte Mall West Lake", category: "lifestyle", citySlug: "ha-noi", lat: 21.0764, lng: 105.8137 },
  { id: "hn-2", name: "Trường Quốc tế Liên Hợp Quốc (UNIS)", category: "education", citySlug: "ha-noi", lat: 21.0795, lng: 105.8058 },
  { id: "hn-3", name: "Công viên Cầu Giấy", category: "lifestyle", citySlug: "ha-noi", lat: 21.0285, lng: 105.7905 },
  { id: "hn-4", name: "Bệnh viện Đa khoa Thu Cúc Tây Hồ", category: "health", citySlug: "ha-noi", lat: 21.0442, lng: 105.818 },
  { id: "hn-5", name: "Ga Metro Nhổn – Cầu Giấy", category: "transit", citySlug: "ha-noi", lat: 21.0306, lng: 105.8027 },
  { id: "hn-6", name: "Hồ Hoàn Kiếm – Phố đi bộ", category: "lifestyle", citySlug: "ha-noi", lat: 21.0287, lng: 105.8524 },
  { id: "hn-7", name: "Bệnh viện Việt Pháp Hà Nội", category: "health", citySlug: "ha-noi", lat: 21.0044, lng: 105.8404 },
  { id: "hn-8", name: "Sân vận động Quốc gia Mỹ Đình", category: "lifestyle", citySlug: "ha-noi", lat: 21.0205, lng: 105.7639 },

  // Đà Nẵng
  { id: "dn-1", name: "Bãi biển Mỹ Khê", category: "lifestyle", citySlug: "da-nang", lat: 16.0604, lng: 108.2485 },
  { id: "dn-2", name: "Cầu Rồng – Phố đi bộ Bạch Đằng", category: "transit", citySlug: "da-nang", lat: 16.0611, lng: 108.2271 },
  { id: "dn-3", name: "Bệnh viện Quốc tế Vinmec Đà Nẵng", category: "health", citySlug: "da-nang", lat: 16.0315, lng: 108.2156 },
  { id: "dn-4", name: "Sân bay Quốc tế Đà Nẵng", category: "transit", citySlug: "da-nang", lat: 16.0439, lng: 108.1994 },
  { id: "dn-5", name: "Trường Quốc tế Singapore (SIS Đà Nẵng)", category: "education", citySlug: "da-nang", lat: 16.0177, lng: 108.2504 },
  { id: "dn-6", name: "TTTM Vincom Plaza Ngô Quyền", category: "lifestyle", citySlug: "da-nang", lat: 16.072, lng: 108.2304 },
];

/** Tính khoảng cách đường chim bay (km) theo công thức Haversine */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isInBounds(point: { lat: number; lng: number }, bounds: MapBounds): boolean {
  return (
    point.lat <= bounds.north &&
    point.lat >= bounds.south &&
    point.lng <= bounds.east &&
    point.lng >= bounds.west
  );
}

export interface RadiusFilter {
  lat: number;
  lng: number;
  radiusKm: number;
}

export function isInRadius(point: { lat: number; lng: number }, filter: RadiusFilter): boolean {
  return haversineKm(point.lat, point.lng, filter.lat, filter.lng) <= filter.radiusKm;
}

/** Tạo đa giác GeoJSON hình tròn bán kính `radiusKm` (km) quanh tọa độ (lat, lng) */
export function createCirclePolygon(
  lat: number,
  lng: number,
  radiusKm: number,
  steps = 48,
): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const latRadians = (lat * Math.PI) / 180;
  const kmPerDegLat = 110.574;
  const kmPerDegLng = 111.32 * Math.cos(latRadians);

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const dLng = (radiusKm * Math.cos(theta)) / kmPerDegLng;
    const dLat = (radiusKm * Math.sin(theta)) / kmPerDegLat;
    coords.push([lng + dLng, lat + dLat]);
  }

  return {
    type: "Feature",
    properties: { radiusKm },
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}

export function getNearbyPois(lat: number, lng: number, citySlug: string, limit = 6): NearbyPoi[] {
  return POIS.filter((p) => p.citySlug === citySlug)
    .map((p) => {
      const km = haversineKm(lat, lng, p.lat, p.lng);
      // Tốc độ đô thị TB ~22 km/h (kể cả quãng đường thực tế ~1.25x đường chim bay)
      const driveMinutes = Math.max(2, Math.round((km * 1.25 * 60) / 22));
      return { ...p, distanceKm: Math.round(km * 10) / 10, driveMinutes };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
