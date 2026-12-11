import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminArticles } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { CamNangClient } from "./cam-nang-client";

export const metadata: Metadata = {
  title: "Cẩm nang (CMS)",
};

export default function AdminArticlesPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminArticlesContent />
    </Suspense>
  );
}

async function AdminArticlesContent() {
  const user = await requireRole(["moderator", "admin"], "/admin/cam-nang");
  const articles = await getAdminArticles();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · Hệ thống CMS"
        title="Quản lý bài viết Cẩm nang"
        description="Soạn thảo nội dung Markdown kèm xem trước trực tiếp, tối ưu mô tả SEO và chuyển đổi trạng thái Nháp / Xuất bản."
      />

      <CamNangClient articles={articles} defaultAuthor={user.name} />
    </div>
  );
}
