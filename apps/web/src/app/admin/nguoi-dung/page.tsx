import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-ui";
import { getAdminUsers } from "@/lib/admin-queries";
import { requireRole } from "@/lib/authz";
import { NguoiDungClient } from "./nguoi-dung-client";

export const metadata: Metadata = {
  title: "Người dùng & Vai trò",
};

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <AdminUsersContent />
    </Suspense>
  );
}

async function AdminUsersContent() {
  const actor = await requireRole(["admin"], "/admin/nguoi-dung");
  const users = await getAdminUsers();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Người dùng · Phân quyền RBAC (Chỉ Admin)"
        title="Quản lý Người dùng & Vai trò"
        description="Tìm kiếm theo tên/SĐT, phân quyền Khách hàng · Môi giới · Kiểm duyệt viên · Quản trị viên, khoá/mở khoá tài khoản và xuất CSV."
      />

      <NguoiDungClient users={users} currentUserId={actor.id} />
    </div>
  );
}
