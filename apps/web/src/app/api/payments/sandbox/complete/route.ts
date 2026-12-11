import { updateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  buildMoMoSignature,
  DEFAULT_SANDBOX_MOMO_ACCESS_KEY,
  formatVnPayDate,
  getSandboxHmacSecret,
  isPaymentSandboxSimulatorEnabled,
  settleOrderFromIpn,
  signVnPayParams,
  verifyMoMoIpnSignature,
  verifyVnPaySignature,
  type MoMoIpnPayload,
} from "@/lib/integrations/payment-gateway";
import { readStore } from "@/lib/store";

function safeUpdateTags(tags: string[]) {
  for (const tag of tags) {
    try {
      updateTag(tag);
    } catch {
      // Cho phép gọi trực tiếp Route Handler trong môi trường unit test
    }
  }
}

/**
 * Sandbox Gateway Simulator Completion Endpoint (`POST /api/payments/sandbox/complete`).
 * Chỉ hoạt động khi `isDemoLoginEnabled()` hoặc `PAYMENT_SANDBOX_SIMULATOR=1`.
 * Khi `outcome === "success"`, tự ký chuỗi/payload IPN thật bằng HMAC-SHA512 (VNPay/ZaloPay)
 * hoặc HMAC-SHA256 (MoMo), xác minh bằng `verifyVnPaySignature`/`verifyMoMoIpnSignature`
 * rồi chốt thanh toán bất biến qua `settleOrderFromIpn`.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isPaymentSandboxSimulatorEnabled()) {
    return NextResponse.json(
      { ok: false, error: "Cổng mô phỏng Sandbox đã bị tắt trong môi trường Production." },
      { status: 403 },
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Vui lòng đăng nhập để tiếp tục thanh toán." },
      { status: 401 },
    );
  }

  let body: { orderId?: unknown; outcome?: unknown };
  try {
    body = (await request.json()) as { orderId?: unknown; outcome?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
  }

  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const outcome = body.outcome;
  if (!orderId || (outcome !== "success" && outcome !== "cancel")) {
    return NextResponse.json(
      { ok: false, error: "Thiếu orderId hoặc trạng thái outcome không hợp lệ." },
      { status: 400 },
    );
  }

  const store = readStore();
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) {
    return NextResponse.json({ ok: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }

  const isOwner = Boolean(order.buyerId && order.buyerId === user.id);
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Bạn không có quyền thực hiện thanh toán cho đơn hàng này." },
      { status: 403 },
    );
  }

  if (outcome === "cancel") {
    return NextResponse.json({
      ok: true,
      outcome: "cancelled",
      redirectUrl: `/thanh-toan/ket-qua?orderId=${encodeURIComponent(order.id)}&status=cancelled&provider=${encodeURIComponent(order.provider)}`,
    });
  }

  if (order.provider === "vietqr") {
    return NextResponse.json(
      {
        ok: false,
        error: "Đơn hàng VietQR cần chuyển khoản ngân hàng và chờ Quản trị viên xác nhận.",
      },
      { status: 400 },
    );
  }

  if (order.status === "paid") {
    return NextResponse.json({
      ok: true,
      outcome: "already_paid",
      hmacVerified: true,
      redirectUrl: `/thanh-toan/ket-qua?orderId=${encodeURIComponent(order.id)}&status=paid&provider=${encodeURIComponent(order.provider)}&sim=1`,
    });
  }

  if (order.status !== "pending") {
    return NextResponse.json(
      { ok: false, error: "Đơn hàng đã hoàn tiền hoặc không còn ở trạng thái chờ thanh toán." },
      { status: 409 },
    );
  }

  const sandboxSecret = getSandboxHmacSecret(order.provider);
  const nowMs = Date.now();
  let providerRef: string;
  let hmacAlgorithm: "HMAC-SHA512" | "HMAC-SHA256";
  let signaturePreview: string;

  if (order.provider === "momo") {
    const accessKey = process.env.MOMO_ACCESS_KEY?.trim() || DEFAULT_SANDBOX_MOMO_ACCESS_KEY;
    const partnerCode = process.env.MOMO_PARTNER_CODE?.trim() || "MOMO_ANCU_SANDBOX";
    const transId = Number(`9${nowMs.toString().slice(-8)}`);
    const requestId = `SIM-${order.id}-${nowMs.toString().slice(-4)}`;

    const canonicalFields = {
      accessKey,
      amount: Math.round(order.amount),
      extraData: "",
      message: "Successful (Sandbox HMAC-SHA256).",
      orderId: order.id,
      orderInfo: order.planName,
      orderType: "momo_wallet",
      partnerCode,
      payType: "qr",
      requestId,
      responseTime: nowMs,
      resultCode: 0,
      transId,
    };

    const signature = buildMoMoSignature(canonicalFields, sandboxSecret);
    const payload: MoMoIpnPayload = { ...canonicalFields, signature };

    const verified = verifyMoMoIpnSignature(payload, {
      secretKey: sandboxSecret,
      accessKey,
    });
    if (!verified) {
      return NextResponse.json(
        { ok: false, error: "Xác minh chữ ký MoMo HMAC-SHA256 thất bại." },
        { status: 500 },
      );
    }

    providerRef = `MOMO-SIM-${transId}`;
    hmacAlgorithm = "HMAC-SHA256";
    signaturePreview = signature.slice(0, 16);
  } else {
    const transactionNo = nowMs.toString().slice(-8);
    const vnpParams: Record<string, string> = {
      vnp_Amount: String(Math.round(order.amount * 100)),
      vnp_BankCode: order.provider === "zalopay" ? "ZALOPAY" : "NCB",
      vnp_BankTranNo: `SIM${transactionNo}`,
      vnp_CardType: "ATM",
      vnp_OrderInfo: order.planName,
      vnp_PayDate: formatVnPayDate(new Date(nowMs)),
      vnp_ResponseCode: "00",
      vnp_TmnCode: process.env.VNPAY_TMN_CODE?.trim() || "ANCU_SANDBOX",
      vnp_TransactionNo: transactionNo,
      vnp_TransactionStatus: "00",
      vnp_TxnRef: order.id,
    };

    const signedQuery = signVnPayParams(vnpParams, sandboxSecret);
    const parsedParams = new URLSearchParams(signedQuery);

    const verified = verifyVnPaySignature(parsedParams, sandboxSecret);
    if (!verified) {
      return NextResponse.json(
        { ok: false, error: "Xác minh chữ ký VNPay HMAC-SHA512 thất bại." },
        { status: 500 },
      );
    }

    providerRef = `${order.provider.toUpperCase()}-SIM-${transactionNo}`;
    hmacAlgorithm = "HMAC-SHA512";
    signaturePreview = (parsedParams.get("vnp_SecureHash") ?? "").slice(0, 16);
  }

  const settlement = await settleOrderFromIpn({
    orderId: order.id,
    expectedAmountVnd: order.amount,
    provider: order.provider,
    providerRef,
    paymentSucceeded: true,
    gatewayStatusNote: `sandbox_${hmacAlgorithm}`,
  });

  if (settlement.outcome === "not_found") {
    return NextResponse.json({ ok: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }
  if (settlement.outcome === "amount_mismatch") {
    return NextResponse.json({ ok: false, error: "Số tiền đối soát không khớp." }, { status: 400 });
  }
  if (settlement.outcome === "already_finalized") {
    return NextResponse.json(
      { ok: false, error: "Đơn hàng đã ở trạng thái kết thúc, không thể xác nhận lại." },
      { status: 409 },
    );
  }

  safeUpdateTags(["crm", "listings", "admin", "notifications"]);

  return NextResponse.json({
    ok: true,
    outcome: settlement.outcome,
    hmacVerified: true,
    hmacAlgorithm,
    signaturePreview,
    providerRef,
    redirectUrl: `/thanh-toan/ket-qua?orderId=${encodeURIComponent(order.id)}&status=paid&provider=${encodeURIComponent(order.provider)}&sim=1`,
  });
}
