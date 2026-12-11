import { NextResponse } from "next/server";
import { extractClientIp } from "@/lib/client-ip";
import { AREA_MARKET_STATS } from "@/lib/data/market";
import { formatListingPrice, formatPrice, formatVnd } from "@/lib/format";
import { getAllListings, searchListings } from "@/lib/queries";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";
import { normalizeText } from "@/lib/utils";
import {
  calculateTransferCosts,
  evaluateFengShui,
  matchListingDirection,
  type Gender,
} from "@/lib/vietnam-tools";

const MAX_ASSISTANT_MESSAGE_LENGTH = 500;
const GEMINI_TIMEOUT_MS = 8_000;
const assistantRateLimiter = createDistributedRateLimiter("api:ai-assistant", 30, 60_000);

export interface AssistantReply {
  text: string;
  listings?: {
    id: string;
    slug: string;
    title: string;
    priceLabel: string;
    area: number;
    district: string;
    city: string;
    image: string;
  }[];
  marketStats?: {
    district: string;
    city: string;
    avgPerM2: number;
    yoyPercent: number;
    rentalYield: number;
  }[];
  loanCalc?: {
    loanAmount: string;
    years: number;
    rate: number;
    monthlyPayment: string;
    totalInterest: string;
  };
  transferTax?: {
    priceLabel: string;
    registrationFee: string;
    notaryAndAppraisal: string;
    sellerPit: string;
    buyerTotal: string;
    buyerCashNeeded: string;
  };
  fengShui?: {
    birthYear: number;
    genderLabel: string;
    trigram: string;
    element: string;
    group: string;
    goodDirections: { direction: string; star: string }[];
  };
  legalChecklist?: string[];
  followUps: string[];
}

export async function POST(req: Request) {
  const clientIp = extractClientIp(req.headers, "direct-local");
  const rl = await assistantRateLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Bạn đang gửi câu hỏi quá nhanh. Vui lòng thử lại sau ít phút." },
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

  const body = (await req.json().catch(() => ({}))) as { message?: unknown };
  const raw = typeof body.message === "string" ? body.message.trim() : "";
  if (!raw) {
    return NextResponse.json({ error: "Missing message" }, { status: 400 });
  }
  if (raw.length > MAX_ASSISTANT_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: `Câu hỏi tối đa ${MAX_ASSISTANT_MESSAGE_LENGTH} ký tự.` },
      { status: 400 },
    );
  }

  const norm = normalizeText(raw);

  // 1. Tính khoản vay ngân hàng
  if (/\b(vay|tra gop|lai suat|ngan hang)\b/.test(norm)) {
    const amountMatch = /(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr)\b/.exec(norm);
    const yearsMatch = /(\d+)\s*nam\b/.exec(norm);
    const rateMatch = /(\d+(?:[.,]\d+)?)\s*%/.exec(norm);

    const unit = amountMatch?.[2] ?? "ty";
    const num = amountMatch ? parseFloat(amountMatch[1].replace(",", ".")) : 5;
    const loan = num * (unit.startsWith("t") && unit !== "tr" && unit !== "trieu" ? 1_000_000_000 : 1_000_000);
    const years = yearsMatch ? Math.min(35, Math.max(1, parseInt(yearsMatch[1], 10))) : 20;
    const rate = rateMatch ? parseFloat(rateMatch[1].replace(",", ".")) : 8.5;

    const n = years * 12;
    const r = rate / 100 / 12;
    const monthly = (loan * r) / (1 - Math.pow(1 + r, -n));
    const totalInterest = monthly * n - loan;

    const reply: AssistantReply = {
      text: `Với khoản vay ${formatPrice(loan)} trong ${years} năm (lãi suất tham khảo ${rate}%/năm theo phương thức trả góp đều), số tiền gốc và lãi hàng tháng ước tính như sau:`,
      loanCalc: {
        loanAmount: formatPrice(loan),
        years,
        rate,
        monthlyPayment: formatVnd(monthly),
        totalInterest: formatPrice(totalInterest),
      },
      followUps: [
        "Căn hộ 2PN dưới 9 tỷ phù hợp mức vay này",
        "Lưu ý pháp lý khi vay thế chấp mua nhà",
      ],
    };
    return NextResponse.json(reply);
  }

  // 1b. Phong thủy Bát Trạch theo năm sinh & gợi ý nhà hợp hướng
  if (/\b(phong thuy|bat trach|hop huong|huong nha|sinh nam|quai so)\b|\btuoi\s*(19|20)\d{2}\b/.test(norm)) {
    const yearMatch = /\b(19[4-9]\d|20[0-2]\d)\b/.exec(norm);
    const birthYear = yearMatch ? parseInt(yearMatch[1], 10) : 1990;
    const gender: Gender = /\b(nu|chi|co|ba|me|vo)\b/.test(norm) ? "nu" : "nam";
    const profile = evaluateFengShui(birthYear, gender);
    const allListings = await getAllListings();
    const matched = allListings
      .filter((l) => l.transaction === "ban")
      .map((l) => ({ l, verdict: matchListingDirection(profile, l.direction) }))
      .filter((x) => x.verdict?.auspicious)
      .sort((a, b) => (b.verdict?.score ?? 0) - (a.verdict?.score ?? 0))
      .slice(0, 2);

    const reply: AssistantReply = {
      text: `Gia chủ sinh năm ${birthYear} (${gender === "nam" ? "Nam" : "Nữ"}) thuộc Cung ${profile.trigram} (${profile.element}) – ${profile.group}. Dưới đây là 4 hướng đại cát và gợi ý bất động sản hợp hướng trên AnCư:`,
      fengShui: {
        birthYear,
        genderLabel: gender === "nam" ? "Nam" : "Nữ",
        trigram: profile.trigram,
        element: profile.element,
        group: profile.group,
        goodDirections: profile.goodDirections.map((d) => ({ direction: d.direction, star: d.star })),
      },
      listings: matched.map(({ l }) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        priceLabel: formatListingPrice(l),
        area: l.area,
        district: l.district,
        city: l.city,
        image: l.images[0],
      })),
      followUps: [
        "Thuế phí sang tên căn 10 tỷ hết bao nhiêu?",
        "Vay 5 tỷ trong 20 năm mỗi tháng trả bao nhiêu?",
      ],
    };
    return NextResponse.json(reply);
  }

  // 1c. Tính thuế phí sang tên bất động sản (Luật Đất đai & TT 257/2016)
  if (/\b(thue phi|truoc ba|phi sang ten|phi cong chung|thue tncn|chi phi sang ten|sang ten)\b/.test(norm) && /\d|\b(thue|phi|truoc ba|bao nhieu)\b/.test(norm)) {
    const amountMatch = /(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr)\b/.exec(norm);
    const unit = amountMatch?.[2] ?? "ty";
    const num = amountMatch ? parseFloat(amountMatch[1].replace(",", ".")) : 10;
    const price = num * (unit.startsWith("t") && unit !== "tr" && unit !== "trieu" ? 1_000_000_000 : 1_000_000);
    const costs = calculateTransferCosts({ price, propertyType: "can-ho" });

    const reply: AssistantReply = {
      text: `Ước tính chi tiết thuế phí sang tên cho bất động sản giá ${formatPrice(price)} theo quy định hiện hành (NĐ 10/2022 & Thông tư 257/2016/TT-BTC):`,
      transferTax: {
        priceLabel: formatPrice(price),
        registrationFee: formatVnd(costs.registrationFee),
        notaryAndAppraisal: formatVnd(costs.notaryFee + costs.appraisalAndCertFee),
        sellerPit: formatVnd(costs.personalIncomeTax),
        buyerTotal: formatVnd(costs.buyerTotal),
        buyerCashNeeded: formatPrice(costs.buyerTotalCashNeeded),
      },
      followUps: [
        "Sinh năm 1990 nam hợp hướng nhà nào?",
        "Lưu ý pháp lý khi đặt cọc mua nhà",
      ],
    };
    return NextResponse.json(reply);
  }

  // 2. Tư vấn pháp lý BĐS (Luật KD BĐS 2023 & Luật Đất đai 2024)
  if (/\b(phap ly|so hong|so do|hdmb|hop dong|dat coc|luat|cong chung|sang ten|quy hoach)\b/.test(norm)) {
    const reply: AssistantReply = {
      text: "Theo Luật Kinh doanh Bất động sản 2023 và Luật Đất đai 2024 đang áp dụng, bạn nên kiểm tra kỹ 5 điểm cốt lõi sau trước khi đặt cọc hoặc ký hợp đồng:",
      legalChecklist: [
        "Kiểm tra bản gốc Sổ hồng / Sổ đỏ hoặc Hợp đồng mua bán (HĐMB) cùng văn bản xác nhận đủ điều kiện mở bán của Sở Xây dựng đối với BĐS hình thành trong tương lai.",
        "Theo Luật KD BĐS 2023, tiền đặt cọc mua nhà ở hình thành trong tương lai không vượt quá 5% giá bán và chỉ thu khi dự án đủ điều kiện đưa vào kinh doanh.",
        "Xác minh tình trạng thế chấp ngân hàng (yêu cầu văn bản giải chấp trước khi công chứng chuyển nhượng) và kiểm tra thông tin quy hoạch tại UBND phường/xã hoặc cổng thông tin địa chính.",
        "Làm việc với môi giới có Chứng chỉ hành nghề hợp lệ và giao dịch qua tài khoản ngân hàng minh bạch để làm căn cứ kê khai thuế đúng giá trị thực.",
        "Giữ lại khoản thanh toán cuối (thường 5% khi nhận bàn giao Sổ hồng đối với dự án mới) được ghi rõ trong điều khoản hợp đồng.",
      ],
      followUps: [
        "Xem danh sách tin đã có Sổ hồng tại TP.HCM",
        "Danh bạ môi giới có chứng chỉ hành nghề",
      ],
    };
    return NextResponse.json(reply);
  }

  // 3. Hỏi mặt bằng giá / xu hướng thị trường / tỷ suất cho thuê
  if (/\b(thi truong|mat bang gia|don gia|xu huong|ty suat|tang truong|bao nhieu 1m|gia trung binh)\b/.test(norm)) {
    const byCity =
      /ha noi|tay ho|cau giay/.test(norm)
        ? AREA_MARKET_STATS.filter((a) => a.citySlug === "ha-noi")
        : /da nang|son tra|my khe/.test(norm)
          ? AREA_MARKET_STATS.filter((a) => a.citySlug === "da-nang")
          : /ho chi minh|hcm|sai gon|thu duc|quan 7|quan 1|binh thanh/.test(norm)
            ? AREA_MARKET_STATS.filter((a) => a.citySlug === "ho-chi-minh")
            : AREA_MARKET_STATS.slice(0, 5);

    const reply: AssistantReply = {
      text: "Dưới đây là mặt bằng đơn giá căn hộ trung bình, mức tăng trưởng 12 tháng qua và tỷ suất khai thác cho thuê tại các khu vực bạn quan tâm:",
      marketStats: byCity.slice(0, 4).map((a) => ({
        district: a.district,
        city: a.city,
        avgPerM2: a.avgPerM2,
        yoyPercent: a.yoyPercent,
        rentalYield: a.rentalYield,
      })),
      followUps: [
        "Căn hộ Thủ Đức dưới 13 tỷ",
        "Căn hộ view biển Đà Nẵng tỷ suất thuê cao",
      ],
    };
    return NextResponse.json(reply);
  }

  // 4. Tìm kiếm bất động sản bằng ngôn ngữ tự nhiên (RAG trên giỏ hàng thực)
  const { items } = await searchListings({ q: raw });
  const top = items.slice(0, 3);

  let text = top.length
    ? `Mình tìm thấy ${items.length} bất động sản phù hợp với yêu cầu của bạn. Dưới đây là ${top.length} lựa chọn nổi bật nhất:`
    : "Hiện chưa có căn nào khớp chính xác toàn bộ tiêu chí. Gợi ý bạn tham khảo các bất động sản nổi bật đang giao dịch tốt dưới đây:";

  const fallbackItems = top.length ? top : (await searchListings({})).items.slice(0, 3);

  // Nếu có cấu hình GEMINI_API_KEY, làm giàu câu tư vấn tự nhiên bằng Gemini
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    try {
      const context = fallbackItems
        .map((l) => `- ${l.title}: ${formatListingPrice(l)}, ${l.area}m², ${l.district}, ${l.city}`)
        .join("\n");
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Bạn là cố vấn BĐS AnCư. Trả lời ngắn gọn 2-3 câu tiếng Việt tư vấn cho câu hỏi "${raw}" dựa trên các tin sau:\n${context}`,
                  },
                ],
              },
            ],
          }),
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText) text = aiText;
      }
    } catch {
      /* giữ câu trả lời nội bộ nếu mạng, timeout hoặc key lỗi */
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const reply: AssistantReply = {
    text,
    listings: fallbackItems.map((l) => ({
      id: l.id,
      slug: l.slug,
      title: l.title,
      priceLabel: formatListingPrice(l),
      area: l.area,
      district: l.district,
      city: l.city,
      image: l.images[0],
    })),
    followUps: [
      "Mặt bằng giá khu vực TP.HCM 2026",
      "Vay 5 tỷ trong 20 năm mỗi tháng trả bao nhiêu?",
      "Lưu ý pháp lý khi đặt cọc mua nhà",
    ],
  };

  return NextResponse.json(reply);
}
