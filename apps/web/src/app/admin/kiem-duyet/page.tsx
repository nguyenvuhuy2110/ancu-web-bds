import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminModerationQueue } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { KiemDuyetClient } from "./kiem-duyet-client";

export const metadata: Metadata = {
  title: "Hàng đợi kiểm duyệt",
};

export default function AdminModerationPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminModerationContent />
    </Suspense>
  );
}

async function AdminModerationContent() {
  await requireRole(["moderator", "admin"], "/admin/kiem-duyet");
  const data = await getAdminModerationQueue();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · AI Compliance & AVM"
        title="Hàng đợi kiểm duyệt tin đăng"
        description={`Đối chiếu điểm tuân thủ AI (ngưỡng tự duyệt ≥ ${data.autoApproveMinScore}/100), bộ lọc từ khoá cấm và định giá AVM khu vực trước khi duyệt công khai.`}
      />

      <KiemDuyetClient
        pending={data.pending}
        rejected={data.rejected}
        recentActive={data.recentActive}
        autoApproveMinScore={data.autoApproveMinScore}
      />
    </div>
  );
}
