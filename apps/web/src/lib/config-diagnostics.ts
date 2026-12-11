export interface ProductionConfigDiagnostics {
  isProduction: boolean;
  demoLoginEnabled: boolean;
  demoSeedEnabled: boolean;
  integrations: {
    authSecret: "configured" | "fallback";
    otp: "zalo-zns" | "esms" | "console";
    payments: {
      vnpay: boolean;
      momo: boolean;
      sandboxSimulator: boolean;
    };
    email: "resend" | "console";
    storage: "s3" | "local";
    redis: boolean;
    postgres: boolean;
    trustProxy: boolean;
  };
  warnings: string[];
}

function parseBoolFlag(raw: string | undefined): boolean | undefined {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === "1" || normalized === "true") return true;
  if (normalized === "0" || normalized === "false") return false;
  return undefined;
}

function resolveDemoLoginEnabled(): boolean {
  const explicit = parseBoolFlag(process.env.ENABLE_DEMO_LOGIN);
  if (explicit !== undefined) return explicit;
  return process.env.NODE_ENV !== "production";
}

/**
 * Quyết định hệ thống có tự nạp dữ liệu mẫu (23 tin đăng, môi giới, lead, đơn hàng, hội thoại...) hay không.
 * - `SEED_DEMO_DATA=0|false` -> luôn khởi tạo sạch (không nạp dữ liệu mẫu).
 * - `SEED_DEMO_DATA=1|true` -> luôn nạp dữ liệu mẫu.
 * - Mặc định khi không đặt: bật ở môi trường non-production hoặc khi `ENABLE_DEMO_LOGIN=1|true`;
 *   tắt ở Production thực tế để tránh lẫn dữ liệu giả vào vận hành.
 */
export function isDemoSeedEnabled(): boolean {
  const explicit = parseBoolFlag(process.env.SEED_DEMO_DATA);
  if (explicit !== undefined) return explicit;

  const demoLoginFlag = parseBoolFlag(process.env.ENABLE_DEMO_LOGIN);
  return process.env.NODE_ENV !== "production" || demoLoginFlag === true;
}

export function getProductionConfigDiagnostics(): ProductionConfigDiagnostics {
  const isProduction = process.env.NODE_ENV === "production";
  const demoLoginEnabled = resolveDemoLoginEnabled();
  const demoSeedEnabled = isDemoSeedEnabled();

  const authSecret: "configured" | "fallback" =
    process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16 ? "configured" : "fallback";

  const otp: "zalo-zns" | "esms" | "console" = process.env.ZALO_ZNS_TOKEN?.trim()
    ? "zalo-zns"
    : process.env.ESMS_API_KEY?.trim() && process.env.ESMS_SECRET_KEY?.trim()
      ? "esms"
      : "console";

  const vnpay = Boolean(
    process.env.VNPAY_TMN_CODE?.trim() && process.env.VNPAY_HASH_SECRET?.trim(),
  );
  const momo = Boolean(
    process.env.MOMO_PARTNER_CODE?.trim() &&
      process.env.MOMO_ACCESS_KEY?.trim() &&
      process.env.MOMO_SECRET_KEY?.trim(),
  );
  const sandboxFlag = parseBoolFlag(process.env.PAYMENT_SANDBOX_SIMULATOR);
  const vnpayLive =
    vnpay && !(process.env.VNPAY_URL?.trim() || "sandbox").toLowerCase().includes("sandbox");
  const momoLive =
    momo && !(process.env.MOMO_ENDPOINT?.trim() || "test-payment").toLowerCase().includes("test-payment");
  // Khớp với isPaymentSandboxSimulatorEnabled(): Production thực tế hoặc đã có cổng LIVE luôn từ chối simulator.
  const sandboxSimulator =
    sandboxFlag !== false &&
    !(isProduction && (!demoLoginEnabled || vnpayLive || momoLive)) &&
    (demoLoginEnabled || sandboxFlag === true);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() ?? "";

  const email: "resend" | "console" = process.env.RESEND_API_KEY?.trim() ? "resend" : "console";

  const storage: "s3" | "local" =
    process.env.S3_ENDPOINT?.trim() &&
    process.env.S3_BUCKET?.trim() &&
    process.env.S3_ACCESS_KEY_ID?.trim() &&
    process.env.S3_SECRET_ACCESS_KEY?.trim()
      ? "s3"
      : "local";

  const redis = Boolean(
    (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()) ||
      process.env.REDIS_URL?.trim(),
  );

  const dbUrl = process.env.DATABASE_URL?.trim() ?? "";
  const postgres = dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

  const trustProxy = parseBoolFlag(process.env.TRUST_PROXY) === true;

  const warnings: string[] = [];

  if (isProduction && !siteUrl) {
    warnings.push(
      "Thiếu NEXT_PUBLIC_SITE_URL — canonical, Open Graph, sitemap.xml và robots.txt đang trỏ về http://localhost:3000. Đặt NEXT_PUBLIC_SITE_URL=https://<tên-miền> rồi build lại.",
    );
  } else if (isProduction && /localhost|127\.0\.0\.1/i.test(siteUrl)) {
    warnings.push(`NEXT_PUBLIC_SITE_URL đang là "${siteUrl}" — Production cần tên miền công khai.`);
  }
  if (isProduction && sandboxSimulator) {
    warnings.push(
      "Cổng mô phỏng thanh toán (Sandbox Simulator) đang bật ở Production — chỉ dùng cho bản demo, không bao giờ bật cùng cổng VNPay/MoMo thật.",
    );
  }

  if (isProduction && !demoLoginEnabled) {
    if (authSecret === "fallback") {
      warnings.push(
        "Thiếu AUTH_SECRET (>= 16 ký tự) — hệ thống sẽ từ chối ký cookie phiên đăng nhập ở môi trường Production.",
      );
    }
    if (otp === "console") {
      warnings.push(
        "Chưa cấu hình cổng gửi SMS OTP thực tế (ZALO_ZNS_TOKEN hoặc ESMS_API_KEY + ESMS_SECRET_KEY) — yêu cầu gửi OTP sẽ bị chặn ở Production.",
      );
    }
    if (!vnpay && !momo) {
      warnings.push(
        "Chưa cấu hình cổng thanh toán trực tuyến VNPay hoặc MoMo — người dùng chỉ có thể thanh toán chuyển khoản VietQR xác nhận thủ công.",
      );
    }
    if (email === "console") {
      warnings.push(
        "Chưa cấu hình RESEND_API_KEY — email biên lai thanh toán và thông báo giao dịch sẽ chỉ ghi log cục bộ.",
      );
    }
    if (!trustProxy) {
      warnings.push(
        "TRUST_PROXY đang tắt — nếu triển khai sau reverse proxy (Nginx/Caddy/Cloudflare), hãy bật TRUST_PROXY=1 để áp dụng giới hạn tần suất chính xác theo IP thật.",
      );
    }
  }

  return {
    isProduction,
    demoLoginEnabled,
    demoSeedEnabled,
    integrations: {
      authSecret,
      otp,
      payments: {
        vnpay,
        momo,
        sandboxSimulator,
      },
      email,
      storage,
      redis,
      postgres,
      trustProxy,
    },
    warnings,
  };
}
