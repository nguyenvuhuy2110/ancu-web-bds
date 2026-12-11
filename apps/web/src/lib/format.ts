import type { LegalStatus, Listing, PropertyType, TransactionType } from "./types";

const BILLION = 1_000_000_000;
const MILLION = 1_000_000;

function trimNumber(value: number, digits = 2): string {
  const fixed = value.toFixed(digits);
  // Chỉ bỏ số 0 thừa ở phần thập phân (60 -> "60", 4.50 -> "4,5")
  const trimmed = fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
  return trimmed.replace(".", ",");
}

/** 4500000000 -> "4,5 tỷ"; 12410000000 -> "12,4 tỷ"; 850000000 -> "850 triệu" */
export function formatPrice(price: number): string {
  if (price >= 10 * BILLION) return `${trimNumber(price / BILLION, 1)} tỷ`;
  if (price >= BILLION) return `${trimNumber(price / BILLION)} tỷ`;
  if (price >= MILLION) return `${trimNumber(price / MILLION, 1)} triệu`;
  return `${price.toLocaleString("vi-VN")} đ`;
}

export function formatListingPrice(listing: Pick<Listing, "price" | "transaction">): string {
  const base = formatPrice(listing.price);
  return listing.transaction === "thue" ? `${base}/tháng` : base;
}

/** Giá ngắn gọn cho marker trên bản đồ: "4,5 tỷ" / "15 tr/th" */
export function formatShortPrice(listing: Pick<Listing, "price" | "transaction">): string {
  const suffix = listing.transaction === "thue" ? "/th" : "";
  if (listing.price >= BILLION) return `${trimNumber(listing.price / BILLION, 1)} tỷ${suffix}`;
  const millions = listing.price / MILLION;
  return `${trimNumber(millions, millions < 10 ? 1 : 0)} tr${suffix}`;
}

export function formatPricePerM2(listing: Pick<Listing, "price" | "area" | "transaction">): string | null {
  if (listing.transaction === "thue" || listing.area <= 0) return null;
  const perM2 = listing.price / listing.area;
  return `${trimNumber(perM2 / MILLION, 1)} triệu/m²`;
}

export function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString("vi-VN")} đ`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("vi-VN");
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  "can-ho": "Căn hộ",
  "nha-pho": "Nhà phố",
  "biet-thu": "Biệt thự",
  "dat-nen": "Đất nền",
  "van-phong": "Văn phòng",
};

export const TRANSACTION_LABEL: Record<TransactionType, string> = {
  ban: "Mua bán",
  thue: "Cho thuê",
};

export const LEGAL_LABEL: Record<LegalStatus, string> = {
  "so-hong": "Sổ hồng / Sổ đỏ",
  hdmb: "Hợp đồng mua bán",
  "dang-cho-so": "Đang chờ sổ",
};
