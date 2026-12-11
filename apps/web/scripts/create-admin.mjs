#!/usr/bin/env node
/**
 * CLI khởi tạo / nâng quyền tài khoản Quản trị viên (Admin) đầu tiên cho môi trường Production sạch.
 *
 * Cách dùng:
 *   npm run create-admin -- --phone 0901234567 --name "Nguyễn Văn Quản Trị" [--email admin@company.vn]
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const STALE_LOCK_MS = 10_000;
const MAX_LOCK_WAIT_MS = 5_000;

const INITIAL_SERVICE_PLANS = [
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

const CLEAN_DEFAULT_SETTINGS = {
  hotline: "1900 6868",
  supportEmail: "hotro@ancu.vn",
  announcementBanner: "",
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

function createCleanStore() {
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
      ...CLEAN_DEFAULT_SETTINGS,
      bannedKeywords: [...CLEAN_DEFAULT_SETTINGS.bannedKeywords],
    },
    userSyncedData: {},
    mediaHashes: {},
    otpChallenges: [],
    passkeys: [],
    webauthnChallenges: {},
  };
}

function normalizeVietnamPhone(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[\s.-]+/g, "")
    .trim();
  if (cleaned.startsWith("+84")) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith("84") && cleaned.length >= 10 && cleaned.length <= 12) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

function formatVietnamPhone(normalized) {
  return normalized.replace(/(\d{4})(\d{3})(\d+)/, "$1 $2 $3");
}

function printUsage() {
  console.log(`
Cách dùng:
  npm run create-admin -- --phone <SĐT Việt Nam> --name "<Tên Quản trị viên>" [--email <email>]

Ví dụ:
  npm run create-admin -- --phone 0901234567 --name "Nguyễn Văn Quản Trị" --email admin@ancu.vn

Tuỳ chọn:
  --phone <số điện thoại>  Bắt buộc. SĐT Việt Nam (VD: 0901234567 hoặc +84901234567)
  --name "<họ và tên>"     Bắt buộc. Tên hiển thị của Quản trị viên
  --email <email>          Tuỳ chọn. Địa chỉ email nhận thông báo & hoá đơn
  --help, -h               Hiển thị hướng dẫn này

Biến môi trường hỗ trợ:
  DATA_DIR                 Thư mục lưu trữ store.json (mặc định: apps/web/.data)
`.trim());
}

function parseArgs(argv) {
  const result = { phone: "", name: "", email: "", help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      result.help = true;
      continue;
    }
    if (arg.startsWith("--phone=")) {
      result.phone = arg.slice("--phone=".length);
      continue;
    }
    if (arg === "--phone" && i + 1 < argv.length) {
      result.phone = argv[++i];
      continue;
    }
    if (arg.startsWith("--name=")) {
      result.name = arg.slice("--name=".length);
      continue;
    }
    if (arg === "--name" && i + 1 < argv.length) {
      result.name = argv[++i];
      continue;
    }
    if (arg.startsWith("--email=")) {
      result.email = arg.slice("--email=".length);
      continue;
    }
    if (arg === "--email" && i + 1 < argv.length) {
      result.email = argv[++i];
      continue;
    }
  }
  return result;
}

function sleepSync(ms) {
  if (ms <= 0) return;
  try {
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.wait(view, 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Fallback bounded spin
    }
  }
}

function acquireStoreLock(dataDir) {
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
      const code = error && typeof error === "object" ? error.code : undefined;
      if (code !== "EEXIST") throw error;

      try {
        const stats = statSync(lockPath);
        if (Date.now() - stats.mtimeMs > STALE_LOCK_MS) {
          try {
            unlinkSync(lockPath);
          } catch {
            // Another process already cleaned up the stale lock
          }
          continue;
        }
      } catch {
        continue;
      }

      if (Date.now() >= deadline) {
        throw new Error(`Hết thời gian chờ khoá dữ liệu (${lockPath}).`);
      }

      attempt += 1;
      sleepSync(Math.min(50, 5 + attempt * 5));
    }
  }
}

function releaseStoreLock(lockPath) {
  try {
    unlinkSync(lockPath);
  } catch {
    // Ignore cleanup errors
  }
}

function atomicWriteFileSync(targetPath, content) {
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmpPath, content, "utf-8");
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      renameSync(tmpPath, targetPath);
      return;
    } catch (error) {
      lastError = error;
      const code = error && typeof error === "object" ? error.code : undefined;
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        sleepSync(10 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  try {
    unlinkSync(tmpPath);
  } catch {
    // Ignore cleanup errors
  }
  throw lastError;
}

function mergeWithCleanDefaults(parsed) {
  const defaults = createCleanStore();
  return {
    ...defaults,
    ...parsed,
    settings: {
      ...defaults.settings,
      ...(parsed.settings ?? {}),
      bannedKeywords: parsed.settings?.bannedKeywords ?? defaults.settings.bannedKeywords,
    },
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const normalizedPhone = normalizeVietnamPhone(args.phone);
  if (!/^0\d{8,10}$/.test(normalizedPhone)) {
    console.error("✗ Lỗi: Số điện thoại Việt Nam không hợp lệ (cần bắt đầu bằng 0 và gồm 9–11 chữ số, ví dụ 0901234567).");
    printUsage();
    process.exit(1);
  }

  const name = args.name.trim();
  if (name.length < 2) {
    console.error("✗ Lỗi: Vui lòng truyền --name với tên Quản trị viên (tối thiểu 2 ký tự).");
    printUsage();
    process.exit(1);
  }

  const email = args.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(`✗ Lỗi: Địa chỉ email không hợp lệ: ${email}`);
    process.exit(1);
  }

  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const dataDir = process.env.DATA_DIR?.trim() || join(scriptDir, "..", ".data");
  const storePath = join(dataDir, "store.json");
  const formattedPhone = formatVietnamPhone(normalizedPhone);
  const nowIso = new Date().toISOString();

  const lockPath = acquireStoreLock(dataDir);
  try {
    let store;
    if (existsSync(storePath)) {
      const raw = readFileSync(storePath, "utf-8");
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Không thể phân tích JSON trong ${storePath}: ${msg}`);
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error(`Tệp dữ liệu ${storePath} không đúng định dạng object JSON.`);
      }
      store = mergeWithCleanDefaults(parsed);
    } else {
      store = createCleanStore();
    }

    const users = Array.isArray(store.users) ? store.users : [];
    const existingIndex = users.findIndex(
      (u) => normalizeVietnamPhone(u.phone) === normalizedPhone,
    );

    let upsertedUser;
    let isUpdate = false;

    if (existingIndex >= 0) {
      isUpdate = true;
      const existing = users[existingIndex];
      upsertedUser = {
        ...existing,
        name,
        phone: formattedPhone,
        ...(email ? { email } : {}),
        role: "admin",
        kycStatus: "verified",
        locked: false,
      };
      users[existingIndex] = upsertedUser;
    } else {
      const preferredId = `usr-${normalizedPhone.slice(-6)}`;
      const idTaken = users.some((u) => u.id === preferredId);
      const userId = idTaken
        ? `usr-admin-${normalizedPhone.slice(-6)}-${Date.now().toString(36)}`
        : preferredId;
      upsertedUser = {
        id: userId,
        name,
        phone: formattedPhone,
        ...(email ? { email } : {}),
        role: "admin",
        kycStatus: "verified",
        locked: false,
        company: "AnCư Platform",
        createdAt: nowIso,
      };
      users.unshift(upsertedUser);
    }

    store.users = users;

    const auditRecord = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: "cli-create-admin",
      actorName: "CLI create-admin",
      actorRole: "admin",
      action: isUpdate ? "user.promote_admin_cli" : "user.create_admin_cli",
      targetType: "user",
      targetId: upsertedUser.id,
      detail: isUpdate
        ? `Cập nhật và cấp quyền Quản trị viên (admin) qua CLI cho ${upsertedUser.name} (${upsertedUser.phone})`
        : `Khởi tạo tài khoản Quản trị viên (admin) qua CLI cho ${upsertedUser.name} (${upsertedUser.phone})`,
      createdAt: nowIso,
    };
    const existingLogs = Array.isArray(store.auditLogs) ? store.auditLogs : [];
    store.auditLogs = [auditRecord, ...existingLogs].slice(0, 500);

    mkdirSync(dataDir, { recursive: true });
    atomicWriteFileSync(storePath, JSON.stringify(store, null, 2));

    console.log(
      isUpdate
        ? "✓ Đã cập nhật và cấp quyền Quản trị viên (Admin) thành công!"
        : "✓ Đã khởi tạo tài khoản Quản trị viên (Admin) thành công!",
    );
    console.log(`  • Mã người dùng : ${upsertedUser.id}`);
    console.log(`  • Họ và tên     : ${upsertedUser.name}`);
    console.log(`  • Số điện thoại : ${upsertedUser.phone}`);
    if (upsertedUser.email) {
      console.log(`  • Email         : ${upsertedUser.email}`);
    }
    console.log(`  • Vai trò       : ${upsertedUser.role} (eKYC: ${upsertedUser.kycStatus}, khoá: không)`);
    console.log(`  • Kho dữ liệu   : ${storePath}`);
    console.log("  • Bước tiếp theo: Đăng nhập tại /dang-nhap bằng OTP SMS (hoặc Passkey) để truy cập /admin.");
  } finally {
    releaseStoreLock(lockPath);
  }
}

try {
  main();
} catch (error) {
  console.error(`✗ Không thể tạo tài khoản Admin: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
