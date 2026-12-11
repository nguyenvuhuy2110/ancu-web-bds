import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminContacts } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { LienHeClient } from "./lien-he-client";

export const metadata: Metadata = {
  title: "Liên hệ & Hỗ trợ",
};

export default function AdminContactsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminContactsContent />
    </Suspense>
  );
}

async function AdminContactsContent() {
  await requireRole(["moderator", "admin"], "/admin/lien-he");
  const contacts = await getAdminContacts();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Nội dung · Chăm sóc khách hàng"
        title="Hộp thư Liên hệ & Hỗ trợ"
        description="Tiếp nhận yêu cầu từ trang /lien-he và Trung tâm trợ giúp, cập nhật trạng thái xử lý và lưu ghi chú phản hồi."
      />

      <LienHeClient contacts={contacts} />
    </div>
  );
}
