import type { Metadata } from "next";
import { NotFoundContent } from "@/components/site-header-links";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
  description: "Đường dẫn bạn yêu cầu không tồn tại hoặc đã được di chuyển.",
};

export default function NotFound() {
  return <NotFoundContent />;
}
