import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminSettings } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { CaiDatClient } from "./cai-dat-client";

export const metadata: Metadata = {
  title: "Cài đặt sàn",
};

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}

async function AdminSettingsContent() {
  await requireRole(["admin"], "/admin/cai-dat");
  const settings = await getAdminSettings();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Hệ thống · Cấu hình toàn sàn (Chỉ Admin)"
        title="Cài đặt nền tảng AnCư"
        description="Quản lý hotline, thanh thông báo, bộ từ khoá cấm kiểm duyệt, ngưỡng điểm AI tự duyệt, SEO mặc định và chế độ bảo trì."
      />

      <CaiDatClient initialSettings={settings} />
    </div>
  );
}
