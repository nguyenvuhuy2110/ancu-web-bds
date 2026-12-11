import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminListings } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { TinDangClient } from "./tin-dang-client";

export const metadata: Metadata = {
  title: "Quản lý Tin đăng",
};

export default function AdminListingsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminListingsContent />
    </Suspense>
  );
}

async function AdminListingsContent() {
  const user = await requireRole(["moderator", "admin"], "/admin/tin-dang");
  const listings = await getAdminListings();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · Kho tin đăng"
        title="Quản lý toàn bộ Tin đăng"
        description="Lọc theo trạng thái, khu vực, gói hiển thị; ẩn/hiện, bật VIP, đánh dấu đã bán, đặt ngày hết hạn hoặc thao tác hàng loạt."
        actions={
          <Link
            href="/dang-tin"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Tạo tin mới
          </Link>
        }
      />

      <TinDangClient listings={listings} isAdmin={user.role === "admin"} />
    </div>
  );
}
