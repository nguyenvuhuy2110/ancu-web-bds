import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminAuditLogs } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { NhatKyClient } from "./nhat-ky-client";

export const metadata: Metadata = {
  title: "Nhật ký kiểm toán",
};

export default function AdminAuditLogsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminAuditLogsContent />
    </Suspense>
  );
}

async function AdminAuditLogsContent() {
  await requireRole(["admin"], "/admin/nhat-ky");
  const logs = await getAdminAuditLogs();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Hệ thống · Truy vết kiểm toán (Chỉ Admin)"
        title="Nhật ký kiểm toán (Audit Log)"
        description="Ghi nhận đầy đủ mọi thao tác kiểm duyệt, đổi vai trò, khoá tài khoản, hoàn tiền và thay đổi cấu hình sàn."
      />

      <NhatKyClient logs={logs} />
    </div>
  );
}
