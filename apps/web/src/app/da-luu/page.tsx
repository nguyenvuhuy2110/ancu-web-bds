import type { Metadata } from "next";
import { getAllListings } from "@/lib/queries";
import { SavedListings } from "./saved-listings";

export const metadata: Metadata = {
  title: "Tin & Tìm kiếm đã lưu",
  robots: { index: false },
};

export default async function SavedPage() {
  const all = await getAllListings();
  return (
    <div className="container-page py-10">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tin &amp; Tìm kiếm đã lưu</h1>
      <p className="mt-2 text-muted">
        Quản lý danh sách bất động sản yêu thích và các bộ lọc nhận thông báo khi có tin mới khớp nhu cầu.
      </p>
      <SavedListings listings={all} />
    </div>
  );
}
