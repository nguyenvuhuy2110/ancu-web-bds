import { getTrailingQuarters } from "./current-time";
import { getAreaMarketStat } from "./data/market";
import type { Listing } from "./types";

export interface PriceCheckpoint {
  period: string;
  priceVnd: number;
  event: string;
}

export interface ListingPriceHistory {
  points: PriceCheckpoint[];
  changeFromFirstPercent: number;
  isPriceDroppedRecently: boolean;
  /** Nhãn giai đoạn hiển thị (VD: "Q1/2026 – Hiện tại") */
  periodRangeLabel: string;
  /** Giá trị tham chiếu 12 tháng tới dựa trên biên độ khu vực */
  outlook12mPriceVnd: number;
  /** Biên độ kỳ vọng 12 tháng tới (%) */
  outlook12mPercent: number;
  /** Alias tương thích ngược cho outlook12mPriceVnd */
  forecast2027PriceVnd: number;
  /** Alias tương thích ngược cho outlook12mPercent */
  forecast2027Percent: number;
}

/**
 * Xây dựng chuỗi biến động giá niêm yết 5 mốc dựa trên 4 quý thực tế gần nhất
 * (tự động cập nhật theo quý/năm hiện tại) & điểm giá hiện tại.
 */
export function buildListingPriceHistory(
  listing: Pick<Listing, "id" | "price" | "transaction" | "tier"> &
    Partial<Pick<Listing, "districtSlug" | "citySlug">>,
  now?: Date,
): ListingPriceHistory {
  const seed = Number(listing.id) || 1001;
  const recentDrop = seed % 3 === 0; // ~1/3 tin có điều chỉnh giảm giá nhẹ gần đây để thu hút khách
  const factors = recentDrop
    ? [0.95, 0.99, 1.03, 1.025, 1.0]
    : [0.91, 0.94, 0.97, 0.99, 1.0];

  const trailing4 = getTrailingQuarters(4, now);
  const firstQuarter = trailing4[0];
  const latestQuarter = trailing4[trailing4.length - 1];
  const periods = [...trailing4.map((q) => q.label), "Hiện tại"];
  const roundStep = listing.transaction === "ban" ? 10_000_000 : 500_000;

  const points: PriceCheckpoint[] = periods.map((period, idx) => {
    const raw = listing.price * factors[idx];
    const priceVnd = idx === periods.length - 1 ? listing.price : Math.round(raw / roundStep) * roundStep;
    const quarterYear = trailing4[idx]?.year ?? latestQuarter.year;
    const event =
      idx === 0
        ? `Mức giá tham chiếu ${firstQuarter.label}`
        : idx === periods.length - 1
          ? recentDrop
            ? `Chủ nhà điều chỉnh giá tốt (${latestQuarter.label})`
            : "Giá niêm yết xác thực hiện tại"
          : `Cập nhật theo mặt bằng khu vực năm ${quarterYear}`;
    return { period, priceVnd, event };
  });

  const first = points[0].priceVnd;
  const last = points[points.length - 1].priceVnd;
  const changeFromFirstPercent = Number((((last - first) / Math.max(1, first)) * 100).toFixed(1));

  const areaStat =
    listing.districtSlug || listing.citySlug
      ? getAreaMarketStat(listing.districtSlug ?? "", listing.citySlug ?? "")
      : undefined;
  const baseOutlook = areaStat?.outlook12mPercent ?? 10.5;
  const outlook12mPercent =
    listing.transaction === "ban" ? baseOutlook : Number((baseOutlook * 0.55).toFixed(1));
  const outlook12mPriceVnd =
    Math.round((listing.price * (1 + outlook12mPercent / 100)) / roundStep) * roundStep;

  return {
    points,
    changeFromFirstPercent,
    isPriceDroppedRecently: recentDrop,
    periodRangeLabel: `${firstQuarter.label} – Hiện tại`,
    outlook12mPriceVnd,
    outlook12mPercent,
    forecast2027PriceVnd: outlook12mPriceVnd,
    forecast2027Percent: outlook12mPercent,
  };
}
