import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { CURRENT_YEAR } from "@/lib/current-time";
import { getLiveMarketOverview } from "@/lib/market-stats";
import { getAllListings } from "@/lib/queries";
import { computeRealtimePlatformMetrics } from "@/lib/realtime-metrics";
import { readStore } from "@/lib/store";
import { MarketExplorer } from "./market-explorer";

export const metadata: Metadata = {
  title: `Báo cáo thị trường & Mặt bằng giá BĐS ${CURRENT_YEAR}`,
  description: `Theo dõi dữ liệu thị trường bất động sản thời gian thực năm ${CURRENT_YEAR}, diễn biến đơn giá căn hộ 6 quý gần nhất, tỷ suất cho thuê và động lực hạ tầng tại TP.HCM, Hà Nội, Đà Nẵng.`,
  alternates: { canonical: "/thi-truong" },
};

async function getCachedMarketPageData() {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", "projects", "crm", "metrics");

  const [initialMetrics, listings] = await Promise.all([
    computeRealtimePlatformMetrics(),
    getAllListings(),
  ]);
  const store = readStore();
  const overview = getLiveMarketOverview(listings, store, new Date(initialMetrics.updatedAt));
  return { initialMetrics, overview };
}

export default async function MarketPage() {
  const { initialMetrics, overview } = await getCachedMarketPageData();

  return (
    <div className="container-page py-10">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-brand">
          Dữ liệu thị trường thời gian thực · Năm {overview.currentYear}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Biểu đồ giá &amp; Thị trường bất động sản {overview.currentYear}
        </h1>
        <p className="mt-3 text-muted">
          Tổng hợp mặt bằng giá giao dịch thực tế {overview.quarterRangeLabel} kết hợp thống kê trực tiếp từ giỏ hàng
          mua bán &amp; cho thuê tại TP.HCM, Hà Nội và Đà Nẵng theo tiến độ Metro số 1, Sân bay Long Thành GĐ 1, Vành
          đai 3–4 và Bảng giá đất thị trường {overview.currentYear}.
        </p>
      </header>

      <MarketExplorer initialMetrics={initialMetrics} overview={overview} />
    </div>
  );
}
