import { CITIES, CITY_ALIASES } from "./data/locations";
import type { PropertyType, SearchFilters, TransactionType } from "./types";
import { normalizeText } from "./utils";

/**
 * Bộ hiểu ngôn ngữ tự nhiên (rule-based) cho ô tìm kiếm AI.
 * Đây là phiên bản MVP chạy hoàn toàn trên server, không tốn chi phí API.
 * Giai đoạn 3 sẽ thay bằng LLM (Gemini) + vector search, giữ nguyên interface
 * `interpretQuery(q) => SearchFilters`.
 */

const BILLION = 1_000_000_000;
const MILLION = 1_000_000;

const TYPE_PATTERNS: [RegExp, PropertyType][] = [
  [/\b(biet thu|villa)\b/, "biet-thu"],
  [/\b(can ho|chung cu|studio|penthouse|duplex|condo)\b/, "can-ho"],
  [/\b(nha pho|nha rieng|nha mat tien|nha mat pho|nha hem|townhouse|shophouse)\b/, "nha-pho"],
  [/\b(dat nen|lo dat|dat tho cu|manh dat)\b/, "dat-nen"],
  [/\b(van phong|office|mat bang)\b/, "van-phong"],
];

/** Cụm từ người dùng hay gõ -> từ khoá khớp với tiện ích / mô tả */
const KEYWORD_PATTERNS: [RegExp, string][] = [
  [/\bho boi\b/, "ho boi"],
  [/\b(gym|phong tap)\b/, "gym"],
  [/\bview song\b|\bgan song\b|\bven song\b/, "song"],
  [/\bview bien\b|\bgan bien\b|\bbien\b/, "bien"],
  [/\bview ho\b|\bho tay\b/, "ho"],
  [/\bban cong\b/, "ban cong"],
  [/\bthang may\b/, "thang may"],
  [/\btruong quoc te\b/, "truong quoc te"],
  [/\b(metro|tau dien)\b/, "metro"],
  [/\bsan vuon\b/, "san vuon"],
  [/\b(o to|xe hoi|oto)\b/, "o to"],
  [/\b(thu cung|cho meo|nuoi cho|nuoi meo)\b/, "thu cung"],
  [/\bkinh doanh\b/, "kinh doanh"],
  [/\b(yen tinh)\b/, "yen tinh"],
  [/\bcong vien\b/, "cong vien"],
];

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const UNIT = String.raw`\s*(ty|ti|trieu|tr|cu)\b`;
const OPT_UNIT = String.raw`(?:\s*(ty|ti|trieu|tr|cu)\b)?`;

function toVnd(value: string, unit: string): number {
  const n = parseFloat(value.replace(",", "."));
  const isBillion = unit === "ty" || unit === "ti";
  return Math.round(n * (isBillion ? BILLION : MILLION));
}

function parsePrice(text: string): Pick<SearchFilters, "minPrice" | "maxPrice"> {
  // khoảng: "3-5 ty", "tu 3 den 5 ty", "tu 10 trieu den 30 trieu", "tu 800 trieu den 2 ty"
  const range = new RegExp(
    `(?:tu\\s*)?${NUM}${OPT_UNIT}\\s*(?:-|den|toi|~)\\s*${NUM}${UNIT}`,
  ).exec(text);
  if (range) {
    const firstUnit = range[2] ?? range[4];
    const secondUnit = range[4];
    const a = toVnd(range[1], firstUnit);
    const b = toVnd(range[3], secondUnit);
    return { minPrice: Math.min(a, b), maxPrice: Math.max(a, b) };
  }
  const max = new RegExp(`(?:duoi|toi da|khong qua|max|<|re hon)\\s*${NUM}${UNIT}`).exec(text);
  const min = new RegExp(`(?:tren|hon|it nhat|toi thieu|min|>|tu)\\s*${NUM}${UNIT}`).exec(text);
  const result: Pick<SearchFilters, "minPrice" | "maxPrice"> = {};
  if (max) result.maxPrice = toVnd(max[1], max[2]);
  if (min) result.minPrice = toVnd(min[1], min[2]);
  if (!max && !min) {
    // "khoảng 5 tỷ" hoặc chỉ "5 tỷ" -> ±15%
    const around = new RegExp(`${NUM}${UNIT}`).exec(text);
    if (around) {
      const v = toVnd(around[1], around[2]);
      result.minPrice = Math.round(v * 0.85);
      result.maxPrice = Math.round(v * 1.15);
    }
  }
  return result;
}

function parseArea(text: string): Pick<SearchFilters, "minArea" | "maxArea"> {
  const unit = String.raw`\s*(?:m2|m²|met vuong|m\b)`;
  const result: Pick<SearchFilters, "minArea" | "maxArea"> = {};
  const max = new RegExp(`(?:duoi|toi da|khong qua)\\s*${NUM}${unit}`).exec(text);
  const min = new RegExp(`(?:tren|hon|it nhat|tu|rong)\\s*${NUM}${unit}`).exec(text);
  if (max) result.maxArea = parseFloat(max[1]);
  if (min) result.minArea = parseFloat(min[1]);
  if (!max && !min) {
    const exact = new RegExp(`${NUM}${unit}`).exec(text);
    if (exact) result.minArea = Math.round(parseFloat(exact[1]) * 0.85);
  }
  return result;
}

function includesPhrase(text: string, phrase: string) {
  return new RegExp(`(^|\\s)${phrase.replace(/\s+/g, "\\s+")}($|\\s|,)`).test(text);
}

export function interpretQuery(raw: string): SearchFilters {
  const text = normalizeText(raw);
  const filters: SearchFilters = {};
  if (!text) return filters;

  // Loại giao dịch
  let transaction: TransactionType | undefined;
  if (/\b(thue|cho thue|mot thang)\b|\/\s*thang|\bthang\b(?!\s*may)/.test(text)) transaction = "thue";
  else if (/\b(mua|can ban|dau tu)\b|\bban\b(?!\s*cong)/.test(text)) transaction = "ban";
  if (transaction) filters.transaction = transaction;

  // Loại BĐS
  for (const [pattern, type] of TYPE_PATTERNS) {
    if (pattern.test(text)) {
      filters.propertyType = type;
      break;
    }
  }

  // Số phòng ngủ
  const bed = /(\d+)\s*(?:pn|phong ngu|ngu|br|bedroom)\b/.exec(text);
  if (bed) filters.bedrooms = parseInt(bed[1], 10);
  else if (/\bstudio\b/.test(text)) filters.bedrooms = 1;

  // Giá — nếu số tiền tính bằng triệu và không nói gì thêm thì nhiều khả năng là thuê
  Object.assign(filters, parsePrice(text));
  if (!filters.transaction) {
    const peakPrice = Math.max(filters.minPrice ?? 0, filters.maxPrice ?? 0);
    if (peakPrice >= 300 * MILLION) {
      filters.transaction = "ban";
    } else if (
      (filters.maxPrice && filters.maxPrice < 300 * MILLION) ||
      (filters.minPrice && filters.minPrice < 300 * MILLION && !filters.maxPrice)
    ) {
      filters.transaction = "thue";
    }
  }

  Object.assign(filters, parseArea(text));

  // Địa điểm
  for (const city of CITIES) {
    const district = city.districts.find((d) =>
      [d.name, ...d.aliases].some((alias) => includesPhrase(text, normalizeText(alias))),
    );
    if (district) {
      filters.city = city.slug;
      filters.district = district.slug;
      break;
    }
    if (CITY_ALIASES[city.slug]?.some((alias) => includesPhrase(text, alias))) {
      filters.city = city.slug;
    }
  }

  // Tiện ích / mong muốn
  const keywords = KEYWORD_PATTERNS.filter(([p]) => p.test(text)).map(([, k]) => k);
  // "view hồ" không áp dụng khi người dùng nói "hồ bơi"
  const cleaned = keywords.filter((k) => !(k === "ho" && keywords.includes("ho boi") && !/view ho|ho tay/.test(text)));
  if (cleaned.length) filters.keywords = cleaned;

  return filters;
}

/** Có hiểu được điều gì có cấu trúc từ câu truy vấn hay không */
export function hasStructure(f: SearchFilters): boolean {
  return Boolean(
    f.transaction ||
      f.propertyType ||
      f.city ||
      f.district ||
      f.minPrice ||
      f.maxPrice ||
      f.bedrooms ||
      f.minArea ||
      f.maxArea ||
      f.keywords?.length,
  );
}
