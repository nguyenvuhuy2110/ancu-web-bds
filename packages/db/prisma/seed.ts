/**
 * Bộ dữ liệu khởi tạo chuẩn cho schema PostgreSQL + PostGIS (`packages/db/prisma/schema.prisma`).
 * Lưu ý: runtime mặc định của AnCư hiện dùng kho tệp ACID (`DATA_DIR/store.json`).
 * Khi kích hoạt PostgreSQL + Prisma Client (`prisma.config.ts` + `DATABASE_URL`), nhập các hằng số
 * bên dưới vào script seed thực thi để đồng bộ dữ liệu nền tảng.
 */

export const INITIAL_ADMIN_UNITS = [
  { code: "79", name: "TP. Hồ Chí Minh", level: 1, parentCode: null, legacyArea: null },
  { code: "01", name: "Hà Nội", level: 1, parentCode: null, legacyArea: null },
  { code: "48", name: "Đà Nẵng", level: 1, parentCode: null, legacyArea: null },
  { code: "79001", name: "Phường Sài Gòn", level: 2, parentCode: "79", legacyArea: "Quận 1" },
  { code: "79002", name: "Phường An Khánh", level: 2, parentCode: "79", legacyArea: "Thủ Đức" },
  { code: "79003", name: "Phường Tân Mỹ", level: 2, parentCode: "79", legacyArea: "Quận 7" },
  { code: "79004", name: "Phường Thạnh Mỹ Tây", level: 2, parentCode: "79", legacyArea: "Bình Thạnh" },
  { code: "01001", name: "Phường Tây Hồ", level: 2, parentCode: "01", legacyArea: "Tây Hồ" },
  { code: "01002", name: "Phường Cầu Giấy", level: 2, parentCode: "01", legacyArea: "Cầu Giấy" },
  { code: "48001", name: "Phường Sơn Trà", level: 2, parentCode: "48", legacyArea: "Sơn Trà" },
] as const;

export const INITIAL_AGENCIES = [
  { name: "AnCư Realty", slug: "ancu-realty", taxCode: "0318001234" },
  { name: "Sài Gòn Homes", slug: "sai-gon-homes", taxCode: "0318005678" },
  { name: "Hà Nội Land", slug: "ha-noi-land", taxCode: "0109009876" },
  { name: "Đà Nẵng Coastal", slug: "da-nang-coastal", taxCode: "0402003456" },
] as const;

export const INITIAL_VERIFIED_AGENTS = [
  {
    name: "Nguyễn Hoàng Minh",
    phone: "0903456789",
    agencySlug: "ancu-realty",
    licenseNo: "CCHN-79-2026-01234",
    responseRate: 98,
  },
  {
    name: "Trần Ngọc Lan",
    phone: "0918222333",
    agencySlug: "sai-gon-homes",
    licenseNo: "CCHN-79-2026-02891",
    responseRate: 96,
  },
  {
    name: "Lê Anh Tuấn",
    phone: "0987654321",
    agencySlug: "ha-noi-land",
    licenseNo: "CCHN-01-2026-04512",
    responseRate: 94,
  },
  {
    name: "Phạm Thu Hoà",
    phone: "0935111999",
    agencySlug: "da-nang-coastal",
    licenseNo: "CCHN-48-2026-00987",
    responseRate: 97,
  },
] as const;

export const INITIAL_SERVICE_PLANS = [
  {
    id: "standard-free",
    name: "Tin Thường",
    tagline: "Phù hợp chủ nhà cần đăng bán / cho thuê cơ bản",
    price: 0n,
    period: "14 ngày",
    badge: null,
    appliesToListing: false,
    features: [
      "Đăng tối đa 24 ảnh chất lượng cao",
      "Hiển thị trên tìm kiếm AI & bản đồ",
      "Công cụ AI viết mô tả tin tự động",
      "Nhận yêu cầu đặt lịch xem nhà",
    ],
    active: true,
  },
  {
    id: "vip-7d",
    name: "VIP Nổi bật",
    tagline: "Ghim đầu trang tìm kiếm, tăng 3× lượt gọi",
    price: 199_000n,
    period: "7 ngày",
    badge: "Phổ biến nhất",
    appliesToListing: true,
    features: [
      "Huy hiệu VIP vàng nổi bật trên thẻ & bản đồ",
      "Ưu tiên xếp đầu kết quả tìm kiếm & gợi ý AI",
      "Hiển thị trong mục Bất động sản nổi bật trang chủ",
      "Báo cáo lượt xem & lượt bấm số theo ngày",
    ],
    active: true,
  },
  {
    id: "diamond-15d",
    name: "Kim Cương + AI Video",
    tagline: "Trọn bộ đa phương tiện dành cho BĐS cao cấp",
    price: 499_000n,
    period: "15 ngày",
    badge: "Hiệu quả nhất",
    appliesToListing: true,
    features: [
      "Mọi quyền lợi của gói VIP Nổi bật",
      "Tự động dựng Video Tour H.264 & Tour 360°",
      "Gắn AI Virtual Staging dàn dựng nội thất 3 phong cách",
      "Đẩy tin làm mới tự động vào 9h sáng mỗi ngày",
    ],
    active: true,
  },
  {
    id: "agent-pro",
    name: "Môi giới Pro + CRM AI",
    tagline: "Dành cho môi giới chuyên nghiệp & sàn giao dịch",
    price: 890_000n,
    period: "tháng",
    badge: null,
    appliesToListing: false,
    features: [
      "Tặng kèm 15 tin VIP + đẩy tin tự động mỗi tháng",
      "Phễu CRM chấm điểm Lead AI (0–100) không giới hạn",
      "Trang hồ sơ Môi giới xác thực eKYC riêng",
      "Gửi thông báo Zalo ZNS & xuất hoá đơn VAT điện tử",
    ],
    active: true,
  },
] as const;

export const INITIAL_PROMO_CODES = [
  {
    code: "ANCU2026",
    discountPercent: 15,
    active: true,
    uses: 12,
    maxUses: 200,
    description: "Ưu đãi ra mắt AnCư 2026 – giảm 15% mọi gói dịch vụ",
  },
  {
    code: "VIP10",
    discountPercent: 10,
    active: true,
    uses: 28,
    maxUses: 500,
    description: "Giảm 10% khi nâng cấp tin VIP Nổi bật & Kim Cương",
  },
] as const;

export const INITIAL_PLATFORM_SETTING = {
  id: "platform",
  hotline: "1900 6868",
  supportEmail: "hotro@ancu.vn",
  announcementBanner: "Miễn phí xác thực eKYC · Nhập mã ANCU2026 giảm 15% mọi gói VIP trong tháng này.",
  bannedKeywords: [
    "cam kết lợi nhuận",
    "lãi suất 100%",
    "chắc chắn tăng giá",
    "giá rẻ nhất thị trường",
  ],
  autoApproveMinScore: 92,
  defaultSeoTitle: "AnCư — Sàn Bất động sản AI & Pháp lý minh bạch Việt Nam",
  maintenanceMode: false,
} as const;

export const INITIAL_PLATFORM_USERS = [
  { id: "usr-buyer", name: "Trần Gia Huy", phone: "0909123456", email: "huy.tran@ancu.vn", role: "USER", kycStatus: "NONE" },
  { id: "ag-minh", name: "Nguyễn Hoàng Minh", phone: "0903456789", email: "minh.nguyen@ancurealty.vn", role: "AGENT", kycStatus: "VERIFIED" },
  { id: "usr-mod", name: "Lê Minh Quân – Kiểm duyệt viên", phone: "0900000002", email: "quan.le@ancu.vn", role: "MODERATOR", kycStatus: "VERIFIED" },
  { id: "usr-admin", name: "Quản trị viên AnCư", phone: "0900000001", email: "admin@ancu.vn", role: "ADMIN", kycStatus: "VERIFIED" },
] as const;

export const INITIAL_NOTIFICATIONS = [
  {
    id: "ntf-103",
    userId: "all",
    title: "Cập nhật chính sách bảo mật dữ liệu (NĐ 13/2023)",
    body: "AnCư bổ sung trung tâm quản lý quyền riêng tư, tải xuống dữ liệu cá nhân và đăng xuất mọi thiết bị trong mục Tài khoản.",
    href: "/chinh-sach-bao-mat",
    read: false,
    kind: "system",
  },
] as const;

export const INITIAL_AUDIT_LOGS = [
  {
    id: "aud-101",
    actorId: "usr-admin",
    actorName: "Quản trị viên AnCư",
    actorRole: "ADMIN",
    action: "settings.update",
    targetType: "settings",
    targetId: "platform",
    detail: "Cập nhật ngưỡng điểm AI tự duyệt (92/100) và danh sách từ khoá cấm theo Luật KD BĐS 2023",
  },
] as const;

export function describeSeedPlan() {
  return {
    adminUnits: INITIAL_ADMIN_UNITS.length,
    agencies: INITIAL_AGENCIES.length,
    verifiedAgents: INITIAL_VERIFIED_AGENTS.length,
    platformUsers: INITIAL_PLATFORM_USERS.length,
    servicePlans: INITIAL_SERVICE_PLANS.length,
    promoCodes: INITIAL_PROMO_CODES.length,
    notifications: INITIAL_NOTIFICATIONS.length,
    auditLogs: INITIAL_AUDIT_LOGS.length,
    hasPlatformSetting: Boolean(INITIAL_PLATFORM_SETTING.id),
  };
}
