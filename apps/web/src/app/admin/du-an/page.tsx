import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminProjects } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { DuAnClient } from "./du-an-client";

export const metadata: Metadata = {
  title: "Dự án & Bảng hàng",
};

export default function AdminProjectsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminProjectsContent />
    </Suspense>
  );
}

async function AdminProjectsContent() {
  await requireRole(["moderator", "admin"], "/admin/du-an");
  const projects = await getAdminProjects();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · Danh mục dự án & Sa bàn 3D"
        title="Quản lý Dự án & Bảng hàng"
        description="Khởi tạo dự án mới với bộ ảnh WebP, cấu hình toà tháp 3D tuỳ chỉnh, định vị lô đất vệ tinh GIS và đồng bộ trực tiếp ra trang dự án."
      />

      <DuAnClient projects={projects} />
    </div>
  );
}
