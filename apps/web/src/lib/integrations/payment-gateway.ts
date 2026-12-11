import { createHmac, timingSafeEqual } from "node:crypto";
import { isDemoLoginEnabled, type UserRole } from "../auth";
import { appendAuditLog, mutateStore, pushNotification, type OrderRecord, type PaymentProvider } from "../store";
import { sendPaymentReceiptEmail } from "./email-provider";

const DEFAULT_VNPAY_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
const DEFAULT_MOMO_ENDPOINT = "https://test-payment.momo.vn/v2/gateway/api/create";
export const DEFAULT_SANDBOX_HMAC_SECRET = "ancu-local-sandbox-hmac-secret-2026";
export const DEFAULT_SANDBOX_MOMO_ACCESS_KEY = "ancu-local-sandbox-momo-access";

export function isPaymentSandboxSimulatorEnabled(): boolean {
  const isProd = process.env.NODE_ENV === "production";
  const status = getPaymentGatewayStatus();
  // Tuyệt đối không bật trình mô phỏng khi đã cấu hình cổng thanh toán LIVE ở Production.
  if (isProd && (status.vnpay.mode === "live" || status.momo.mode === "live")) {
    return false;
  }
  // Trong Production thực tế (không bật ENABLE_DEMO_LOGIN=1), luôn từ chối kể cả khi PAYMENT_SANDBOX_SIMULATOR=1.
  if (isProd && !isDemoLoginEnabled()) {
    return false;
  }
  const raw = process.env.PAYMENT_SANDBOX_SIMULATOR?.trim().toLowerCase();
  if (raw === "0" || raw === "false") return false;
  return isDemoLoginEnabled() || raw === "1" || raw === "true";
}

/**
 * Khoá HMAC riêng cho Sandbox Simulator.
 * - KHÔNG BAO GIỜ đọc hoặc tái sử dụng VNPAY_HASH_SECRET / MOMO_SECRET_KEY thật (tránh giả mạo IPN).
 * - Từ chối chạy trong Production thực tế.
 * - Cấu hình tuỳ chọn qua `PAYMENT_SANDBOX_SECRET` (hoặc `PAYMENT_SANDBOX_HMAC_SECRET`); mặc định dùng khoá cục bộ.
 */
export function getSandboxHmacSecret(provider: PaymentProvider): string {
  if (!isPaymentSandboxSimulatorEnabled()) {
    throw new Error(
      `Từ chối ký giả lập thanh toán (${provider}): Sandbox Simulator không được phép hoạt động trong môi trường Production.`,
    );
  }
  const secret =
    process.env.PAYMENT_SANDBOX_SECRET?.trim() ||
    process.env.PAYMENT_SANDBOX_HMAC_SECRET?.trim() ||
    DEFAULT_SANDBOX_HMAC_SECRET;
  const liveSecrets = [process.env.VNPAY_HASH_SECRET?.trim(), process.env.MOMO_SECRET_KEY?.trim()].filter(
    (s): s is string => Boolean(s),
  );
  if (liveSecrets.includes(secret)) {
    throw new Error(
      `PAYMENT_SANDBOX_SECRET không được trùng khoá bí mật thật của cổng thanh toán (${provider}).`,
    );
  }
  return secret;
}

export interface PaymentGatewayStatus {
  vnpay: { configured: boolean; mode: "live" | "sandbox" | "demo" };
  momo: { configured: boolean; mode: "live" | "sandbox" | "demo" };
  vietqr: { configured: boolean; mode: "ready" };
  zalopay: { configured: boolean; mode: "demo" };
}

export function getPaymentGatewayStatus(): PaymentGatewayStatus {
  const vnpayConfigured = Boolean(process.env.VNPAY_TMN_CODE?.trim() && process.env.VNPAY_HASH_SECRET?.trim());
  const vnpayUrl = process.env.VNPAY_URL?.trim() || DEFAULT_VNPAY_URL;
  const vnpayMode = !vnpayConfigured
    ? "demo"
    : vnpayUrl.toLowerCase().includes("sandbox")
      ? "sandbox"
      : "live";

  const momoConfigured = Boolean(
    process.env.MOMO_PARTNER_CODE?.trim() &&
      process.env.MOMO_ACCESS_KEY?.trim() &&
      process.env.MOMO_SECRET_KEY?.trim(),
  );
  const momoEndpoint = process.env.MOMO_ENDPOINT?.trim() || DEFAULT_MOMO_ENDPOINT;
  const momoMode = !momoConfigured
    ? "demo"
    : momoEndpoint.toLowerCase().includes("test-payment")
      ? "sandbox"
      : "live";

  return {
    vnpay: { configured: vnpayConfigured, mode: vnpayMode },
    momo: { configured: momoConfigured, mode: momoMode },
    vietqr: { configured: true, mode: "ready" },
    zalopay: { configured: false, mode: "demo" },
  };
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  const normA = aHex.trim().toLowerCase();
  const normB = bHex.trim().toLowerCase();
  if (normA.length === 0 || normA.length !== normB.length) return false;
  try {
    const a = Buffer.from(normA, "hex");
    const b = Buffer.from(normB, "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Mã hoá theo chuẩn VNPay v2.1.0 (encodeURIComponent và thay %20 bằng '+') */
function vnpEncode(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, "+");
}

/** Định dạng ngày giờ YYYYMMDDHHmmss theo múi giờ Việt Nam (UTC+7) */
export function formatVnPayDate(date: Date): string {
  const vnDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${vnDate.getUTCFullYear()}` +
    `${pad(vnDate.getUTCMonth() + 1)}` +
    `${pad(vnDate.getUTCDate())}` +
    `${pad(vnDate.getUTCHours())}` +
    `${pad(vnDate.getUTCMinutes())}` +
    `${pad(vnDate.getUTCSeconds())}`
  );
}

function buildVnPaySignData(params: Record<string, string | undefined>): string {
  const keys = Object.keys(params)
    .filter((k) => k !== "vnp_SecureHash" && k !== "vnp_SecureHashType")
    .filter((k) => {
      const v = params[k];
      return v !== undefined && v !== "";
    })
    .sort();

  return keys.map((k) => `${vnpEncode(k)}=${vnpEncode(params[k] as string)}`).join("&");
}

export interface BuildVnPayCheckoutInput {
  orderId: string;
  amountVnd: number;
  orderInfo: string;
  ipAddr?: string;
  returnUrl?: string;
  bankCode?: string;
  locale?: "vn" | "en";
  createDate?: Date;
  tmnCode?: string;
  hashSecret?: string;
  gatewayUrl?: string;
}

/**
 * Tạo URL thanh toán VNPay v2.1.0 đã ký HMAC-SHA512 theo đúng chuẩn sắp xếp khóa & encode của VNPay.
 */
export function buildVnPayCheckoutUrl(input: BuildVnPayCheckoutInput): string {
  const tmnCode = input.tmnCode?.trim() || process.env.VNPAY_TMN_CODE?.trim() || "";
  const hashSecret = input.hashSecret?.trim() || process.env.VNPAY_HASH_SECRET?.trim() || "";
  if (!tmnCode || !hashSecret) {
    throw new Error("VNPAY_TMN_CODE và VNPAY_HASH_SECRET chưa được cấu hình.");
  }

  const gatewayUrl = input.gatewayUrl?.trim() || process.env.VNPAY_URL?.trim() || DEFAULT_VNPAY_URL;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  const returnUrl =
    input.returnUrl?.trim() ||
    process.env.VNPAY_RETURN_URL?.trim() ||
    `${siteUrl}/thanh-toan/ket-qua?provider=vnpay`;

  const created = input.createDate ?? new Date();
  const expired = new Date(created.getTime() + 15 * 60 * 1000);

  const params: Record<string, string | undefined> = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: tmnCode,
    vnp_Locale: input.locale ?? "vn",
    vnp_CurrCode: "VND",
    vnp_TxnRef: input.orderId,
    vnp_OrderInfo: input.orderInfo,
    vnp_OrderType: "other",
    vnp_Amount: String(Math.round(input.amountVnd * 100)),
    vnp_ReturnUrl: returnUrl,
    vnp_IpAddr: input.ipAddr?.trim() || "127.0.0.1",
    vnp_CreateDate: formatVnPayDate(created),
    vnp_ExpireDate: formatVnPayDate(expired),
    ...(input.bankCode?.trim() ? { vnp_BankCode: input.bankCode.trim() } : {}),
  };

  const signData = buildVnPaySignData(params);
  const secureHash = createHmac("sha512", hashSecret).update(Buffer.from(signData, "utf-8")).digest("hex");

  return `${gatewayUrl}?${signData}&vnp_SecureHash=${secureHash}`;
}

/**
 * Ký chuỗi tham số chuẩn VNPay v2.1.0 bằng HMAC-SHA512 và trả về query string hoàn chỉnh (kèm `vnp_SecureHash`).
 */
export function signVnPayParams(
  params: Record<string, string | undefined>,
  secretOverride?: string,
): string {
  const hashSecret = secretOverride?.trim() || process.env.VNPAY_HASH_SECRET?.trim() || "";
  if (!hashSecret) {
    throw new Error("VNPAY_HASH_SECRET chưa được cấu hình.");
  }
  const signData = buildVnPaySignData(params);
  const secureHash = createHmac("sha512", hashSecret).update(Buffer.from(signData, "utf-8")).digest("hex");
  return `${signData}&vnp_SecureHash=${secureHash}`;
}

/**
 * Xác minh chữ ký `vnp_SecureHash` HMAC-SHA512 của VNPay v2.1.0 bằng `timingSafeEqual`.
 */
export function verifyVnPaySignature(
  paramsInput: Record<string, string | undefined> | URLSearchParams,
  secretOverride?: string,
): boolean {
  const hashSecret = secretOverride?.trim() || process.env.VNPAY_HASH_SECRET?.trim() || "";
  if (!hashSecret) return false;

  const params: Record<string, string | undefined> = {};
  if (paramsInput instanceof URLSearchParams) {
    for (const [key, value] of paramsInput.entries()) {
      params[key] = value;
    }
  } else {
    Object.assign(params, paramsInput);
  }

  const receivedHash = params.vnp_SecureHash?.trim();
  if (!receivedHash) return false;

  const signData = buildVnPaySignData(params);
  if (!signData) return false;

  const expectedHash = createHmac("sha512", hashSecret).update(Buffer.from(signData, "utf-8")).digest("hex");
  return safeHexEqual(receivedHash, expectedHash);
}

/**
 * Tạo chữ ký HMAC-SHA256 theo chuẩn MoMo Gateway v2 (khóa sắp xếp theo bảng chữ cái a-z, nối `k=v&...`).
 */
export function buildMoMoSignature(
  params: Record<string, string | number | undefined>,
  secretOverride?: string,
): string {
  const secretKey = secretOverride?.trim() || process.env.MOMO_SECRET_KEY?.trim() || "";
  if (!secretKey) {
    throw new Error("MOMO_SECRET_KEY chưa được cấu hình.");
  }

  const rawSignature = Object.keys(params)
    .filter((k) => k !== "signature" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");

  return createHmac("sha256", secretKey).update(rawSignature).digest("hex");
}

export interface MoMoIpnPayload {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number | string;
  orderInfo?: string;
  orderType?: string;
  transId: number | string;
  resultCode: number | string;
  message?: string;
  payType?: string;
  responseTime: number | string;
  extraData?: string;
  signature: string;
  accessKey?: string;
}

/**
 * Xác minh chữ ký IPN HMAC-SHA256 của MoMo v2 bằng `timingSafeEqual`.
 */
export function verifyMoMoIpnSignature(
  payload: MoMoIpnPayload,
  opts?: { secretKey?: string; accessKey?: string },
): boolean {
  const secretKey = opts?.secretKey?.trim() || process.env.MOMO_SECRET_KEY?.trim() || "";
  const accessKey = opts?.accessKey?.trim() || payload.accessKey?.trim() || process.env.MOMO_ACCESS_KEY?.trim() || "";
  if (!secretKey || !accessKey || !payload.signature?.trim()) {
    return false;
  }

  const canonical: Record<string, string | number> = {
    accessKey,
    amount: payload.amount,
    extraData: payload.extraData ?? "",
    message: payload.message ?? "",
    orderId: payload.orderId,
    orderInfo: payload.orderInfo ?? "",
    orderType: payload.orderType ?? "",
    partnerCode: payload.partnerCode,
    payType: payload.payType ?? "",
    requestId: payload.requestId,
    responseTime: payload.responseTime,
    resultCode: payload.resultCode,
    transId: payload.transId,
  };

  const expected = buildMoMoSignature(canonical, secretKey);
  return safeHexEqual(payload.signature, expected);
}

export interface BuildMoMoCheckoutInput {
  orderId: string;
  amountVnd: number;
  orderInfo: string;
  redirectUrl?: string;
  ipnUrl?: string;
  extraData?: string;
  partnerCode?: string;
  accessKey?: string;
  secretKey?: string;
  endpoint?: string;
}

export interface MoMoCheckoutResult {
  ok: boolean;
  payUrl?: string;
  error?: string;
}

/**
 * Khởi tạo phiên thanh toán MoMo Gateway v2 (`captureWallet`) có chữ ký HMAC-SHA256.
 */
export async function createMoMoCheckoutUrl(input: BuildMoMoCheckoutInput): Promise<MoMoCheckoutResult> {
  const partnerCode = input.partnerCode?.trim() || process.env.MOMO_PARTNER_CODE?.trim() || "";
  const accessKey = input.accessKey?.trim() || process.env.MOMO_ACCESS_KEY?.trim() || "";
  const secretKey = input.secretKey?.trim() || process.env.MOMO_SECRET_KEY?.trim() || "";
  if (!partnerCode || !accessKey || !secretKey) {
    return { ok: false, error: "MOMO_PARTNER_CODE, MOMO_ACCESS_KEY hoặc MOMO_SECRET_KEY chưa được cấu hình." };
  }

  const endpoint = input.endpoint?.trim() || process.env.MOMO_ENDPOINT?.trim() || DEFAULT_MOMO_ENDPOINT;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  const redirectUrl =
    input.redirectUrl?.trim() ||
    process.env.MOMO_REDIRECT_URL?.trim() ||
    `${siteUrl}/thanh-toan/ket-qua?provider=momo&orderId=${encodeURIComponent(input.orderId)}`;
  const ipnUrl =
    input.ipnUrl?.trim() || process.env.MOMO_IPN_URL?.trim() || `${siteUrl}/api/payments/momo/ipn`;
  const requestId = `REQ-${input.orderId}-${Date.now().toString().slice(-4)}`;
  const requestType = "captureWallet";
  const extraData = input.extraData ?? "";
  const amount = Math.round(input.amountVnd);

  const signature = buildMoMoSignature(
    {
      accessKey,
      amount,
      extraData,
      ipnUrl,
      orderId: input.orderId,
      orderInfo: input.orderInfo,
      partnerCode,
      redirectUrl,
      requestId,
      requestType,
    },
    secretKey,
  );

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partnerCode,
        partnerName: "AnCư PropTech",
        storeId: "AnCuWeb",
        requestId,
        amount,
        orderId: input.orderId,
        orderInfo: input.orderInfo,
        redirectUrl,
        ipnUrl,
        lang: "vi",
        extraData,
        requestType,
        signature,
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      resultCode?: number;
      payUrl?: string;
      message?: string;
    };

    if (!response.ok || data.resultCode !== 0 || !data.payUrl) {
      return {
        ok: false,
        error: data.message || `MoMo trả về lỗi (HTTP ${response.status}).`,
      };
    }

    return { ok: true, payUrl: data.payUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể kết nối cổng thanh toán MoMo.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface SettlePaidOrderInput {
  orderId: string;
  expectedAmountVnd?: number;
  provider?: PaymentProvider;
  providerRef?: string;
  actor?: {
    id: string;
    name: string;
    role: UserRole;
  };
  auditAction?: string;
  auditDetail?: string;
  notifyAdmin?: boolean;
}

export interface SettleOrderInput {
  orderId: string;
  expectedAmountVnd: number;
  provider: PaymentProvider;
  providerRef?: string;
  paymentSucceeded: boolean;
  gatewayStatusNote?: string;
}

export interface SettleOrderResult {
  outcome: "settled" | "already_paid" | "already_finalized" | "not_found" | "amount_mismatch" | "payment_failed";
  order?: OrderRecord;
  recipientEmail?: string;
}

/**
 * Xác nhận thanh toán đơn hàng bất biến (idempotent) dùng chung cho cả IPN Webhook, Sandbox Simulator và Admin Confirm:
 * - Chỉ chuyển `"pending" -> "paid"` đúng một lần trong khóa `mutateStore`.
 * - Tăng lượt sử dụng mã khuyến mãi (nếu có) đúng lúc chốt thanh toán.
 * - Chỉ nâng cấp `tier: "vip"` cho tin đăng đã ở trạng thái công khai (`active`, không ẩn/lưu trữ/đã bán); không bao giờ tự duyệt hoặc thay đổi `verified`.
 * - Ghi nhật ký kiểm toán, đẩy thông báo & gửi email biên lai.
 */
export async function settlePaidOrder(input: SettlePaidOrderInput): Promise<SettleOrderResult> {
  const result = mutateStore<SettleOrderResult>((store) => {
    const order = store.orders.find((o) => o.id === input.orderId);
    if (!order) {
      return { outcome: "not_found" };
    }

    if (
      input.expectedAmountVnd !== undefined &&
      Math.round(order.amount) !== Math.round(input.expectedAmountVnd)
    ) {
      return { outcome: "amount_mismatch", order };
    }

    if (order.status === "paid") {
      return { outcome: "already_paid", order };
    }

    if (order.status !== "pending") {
      return { outcome: "already_finalized", order };
    }

    const effectiveProvider = input.provider ?? order.provider;
    const paidAt = new Date().toISOString();
    const updatedOrder: OrderRecord = {
      ...order,
      status: "paid",
      provider: effectiveProvider,
      providerRef: input.providerRef || order.providerRef,
      paidAt,
    };

    store.orders = store.orders.map((o) => (o.id === order.id ? updatedOrder : o));

    if (updatedOrder.promoCode) {
      const codeUpper = updatedOrder.promoCode.toUpperCase();
      store.promoCodes = store.promoCodes.map((p) =>
        p.code.toUpperCase() === codeUpper && p.uses < p.maxUses
          ? { ...p, uses: p.uses + 1 }
          : p,
      );
    }

    // Chỉ nâng cấp `tier: "vip"` cho tin đăng đã ở trạng thái công khai (active, chưa ẩn/lưu trữ/đã bán/hết hạn).
    // Tuyệt đối không ghi đè `moderationStatus` hoặc giả mạo `verified: true` trên tin chờ duyệt / bị từ chối / bị ẩn.
    let listingUpgradedToVip = false;
    if (updatedOrder.listingId) {
      const targetId = updatedOrder.listingId;
      const ov = store.listingOverrides[targetId];
      const nowMs = Date.now();
      const custom = store.customListings.find((l) => l.id === targetId);
      if (custom) {
        const expMs = custom.expiresAt ? Date.parse(custom.expiresAt) : Number.NaN;
        const isExpired = !Number.isNaN(expMs) && expMs < nowMs;
        const isActiveListing =
          custom.moderationStatus === "active" &&
          !custom.archived &&
          !custom.sold &&
          !ov?.hidden &&
          !ov?.sold &&
          !isExpired;
        if (isActiveListing) {
          store.customListings = store.customListings.map((l) =>
            l.id === targetId ? { ...l, tier: "vip" } : l,
          );
          listingUpgradedToVip = true;
        }
      } else {
        const expMs = ov?.expiresAt ? Date.parse(ov.expiresAt) : Number.NaN;
        const isExpired = !Number.isNaN(expMs) && expMs < nowMs;
        const isActiveSeeded = !ov?.hidden && !ov?.sold && !isExpired;
        if (isActiveSeeded) {
          store.listingOverrides[targetId] = {
            ...ov,
            tier: "vip",
          };
          listingUpgradedToVip = true;
        }
      }
    }

    const actor = input.actor ?? {
      id: `ipn-${effectiveProvider}`,
      name: `Cổng thanh toán ${effectiveProvider.toUpperCase()}`,
      role: "admin" as UserRole,
    };

    appendAuditLog(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: input.auditAction ?? "order.ipn_paid",
      targetType: "order",
      targetId: updatedOrder.id,
      detail:
        input.auditDetail ??
        `Xác nhận IPN ${effectiveProvider.toUpperCase()} thành công (${updatedOrder.amount} đ${updatedOrder.providerRef ? `, mã GD ${updatedOrder.providerRef}` : ""})${
          updatedOrder.listingId
            ? listingUpgradedToVip
              ? ` — đã nâng cấp VIP tin #${updatedOrder.listingId}`
              : ` — giữ nguyên trạng thái kiểm duyệt tin #${updatedOrder.listingId} (tin chưa công khai)`
            : ""
        }`,
    });

    if (updatedOrder.buyerId) {
      pushNotification(store, {
        userId: updatedOrder.buyerId,
        kind: "system",
        title: `Thanh toán thành công đơn ${updatedOrder.id}`,
        body: `Gói "${updatedOrder.planName}" qua ${effectiveProvider.toUpperCase()} đã được kích hoạt.${
          updatedOrder.listingTitle
            ? listingUpgradedToVip
              ? ` Tin "${updatedOrder.listingTitle}" đã lên VIP.`
              : ` Tin "${updatedOrder.listingTitle}" chưa ở trạng thái công khai nên chưa kích hoạt hiển thị VIP.`
            : ""
        }`,
        href: "/tai-khoan/thanh-toan",
      });
    }

    if (input.notifyAdmin !== false) {
      pushNotification(store, {
        userId: "usr-admin",
        kind: "system",
        title: `Đơn hàng ${updatedOrder.id} đã thanh toán qua ${effectiveProvider.toUpperCase()}`,
        body: `${updatedOrder.buyerName} hoàn tất thanh toán ${updatedOrder.planName} (${new Intl.NumberFormat("vi-VN").format(updatedOrder.amount)} đ).`,
        href: "/admin/don-hang",
      });
    }

    const buyer = updatedOrder.buyerId ? store.users.find((u) => u.id === updatedOrder.buyerId) : undefined;
    const recipientEmail = buyer?.email || store.settings.supportEmail;

    return {
      outcome: "settled",
      order: updatedOrder,
      recipientEmail,
    };
  });

  if (result.outcome === "settled" && result.order && result.recipientEmail) {
    await sendPaymentReceiptEmail({
      to: result.recipientEmail,
      buyerName: result.order.buyerName,
      orderId: result.order.id,
      planName: result.order.planName,
      amountVnd: result.order.amount,
      provider: result.order.provider,
      listingTitle: result.order.listingTitle,
    });
  }

  return result;
}

/**
 * Xác nhận thanh toán IPN bất biến (idempotent):
 * - Kiểm tra tồn tại đơn hàng & khớp chính xác số tiền.
 * - Chỉ chuyển `"pending" -> "paid"` đúng một lần trong khóa `mutateStore`.
 * - Tự động nâng cấp tin đăng lên VIP (nếu có `listingId`), ghi nhật ký kiểm toán, đẩy thông báo & gửi email biên lai.
 */
export async function settleOrderFromIpn(input: SettleOrderInput): Promise<SettleOrderResult> {
  if (!input.paymentSucceeded) {
    return mutateStore<SettleOrderResult>((store) => {
      const order = store.orders.find((o) => o.id === input.orderId);
      if (!order) {
        return { outcome: "not_found" };
      }
      if (Math.round(order.amount) !== Math.round(input.expectedAmountVnd)) {
        return { outcome: "amount_mismatch", order };
      }
      if (order.status === "paid") {
        return { outcome: "already_paid", order };
      }
      if (order.status !== "pending") {
        return { outcome: "already_finalized", order };
      }
      appendAuditLog(store, {
        actorId: `ipn-${input.provider}`,
        actorName: `Cổng thanh toán ${input.provider.toUpperCase()}`,
        actorRole: "admin",
        action: `payment.${input.provider}_failed`,
        targetType: "order",
        targetId: order.id,
        detail: `IPN báo giao dịch thất bại cho đơn ${order.id}${input.gatewayStatusNote ? ` (${input.gatewayStatusNote})` : ""}`,
      });
      return { outcome: "payment_failed", order };
    });
  }

  return settlePaidOrder({
    orderId: input.orderId,
    expectedAmountVnd: input.expectedAmountVnd,
    provider: input.provider,
    providerRef: input.providerRef,
    notifyAdmin: true,
  });
}
