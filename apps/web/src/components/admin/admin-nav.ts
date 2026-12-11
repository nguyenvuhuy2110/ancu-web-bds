import type { UserRole } from "@/lib/auth";
import type { AdminNavBadges } from "@/lib/admin-queries";

/** Nhãn vai trò dùng an toàn trong Client Component (tránh kéo node:crypto/fs từ @/lib/auth) */
export const ADMIN_ROLE_LABEL: Record<UserRole, string> = {
  user: "Khách hàng",
  agent: "Môi giới xác thực",
  moderator: "Kiểm duyệt viên",
  admin: "Quản trị viên",
};

export type AdminIconName =
  | "dashboard"
  | "listings"
  | "moderation"
  | "reports"
  | "projects"
  | "guides"
  | "users"
  | "kyc"
  | "orders"
  | "plans"
  | "contacts"
  | "audit"
  | "settings";

export interface AdminNavItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: AdminIconName;
  badgeKey?: keyof AdminNavBadges;
  keywords: string;
}

export interface AdminNavGroup {
  id: "overview" | "content" | "users" | "business" | "system";
  label: string;
  roles: readonly UserRole[];
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: "overview",
    label: "Tổng quan",
    roles: ["moderator", "admin"],
    items: [
      {
        href: "/admin",
        label: "Tổng quan hệ thống",
        shortLabel: "Tổng quan",
        description: "KPI vận hành, biểu đồ 30 ngày & hàng đợi cần xử lý",
        icon: "dashboard",
        keywords: "dashboard tong quan kpi bieu do thong ke",
      },
    ],
  },
  {
    id: "content",
    label: "Nội dung",
    roles: ["moderator", "admin"],
    items: [
      {
        href: "/admin/tin-dang",
        label: "Quản lý Tin đăng",
        shortLabel: "Tin đăng",
        description: "Lọc, ẩn/hiện, bật VIP, gia hạn & thao tác hàng loạt",
        icon: "listings",
        keywords: "tin dang listing bds vip an hien gia han",
      },
      {
        href: "/admin/kiem-duyet",
        label: "Hàng đợi kiểm duyệt",
        shortLabel: "Kiểm duyệt",
        description: "Điểm tuân thủ AI, đối chiếu AVM & duyệt tin chờ",
        icon: "moderation",
        badgeKey: "pendingModeration",
        keywords: "kiem duyet moderation ai avm duyet tin tu choi",
      },
      {
        href: "/admin/bao-cao",
        label: "Báo cáo vi phạm",
        shortLabel: "Báo cáo vi phạm",
        description: "Gộp báo cáo tin ảo, gỡ tin, cảnh cáo & ghi chú nội bộ",
        icon: "reports",
        badgeKey: "openReports",
        keywords: "bao cao vi pham report tin ao go tin canh cao",
      },
      {
        href: "/admin/du-an",
        label: "Dự án & Bảng hàng",
        shortLabel: "Dự án",
        description: "Thêm, chỉnh sửa chủ đầu tư, đơn giá/m² & tiến độ bàn giao",
        icon: "projects",
        keywords: "du an project chu dau tu bang hang tien do",
      },
      {
        href: "/admin/cam-nang",
        label: "Cẩm nang (CMS)",
        shortLabel: "Cẩm nang",
        description: "Soạn thảo Markdown, xem trước, nháp/xuất bản & SEO",
        icon: "guides",
        keywords: "cam nang cms bai viet markdown seo blog",
      },
      {
        href: "/admin/lien-he",
        label: "Liên hệ & Hỗ trợ",
        shortLabel: "Liên hệ / Hỗ trợ",
        description: "Hộp thư phản hồi khách hàng & ghi chú xử lý",
        icon: "contacts",
        badgeKey: "openContacts",
        keywords: "lien he ho tro contact inbox ticket phan hoi",
      },
    ],
  },
  {
    id: "users",
    label: "Người dùng",
    roles: ["admin"],
    items: [
      {
        href: "/admin/nguoi-dung",
        label: "Người dùng & Vai trò",
        shortLabel: "Người dùng",
        description: "Phân quyền RBAC, tìm theo SĐT, khoá/mở khoá tài khoản",
        icon: "users",
        keywords: "nguoi dung user vai tro role khoa tai khoan rbac",
      },
      {
        href: "/admin/moi-gioi",
        label: "Duyệt môi giới (CCHN / eKYC)",
        shortLabel: "Duyệt môi giới",
        description: "Đối soát CCCD che thông tin, số CCHN & cấp huy hiệu",
        icon: "kyc",
        badgeKey: "pendingKyc",
        keywords: "moi gioi agent cchn ekyc kyc xac thuc cccd",
      },
    ],
  },
  {
    id: "business",
    label: "Kinh doanh",
    roles: ["admin"],
    items: [
      {
        href: "/admin/don-hang",
        label: "Đơn hàng & Hoàn tiền",
        shortLabel: "Đơn hàng",
        description: "Đối soát VietQR/VNPay/MoMo/ZaloPay, hoàn tiền & CSV",
        icon: "orders",
        keywords: "don hang order thanh toan hoan tien refund doanh thu",
      },
      {
        href: "/admin/goi-dich-vu",
        label: "Gói dịch vụ & Mã KM",
        shortLabel: "Gói dịch vụ",
        description: "Cấu hình bảng giá VIP & quản lý mã khuyến mãi",
        icon: "plans",
        keywords: "goi dich vu bang gia vip promo ma khuyen mai voucher",
      },
    ],
  },
  {
    id: "system",
    label: "Hệ thống",
    roles: ["admin"],
    items: [
      {
        href: "/admin/nhat-ky",
        label: "Nhật ký kiểm toán",
        shortLabel: "Nhật ký",
        description: "Truy vết toàn bộ hành động quản trị & kiểm duyệt",
        icon: "audit",
        keywords: "nhat ky kiem toan audit log lich su truy vet",
      },
      {
        href: "/admin/cai-dat",
        label: "Cài đặt sàn",
        shortLabel: "Cài đặt sàn",
        description: "Hotline, banner, từ khoá cấm, ngưỡng AI & chế độ bảo trì",
        icon: "settings",
        keywords: "cai dat settings hotline banner tu khoa cam bao tri seo",
      },
    ],
  },
];

export function getVisibleNavGroups(role: UserRole): AdminNavGroup[] {
  return ADMIN_NAV_GROUPS.filter((g) => g.roles.includes(role));
}

export function findNavContext(pathname: string): {
  groupLabel: string;
  item: AdminNavItem;
} {
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href === "/admin") {
        if (pathname === "/admin") return { groupLabel: group.label, item };
      } else if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        return { groupLabel: group.label, item };
      }
    }
  }
  return {
    groupLabel: ADMIN_NAV_GROUPS[0].label,
    item: ADMIN_NAV_GROUPS[0].items[0],
  };
}
