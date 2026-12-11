import { updateTag } from "next/cache";
import { NextResponse } from "next/server";
import { settleOrderFromIpn, verifyVnPaySignature } from "@/lib/integrations/payment-gateway";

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
 * VNPay v2.1.0 Instant Payment Notification (IPN) Webhook.
 * Xác minh chữ ký HMAC-SHA512 bằng `timingSafeEqual`, kiểm tra tồn tại đơn hàng & số tiền,
 * xác nhận bất biến (`pending` -> `paid`), nâng cấp tin VIP, ghi nhật ký, đẩy thông báo & gửi email biên lai.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);

  if (!verifyVnPaySignature(searchParams)) {
    return NextResponse.json({ RspCode: "97", Message: "Invalid Checksum" }, { status: 200 });
  }

  const orderId = searchParams.get("vnp_TxnRef")?.trim() ?? "";
  const rawAmount = Number(searchParams.get("vnp_Amount") ?? "NaN");
  if (!orderId || !Number.isFinite(rawAmount) || rawAmount < 0) {
    return NextResponse.json({ RspCode: "99", Message: "Invalid parameters" }, { status: 200 });
  }
  if (!Number.isInteger(rawAmount) || rawAmount % 100 !== 0) {
    return NextResponse.json({ RspCode: "04", Message: "Invalid amount" }, { status: 200 });
  }

  // VNPay truyền số tiền theo đơn vị đồng * 100
  const amountVnd = rawAmount / 100;
  const responseCode = searchParams.get("vnp_ResponseCode")?.trim() ?? "";
  const transactionStatus = searchParams.get("vnp_TransactionStatus")?.trim();
  const providerRef =
    searchParams.get("vnp_TransactionNo")?.trim() ||
    searchParams.get("vnp_BankTranNo")?.trim() ||
    undefined;

  const paymentSucceeded =
    responseCode === "00" && (!transactionStatus || transactionStatus === "00");

  const settlement = await settleOrderFromIpn({
    orderId,
    expectedAmountVnd: amountVnd,
    provider: "vnpay",
    providerRef,
    paymentSucceeded,
    gatewayStatusNote: `vnp_ResponseCode=${responseCode}`,
  });

  switch (settlement.outcome) {
    case "not_found":
      return NextResponse.json({ RspCode: "01", Message: "Order not found" }, { status: 200 });
    case "amount_mismatch":
      return NextResponse.json({ RspCode: "04", Message: "Invalid amount" }, { status: 200 });
    case "already_paid":
    case "already_finalized":
      return NextResponse.json({ RspCode: "02", Message: "Order already confirmed" }, { status: 200 });
    case "payment_failed":
      safeUpdateTags(["admin"]);
      return NextResponse.json({ RspCode: "00", Message: "Confirm Success" }, { status: 200 });
    case "settled":
      safeUpdateTags(["crm", "listings", "admin", "notifications"]);
      return NextResponse.json({ RspCode: "00", Message: "Confirm Success" }, { status: 200 });
  }
}
