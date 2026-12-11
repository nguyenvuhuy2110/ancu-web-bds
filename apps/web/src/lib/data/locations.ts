export interface CityInfo {
  slug: string;
  name: string;
  shortName: string;
  center: [number, number]; // [lng, lat]
  zoom: number;
  districts: { slug: string; name: string; aliases: string[] }[];
}

/**
 * Khu vực tìm kiếm. Từ 01/07/2025 Việt Nam bỏ cấp quận/huyện; tin đăng lưu
 * phường/xã mới, còn "khu vực" giữ tên quận cũ vì người dùng vẫn tìm theo tên này.
 */
export const CITIES: CityInfo[] = [
  {
    slug: "ho-chi-minh",
    name: "TP. Hồ Chí Minh",
    shortName: "TP.HCM",
    center: [106.7, 10.785],
    zoom: 11.5,
    districts: [
      { slug: "quan-1", name: "Quận 1", aliases: ["q1", "quan 1", "quan nhat"] },
      { slug: "quan-3", name: "Quận 3", aliases: ["q3", "quan 3"] },
      { slug: "thu-duc", name: "Thủ Đức", aliases: ["thu duc", "thao dien", "quan 2", "q2", "thu thiem"] },
      { slug: "quan-7", name: "Quận 7", aliases: ["q7", "quan 7", "phu my hung", "pmh"] },
      { slug: "binh-thanh", name: "Bình Thạnh", aliases: ["binh thanh"] },
      { slug: "phu-nhuan", name: "Phú Nhuận", aliases: ["phu nhuan"] },
      { slug: "go-vap", name: "Gò Vấp", aliases: ["go vap"] },
    ],
  },
  {
    slug: "ha-noi",
    name: "Hà Nội",
    shortName: "Hà Nội",
    center: [105.82, 21.03],
    zoom: 11.5,
    districts: [
      { slug: "tay-ho", name: "Tây Hồ", aliases: ["tay ho", "ho tay"] },
      { slug: "cau-giay", name: "Cầu Giấy", aliases: ["cau giay"] },
      { slug: "nam-tu-liem", name: "Nam Từ Liêm", aliases: ["nam tu liem", "tu liem", "my dinh"] },
      { slug: "ba-dinh", name: "Ba Đình", aliases: ["ba dinh"] },
      { slug: "hoan-kiem", name: "Hoàn Kiếm", aliases: ["hoan kiem", "pho co"] },
    ],
  },
  {
    slug: "da-nang",
    name: "Đà Nẵng",
    shortName: "Đà Nẵng",
    center: [108.23, 16.05],
    zoom: 12,
    districts: [
      { slug: "son-tra", name: "Sơn Trà", aliases: ["son tra"] },
      { slug: "ngu-hanh-son", name: "Ngũ Hành Sơn", aliases: ["ngu hanh son"] },
      { slug: "hai-chau", name: "Hải Châu", aliases: ["hai chau"] },
    ],
  },
];

export const CITY_ALIASES: Record<string, string[]> = {
  "ho-chi-minh": ["ho chi minh", "hcm", "tphcm", "tp hcm", "sai gon", "saigon"],
  "ha-noi": ["ha noi", "hanoi", "hn"],
  "da-nang": ["da nang", "danang"],
};

export function getCity(slug?: string) {
  return CITIES.find((c) => c.slug === slug);
}

export function getDistrict(slug?: string) {
  for (const city of CITIES) {
    const d = city.districts.find((x) => x.slug === slug);
    if (d) return { ...d, city };
  }
  return undefined;
}
