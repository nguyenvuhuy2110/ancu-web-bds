import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminAgentReviews, getAdminKycSubmissions } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { MoiGioiClient } from "./moi-gioi-client";
import { ReviewsModerationClient } from "./reviews-moderation-client";

export const metadata: Metadata = {
  title: "Duyệt môi giới (CCHN / eKYC)",
};

export default function AdminAgentsKycPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminAgentsKycContent />
    </Suspense>
  );
}

async function AdminAgentsKycContent() {
  await requireRole(["admin"], "/admin/moi-gioi");
  const [submissions, reviews] = await Promise.all([
    getAdminKycSubmissions(),
    getAdminAgentReviews(),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Người dùng · Luật KD BĐS 2023 (Chỉ Admin)"
        title="Duyệt hồ sơ Môi giới (CCHN & eKYC)"
        description="Đối chiếu số CCCD đã che thông tin bảo mật (NĐ 13/2023), số Chứng chỉ hành nghề môi giới, cấp huy hiệu Xác thực và kiểm duyệt đánh giá khách hàng."
      />

      <MoiGioiClient submissions={submissions} />
      <ReviewsModerationClient reviews={reviews} />
    </div>
  );
}
