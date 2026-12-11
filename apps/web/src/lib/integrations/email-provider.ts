export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export interface SendEmailResult {
  delivered: boolean;
  provider: "resend" | "console";
  messageId?: string;
  error?: string;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/**
 * Gửi email giao dịch qua Resend REST API khi `RESEND_API_KEY` được cấu hình.
 * Nếu chưa cấu hình, ghi log có cấu trúc (đã ẩn địa chỉ email) và trả `{ delivered: false, provider: "console" }`.
 */
export async function sendTransactionalEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((addr) => addr.trim())
    .filter(Boolean);

  if (recipients.length === 0) {
    return { delivered: false, provider: "console", error: "Thiếu địa chỉ email người nhận." };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = input.from?.trim() || process.env.RESEND_FROM_EMAIL?.trim() || "AnCư <noreply@ancu.vn>";

  if (!apiKey) {
    console.info(
      JSON.stringify({
        level: "info",
        module: "email-provider",
        event: "email.console_fallback",
        to: recipients.map(maskEmail),
        subject: input.subject,
        timestamp: new Date().toISOString(),
      }),
    );
    return { delivered: false, provider: "console" };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: input.subject,
        html: input.html,
        ...(input.text ? { text: input.text } : {}),
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!response.ok) {
      const errMsg = data.message || `Resend HTTP ${response.status}`;
      console.error(
        JSON.stringify({
          level: "error",
          module: "email-provider",
          event: "email.resend_failed",
          status: response.status,
          error: errMsg,
          timestamp: new Date().toISOString(),
        }),
      );
      return { delivered: false, provider: "resend", error: errMsg };
    }

    return {
      delivered: true,
      provider: "resend",
      messageId: data.id,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network error";
    console.error(
      JSON.stringify({
        level: "error",
        module: "email-provider",
        event: "email.resend_exception",
        error: errMsg,
        timestamp: new Date().toISOString(),
      }),
    );
    return { delivered: false, provider: "resend", error: errMsg };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  buyerName: string;
  orderId: string;
  planName: string;
  amountVnd: number;
  provider: string;
  listingTitle?: string;
}): Promise<SendEmailResult> {
  const formattedAmount = new Intl.NumberFormat("vi-VN").format(params.amountVnd) + " đ";
  const cleanSubjectOrderId = params.orderId.replace(/[\r\n]+/g, " ").trim();
  const subject = `[AnCư] Xác nhận thanh toán đơn hàng ${cleanSubjectOrderId}`;
  const safeBuyerName = escapeHtml(params.buyerName);
  const safeOrderId = escapeHtml(params.orderId);
  const safePlanName = escapeHtml(params.planName);
  const safeProvider = escapeHtml(params.provider.toUpperCase());
  const safeAmount = escapeHtml(formattedAmount);
  const safeListingTitle = params.listingTitle ? escapeHtml(params.listingTitle) : "";
  const listingLine = safeListingTitle ? `<p><strong>Tin áp dụng:</strong> ${safeListingTitle}</p>` : "";
  const html = `
    <div style="font-family:sans-serif;line-height:1.6;color:#111827">
      <h2>Thanh toán thành công trên AnCư</h2>
      <p>Xin chào <strong>${safeBuyerName}</strong>,</p>
      <p>Đơn hàng dịch vụ của bạn đã được xác nhận thanh toán tự động qua cổng <strong>${safeProvider}</strong>.</p>
      <ul>
        <li><strong>Mã đơn hàng:</strong> ${safeOrderId}</li>
        <li><strong>Gói dịch vụ:</strong> ${safePlanName}</li>
        <li><strong>Số tiền:</strong> ${safeAmount}</li>
      </ul>
      ${listingLine}
      <p>Trân trọng,<br/>Đội ngũ AnCư PropTech</p>
    </div>
  `.trim();
  const text = `Xin chào ${params.buyerName}, đơn hàng ${params.orderId} (${params.planName} - ${formattedAmount}) qua ${params.provider.toUpperCase()} đã được xác nhận thành công trên AnCư.`;

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}
