import { NextResponse } from "next/server";
import { extractClientIp } from "@/lib/client-ip";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";
import { mutateStore, pushNotification, type ContactMessageRecord } from "@/lib/store";

interface ContactPayload {
  name?: unknown;
  phone?: unknown;
  email?: unknown;
  topic?: unknown;
  message?: unknown;
}

const PHONE_REGEX = /^(0|\+84)\d{8,10}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Giới hạn riêng theo IP cho biểu mẫu liên hệ công khai: 10 yêu cầu / phút / IP
const contactRateLimiter = createDistributedRateLimiter("api:contact", 10, 60_000);

export async function POST(req: Request) {
  const clientIp = extractClientIp(req.headers, "direct-local");
  const rl = await contactRateLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Bạn gửi yêu cầu liên hệ quá nhanh. Vui lòng thử lại sau ít phút." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rl.limit),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  let body: ContactPayload;
  try {
    body = (await req.json()) as ContactPayload;
  } catch {
    return NextResponse.json({ error: "Dữ liệu gửi lên không đúng định dạng JSON." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (name.length < 2 || name.length > 120) {
    return NextResponse.json({ error: "Họ và tên cần từ 2 đến 120 ký tự." }, { status: 400 });
  }
  const normalizedPhone = phone.replace(/[\s.-]/g, "");
  if (!PHONE_REGEX.test(normalizedPhone)) {
    return NextResponse.json({ error: "Số điện thoại chưa đúng định dạng Việt Nam." }, { status: 400 });
  }
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    return NextResponse.json({ error: "Địa chỉ email không hợp lệ." }, { status: 400 });
  }
  if (topic.length < 2 || topic.length > 160) {
    return NextResponse.json({ error: "Vui lòng chọn chủ đề hỗ trợ hợp lệ." }, { status: 400 });
  }
  if (message.length < 10 || message.length > 3000) {
    return NextResponse.json({ error: "Nội dung yêu cầu cần từ 10 đến 3.000 ký tự." }, { status: 400 });
  }

  const record: ContactMessageRecord = {
    id: `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    phone,
    email,
    topic,
    message,
    status: "open",
    createdAt: new Date().toISOString(),
  };

  mutateStore((store) => {
    store.contactMessages = [record, ...store.contactMessages].slice(0, 500);
    pushNotification(store, {
      userId: "usr-admin",
      title: `Liên hệ mới: ${topic}`,
      body: `${name} (${phone}) vừa gửi yêu cầu hỗ trợ qua biểu mẫu Liên hệ.`,
      href: "/admin/lien-he",
      kind: "system",
    });
  });

  return NextResponse.json(
    {
      ok: true,
      id: record.id,
      status: record.status,
      createdAt: record.createdAt,
    },
    { status: 201 },
  );
}
