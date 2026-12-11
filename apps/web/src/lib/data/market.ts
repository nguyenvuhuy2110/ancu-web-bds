import { CURRENT_YEAR, getTrailingQuarters } from "../current-time";

export interface CityQuarterSeries {
  citySlug: string;
  name: string;
  color: string;
  /** Đơn giá căn hộ trung bình 8 quý thực tế gần nhất (triệu VND/m²) khớp với QUARTERS */
  values: number[];
  /** 6 quý thực tế gần nhất (triệu VND/m²) khớp với TRAILING_6_QUARTERS */
  trend6Q: number[];
  /** Đơn giá thực tế quý hiện tại (triệu/m²) */
  actualPerM2: number;
  /** Alias tương thích ngược cho actualPerM2 */
  actual2026PerM2: number;
  /** Tăng trưởng thực tế 12 tháng gần nhất (%) */
  yoyPercent: number;
  /** Alias tương thích ngược cho yoyPercent */
  yoy2026Percent: number;
  /** Biên độ kỳ vọng 12 tháng tiếp theo (%) */
  outlook12mPercent: number;
  /** Đơn giá tham chiếu 12 tháng tiếp theo (triệu/m²) */
  outlook12mPerM2: number;
  /** Alias tương thích ngược cho outlook12mPercent */
  forecast2027Percent: number;
  /** Alias tương thích ngược cho outlook12mPerM2 */
  forecast2027PerM2: number;
  /** Động lực hạ tầng & chính sách trọng điểm */
  catalyst: string;
}

const TRAILING_8_DESCRIPTORS = getTrailingQuarters(8);

/** 8 quý thực tế liên tiếp kết thúc tại quý hiện tại (không có nhãn dự báo tương lai *) */
export const QUARTERS: readonly string[] = TRAILING_8_DESCRIPTORS.map((q) => q.shortLabel);

/** 6 quý thực tế gần nhất kết thúc tại quý hiện tại (khớp QUARTERS.slice(2)) */
export const TRAILING_6_QUARTERS: readonly string[] = QUARTERS.slice(-6);

/** Chỉ số quý thực tế mới nhất (phần tử cuối của QUARTERS) */
export const ACTUAL_LATEST_INDEX = QUARTERS.length - 1;

/** Không còn chuỗi dự báo tương lai (*) trong QUARTERS */
export const FORECAST_START_INDEX = QUARTERS.length;

export const CITY_PRICE_TRENDS: CityQuarterSeries[] = [
  {
    citySlug: "ho-chi-minh",
    name: "TP. Hồ Chí Minh",
    color: "#0f9f6e",
    values: [78, 80, 82, 84, 86, 89, 92, 95],
    trend6Q: [82, 84, 86, 89, 92, 95],
    actualPerM2: 95,
    actual2026PerM2: 95,
    yoyPercent: 13.1,
    yoy2026Percent: 13.1,
    outlook12mPercent: 12.6,
    outlook12mPerM2: 107,
    forecast2027Percent: 12.6,
    forecast2027PerM2: 107,
    catalyst: "Metro số 1 vận hành toàn tuyến, Vành đai 3 & Sân bay Long Thành GĐ 1",
  },
  {
    citySlug: "ha-noi",
    name: "Hà Nội",
    color: "#d97706",
    values: [74, 76, 77, 79, 82, 85, 88, 90],
    trend6Q: [77, 79, 82, 85, 88, 90],
    actualPerM2: 90,
    actual2026PerM2: 90,
    yoyPercent: 13.9,
    yoy2026Percent: 13.9,
    outlook12mPercent: 11.1,
    outlook12mPerM2: 100,
    forecast2027Percent: 11.1,
    forecast2027PerM2: 100,
    catalyst: "Vành đai 4 Vùng Thủ đô, cực tăng trưởng Tây Hồ Tây & hạ tầng kết nối phía Tây",
  },
  {
    citySlug: "da-nang",
    name: "Đà Nẵng",
    color: "#0284c7",
    values: [53, 55, 56, 58, 60, 63, 65, 68],
    trend6Q: [56, 58, 60, 63, 65, 68],
    actualPerM2: 68,
    actual2026PerM2: 68,
    yoyPercent: 17.2,
    yoy2026Percent: 17.2,
    outlook12mPercent: 11.8,
    outlook12mPerM2: 76,
    forecast2027Percent: 11.8,
    forecast2027PerM2: 76,
    catalyst: "Khu thương mại tự do, cảng Liên Chiểu & dòng khách quốc tế tăng trưởng mạnh",
  },
];

export interface AreaMarketStat {
  districtSlug: string;
  district: string;
  citySlug: string;
  city: string;
  /** Đơn giá trung bình thực tế quý hiện tại (triệu/m²) */
  avgPerM2: number;
  /** Tăng trưởng thực tế 12 tháng gần nhất (%) */
  yoyPercent: number;
  /** Biên độ kỳ vọng 12 tháng tiếp theo (%) */
  outlook12mPercent: number;
  /** Đơn giá tham chiếu 12 tháng tiếp theo (triệu/m²) */
  outlook12mPerM2: number;
  /** Alias tương thích ngược cho outlook12mPercent */
  forecast2027Percent: number;
  /** Alias tương thích ngược cho outlook12mPerM2 */
  forecast2027PerM2: number;
  /** Tỷ suất cho thuê trung bình (%/năm) */
  rentalYield: number;
  liquidity: "Rất cao" | "Cao" | "Ổn định";
  lat: number;
  lng: number;
  /** 6 quý thực tế gần nhất khớp với TRAILING_6_QUARTERS / QUARTERS.slice(2), kết thúc tại avgPerM2 */
  trend6Q: number[];
  /** Động lực tăng trưởng khu vực */
  growthDriver: string;
}

export const AREA_MARKET_STATS: AreaMarketStat[] = [
  {
    districtSlug: "quan-1",
    district: "Quận 1",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 185,
    yoyPercent: 9.5,
    outlook12mPercent: 8.6,
    outlook12mPerM2: 201,
    forecast2027Percent: 8.6,
    forecast2027PerM2: 201,
    rentalYield: 3.9,
    liquidity: "Ổn định",
    lat: 10.7755,
    lng: 106.7035,
    trend6Q: [166, 169, 173, 177, 181, 185],
    growthDriver: "Lõi tài chính trung tâm & kết nối trực tiếp nhà ga ngầm Bến Thành Metro số 1",
  },
  {
    districtSlug: "thu-duc",
    district: "Thủ Đức (Thủ Thiêm – Thảo Điền)",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 112,
    yoyPercent: 14.3,
    outlook12mPercent: 12.5,
    outlook12mPerM2: 126,
    forecast2027Percent: 12.5,
    forecast2027PerM2: 126,
    rentalYield: 4.8,
    liquidity: "Rất cao",
    lat: 10.79,
    lng: 106.73,
    trend6Q: [95, 98, 101, 105, 108, 112],
    growthDriver: "Metro số 1 vận hành ổn định, Trung tâm tài chính Thủ Thiêm & cửa ngõ Long Thành",
  },
  {
    districtSlug: "binh-thanh",
    district: "Bình Thạnh",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 89,
    yoyPercent: 11.2,
    outlook12mPercent: 10.1,
    outlook12mPerM2: 98,
    forecast2027Percent: 10.1,
    forecast2027PerM2: 98,
    rentalYield: 5.1,
    liquidity: "Rất cao",
    lat: 10.798,
    lng: 106.716,
    trend6Q: [78, 80, 82, 84, 87, 89],
    growthDriver: "Nhu cầu ở thực & cho thuê chuyên gia cao dọc trục Landmark 81 – cầu Ba Son",
  },
  {
    districtSlug: "quan-7",
    district: "Quận 7 (Phú Mỹ Hưng)",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 79,
    yoyPercent: 10.4,
    outlook12mPercent: 10.1,
    outlook12mPerM2: 87,
    forecast2027Percent: 10.1,
    forecast2027PerM2: 87,
    rentalYield: 4.9,
    liquidity: "Cao",
    lat: 10.728,
    lng: 106.718,
    trend6Q: [70, 72, 74, 75, 77, 79],
    growthDriver: "Động lực cầu Thủ Thiêm 4 & cộng đồng cư dân quốc tế Phú Mỹ Hưng hoàn chỉnh",
  },
  {
    districtSlug: "quan-3",
    district: "Quận 3",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 142,
    yoyPercent: 9.8,
    outlook12mPercent: 9.2,
    outlook12mPerM2: 155,
    forecast2027Percent: 9.2,
    forecast2027PerM2: 155,
    rentalYield: 4.5,
    liquidity: "Cao",
    lat: 10.7798,
    lng: 106.689,
    trend6Q: [128, 130, 133, 136, 139, 142],
    growthDriver: "Trung tâm văn phòng & biệt thự cổ nội đô, kết nối trực tiếp trục Cách Mạng Tháng 8 – Metro số 2",
  },
  {
    districtSlug: "phu-nhuan",
    district: "Phú Nhuận",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 108,
    yoyPercent: 10.2,
    outlook12mPercent: 9.3,
    outlook12mPerM2: 118,
    forecast2027Percent: 9.3,
    forecast2027PerM2: 118,
    rentalYield: 4.9,
    liquidity: "Cao",
    lat: 10.7992,
    lng: 106.6803,
    trend6Q: [97, 99, 101, 103, 106, 108],
    growthDriver: "Vị trí đệm giữa Quận 1 và sân bay Tân Sơn Nhất với nhu cầu thuê chuyên gia & ở thực ổn định",
  },
  {
    districtSlug: "go-vap",
    district: "Gò Vấp",
    citySlug: "ho-chi-minh",
    city: "TP.HCM",
    avgPerM2: 68,
    yoyPercent: 9.7,
    outlook12mPercent: 8.8,
    outlook12mPerM2: 74,
    forecast2027Percent: 8.8,
    forecast2027PerM2: 74,
    rentalYield: 5.2,
    liquidity: "Cao",
    lat: 10.8387,
    lng: 106.6653,
    trend6Q: [61, 62, 63, 65, 66, 68],
    growthDriver: "Khu dân cư đông đúc phía Bắc TP.HCM, hưởng lợi trục Phạm Văn Đồng & kết nối nhà ga T3",
  },
  {
    districtSlug: "tay-ho",
    district: "Tây Hồ",
    citySlug: "ha-noi",
    city: "Hà Nội",
    avgPerM2: 132,
    yoyPercent: 15.8,
    outlook12mPercent: 12.1,
    outlook12mPerM2: 148,
    forecast2027Percent: 12.1,
    forecast2027PerM2: 148,
    rentalYield: 4.4,
    liquidity: "Cao",
    lat: 21.063,
    lng: 105.818,
    trend6Q: [110, 114, 118, 123, 127, 132],
    growthDriver: "Tổ hợp hành chính – R&D Starlake Tây Hồ Tây & quỹ đất ven hồ siêu khan hiếm",
  },
  {
    districtSlug: "cau-giay",
    district: "Cầu Giấy",
    citySlug: "ha-noi",
    city: "Hà Nội",
    avgPerM2: 82,
    yoyPercent: 13.9,
    outlook12mPercent: 11.0,
    outlook12mPerM2: 91,
    forecast2027Percent: 11.0,
    forecast2027PerM2: 91,
    rentalYield: 4.7,
    liquidity: "Rất cao",
    lat: 21.021,
    lng: 105.792,
    trend6Q: [70, 72, 74, 77, 79, 82],
    growthDriver: "Thủ phủ văn phòng công nghệ Duy Tân & kết nối tuyến đường sắt đô thị số 3",
  },
  {
    districtSlug: "nam-tu-liem",
    district: "Nam Từ Liêm (Mỹ Đình)",
    citySlug: "ha-noi",
    city: "Hà Nội",
    avgPerM2: 68,
    yoyPercent: 12.1,
    outlook12mPercent: 10.3,
    outlook12mPerM2: 75,
    forecast2027Percent: 10.3,
    forecast2027PerM2: 75,
    rentalYield: 5.0,
    liquidity: "Rất cao",
    lat: 21.0205,
    lng: 105.77,
    trend6Q: [59, 61, 63, 64, 66, 68],
    growthDriver: "Hưởng lợi trực tiếp trục Đại lộ Thăng Long & tiến độ Vành đai 4 Vùng Thủ đô",
  },
  {
    districtSlug: "ba-dinh",
    district: "Ba Đình",
    citySlug: "ha-noi",
    city: "Hà Nội",
    avgPerM2: 148,
    yoyPercent: 12.1,
    outlook12mPercent: 10.1,
    outlook12mPerM2: 163,
    forecast2027Percent: 10.1,
    forecast2027PerM2: 163,
    rentalYield: 4.3,
    liquidity: "Ổn định",
    lat: 21.0338,
    lng: 105.8142,
    trend6Q: [130, 133, 137, 141, 144, 148],
    growthDriver: "Khu vực đại sứ quán & trung tâm hành chính quốc gia với quỹ căn hộ cao cấp khan hiếm",
  },
  {
    districtSlug: "hoan-kiem",
    district: "Hoàn Kiếm",
    citySlug: "ha-noi",
    city: "Hà Nội",
    avgPerM2: 196,
    yoyPercent: 10.7,
    outlook12mPercent: 8.7,
    outlook12mPerM2: 213,
    forecast2027Percent: 8.7,
    forecast2027PerM2: 213,
    rentalYield: 3.8,
    liquidity: "Ổn định",
    lat: 21.0285,
    lng: 105.8542,
    trend6Q: [175, 179, 183, 187, 192, 196],
    growthDriver: "Lõi di sản & thương mại phố cổ Hà Nội, nguồn cung bất động sản hạng sang gần như hữu hạn",
  },
  {
    districtSlug: "son-tra",
    district: "Sơn Trà (Mỹ Khê)",
    citySlug: "da-nang",
    city: "Đà Nẵng",
    avgPerM2: 72,
    yoyPercent: 13.4,
    outlook12mPercent: 12.5,
    outlook12mPerM2: 81,
    forecast2027Percent: 12.5,
    forecast2027PerM2: 81,
    rentalYield: 6.1,
    liquidity: "Rất cao",
    lat: 16.063,
    lng: 108.242,
    trend6Q: [61, 63, 65, 68, 70, 72],
    growthDriver: "Tỷ suất cho thuê căn hộ biển dẫn đầu cả nước & động lực Khu thương mại tự do",
  },
  {
    districtSlug: "ngu-hanh-son",
    district: "Ngũ Hành Sơn",
    citySlug: "da-nang",
    city: "Đà Nẵng",
    avgPerM2: 66,
    yoyPercent: 11.8,
    outlook12mPercent: 10.6,
    outlook12mPerM2: 73,
    forecast2027Percent: 10.6,
    forecast2027PerM2: 73,
    rentalYield: 5.8,
    liquidity: "Cao",
    lat: 16.02,
    lng: 108.255,
    trend6Q: [57, 59, 61, 62, 64, 66],
    growthDriver: `Trục biệt thự nghỉ dưỡng Trường Sa & lưu lượng khách lưu trú dài hạn năm ${CURRENT_YEAR}`,
  },
  {
    districtSlug: "hai-chau",
    district: "Hải Châu",
    citySlug: "da-nang",
    city: "Đà Nẵng",
    avgPerM2: 64,
    yoyPercent: 9.8,
    outlook12mPercent: 9.4,
    outlook12mPerM2: 70,
    forecast2027Percent: 9.4,
    forecast2027PerM2: 70,
    rentalYield: 5.2,
    liquidity: "Ổn định",
    lat: 16.07,
    lng: 108.222,
    trend6Q: [57, 58, 60, 61, 63, 64],
    growthDriver: "Trung tâm hành chính – tài chính ven sông Hàn với thanh khoản ở thực bền vững",
  },
];

export interface MarketMacroDriver {
  id: string;
  tag: string;
  title: string;
  impact: string;
  summary: string;
}

export function buildMarketMacroDrivers(year: number = CURRENT_YEAR): MarketMacroDriver[] {
  return [
    {
      id: "metro-1",
      tag: `TP.HCM · Hạ tầng TOD ${year}`,
      title: "Metro số 1 vận hành ổn định toàn tuyến",
      impact: "+12% – 14% biên độ giá dọc trục Đông",
      summary: `Trong năm ${year}, các dự án trong bán kính 800m quanh ga Thảo Điền, An Phú, Ba Son duy trì tỷ lệ lấp đầy cho thuê trên 92% và dẫn dắt thanh khoản căn hộ TP.HCM.`,
    },
    {
      id: "long-thanh",
      tag: `Vùng Đông Nam Bộ · Năm ${year}`,
      title: "Sân bay Quốc tế Long Thành Giai đoạn 1",
      impact: "Cú hích kết nối toàn khu Đông & vùng phụ cận",
      summary: `Tiến độ hoàn thiện và khai thác Giai đoạn 1 trong năm ${year} cùng cao tốc TP.HCM – Long Thành mở rộng tạo dòng dịch chuyển chuyên gia hàng không, logistics về Thủ Đức và Thủ Thiêm.`,
    },
    {
      id: "ring-roads",
      tag: "Liên kết vùng · TP.HCM & Hà Nội",
      title: "Vành đai 3 TP.HCM & Vành đai 4 Vùng Thủ đô",
      impact: `Mở rộng dư địa tăng giá +10% – 12% năm ${year}`,
      summary: `Các đoạn tuyến trọng điểm thông xe trong năm ${year} giúp rút ngắn thời gian di chuyển liên tỉnh, tái định vị giá trị các đại đô thị vệ tinh tại Thủ Đức, Tây Hồ Tây và Nam Từ Liêm.`,
    },
    {
      id: "land-table",
      tag: "Pháp lý · Minh bạch định giá",
      title: `Bảng giá đất thị trường ${year} & Sổ hồng điện tử`,
      impact: "Chuẩn hóa mặt bằng giá & bảo vệ người mua",
      summary: `Bảng giá đất tiệm cận giá thị trường áp dụng rộng rãi trong năm ${year} theo khung pháp lý BĐS hiện hành (Luật Kinh doanh BĐS 2023 & Luật Đất đai 2024) giúp loại bỏ rủi ro hai giá và củng cố niềm tin dòng vốn dài hạn.`,
    },
  ];
}

export const MARKET_MACRO_DRIVERS: MarketMacroDriver[] = buildMarketMacroDrivers(CURRENT_YEAR);

/** Alias tương thích ngược cho các module cũ đang import MARKET_MACRO_DRIVERS_2026_2027 */
export const MARKET_MACRO_DRIVERS_2026_2027: MarketMacroDriver[] = MARKET_MACRO_DRIVERS;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function getAreaMarketStat(districtSlug: string, citySlug: string): AreaMarketStat | undefined {
  if (districtSlug) {
    const exact = AREA_MARKET_STATS.find((a) => a.districtSlug === districtSlug);
    if (exact) return exact;
  }

  const cityAreas = AREA_MARKET_STATS.filter((a) => a.citySlug === citySlug);
  if (cityAreas.length === 0) return undefined;

  const count = cityAreas.length;
  const avgPerM2 = Math.round(cityAreas.reduce((sum, a) => sum + a.avgPerM2, 0) / count);
  const yoyPercent = round1(cityAreas.reduce((sum, a) => sum + a.yoyPercent, 0) / count);
  const outlook12mPercent = round1(
    cityAreas.reduce((sum, a) => sum + a.outlook12mPercent, 0) / count,
  );
  const outlook12mPerM2 = Math.max(
    avgPerM2 + 1,
    Math.round(avgPerM2 * (1 + outlook12mPercent / 100)),
  );
  const rentalYield = round1(cityAreas.reduce((sum, a) => sum + a.rentalYield, 0) / count);
  const lat = Number((cityAreas.reduce((sum, a) => sum + a.lat, 0) / count).toFixed(4));
  const lng = Number((cityAreas.reduce((sum, a) => sum + a.lng, 0) / count).toFixed(4));
  const trend6Q = Array.from({ length: 6 }, (_, idx) =>
    idx === 5
      ? avgPerM2
      : Math.round(cityAreas.reduce((sum, a) => sum + (a.trend6Q[idx] ?? a.avgPerM2), 0) / count),
  );

  const veryHighCount = cityAreas.filter((a) => a.liquidity === "Rất cao").length;
  const highOrBetterCount = cityAreas.filter(
    (a) => a.liquidity === "Rất cao" || a.liquidity === "Cao",
  ).length;
  const liquidity: AreaMarketStat["liquidity"] =
    veryHighCount >= Math.ceil(count / 2)
      ? "Rất cao"
      : highOrBetterCount >= Math.ceil(count / 2)
        ? "Cao"
        : "Ổn định";

  const cityTrend = CITY_PRICE_TRENDS.find((c) => c.citySlug === citySlug);
  return {
    districtSlug: citySlug,
    district: cityTrend?.name ?? cityAreas[0].city,
    citySlug,
    city: cityAreas[0].city,
    avgPerM2,
    yoyPercent,
    outlook12mPercent,
    outlook12mPerM2,
    forecast2027Percent: outlook12mPercent,
    forecast2027PerM2: outlook12mPerM2,
    rentalYield,
    liquidity,
    lat,
    lng,
    trend6Q,
    growthDriver: cityTrend?.catalyst ?? cityAreas[0].growthDriver,
  };
}
