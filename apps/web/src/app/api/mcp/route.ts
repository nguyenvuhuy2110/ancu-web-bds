import { NextResponse } from "next/server";
import { AREA_MARKET_STATS } from "@/lib/data/market";
import { formatListingPrice, formatPrice, formatVnd } from "@/lib/format";
import { getAllListings, searchListings } from "@/lib/queries";
import type { PropertyType } from "@/lib/types";
import {
  calculateTransferCosts,
  evaluateFengShui,
  matchListingDirection,
  type Gender,
} from "@/lib/vietnam-tools";

/**
 * Model Context Protocol (MCP) JSON-RPC 2.0 HTTP Endpoint.
 * Cho phép các trợ lý AI (Gemini, Claude, ChatGPT, IDE Agents) gọi trực tiếp
 * công cụ tìm nhà, tra cứu giá thị trường và tính khoản vay trên AnCư.
 */

const MCP_TOOLS = [
  {
    name: "search_properties",
    description: "Tìm kiếm bất động sản mua bán / cho thuê tại Việt Nam bằng câu tự nhiên hoặc bộ lọc.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Câu tìm kiếm tiếng Việt, VD: 'căn hộ 2PN Quận 7 dưới 9 tỷ'" },
        city: { type: "string", enum: ["ho-chi-minh", "ha-noi", "da-nang"] },
        transaction: { type: "string", enum: ["ban", "thue"] },
      },
    },
  },
  {
    name: "get_market_stats",
    description: "Lấy đơn giá căn hộ trung bình (triệu/m²), tăng trưởng YoY và tỷ suất cho thuê theo khu vực.",
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", enum: ["ho-chi-minh", "ha-noi", "da-nang"] },
      },
    },
  },
  {
    name: "calculate_mortgage",
    description: "Tính tiền trả góp hàng tháng cho khoản vay mua bất động sản bằng VND.",
    inputSchema: {
      type: "object",
      properties: {
        loanVnd: { type: "number", description: "Số tiền vay (VND), VD: 5000000000" },
        years: { type: "number", description: "Thời hạn vay (năm), VD: 20" },
        annualRatePercent: { type: "number", description: "Lãi suất %/năm, VD: 8.5" },
      },
      required: ["loanVnd"],
    },
  },
  {
    name: "calculate_transfer_taxes",
    description: "Tính thuế phí sang tên chuyển nhượng BĐS Việt Nam (lệ phí trước bạ 0.5%, công chứng TT 257, thuế TNCN 2%, quỹ bảo trì).",
    inputSchema: {
      type: "object",
      properties: {
        priceVnd: { type: "number", description: "Giá trị giao dịch (VND), VD: 10000000000" },
        propertyType: { type: "string", enum: ["can-ho", "nha-pho", "biet-thu", "dat-nen", "van-phong"] },
        isNewFromDeveloper: { type: "boolean" },
        isOnlyProperty: { type: "boolean" },
      },
      required: ["priceVnd"],
    },
  },
  {
    name: "evaluate_feng_shui",
    description: "Tra cứu Phong thủy Bát Trạch theo năm sinh & giới tính (Đông/Tây Tứ Mệnh, 4 hướng cát) và gợi ý nhà hợp hướng trên AnCư.",
    inputSchema: {
      type: "object",
      properties: {
        birthYear: { type: "number", description: "Năm sinh dương lịch, VD: 1990" },
        gender: { type: "string", enum: ["nam", "nu"] },
      },
      required: ["birthYear"],
    },
  },
];

export async function GET() {
  return NextResponse.json({
    protocol: "Model Context Protocol (MCP)",
    server: "ancu-realestate-mcp",
    version: "2026.12",
    tools: MCP_TOOLS,
  });
}

export async function POST(req: Request) {
  const rpc = (await req.json().catch(() => null)) as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  } | null;

  if (!rpc?.method) {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } }, { status: 400 });
  }

  if (rpc.method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: rpc.id ?? 1,
      result: {
        protocolVersion: "2025-06-18",
        serverInfo: { name: "ancu-realestate-mcp", version: "1.0.0" },
        capabilities: { tools: {} },
      },
    });
  }

  if (rpc.method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: rpc.id ?? 1,
      result: { tools: MCP_TOOLS },
    });
  }

  if (rpc.method === "tools/call") {
    const name = String(rpc.params?.name ?? "");
    const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>;

    if (name === "search_properties") {
      const { items, total } = await searchListings({
        q: args.query ? String(args.query) : undefined,
        city: args.city ? String(args.city) : undefined,
        transaction: args.transaction === "thue" ? "thue" : args.transaction === "ban" ? "ban" : undefined,
      });
      const summary = items.slice(0, 5).map((l) => ({
        id: l.id,
        title: l.title,
        price: formatListingPrice(l),
        areaM2: l.area,
        location: `${l.district}, ${l.city}`,
        url: `/bat-dong-san/${l.slug}`,
      }));
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpc.id ?? 1,
        result: {
          content: [{ type: "text", text: JSON.stringify({ total, listings: summary }, null, 2) }],
        },
      });
    }

    if (name === "get_market_stats") {
      const city = args.city ? String(args.city) : undefined;
      const stats = city ? AREA_MARKET_STATS.filter((a) => a.citySlug === city) : AREA_MARKET_STATS;
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpc.id ?? 1,
        result: {
          content: [{ type: "text", text: JSON.stringify(stats, null, 2) }],
        },
      });
    }

    if (name === "calculate_mortgage") {
      const loan = Number(args.loanVnd ?? 5_000_000_000);
      const years = Number(args.years ?? 20);
      const rate = Number(args.annualRatePercent ?? 8.5);
      const n = years * 12;
      const r = rate / 100 / 12;
      const monthly = (loan * r) / (1 - Math.pow(1 + r, -n));
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpc.id ?? 1,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                loanAmount: formatPrice(loan),
                monthlyPayment: formatVnd(monthly),
                totalInterest: formatPrice(monthly * n - loan),
              }),
            },
          ],
        },
      });
    }

    if (name === "calculate_transfer_taxes") {
      const price = Number(args.priceVnd ?? 10_000_000_000);
      const propertyType = (args.propertyType ? String(args.propertyType) : "can-ho") as PropertyType;
      const breakdown = calculateTransferCosts({
        price,
        propertyType,
        isNewFromDeveloper: Boolean(args.isNewFromDeveloper),
        isOnlyProperty: Boolean(args.isOnlyProperty),
      });
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpc.id ?? 1,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  price: formatPrice(price),
                  registrationFee: formatVnd(breakdown.registrationFee),
                  notaryFee: formatVnd(breakdown.notaryFee),
                  appraisalAndCertFee: formatVnd(breakdown.appraisalAndCertFee),
                  maintenanceFund: formatVnd(breakdown.maintenanceFund),
                  personalIncomeTax: formatVnd(breakdown.personalIncomeTax),
                  buyerTotal: formatVnd(breakdown.buyerTotal),
                  buyerTotalCashNeeded: formatPrice(breakdown.buyerTotalCashNeeded),
                },
                null,
                2,
              ),
            },
          ],
        },
      });
    }

    if (name === "evaluate_feng_shui") {
      const birthYear = Number(args.birthYear ?? 1990);
      const gender: Gender = args.gender === "nu" ? "nu" : "nam";
      const profile = evaluateFengShui(birthYear, gender);
      const allListings = await getAllListings();
      const matched = allListings
        .filter((l) => l.transaction === "ban")
        .map((l) => ({ l, verdict: matchListingDirection(profile, l.direction) }))
        .filter((x) => x.verdict?.auspicious)
        .slice(0, 3)
        .map(({ l, verdict }) => ({
          id: l.id,
          title: l.title,
          price: formatListingPrice(l),
          direction: verdict?.direction,
          star: verdict?.star,
          url: `/bat-dong-san/${l.slug}`,
        }));
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpc.id ?? 1,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  birthYear: profile.birthYear,
                  gender: profile.gender,
                  trigram: profile.trigram,
                  element: profile.element,
                  group: profile.group,
                  goodDirections: profile.goodDirections.map((d) => ({ direction: d.direction, star: d.star })),
                  matchedListings: matched,
                },
                null,
                2,
              ),
            },
          ],
        },
      });
    }

    return NextResponse.json({
      jsonrpc: "2.0",
      id: rpc.id ?? 1,
      error: { code: -32601, message: `Unknown tool: ${name}` },
    });
  }

  return NextResponse.json({
    jsonrpc: "2.0",
    id: rpc.id ?? 1,
    error: { code: -32601, message: `Method not found: ${rpc.method}` },
  });
}
