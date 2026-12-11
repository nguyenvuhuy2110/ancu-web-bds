import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { UserRole } from "./auth";
import { isDemoSeedEnabled } from "./config-diagnostics";
import { AGENTS } from "./data/agents";
import { GUIDES, type GuideArticle } from "./data/guides";
import { PROJECTS } from "./data/projects";
import type { Listing, Project } from "./types";
import { normalizeText } from "./utils";

export type LeadStatus = "new" | "contacted" | "viewing" | "won";

export interface LeadRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  listingSlug: string;
  agentId: string;
  name: string;
  phone: string;
  viewingDate: string;
  note?: string;
  agentNotes?: string;
  /** Điểm tiềm năng do AI chấm (0–100) */
  aiScore: number;
  aiSummary: string;
  status: LeadStatus;
  createdAt: string;
}

export type ModerationStatus = "draft" | "pending" | "active" | "rejected";

export interface StoredListing extends Listing {
  moderationStatus: ModerationStatus;
  ownerId?: string;
  rejectionReason?: string;
  expiresAt?: string;
  sold?: boolean;
  archived?: boolean;
}

export type PaymentProvider = "vietqr" | "vnpay" | "momo" | "zalopay";

export interface OrderRecord {
  id: string;
  planId: string;
  planName: string;
  buyerId?: string;
  buyerName: string;
  listingId?: string;
  listingTitle?: string;
  provider: PaymentProvider;
  amount: number;
  status: "pending" | "paid" | "refunded";
  promoCode?: string;
  providerRef?: string;
  paidAt?: string;
  refundedAt?: string;
  createdAt: string;
}

export interface ChatMessageRecord {
  id: string;
  sender: "buyer" | "agent" | "ai-agent";
  senderName: string;
  body: string;
  createdAt: string;
}

export interface ConversationRecord {
  id: string;
  listingId: string;
  listingSlug: string;
  listingTitle: string;
  listingPrice: string;
  listingImage: string;
  buyerId?: string;
  agentId: string;
  agentName: string;
  aiAutoReply: boolean;
  updatedAt: string;
  messages: ChatMessageRecord[];
}

export type ReportActionTaken = "removed" | "warned" | "dismissed";

export interface ListingReportRecord {
  id: string;
  listingId: string;
  listingSlug: string;
  listingTitle: string;
  reason: string;
  detail?: string;
  status: "open" | "resolved";
  resolutionNote?: string;
  actionTaken?: ReportActionTaken;
  createdAt: string;
}

export type KycStatus = "none" | "pending" | "verified" | "rejected";

export interface ManagedUserRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: UserRole;
  kycStatus: KycStatus;
  locked: boolean;
  company?: string;
  licenseNo?: string;
  createdAt: string;
}

export interface KycSubmissionRecord {
  id: string;
  userId: string;
  userName: string;
  phone: string;
  cccdMasked: string;
  licenseNo?: string;
  company?: string;
  status: "pending" | "approved" | "rejected";
  note?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface StoredArticle extends GuideArticle {
  status?: "published" | "draft";
}

export interface ServicePlanRecord {
  id: string;
  name: string;
  tagline: string;
  price: number;
  period: string;
  badge?: string;
  appliesToListing: boolean;
  features: string[];
  active: boolean;
}

export interface PromoCodeRecord {
  code: string;
  discountPercent: number;
  active: boolean;
  uses: number;
  maxUses: number;
  description?: string;
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  topic: string;
  message: string;
  status: "open" | "replied" | "closed";
  replyNote?: string;
  createdAt: string;
}

export type NotificationKind = "lead" | "moderation" | "price" | "system";

export interface NotificationRecord {
  id: string;
  userId: string | "all";
  title: string;
  body: string;
  href?: string;
  read: boolean;
  kind: NotificationKind;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
  createdAt: string;
}

export interface PlatformSettings {
  hotline: string;
  supportEmail: string;
  announcementBanner: string;
  bannedKeywords: string[];
  autoApproveMinScore: number;
  defaultSeoTitle: string;
  maintenanceMode: boolean;
}

export interface SavedSearchSyncItem {
  id: string;
  label: string;
  href: string;
  alert: boolean;
}

export interface UserSyncedData {
  favorites: string[];
  priceWatches: string[];
  savedSearches: SavedSearchSyncItem[];
  notificationPrefs?: {
    lead: boolean;
    moderation: boolean;
    price: boolean;
    system: boolean;
    leadNew?: boolean;
    moderationUpdate?: boolean;
    priceDrop?: boolean;
    savedSearchMatch?: boolean;
  };
}

export interface MediaHashEntry {
  listingId: string;
  url: string;
  createdAt: string;
}

export interface OtpChallengeRecord {
  id: string;
  phone: string;
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
}

export interface StoredPasskeyRecord {
  id: string;
  userId: string;
  publicKey: string;
  counter: number;
  transports?: string[];
  deviceName?: string;
  createdAt: string;
}

export interface WebAuthnChallengeRecord {
  challenge: string;
  userId?: string;
  expiresAt: number;
}

export interface ListingOverride {
  tier?: "vip" | "standard";
  hidden?: boolean;
  expiresAt?: string;
  sold?: boolean;
}

export interface AgentReviewRecord {
  id: string;
  agentId: string;
  authorId: string;
  authorName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  verifiedVisit: boolean;
  status: "published" | "hidden";
  createdAt: string;
}

export interface StoreData {
  customListings: StoredListing[];
  /** Ghi đè gói hiển thị hoặc trạng thái cho tin gốc */
  listingOverrides: Record<string, ListingOverride>;
  /** Lượt xem thực của từng tin đăng theo listingId */
  listingViews: Record<string, number>;
  /** Đánh giá & chấm sao môi giới từ khách hàng */
  agentReviews: AgentReviewRecord[];
  leads: LeadRecord[];
  orders: OrderRecord[];
  conversations: ConversationRecord[];
  reports: ListingReportRecord[];
  revokedSids: string[];
  /** Thời điểm (epoch ms) thu hồi mọi phiên phát hành trước đó của từng userId */
  revokedBefore: Record<string, number>;
  users: ManagedUserRecord[];
  kycSubmissions: KycSubmissionRecord[];
  projects: Project[];
  articles: StoredArticle[];
  servicePlans: ServicePlanRecord[];
  promoCodes: PromoCodeRecord[];
  contactMessages: ContactMessageRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  settings: PlatformSettings;
  userSyncedData: Record<string, UserSyncedData>;
  mediaHashes: Record<string, MediaHashEntry>;
  otpChallenges: OtpChallengeRecord[];
  passkeys: StoredPasskeyRecord[];
  webauthnChallenges: Record<string, WebAuthnChallengeRecord>;
}

export interface StoragePaths {
  dataDir: string;
  storePath: string;
  uploadDir: string;
  backupDir: string;
}

export function getStoragePaths(): StoragePaths {
  const dataDir = process.env.DATA_DIR?.trim() || join(process.cwd(), ".data");
  const storePath = join(dataDir, "store.json");
  const uploadDir = process.env.UPLOAD_DIR?.trim() || join(dataDir, "uploads");
  const backupDir = join(dataDir, "backups");
  return { dataDir, storePath, uploadDir, backupDir };
}

const STALE_LOCK_MS = 10_000;
const MAX_LOCK_WAIT_MS = 5_000;
const MAX_DAILY_BACKUPS = 7;
const inProcessLockDepth = new Map<string, number>();
const activeStoreByPath = new Map<string, StoreData>();

function sleepSync(ms: number): void {
  if (ms <= 0) return;
  try {
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.wait(view, 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Fallback bounded spin when SharedArrayBuffer is unavailable
    }
  }
}

function uniqueTempPath(targetPath: string): string {
  return `${targetPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
}

function atomicWriteFileSync(targetPath: string, content: string): void {
  const tmp = uniqueTempPath(targetPath);
  writeFileSync(tmp, content, "utf-8");
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      renameSync(tmp, targetPath);
      return;
    } catch (error) {
      lastError = error;
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        sleepSync(10 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  try {
    unlinkSync(tmp);
  } catch {
    // Ignore cleanup errors for temporary file
  }
  throw lastError;
}

function updateDailyBackup(backupDir: string, serialized: string): void {
  try {
    mkdirSync(backupDir, { recursive: true });
    const dayKey = new Date().toISOString().slice(0, 10);
    const backupPath = join(backupDir, `store-${dayKey}.json`);
    atomicWriteFileSync(backupPath, serialized);

    const backupFiles = readdirSync(backupDir)
      .filter((name) => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort((a, b) => b.localeCompare(a));

    for (const staleFile of backupFiles.slice(MAX_DAILY_BACKUPS)) {
      try {
        unlinkSync(join(backupDir, staleFile));
      } catch {
        // Non-fatal backup prune error
      }
    }
  } catch {
    // Daily backup errors must never block primary store durability
  }
}

function acquireStoreLock(dataDir: string): string {
  mkdirSync(dataDir, { recursive: true });
  const lockPath = join(dataDir, "store.lock");
  const deadline = Date.now() + MAX_LOCK_WAIT_MS;
  let attempt = 0;

  while (true) {
    try {
      const fd = openSync(lockPath, "wx");
      try {
        writeFileSync(fd, `${process.pid}:${Date.now()}\n`, "utf-8");
      } finally {
        closeSync(fd);
      }
      return lockPath;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code !== "EEXIST") {
        throw error;
      }

      try {
        const stats = statSync(lockPath);
        if (Date.now() - stats.mtimeMs > STALE_LOCK_MS) {
          try {
            unlinkSync(lockPath);
          } catch {
            // Another process already removed or replaced the stale lock
          }
          continue;
        }
      } catch {
        // Lock disappeared between openSync and statSync; retry immediately
        continue;
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for store lock at ${lockPath}`);
      }

      attempt += 1;
      const backoffMs = Math.min(50, 5 + attempt * 5);
      sleepSync(backoffMs);
    }
  }
}

function releaseStoreLock(lockPath: string): void {
  try {
    unlinkSync(lockPath);
  } catch {
    // Ignore if already removed
  }
}

function withStoreLock<T>(dataDir: string, fn: () => T): T {
  const lockKey = join(dataDir, "store.lock");
  const currentDepth = inProcessLockDepth.get(lockKey) ?? 0;
  if (currentDepth > 0) {
    inProcessLockDepth.set(lockKey, currentDepth + 1);
    try {
      return fn();
    } finally {
      inProcessLockDepth.set(lockKey, currentDepth);
    }
  }

  const lockPath = acquireStoreLock(dataDir);
  inProcessLockDepth.set(lockKey, 1);
  try {
    return fn();
  } finally {
    inProcessLockDepth.delete(lockKey);
    releaseStoreLock(lockPath);
  }
}

const INITIAL_LEADS: LeadRecord[] = [
  {
    id: "lead-901",
    listingId: "1001",
    listingTitle: "Căn hộ 2PN view sông Sài Gòn, nội thất cao cấp tại The Metropole Thủ Thiêm",
    listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
    agentId: "ag-minh",
    name: "Phạm Quốc Bảo",
    phone: "0912 888 686",
    viewingDate: "2026-12-08",
    note: "Quan tâm căn tầng cao, thanh toán nhanh không vay ngân hàng",
    aiScore: 94,
    aiSummary: "Khách mua thực tài chính sẵn có, hẹn lịch xem trong tuần",
    status: "viewing",
    createdAt: "2026-12-04T09:15:00.000Z",
  },
  {
    id: "lead-902",
    listingId: "1008",
    listingTitle: "Căn hộ 2PN Vinhomes Central Park view Landmark 81",
    listingSlug: "can-ho-2pn-vinhomes-central-park-view-landmark-81-1008",
    agentId: "ag-lan",
    name: "Lê Minh Thư",
    phone: "0908 345 112",
    viewingDate: "2026-12-07",
    note: "Cần tư vấn thêm gói vay 60% giá trị căn hộ",
    aiScore: 82,
    aiSummary: "Nhu cầu ở thực rõ ràng, cần hỗ trợ phương án vay 20 năm",
    status: "contacted",
    createdAt: "2026-12-04T14:30:00.000Z",
  },
  {
    id: "lead-903",
    listingId: "3001",
    listingTitle: "Căn hộ 2PN view biển Mỹ Khê, sở hữu lâu dài",
    listingSlug: "can-ho-2pn-view-bien-my-khe-so-huu-lau-dai-3001",
    agentId: "ag-hoa",
    name: "Đặng Hữu Nghĩa",
    phone: "0934 777 219",
    viewingDate: "2026-12-10",
    aiScore: 78,
    aiSummary: "Nhà đầu tư quan tâm dòng tiền khai thác cho thuê du lịch",
    status: "new",
    createdAt: "2026-12-05T03:20:00.000Z",
  },
];

const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: "ORD-2612-001",
    planId: "agent-pro",
    planName: "Môi giới Pro + CRM AI (1 tháng)",
    buyerId: "ag-minh",
    buyerName: "Nguyễn Hoàng Minh",
    provider: "vietqr",
    amount: 890_000,
    status: "paid",
    createdAt: "2026-12-02T08:10:00.000Z",
  },
  {
    id: "ORD-2612-002",
    planId: "diamond-15d",
    planName: "Gói Kim Cương + AI Video (15 ngày)",
    buyerId: "ag-lan",
    buyerName: "Trần Ngọc Lan",
    listingId: "1008",
    listingTitle: "Căn hộ 2PN Vinhomes Central Park view Landmark 81",
    provider: "vnpay",
    amount: 499_000,
    status: "paid",
    promoCode: "VIP10",
    createdAt: "2026-12-04T11:45:00.000Z",
  },
];

const INITIAL_CONVERSATIONS: ConversationRecord[] = [
  {
    id: "conv-1001",
    listingId: "1001",
    listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
    listingTitle: "Căn hộ 2PN view sông Sài Gòn, nội thất cao cấp tại The Metropole Thủ Thiêm",
    listingPrice: "12,5 tỷ",
    listingImage: "/images/units/1001/01-exterior.jpg",
    buyerId: "usr-buyer",
    agentId: "ag-minh",
    agentName: "Nguyễn Hoàng Minh",
    aiAutoReply: true,
    updatedAt: "2026-12-05T08:15:00.000Z",
    messages: [
      {
        id: "msg-1",
        sender: "ai-agent",
        senderName: "Trợ lý AI của Nguyễn Hoàng Minh",
        body: "Xin chào! Căn hộ 2PN tại The Metropole Thủ Thiêm (98 m², giá 12,5 tỷ, sổ hồng lâu dài) hiện vẫn đang giao dịch. Bạn muốn xem thông tin pháp lý, lịch xem nhà hay phương án vay ngân hàng ạ?",
        createdAt: "2026-12-05T08:15:00.000Z",
      },
    ],
  },
];

const INITIAL_REPORTS: ListingReportRecord[] = [
  {
    id: "rpt-501",
    listingId: "1005",
    listingSlug: "cho-thue-can-ho-3pn-masteri-thao-dien-gan-metro-so-1-1005",
    listingTitle: "Cho thuê căn hộ 3PN Masteri Thảo Điền, gần Metro số 1",
    reason: "Cần xác minh lại tình trạng còn trống của căn hộ",
    detail: "Khách phản ánh đã có người đặt cọc tuần trước, đề nghị môi giới cập nhật trạng thái.",
    status: "open",
    createdAt: "2026-12-05T04:10:00.000Z",
  },
];

const INITIAL_USERS: ManagedUserRecord[] = [
  {
    id: "usr-buyer",
    name: "Trần Gia Huy",
    phone: "0909 123 456",
    email: "huy.tran@ancu.vn",
    role: "user",
    kycStatus: "none",
    locked: false,
    createdAt: "2026-10-12T08:00:00.000Z",
  },
  {
    id: "ag-minh",
    name: AGENTS.minh.name,
    phone: AGENTS.minh.phone,
    email: "minh.nguyen@ancurealty.vn",
    role: "agent",
    kycStatus: "verified",
    locked: false,
    company: AGENTS.minh.company,
    licenseNo: AGENTS.minh.licenseNo,
    createdAt: "2026-08-05T03:00:00.000Z",
  },
  {
    id: "usr-mod",
    name: "Lê Minh Quân – Kiểm duyệt viên",
    phone: "0900 000 002",
    email: "quan.le@ancu.vn",
    role: "moderator",
    kycStatus: "verified",
    locked: false,
    company: "AnCư Platform",
    createdAt: "2026-07-18T02:00:00.000Z",
  },
  {
    id: "usr-admin",
    name: "Quản trị viên AnCư",
    phone: "0900 000 001",
    email: "admin@ancu.vn",
    role: "admin",
    kycStatus: "verified",
    locked: false,
    company: "AnCư Platform",
    createdAt: "2026-07-01T00:00:00.000Z",
  },
  ...Object.values(AGENTS)
    .filter((a) => a.id !== "ag-minh" && a.id !== "ag-owner")
    .map((a, idx) => ({
      id: a.id,
      name: a.name,
      phone: a.phone,
      email: `${a.id}@ancu.vn`,
      role: "agent" as const,
      kycStatus: a.verified ? ("verified" as const) : ("none" as const),
      locked: false,
      company: a.company,
      licenseNo: a.licenseNo,
      createdAt: `2026-09-0${idx + 1}T07:00:00.000Z`,
    })),
  {
    id: "usr-kyc-01",
    name: "Võ Thành Đạt",
    phone: "0916 555 888",
    email: "dat.vo@thuthiemadvisory.vn",
    role: "agent",
    kycStatus: "pending",
    locked: false,
    company: "Thủ Thiêm Advisory",
    licenseNo: "CCHN-79-2026-04412",
    createdAt: "2026-12-03T10:15:00.000Z",
  },
  {
    id: "usr-kyc-02",
    name: "Đỗ Thị Mỹ Linh",
    phone: "0938 246 810",
    email: "linh.do@tayhopremier.vn",
    role: "agent",
    kycStatus: "pending",
    locked: false,
    company: "Tây Hồ Premier",
    licenseNo: "CCHN-01-2026-01908",
    createdAt: "2026-12-04T15:40:00.000Z",
  },
];

const INITIAL_KYC_SUBMISSIONS: KycSubmissionRecord[] = [
  {
    id: "kyc-201",
    userId: "usr-kyc-01",
    userName: "Võ Thành Đạt",
    phone: "0916 555 888",
    cccdMasked: "0790****7821",
    licenseNo: "CCHN-79-2026-04412",
    company: "Thủ Thiêm Advisory",
    status: "pending",
    note: "Đính kèm ảnh CCCD gắn chip và bản scan CCHN do Sở Xây dựng TP.HCM cấp.",
    submittedAt: "2026-12-04T09:30:00.000Z",
  },
  {
    id: "kyc-202",
    userId: "usr-kyc-02",
    userName: "Đỗ Thị Mỹ Linh",
    phone: "0938 246 810",
    cccdMasked: "0011****9034",
    licenseNo: "CCHN-01-2026-01908",
    company: "Tây Hồ Premier",
    status: "pending",
    note: "Đã xác thực khuôn mặt Liveness eKYC đạt 99,2%, chờ đối soát số CCHN.",
    submittedAt: "2026-12-05T02:15:00.000Z",
  },
];

const INITIAL_ARTICLES: StoredArticle[] = GUIDES.map((g) => ({
  ...g,
  status: "published" as const,
}));

const INITIAL_SERVICE_PLANS: ServicePlanRecord[] = [
  {
    id: "standard-free",
    name: "Tin Thường",
    tagline: "Phù hợp chủ nhà cần đăng bán / cho thuê cơ bản",
    price: 0,
    period: "14 ngày",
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
    price: 199_000,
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
    price: 499_000,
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
    price: 890_000,
    period: "tháng",
    appliesToListing: false,
    features: [
      "Tặng kèm 15 tin VIP + đẩy tin tự động mỗi tháng",
      "Phễu CRM chấm điểm Lead AI (0–100) không giới hạn",
      "Trang hồ sơ Môi giới xác thực eKYC riêng",
      "Gửi thông báo Zalo ZNS & xuất hoá đơn VAT điện tử",
    ],
    active: true,
  },
];

const INITIAL_PROMO_CODES: PromoCodeRecord[] = [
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
];

const INITIAL_CONTACT_MESSAGES: ContactMessageRecord[] = [
  {
    id: "ct-101",
    name: "Nguyễn Phương Thảo",
    phone: "0902 741 852",
    email: "thao.nguyen@saigoncorp.vn",
    topic: "Hợp tác Chủ đầu tư / Sàn phân phối",
    message:
      "Chào AnCư, doanh nghiệp chúng tôi muốn tích hợp giỏ hàng 120 căn hộ dự án mới tại Thủ Đức lên chuyên mục Dự án và cần báo giá gói doanh nghiệp.",
    status: "open",
    createdAt: "2026-12-05T01:45:00.000Z",
  },
  {
    id: "ct-102",
    name: "Trịnh Văn Khải",
    phone: "0977 312 609",
    email: "khai.trinh@gmail.com",
    topic: "Hỗ trợ xác thực eKYC & CCHN",
    message:
      "Mình mới đổi số chứng chỉ hành nghề môi giới theo mẫu mới 2026, nhờ bộ phận hỗ trợ hướng dẫn cập nhật lại trên hồ sơ.",
    status: "replied",
    replyNote: "Đã hướng dẫn gửi lại hồ sơ qua mục /tai-khoan và ưu tiên duyệt trong 2 giờ.",
    createdAt: "2026-12-04T06:20:00.000Z",
  },
];

const INITIAL_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: "ntf-101",
    userId: "ag-minh",
    title: "Khách tiềm năng mới (AI Score 94/100)",
    body: "Phạm Quốc Bảo vừa đặt lịch xem căn hộ 2PN The Metropole Thủ Thiêm vào ngày 08/12/2026.",
    href: "/quan-ly",
    read: false,
    kind: "lead",
    createdAt: "2026-12-04T09:16:00.000Z",
  },
  {
    id: "ntf-102",
    userId: "usr-mod",
    title: "Có 1 báo cáo tin đăng mới cần rà soát",
    body: "Báo cáo #rpt-501 phản ánh tình trạng còn trống của căn hộ Masteri Thảo Điền (#1005).",
    href: "/admin/bao-cao",
    read: false,
    kind: "moderation",
    createdAt: "2026-12-05T04:11:00.000Z",
  },
  {
    id: "ntf-103",
    userId: "all",
    title: "Cập nhật chính sách bảo mật dữ liệu (NĐ 13/2023)",
    body: "AnCư bổ sung trung tâm quản lý quyền riêng tư, tải xuống dữ liệu cá nhân và đăng xuất mọi thiết bị trong mục Tài khoản.",
    href: "/chinh-sach-bao-mat",
    read: false,
    kind: "system",
    createdAt: "2026-12-05T00:00:00.000Z",
  },
];

const INITIAL_AGENT_REVIEWS: AgentReviewRecord[] = [
  {
    id: "rev-101",
    agentId: "ag-minh",
    authorId: "usr-buyer",
    authorName: "Trần Gia Huy",
    rating: 5,
    comment:
      "Anh Minh dẫn xem 3 căn tại Thủ Thiêm đúng giờ, chuẩn bị đầy đủ bảng so sánh giá giao dịch thực và bản photo sổ hồng rõ ràng.",
    verifiedVisit: true,
    status: "published",
    createdAt: "2026-12-03T10:20:00.000Z",
  },
  {
    id: "rev-102",
    agentId: "ag-lan",
    authorId: "usr-rev-2",
    authorName: "Lê Minh Thư",
    rating: 5,
    comment:
      "Chị Lan tư vấn rất tận tâm, hỗ trợ thương lượng trực tiếp với chủ nhà và kết nối ngân hàng giải ngân đúng tiến độ.",
    verifiedVisit: true,
    status: "published",
    createdAt: "2026-12-04T08:45:00.000Z",
  },
  {
    id: "rev-103",
    agentId: "ag-tuan",
    authorId: "usr-rev-3",
    authorName: "Nguyễn Đức Mạnh",
    rating: 4,
    comment:
      "Nắm rất chắc quy hoạch khu Tây Hồ và Mỹ Đình, báo giá minh bạch không kê chênh. Phản hồi tin nhắn nhanh gọn.",
    verifiedVisit: false,
    status: "published",
    createdAt: "2026-12-04T15:10:00.000Z",
  },
  {
    id: "rev-104",
    agentId: "ag-hoa",
    authorId: "usr-rev-4",
    authorName: "Đặng Hữu Nghĩa",
    rating: 5,
    comment:
      "Chị Hoà gửi video quay thực tế từng góc căn hộ ven biển Mỹ Khê cho khách ở xa và hỗ trợ kiểm tra pháp lý rất kỹ.",
    verifiedVisit: true,
    status: "published",
    createdAt: "2026-12-05T02:30:00.000Z",
  },
];

const INITIAL_AUDIT_LOGS: AuditLogRecord[] = [
  {
    id: "aud-101",
    actorId: "usr-admin",
    actorName: "Quản trị viên AnCư",
    actorRole: "admin",
    action: "settings.update",
    targetType: "settings",
    targetId: "platform",
    detail: "Cập nhật ngưỡng điểm AI tự duyệt (92/100) và danh sách từ khoá cấm theo Luật KD BĐS 2023",
    createdAt: "2026-12-03T08:00:00.000Z",
  },
  {
    id: "aud-102",
    actorId: "usr-mod",
    actorName: "Lê Minh Quân – Kiểm duyệt viên",
    actorRole: "moderator",
    action: "listing.approve",
    targetType: "listing",
    targetId: "1001",
    detail: "Xác nhận hồ sơ pháp lý sổ hồng và cấp huy hiệu Xác thực cho tin #1001",
    createdAt: "2026-12-04T03:30:00.000Z",
  },
  {
    id: "aud-103",
    actorId: "usr-admin",
    actorName: "Quản trị viên AnCư",
    actorRole: "admin",
    action: "promo.create",
    targetType: "promo",
    targetId: "ANCU2026",
    detail: "Kích hoạt mã khuyến mãi ANCU2026 (giảm 15%, giới hạn 200 lượt)",
    createdAt: "2026-12-04T10:00:00.000Z",
  },
];

const DEFAULT_SETTINGS: PlatformSettings = {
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
};

function defaultStore(): StoreData {
  if (!isDemoSeedEnabled()) {
    return {
      customListings: [],
      listingOverrides: {},
      listingViews: {},
      agentReviews: [],
      leads: [],
      orders: [],
      conversations: [],
      reports: [],
      revokedSids: [],
      revokedBefore: {},
      users: [],
      kycSubmissions: [],
      projects: [],
      articles: [],
      servicePlans: INITIAL_SERVICE_PLANS.map((p) => ({ ...p, features: [...p.features] })),
      promoCodes: [],
      contactMessages: [],
      notifications: [],
      auditLogs: [],
      settings: {
        ...DEFAULT_SETTINGS,
        announcementBanner: "",
        bannedKeywords: [...DEFAULT_SETTINGS.bannedKeywords],
      },
      userSyncedData: {},
      mediaHashes: {},
      otpChallenges: [],
      passkeys: [],
      webauthnChallenges: {},
    };
  }

  return {
    customListings: [],
    listingOverrides: {},
    listingViews: {},
    agentReviews: INITIAL_AGENT_REVIEWS.map((r) => ({ ...r })),
    leads: INITIAL_LEADS.map((l) => ({ ...l })),
    orders: INITIAL_ORDERS.map((o) => ({ ...o })),
    conversations: INITIAL_CONVERSATIONS.map((c) => ({
      ...c,
      messages: c.messages.map((m) => ({ ...m })),
    })),
    reports: INITIAL_REPORTS.map((r) => ({ ...r })),
    revokedSids: [],
    revokedBefore: {},
    users: INITIAL_USERS.map((u) => ({ ...u })),
    kycSubmissions: INITIAL_KYC_SUBMISSIONS.map((k) => ({ ...k })),
    projects: PROJECTS.map((p) => ({ ...p, images: [...p.images], highlights: [...p.highlights] })),
    articles: INITIAL_ARTICLES.map((a) => ({
      ...a,
      sections: a.sections.map((s) => ({ ...s })),
    })),
    servicePlans: INITIAL_SERVICE_PLANS.map((p) => ({ ...p, features: [...p.features] })),
    promoCodes: INITIAL_PROMO_CODES.map((c) => ({ ...c })),
    contactMessages: INITIAL_CONTACT_MESSAGES.map((m) => ({ ...m })),
    notifications: INITIAL_NOTIFICATIONS.map((n) => ({ ...n })),
    auditLogs: INITIAL_AUDIT_LOGS.map((a) => ({ ...a })),
    settings: { ...DEFAULT_SETTINGS, bannedKeywords: [...DEFAULT_SETTINGS.bannedKeywords] },
    userSyncedData: {},
    mediaHashes: {},
    otpChallenges: [],
    passkeys: [],
    webauthnChallenges: {},
  };
}

function normalizeLegacySeedData(data: StoreData): StoreData {
  const conversations = data.conversations.map((c) =>
    c.id === "conv-1001" &&
    c.listingId === "1001" &&
    c.listingImage === "/images/listings/apt-living.jpg"
      ? { ...c, listingImage: "/images/units/1001/01-exterior.jpg" }
      : c,
  );
  const reports = data.reports.map((r) =>
    r.id === "rpt-501" &&
    r.listingId === "1004" &&
    r.listingSlug === "cho-thue-can-ho-3pn-masteri-thao-dien-gan-metro-so-1-1004"
      ? {
          ...r,
          listingId: "1005",
          listingSlug: "cho-thue-can-ho-3pn-masteri-thao-dien-gan-metro-so-1-1005",
        }
      : r,
  );
  const notifications = data.notifications.map((n) =>
    n.id === "ntf-102" && n.body.includes("(#1004)")
      ? { ...n, body: n.body.replace("(#1004)", "(#1005)") }
      : n,
  );
  const users = data.users.map((u) =>
    u.id === "ag-minh" && u.licenseNo === "CCHN-79-2025-01234"
      ? { ...u, licenseNo: "CCHN-79-2026-01234" }
      : u,
  );
  const settings =
    data.settings.hotline === "1900 6868 26"
      ? { ...data.settings, hotline: "1900 6868" }
      : data.settings;

  return {
    ...data,
    conversations,
    reports,
    notifications,
    users,
    settings,
  };
}

function readStoreUnlocked(storePath: string): StoreData {
  try {
    if (!existsSync(storePath)) return defaultStore();
    const raw = readFileSync(storePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const defaults = defaultStore();
    return normalizeLegacySeedData({
      customListings: parsed.customListings ?? defaults.customListings,
      listingOverrides: parsed.listingOverrides ?? defaults.listingOverrides,
      listingViews: parsed.listingViews ?? defaults.listingViews,
      agentReviews: parsed.agentReviews ?? defaults.agentReviews,
      leads: parsed.leads ?? defaults.leads,
      orders: parsed.orders ?? defaults.orders,
      conversations: parsed.conversations ?? defaults.conversations,
      reports: parsed.reports ?? defaults.reports,
      revokedSids: parsed.revokedSids ?? defaults.revokedSids,
      revokedBefore: parsed.revokedBefore ?? defaults.revokedBefore,
      users: parsed.users ?? defaults.users,
      kycSubmissions: parsed.kycSubmissions ?? defaults.kycSubmissions,
      projects: parsed.projects ?? defaults.projects,
      articles: parsed.articles ?? defaults.articles,
      servicePlans: parsed.servicePlans ?? defaults.servicePlans,
      promoCodes: parsed.promoCodes ?? defaults.promoCodes,
      contactMessages: parsed.contactMessages ?? defaults.contactMessages,
      notifications: parsed.notifications ?? defaults.notifications,
      auditLogs: parsed.auditLogs ?? defaults.auditLogs,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
        bannedKeywords: parsed.settings?.bannedKeywords ?? defaults.settings.bannedKeywords,
      },
      userSyncedData: parsed.userSyncedData ?? defaults.userSyncedData,
      mediaHashes: parsed.mediaHashes ?? defaults.mediaHashes,
      otpChallenges: parsed.otpChallenges ?? defaults.otpChallenges,
      passkeys: parsed.passkeys ?? defaults.passkeys,
      webauthnChallenges: parsed.webauthnChallenges ?? defaults.webauthnChallenges,
    });
  } catch {
    return defaultStore();
  }
}

export function readStore(): StoreData {
  const { storePath } = getStoragePaths();
  const active = activeStoreByPath.get(storePath);
  if (active) return active;
  return readStoreUnlocked(storePath);
}

function writeStoreUnlocked(paths: StoragePaths, data: StoreData): void {
  mkdirSync(paths.dataDir, { recursive: true });
  const serialized = JSON.stringify(data, null, 2);
  atomicWriteFileSync(paths.storePath, serialized);
  updateDailyBackup(paths.backupDir, serialized);
}

export function writeStore(data: StoreData): void {
  const paths = getStoragePaths();
  withStoreLock(paths.dataDir, () => {
    const active = activeStoreByPath.get(paths.storePath);
    if (active) {
      if (active !== data) {
        Object.assign(active, data);
      }
      return;
    }
    writeStoreUnlocked(paths, data);
  });
}

/**
 * ACID transactional read-modify-write helper protected by file lockfile
 * (`store.lock` with stale-lock recovery), atomic temp+rename commit, and
 * rolling daily backup retention. Nested `mutateStore` calls share the active
 * in-memory `StoreData` instance and commit atomically once the outermost
 * transaction completes.
 */
export function mutateStore<T>(updater: (store: StoreData) => T): T {
  const paths = getStoragePaths();
  return withStoreLock(paths.dataDir, () => {
    const active = activeStoreByPath.get(paths.storePath);
    if (active) {
      return updater(active);
    }

    const store = readStoreUnlocked(paths.storePath);
    activeStoreByPath.set(paths.storePath, store);
    try {
      const result = updater(store);
      writeStoreUnlocked(paths, store);
      return result;
    } finally {
      activeStoreByPath.delete(paths.storePath);
    }
  });
}

export function appendAuditLog(
  store: StoreData,
  entry: Omit<AuditLogRecord, "id" | "createdAt"> & { id?: string; createdAt?: string },
): AuditLogRecord {
  const record: AuditLogRecord = {
    id: entry.id ?? `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: entry.actorId,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    detail: entry.detail,
    createdAt: entry.createdAt ?? new Date().toISOString(),
  };
  store.auditLogs = [record, ...store.auditLogs].slice(0, 500);
  return record;
}

export function pushNotification(
  store: StoreData,
  notif: Omit<NotificationRecord, "id" | "read" | "createdAt"> & {
    id?: string;
    read?: boolean;
    createdAt?: string;
  },
): NotificationRecord | null {
  if (notif.userId !== "all") {
    const prefs = store.userSyncedData?.[notif.userId]?.notificationPrefs;
    if (prefs) {
      const enabled =
        notif.kind === "lead"
          ? prefs.lead !== false && prefs.leadNew !== false
          : notif.kind === "moderation"
            ? prefs.moderation !== false && prefs.moderationUpdate !== false
            : notif.kind === "price"
              ? prefs.price !== false && prefs.priceDrop !== false
              : prefs.system !== false && prefs.savedSearchMatch !== false;
      if (!enabled) {
        return null;
      }
    }
  }

  const record: NotificationRecord = {
    id: notif.id ?? `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: notif.userId,
    title: notif.title,
    body: notif.body,
    href: notif.href,
    read: notif.read ?? false,
    kind: notif.kind,
    createdAt: notif.createdAt ?? new Date().toISOString(),
  };
  store.notifications = [record, ...store.notifications].slice(0, 300);
  return record;
}

/** Chấm điểm tiềm năng khách hàng (AI Lead Scoring heuristic) */
export function scoreLead(input: { viewingDate: string; note?: string; phone: string }): {
  aiScore: number;
  aiSummary: string;
} {
  let score = 74;
  const reasons: string[] = ["Đã để lại SĐT xác thực & lịch hẹn cụ thể"];
  const daysUntil = Math.round((new Date(input.viewingDate).getTime() - Date.now()) / 86_400_000);
  if (daysUntil >= 0 && daysUntil <= 5) {
    score += 12;
    reasons.push("muốn xem nhà ngay trong 5 ngày tới");
  } else if (daysUntil > 5 && daysUntil <= 14) {
    score += 6;
  }
  const note = normalizeText(input.note ?? "");
  if (/\b(tien mat|khong vay|thanh toan nhanh|cong chung)\b/.test(note)) {
    score += 10;
    reasons.push("tài chính sẵn sàng");
  } else if (/\b(vay|ngan hang|tra gop)\b/.test(note)) {
    score += 5;
    reasons.push("cần tư vấn gói vay");
  }
  return {
    aiScore: Math.min(99, score),
    aiSummary: reasons.join(", "),
  };
}
