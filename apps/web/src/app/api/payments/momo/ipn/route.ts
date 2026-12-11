import { updateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  settleOrderFromIpn,
  verifyMoMoIpnSignature,
  type MoMoIpnPayload,
} from "@/lib/integrations/payment-gateway";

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
 * MoMo Payment Gateway v2 Instant Payment Notification (IPN) Webhook.
 * Xác minh chữ ký HMAC-SHA256 bằng `timingSafeEqual`, kiểm tra tồn tại đơn hàng & số tiền,
 * xác nhận bất biến (`pending` -> `paid`), nâng cấp tin VIP, ghi nhật ký, đẩy thông báo & gửi email biên lai.
 */
export async function POST(request: Request): Promise<NextResponse> {
  let payload: MoMoIpnPayload;
  try {
    payload = (await request.json()) as MoMoIpnPayload;
  } catch {
    return NextResponse.json({ resultCode: 20, message: "Invalid JSON payload" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || !payload.orderId || !payload.signature) {
    return NextResponse.json({ resultCode: 20, message: "Missing required MoMo IPN fields" }, { status: 400 });
  }

  if (!verifyMoMoIpnSignature(payload)) {
    return NextResponse.json({ resultCode: 13, message: "Invalid signature" }, { status: 400 });
  }

  const amountVnd = Number(payload.amount);
  if (!Number.isFinite(amountVnd) || amountVnd < 0) {
    return NextResponse.json({ resultCode: 12, message: "Invalid amount" }, { status: 400 });
  }

  const resultCode = Number(payload.resultCode);
  const paymentSucceeded = resultCode === 0;

  const settlement = await settleOrderFromIpn({
    orderId: String(payload.orderId),
    expectedAmountVnd: amountVnd,
    provider: "momo",
    providerRef: payload.transId !== undefined ? String(payload.transId) : undefined,
    paymentSucceeded,
    gatewayStatusNote: `resultCode=${payload.resultCode}${payload.message ? `, ${payload.message}` : ""}`,
  });

  switch (settlement.outcome) {
    case "not_found":
      return NextResponse.json({ resultCode: 11, message: "Order not found" }, { status: 404 });
    case "amount_mismatch":
      return NextResponse.json({ resultCode: 12, message: "Invalid amount" }, { status: 400 });
    case "already_paid":
    case "already_finalized":
      return NextResponse.json(
        { resultCode: 0, message: "Order already confirmed", alreadyConfirmed: true },
        { status: 200 },
      );
    case "payment_failed":
      safeUpdateTags(["admin"]);
      return NextResponse.json({ resultCode: 0, message: "Acknowledged failed payment" }, { status: 200 });
    case "settled":
      safeUpdateTags(["crm", "listings", "admin", "notifications"]);
      return NextResponse.json({ resultCode: 0, message: "Confirm Success" }, { status: 200 });
  }
}
