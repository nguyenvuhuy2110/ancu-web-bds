import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminReports } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { BaoCaoClient } from "./bao-cao-client";

export const metadata: Metadata = {
  title: "Báo cáo vi phạm",
};

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminReportsContent />
    </Suspense>
  );
}

async function AdminReportsContent() {
  await requireRole(["moderator", "admin"], "/admin/bao-cao");
  const { reports, listingMeta } = await getAdminReports();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · Chống tin ảo"
        title="Báo cáo vi phạm từ người dùng"
        description="Gộp báo cáo theo từng tin đăng để phát hiện tin ảo, xử lý gỡ tin / cảnh cáo / bỏ qua và lưu ghi chú kiểm toán nội bộ."
      />

      <BaoCaoClient reports={reports} listingMeta={listingMeta} />
    </div>
  );
}
