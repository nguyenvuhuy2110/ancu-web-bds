import { CURRENT_QUARTER_LABEL, CURRENT_YEAR } from "./current-time";
import { CITIES, getCity, getDistrict } from "./data/locations";
import { getAreaMarketStat, type AreaMarketStat } from "./data/market";
import { PROPERTY_TYPE_LABEL, TRANSACTION_LABEL } from "./format";
import type { PropertyType, SearchFilters, TransactionType } from "./types";

export interface SeoLandingSpec {
  slug: string;
  filters: SearchFilters;
  title: string;
  h1: string;
  description: string;
  placeName: string;
  citySlug?: string;
  districtSlug?: string;
  faqs: { q: string; a: string }[];
}

export interface RentalMarketEstimate {
  avgMonthlyRentMillion: number;
  lowMonthlyRentMillion: number;
  highMonthlyRentMillion: number;
  typicalAreaM2: number;
}

const PROPERTY_SLUGS: PropertyType[] = ["can-ho", "nha-pho", "biet-thu", "dat-nen", "van-phong"];

const TYPICAL_RENTAL_AREA_M2: Record<PropertyType, number> = {
  "can-ho": 70,
  "nha-pho": 110,
  "biet-thu": 260,
  "dat-nen": 100,
  "van-phong": 120,
};

function formatViDecimal(value: number): string {
  return value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

/** Ước tính mặt bằng giá thuê hàng tháng (triệu/tháng) từ đơn giá & tỷ suất cho thuê khu vực */
export function estimateRentalMarketMetrics(
  areaStat: AreaMarketStat,
  propertyType?: PropertyType,
): RentalMarketEstimate {
  const typicalAreaM2 = propertyType ? TYPICAL_RENTAL_AREA_M2[propertyType] : 75;
  const rawMonthly = (areaStat.avgPerM2 * typicalAreaM2 * (areaStat.rentalYield / 100)) / 12;
  const avgMonthlyRentMillion = Math.max(5, Math.round(rawMonthly));
  const lowMonthlyRentMillion = Math.max(4, Math.round(avgMonthlyRentMillion * 0.7));
  const highMonthlyRentMillion = Math.max(
    avgMonthlyRentMillion + 2,
    Math.round(avgMonthlyRentMillion * 1.4),
  );
  return {
    avgMonthlyRentMillion,
    lowMonthlyRentMillion,
    highMonthlyRentMillion,
    typicalAreaM2,
  };
}

/** Danh sách URL Programmatic SEO trọng điểm được prerender sẵn khi build */
export const FEATURED_SEO_SLUGS = [
  "ban-can-ho-thu-duc",
  "ban-can-ho-quan-7",
  "ban-can-ho-binh-thanh",
  "ban-biet-thu-thu-duc",
  "thue-can-ho-quan-1",
  "ban-can-ho-tay-ho",
  "ban-nha-pho-cau-giay",
  "ban-can-ho-son-tra",
  "ban-nha-dat-ho-chi-minh",
  "ban-nha-dat-ha-noi",
  "ban-nha-dat-da-nang",
  "thue-nha-dat-ho-chi-minh",
] as const;

/**
 * Phân tích URL Programmatic SEO dạng:
 * - `<ban|cho-thue|thue>-<can-ho|nha-pho|biet-thu|dat-nen|van-phong>-<district|city>`
 * - `<ban|cho-thue|thue>-nha-dat-<district|city>`
 */
export function parseSeoSlug(slug: string): SeoLandingSpec | null {
  const txMatch = /^(ban|cho-thue|thue)-(.+)$/.exec(slug);
  if (!txMatch) return null;

  const transaction: TransactionType = txMatch[1] === "ban" ? "ban" : "thue";
  const rest = txMatch[2];
  const canonicalSlug = `${transaction}-${rest}`;

  let propertyType: PropertyType | undefined;
  let placeSlug = "";

  if (rest.startsWith("nha-dat-")) {
    placeSlug = rest.slice("nha-dat-".length);
  } else {
    const matchedType = PROPERTY_SLUGS.find((t) => rest.startsWith(`${t}-`));
    if (!matchedType) return null;
    propertyType = matchedType;
    placeSlug = rest.slice(matchedType.length + 1);
  }

  const districtInfo = getDistrict(placeSlug);
  const cityInfo = districtInfo ? districtInfo.city : getCity(placeSlug);
  if (!cityInfo) return null;

  const placeName = districtInfo ? `${districtInfo.name}, ${cityInfo.shortName}` : cityInfo.name;
  const txLabel = TRANSACTION_LABEL[transaction];
  const typeLabel = propertyType ? PROPERTY_TYPE_LABEL[propertyType] : "Nhà đất";
  const areaStat = getAreaMarketStat(districtInfo?.slug ?? "", cityInfo.slug);
  const isRent = transaction === "thue";
  const rentEst = areaStat ? estimateRentalMarketMetrics(areaStat, propertyType) : null;

  const h1 = `${txLabel} ${typeLabel} ${placeName} ${CURRENT_YEAR}`;
  const title = isRent
    ? `${h1} – Giá thuê mới nhất ${CURRENT_QUARTER_LABEL} & tin xác thực`
    : `${h1} – Giá mới nhất ${CURRENT_QUARTER_LABEL} & tin xác thực`;

  const description = isRent
    ? areaStat && rentEst
      ? `Tổng hợp tin ${txLabel.toLowerCase()} ${typeLabel.toLowerCase()} tại ${placeName}. Giá thuê ${CURRENT_QUARTER_LABEL} tham khảo khoảng ${formatViDecimal(rentEst.lowMonthlyRentMillion)} – ${formatViDecimal(rentEst.highMonthlyRentMillion)} triệu/tháng (TB ~${formatViDecimal(rentEst.avgMonthlyRentMillion)} triệu/tháng), tỷ suất khai thác ${formatViDecimal(areaStat.rentalYield)}%/năm, nhu cầu thuê ${areaStat.liquidity.toLowerCase()}.`
      : `Danh sách tin ${txLabel.toLowerCase()} ${typeLabel.toLowerCase()} đã xác thực tại ${placeName} năm ${CURRENT_YEAR}, kèm Sa bàn bản đồ 3D và lịch xem trực tiếp.`
    : areaStat
      ? `Tổng hợp tin ${txLabel.toLowerCase()} ${typeLabel.toLowerCase()} tại ${placeName}. Đơn giá ${CURRENT_QUARTER_LABEL} tham khảo ${formatViDecimal(areaStat.avgPerM2)} triệu/m² (+${formatViDecimal(areaStat.yoyPercent)}%/năm), tỷ suất thuê ${formatViDecimal(areaStat.rentalYield)}%/năm.`
      : `Danh sách tin ${txLabel.toLowerCase()} ${typeLabel.toLowerCase()} đã xác thực tại ${placeName}, kèm định giá AI ${CURRENT_YEAR} và bản đồ 3D tương tác.`;

  const faqs = isRent
    ? [
        {
          q: `Giá thuê ${typeLabel.toLowerCase()} tại ${placeName} năm ${CURRENT_YEAR} khoảng bao nhiêu mỗi tháng?`,
          a:
            areaStat && rentEst
              ? `Theo dữ liệu thị trường AnCư ${CURRENT_QUARTER_LABEL}, giá thuê ${typeLabel.toLowerCase()} tại ${areaStat.district} phổ biến từ ${formatViDecimal(rentEst.lowMonthlyRentMillion)} – ${formatViDecimal(rentEst.highMonthlyRentMillion)} triệu/tháng (trung bình khoảng ${formatViDecimal(rentEst.avgMonthlyRentMillion)} triệu/tháng) tùy diện tích, nội thất và vị trí.`
              : `Giá thuê tại ${placeName} phụ thuộc vào diện tích sử dụng, gói nội thất và vị trí kết nối giao thông. Bạn có thể lọc trực tiếp theo ngân sách thuê hàng tháng trên bản đồ AnCư.`,
        },
        {
          q: `Nhu cầu thuê và tỷ suất khai thác tại ${placeName} năm ${CURRENT_YEAR} ra sao?`,
          a: areaStat
            ? `Nhu cầu thuê tại ${areaStat.district} duy trì mức thanh khoản ${areaStat.liquidity} với tỷ suất khai thác trung bình khoảng ${formatViDecimal(areaStat.rentalYield)}%/năm. Điểm hút khách thuê nổi bật: ${areaStat.growthDriver}.`
            : `Các sản phẩm gần trục giao thông lớn, khu văn phòng và tiện ích tại ${placeName} duy trì tỷ lệ lấp đầy ổn định quanh năm.`,
        },
        {
          q: `Cần lưu ý gì về tiền cọc và hợp đồng khi thuê ${typeLabel.toLowerCase()} tại ${placeName}?`,
          a: `Hợp đồng thuê ${typeLabel.toLowerCase()} tại ${placeName} thường có kỳ hạn 6–12 tháng với mức đặt cọc 1–2 tháng tiền thuê. Bạn nên kiểm tra giấy tờ chứng minh quyền sở hữu của chủ nhà, biên bản bàn giao nội thất, điều khoản điều chỉnh giá gia hạn, chi phí điện nước – phí quản lý và điều kiện hoàn cọc trước khi ký.`,
        },
      ]
    : [
        {
          q: `Mặt bằng giá bán ${typeLabel.toLowerCase()} tại ${placeName} năm ${CURRENT_YEAR} khoảng bao nhiêu?`,
          a: areaStat
            ? `Theo dữ liệu thị trường AnCư ${CURRENT_QUARTER_LABEL}, đơn giá bán trung bình khu vực ${areaStat.district} đạt khoảng ${formatViDecimal(areaStat.avgPerM2)} triệu/m² (+${formatViDecimal(areaStat.yoyPercent)}% YoY). Động lực nổi bật: ${areaStat.growthDriver}.`
            : `Giá giao dịch tại ${placeName} phụ thuộc vào vị trí mặt tiền, pháp lý sổ hồng và nội thất. Bạn có thể dùng công cụ AI Định giá tại /dinh-gia để ước tính chính xác theo diện tích.`,
        },
        {
          q: `Tỷ suất cho thuê tại ${placeName} năm ${CURRENT_YEAR} có hấp dẫn không?`,
          a: areaStat
            ? `Tỷ suất khai thác cho thuê trung bình đạt khoảng ${formatViDecimal(areaStat.rentalYield)}%/năm với mức thanh khoản đánh giá là ${areaStat.liquidity}. Động lực chính: ${areaStat.growthDriver}.`
            : `Các sản phẩm gần trục giao thông lớn, trường quốc tế và khu văn phòng tại ${placeName} duy trì công suất lấp đầy ổn định quanh năm.`,
        },
        {
          q: `Cần kiểm tra giấy tờ gì trước khi đặt cọc mua ${typeLabel.toLowerCase()} tại ${placeName}?`,
          a: `Bạn nên kiểm tra Sổ hồng điện tử / HĐMB bản gốc, tình trạng thế chấp giải chấp, quy hoạch theo Bảng giá đất thị trường ${CURRENT_YEAR} và lưu ý mức đặt cọc nhà hình thành trong tương lai không quá 5% theo khung pháp lý BĐS hiện hành (Luật Kinh doanh BĐS & Luật Đất đai sửa đổi).`,
        },
      ];

  return {
    slug: canonicalSlug,
    filters: {
      transaction,
      propertyType,
      city: cityInfo.slug,
      district: districtInfo?.slug,
    },
    title,
    h1,
    description,
    placeName,
    citySlug: cityInfo.slug,
    districtSlug: districtInfo?.slug,
    faqs,
  };
}

export function getRelatedSeoLinks(
  citySlug?: string,
  transaction: TransactionType = "ban",
): { slug: string; label: string }[] {
  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  const districtTx = transaction === "thue" ? "thue" : "ban";
  const districtPrefix = transaction === "thue" ? "Thuê căn hộ" : "Bán căn hộ";
  return [
    { slug: `ban-nha-dat-${city.slug}`, label: `Mua bán nhà đất ${city.shortName}` },
    { slug: `thue-nha-dat-${city.slug}`, label: `Cho thuê nhà đất ${city.shortName}` },
    ...city.districts.slice(0, 4).map((d) => ({
      slug: `${districtTx}-can-ho-${d.slug}`,
      label: `${districtPrefix} ${d.name}`,
    })),
  ];
}
