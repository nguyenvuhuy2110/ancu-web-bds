import type { Metadata } from "next";
import { getAllListings } from "@/lib/queries";
import { CompareTable } from "./compare-table";

export const metadata: Metadata = {
  title: "So sánh bất động sản",
  description: "Đặt tối đa 4 bất động sản cạnh nhau để so sánh giá, đơn giá/m², pháp lý, diện tích và tiện ích.",
  robots: { index: false },
};

export default async function ComparePage() {
  const listings = await getAllListings();
  return (
    <div className="container-page py-10">
      <CompareTable listings={listings} />
    </div>
  );
}
