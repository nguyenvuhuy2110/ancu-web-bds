import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminPlansAndPromos } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { GoiDichVuClient } from "./goi-dich-vu-client";

export const metadata: Metadata = {
  title: "Gói dịch vụ & Mã khuyến mãi",
};

export default function AdminPlansPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminPlansContent />
    </Suspense>
  );
}

async function AdminPlansContent() {
  await requireRole(["admin"], "/admin/goi-dich-vu");
  const { plans, promos } = await getAdminPlansAndPromos();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Kinh doanh · Bảng giá & Khuyến mãi (Chỉ Admin)"
        title="Gói dịch vụ & Mã khuyến mãi"
        description="Điều chỉnh giá bán, quyền lợi từng gói hiển thị trên /bang-gia và quản lý hạn mức mã giảm giá."
      />

      <GoiDichVuClient plans={plans} promos={promos} />
    </div>
  );
}
