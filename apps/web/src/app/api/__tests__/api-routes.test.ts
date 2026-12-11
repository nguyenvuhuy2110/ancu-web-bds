import { createHmac } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, unlinkSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

const cookieMockState = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
}));

// Mock Next.js server cache & cookies directives when invoking Route Handlers directly in Node test runner
vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  io: async () => {},
  updateTag: () => {},
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    connection: vi.fn(async () => {}),
  };
});

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn((name: string) =>
      name === "ancu_session" && cookieMockState.sessionToken
        ? { name, value: cookieMockState.sessionToken }
        : undefined,
    ),
    set: vi.fn(),
    delete: vi.fn(),
  })),
  headers: vi.fn(async () => new Headers()),
}));

import { resetActionRateLimits } from "@/lib/action-rate-limit";
import { DEMO_ACCOUNTS, encodeSession } from "@/lib/auth";
import { buildMoMoSignature } from "@/lib/integrations/payment-gateway";
import { saveMediaBuffer } from "@/lib/storage/media-storage";
import { getStoragePaths, mutateStore, readStore, writeStore } from "@/lib/store";
import { POST as cleanupMediaPost } from "../admin/cleanup-media/route";
import { POST as assistantPost, type AssistantReply } from "../ai/assistant/route";
import { POST as passkeyLoginOptionsPost } from "../auth/passkey/login-options/route";
import { POST as passkeyLoginVerifyPost } from "../auth/passkey/login-verify/route";
import { POST as passkeyRegisterOptionsPost } from "../auth/passkey/register-options/route";
import { POST as passkeyRegisterVerifyPost } from "../auth/passkey/register-verify/route";
import { POST as contactPost } from "../contact/route";
import { GET as healthGet } from "../health/route";
import { POST as listingViewPost } from "../listings/[id]/view/route";
import { GET as listingsGet } from "../listings/route";
import { GET as mcpGet, POST as mcpPost } from "../mcp/route";
import { GET as mediaGet } from "../media/[filename]/route";
import { POST as momoIpnPost } from "../payments/momo/ipn/route";
import { POST as sandboxCompletePost } from "../payments/sandbox/complete/route";
import { GET as vnpayIpnGet } from "../payments/vnpay/ipn/route";
import { GET as suggestGet, type SuggestionItem } from "../suggest/route";
import { POST as uploadPost } from "../upload/route";

describe("REST API Integration Tests (/api/listings & /api/suggest)", () => {
  it("GET /api/listings filters by Vietnamese natural-language query", async () => {
    const req = new Request("http://localhost:3000/api/listings?q=c%C4%83n+h%E1%BB%99+2PN+Qu%E1%BA%ADn+7+d%C6%B0%E1%BB%9Bi+9+t%E1%BB%B7");
    const res = await listingsGet(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { total: number; items: { district: string; price: number }[] };
    expect(body.total).toBeGreaterThanOrEqual(1);
    expect(body.items[0].district).toBe("Quận 7");
    expect(body.items[0].price).toBeLessThanOrEqual(9_000_000_000);
  });

  it("GET /api/suggest returns matching projects, locations, and listings", async () => {
    const req = new Request("http://localhost:3000/api/suggest?q=Metropole");
    const res = await suggestGet(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: SuggestionItem[] };
    expect(body.items.some((i) => i.kind === "project" && i.label.includes("Metropole"))).toBe(true);
    expect(body.items.some((i) => i.kind === "listing")).toBe(true);
  });
});

describe("Generative UI AI Assistant Integration (/api/ai/assistant)", () => {
  const postChat = (message: string) =>
    assistantPost(
      new Request("http://localhost:3000/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      }),
    );

  it("returns structured loanCalc payload for mortgage queries", async () => {
    const res = await postChat("Vay 5 tỷ trong 20 năm lãi 8.5% mỗi tháng trả bao nhiêu?");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.loanCalc?.loanAmount).toBe("5 tỷ");
    expect(data.loanCalc?.years).toBe(20);
    expect(data.loanCalc?.monthlyPayment).toContain("đ");
  });

  it("returns 5-point Vietnamese legal checklist for legal queries", async () => {
    const res = await postChat("Lưu ý pháp lý khi đặt cọc mua căn hộ HĐMB?");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.legalChecklist?.length).toBeGreaterThanOrEqual(4);
    expect(data.legalChecklist?.some((line) => line.includes("5%"))).toBe(true);
  });

  it("returns district marketStats payload for market price queries", async () => {
    const res = await postChat("Mặt bằng giá căn hộ TP.HCM 2026 hiện bao nhiêu?");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.marketStats?.length).toBeGreaterThanOrEqual(2);
    expect(data.marketStats?.[0].avgPerM2).toBeGreaterThan(50);
  });

  it("returns matching property cards for real estate search queries", async () => {
    const res = await postChat("Biệt thự có hồ bơi ở Thảo Điền");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.listings?.length).toBeGreaterThanOrEqual(1);
    expect(data.listings?.[0].district).toBe("Thủ Đức");
  });

  it("returns structured transferTax card for Vietnam transfer fee queries", async () => {
    const res = await postChat("Thuế phí sang tên căn 10 tỷ bao nhiêu?");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.transferTax?.priceLabel).toBe("10 tỷ");
    expect(data.transferTax?.registrationFee).toContain("50.000.000");
    expect(data.transferTax?.sellerPit).toContain("200.000.000");
  });

  it("returns structured fengShui profile and matched listings for Bát Trạch queries", async () => {
    const res = await postChat("Sinh năm 1990 nam hợp hướng nhà nào?");
    expect(res.status).toBe(200);
    const data = (await res.json()) as AssistantReply;
    expect(data.fengShui?.trigram).toBe("Khảm");
    expect(data.fengShui?.group).toBe("Đông Tứ Mệnh");
    expect(data.fengShui?.goodDirections).toHaveLength(4);
    expect(data.listings?.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Model Context Protocol JSON-RPC Server (/api/mcp)", () => {
  const rpc = (method: string, params?: Record<string, unknown>) =>
    mcpPost(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );

  it("advertises server manifest on GET /api/mcp and initializes on JSON-RPC", async () => {
    const metaRes = await mcpGet();
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as { server: string; tools: { name: string }[] };
    expect(meta.server).toBe("ancu-realestate-mcp");
    expect(meta.tools.map((t) => t.name)).toEqual([
      "search_properties",
      "get_market_stats",
      "calculate_mortgage",
      "calculate_transfer_taxes",
      "evaluate_feng_shui",
    ]);

    const initRes = await rpc("initialize");
    const init = (await initRes.json()) as { result: { serverInfo: { name: string } } };
    expect(init.result.serverInfo.name).toBe("ancu-realestate-mcp");
  });

  it("executes tools/call for search_properties, get_market_stats, and calculate_mortgage", async () => {
    const searchRes = await rpc("tools/call", {
      name: "search_properties",
      arguments: { query: "căn hộ view biển Đà Nẵng" },
    });
    const searchBody = (await searchRes.json()) as { result: { content: { text: string }[] } };
    const parsedSearch = JSON.parse(searchBody.result.content[0].text) as { total: number; listings: { location: string }[] };
    expect(parsedSearch.total).toBeGreaterThanOrEqual(1);
    expect(parsedSearch.listings[0].location).toContain("Đà Nẵng");

    const mortRes = await rpc("tools/call", {
      name: "calculate_mortgage",
      arguments: { loanVnd: 4_000_000_000, years: 20, annualRatePercent: 8.5 },
    });
    const mortBody = (await mortRes.json()) as { result: { content: { text: string }[] } };
    const parsedMort = JSON.parse(mortBody.result.content[0].text) as { loanAmount: string; monthlyPayment: string };
    expect(parsedMort.loanAmount).toBe("4 tỷ");
    expect(parsedMort.monthlyPayment).toContain("đ");

    const taxRes = await rpc("tools/call", {
      name: "calculate_transfer_taxes",
      arguments: { priceVnd: 10_000_000_000, propertyType: "can-ho" },
    });
    const taxBody = (await taxRes.json()) as { result: { content: { text: string }[] } };
    const parsedTax = JSON.parse(taxBody.result.content[0].text) as { registrationFee: string; personalIncomeTax: string };
    expect(parsedTax.registrationFee).toContain("50.000.000");
    expect(parsedTax.personalIncomeTax).toContain("200.000.000");

    const fsRes = await rpc("tools/call", {
      name: "evaluate_feng_shui",
      arguments: { birthYear: 1990, gender: "nam" },
    });
    const fsBody = (await fsRes.json()) as { result: { content: { text: string }[] } };
    const parsedFs = JSON.parse(fsBody.result.content[0].text) as { trigram: string; group: string; matchedListings: unknown[] };
    expect(parsedFs.trigram).toBe("Khảm");
    expect(parsedFs.group).toBe("Đông Tứ Mệnh");
    expect(parsedFs.matchedListings.length).toBeGreaterThanOrEqual(1);
  });

  it("returns JSON-RPC -32601 error on unknown method", async () => {
    const res = await rpc("nonexistent/method");
    const body = (await res.json()) as { error: { code: number } };
    expect(body.error.code).toBe(-32601);
  });
});

describe("Contact Support API (/api/contact)", () => {
  const postContact = (payload: unknown) =>
    contactPost(
      new Request("http://localhost:3000/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: typeof payload === "string" ? payload : JSON.stringify(payload),
      }),
    );

  it("returns 400 for invalid JSON or invalid contact fields", async () => {
    const badJson = await postContact("{not-json");
    expect(badJson.status).toBe(400);

    const badName = await postContact({
      name: "A",
      phone: "0901234567",
      email: "test@ancu.vn",
      topic: "Hỗ trợ",
      message: "Nội dung đủ dài hơn 10 ký tự.",
    });
    expect(badName.status).toBe(400);

    const badPhone = await postContact({
      name: "Nguyễn Văn An",
      phone: "12345",
      email: "test@ancu.vn",
      topic: "Hỗ trợ",
      message: "Nội dung đủ dài hơn 10 ký tự.",
    });
    expect(badPhone.status).toBe(400);

    const badEmail = await postContact({
      name: "Nguyễn Văn An",
      phone: "0901 234 567",
      email: "not-an-email",
      topic: "Hỗ trợ",
      message: "Nội dung đủ dài hơn 10 ký tự.",
    });
    expect(badEmail.status).toBe(400);

    const shortMsg = await postContact({
      name: "Nguyễn Văn An",
      phone: "0901 234 567",
      email: "test@ancu.vn",
      topic: "Hỗ trợ",
      message: "Ngắn quá",
    });
    expect(shortMsg.status).toBe(400);
  });

  it("persists a valid contact message (201) with admin notification and cleans up cleanly", async () => {
    const storePath = join(process.cwd(), ".data", "store.json");
    const existedBefore = existsSync(storePath);
    const uniquePhone = "0909 999 887";
    let createdId: string | undefined;

    try {
      const res = await postContact({
        name: "Khách kiểm thử AnCư",
        phone: uniquePhone,
        email: "qa.contact@ancu.vn",
        topic: "Hỗ trợ tìm kiếm & tài khoản",
        message: "Tôi cần hỗ trợ xác minh hồ sơ tài khoản người mua trên hệ thống AnCư.",
      });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { ok: boolean; id: string; status: string; createdAt: string };
      expect(body.ok).toBe(true);
      expect(body.id).toMatch(/^ct-/);
      expect(body.status).toBe("open");
      expect(body.createdAt).toBeTruthy();
      createdId = body.id;

      const store = readStore();
      const saved = store.contactMessages.find((m) => m.id === createdId);
      expect(saved).toMatchObject({
        id: createdId,
        name: "Khách kiểm thử AnCư",
        phone: uniquePhone,
        email: "qa.contact@ancu.vn",
        status: "open",
      });
      expect(store.notifications.some((n) => n.userId === "usr-admin" && n.body.includes(uniquePhone))).toBe(true);
    } finally {
      if (!existedBefore) {
        if (existsSync(storePath)) unlinkSync(storePath);
      } else if (createdId) {
        const store = readStore();
        store.contactMessages = store.contactMessages.filter((m) => m.id !== createdId);
        store.notifications = store.notifications.filter((n) => !n.body.includes(uniquePhone));
        writeStore(store);
      }
    }
  });

  it("enforces per-IP rate limiting (429 + Retry-After) independently per client IP", async () => {
    vi.stubEnv("TRUST_PROXY", "1");
    try {
      const postFromIp = (ip: string) =>
        contactPost(
          new Request("http://localhost:3000/api/contact", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": ip,
            },
            body: "{not-json",
          }),
        );

      const ipA = "198.51.100.41";
      const ipB = "198.51.100.42";

      for (let i = 0; i < 10; i++) {
        expect((await postFromIp(ipA)).status).toBe(400);
      }
      const blocked = await postFromIp(ipA);
      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);

      // Separate client IP is unaffected
      expect((await postFromIp(ipB)).status).toBe(400);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("Authenticated Image Upload & Server pHash API (/api/upload)", () => {
  async function makeSamplePngFile(name = "room.png"): Promise<File> {
    const raw = Buffer.alloc(48 * 48 * 3);
    for (let i = 0; i < 48 * 48; i++) {
      const v = i % 48 < 24 ? 30 : 225;
      raw[i * 3] = v;
      raw[i * 3 + 1] = v;
      raw[i * 3 + 2] = v;
    }
    const png = await sharp(raw, { raw: { width: 48, height: 48, channels: 3 } }).png().toBuffer();
    return new File([new Uint8Array(png)], name, { type: "image/png" });
  }

  it("returns 401 when unauthenticated and 400 on empty or unsupported MIME uploads", async () => {
    cookieMockState.sessionToken = undefined;
    const unauthFd = new FormData();
    unauthFd.append("files", await makeSamplePngFile());
    const res401 = await uploadPost(
      new Request("http://localhost:3000/api/upload", { method: "POST", body: unauthFd }),
    );
    expect(res401.status).toBe(401);

    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);
    try {
      const emptyFd = new FormData();
      const resEmpty = await uploadPost(
        new Request("http://localhost:3000/api/upload", { method: "POST", body: emptyFd }),
      );
      expect(resEmpty.status).toBe(400);

      const badMimeFd = new FormData();
      badMimeFd.append("files", new File([Buffer.from("<svg></svg>")], "bad.svg", { type: "image/svg+xml" }));
      const resBadMime = await uploadPost(
        new Request("http://localhost:3000/api/upload", { method: "POST", body: badMimeFd }),
      );
      expect(resBadMime.status).toBe(400);
    } finally {
      cookieMockState.sessionToken = undefined;
    }
  });

  it("optimizes uploaded PNG to WebP (200) and flags duplicateOfListingId via store.mediaHashes", async () => {
    const storePath = join(process.cwd(), ".data", "store.json");
    const existedBefore = existsSync(storePath);
    const createdFiles: string[] = [];
    let seededHash: string | undefined;

    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);
    try {
      const fd1 = new FormData();
      fd1.append("files", await makeSamplePngFile("apt-1.png"));
      const res1 = await uploadPost(
        new Request("http://localhost:3000/api/upload", { method: "POST", body: fd1 }),
      );
      expect(res1.status).toBe(200);
      const body1 = (await res1.json()) as {
        files: Array<{ url: string; pHash: string; width: number; height: number; duplicateOfListingId?: string }>;
      };
      expect(body1.files).toHaveLength(1);
      const first = body1.files[0];
      expect(first.url).toMatch(/^\/api\/media\/.+\.webp$/);
      expect(first.pHash).toMatch(/^[0-9a-f]{16}$/);
      expect(first.duplicateOfListingId).toBeUndefined();
      createdFiles.push(join(getStoragePaths().uploadDir, first.url.replace(/^\/api\/media\//, "")));

      // Seed mediaHashes as if listing #8801 owns this photo
      const store = readStore();
      seededHash = first.pHash;
      store.mediaHashes[seededHash] = {
        listingId: "8801",
        url: first.url,
        createdAt: new Date().toISOString(),
      };
      writeStore(store);

      // Re-uploading visually identical image triggers duplicateOfListingId = "8801"
      const fd2 = new FormData();
      fd2.append("files", await makeSamplePngFile("apt-dup.png"));
      const res2 = await uploadPost(
        new Request("http://localhost:3000/api/upload", { method: "POST", body: fd2 }),
      );
      expect(res2.status).toBe(200);
      const body2 = (await res2.json()) as {
        files: Array<{ url: string; pHash: string; duplicateOfListingId?: string }>;
      };
      expect(body2.files[0].duplicateOfListingId).toBe("8801");
      createdFiles.push(join(getStoragePaths().uploadDir, body2.files[0].url.replace(/^\/api\/media\//, "")));
    } finally {
      cookieMockState.sessionToken = undefined;
      for (const fp of createdFiles) {
        if (existsSync(fp)) unlinkSync(fp);
      }
      if (!existedBefore) {
        if (existsSync(storePath)) unlinkSync(storePath);
      } else if (seededHash) {
        const store = readStore();
        delete store.mediaHashes[seededHash];
        writeStore(store);
      }
    }
  });
});

describe("Phase C1/C2/C3 Production API Routes (/api/media, /api/admin/cleanup-media, /api/health, IPN & Passkey)", () => {
  let tempDir: string | undefined;

  function useTempStorage() {
    tempDir = mkdtempSync(join(tmpdir(), "ancu-api-qa-"));
    const dataDir = join(tempDir, "data");
    vi.stubEnv("DATA_DIR", dataDir);
    vi.stubEnv("UPLOAD_DIR", join(dataDir, "uploads"));
  }

  afterEach(() => {
    cookieMockState.sessionToken = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  it("GET /api/media/[filename] serves immutable WebP with ETag/304 and rejects traversal or missing files", async () => {
    useTempStorage();
    const saved = await saveMediaBuffer("qa-room-1.webp", Buffer.from("RIFF1234WEBPVP8 "), "image/webp");
    expect(saved.url).toBe("/api/media/qa-room-1.webp");

    const okRes = await mediaGet(new Request("http://localhost:3000/api/media/qa-room-1.webp"), {
      params: Promise.resolve({ filename: "qa-room-1.webp" }),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toBe("image/webp");
    expect(okRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");
    const etag = okRes.headers.get("etag");
    expect(etag).toBeTruthy();

    // Conditional ETag request returns 304 Not Modified
    const notModRes = await mediaGet(
      new Request("http://localhost:3000/api/media/qa-room-1.webp", {
        headers: { "if-none-match": etag! },
      }),
      { params: Promise.resolve({ filename: "qa-room-1.webp" }) },
    );
    expect(notModRes.status).toBe(304);

    // Invalid filename / traversal -> 400; nonexistent valid filename -> 404
    const badRes = await mediaGet(new Request("http://localhost:3000/api/media/bad.svg"), {
      params: Promise.resolve({ filename: "../store.json" }),
    });
    expect(badRes.status).toBe(400);

    const missingRes = await mediaGet(new Request("http://localhost:3000/api/media/missing-file.webp"), {
      params: Promise.resolve({ filename: "missing-file.webp" }),
    });
    expect(missingRes.status).toBe(404);
  });

  it("POST /api/admin/cleanup-media enforces admin-only RBAC and removes aged orphan uploads", async () => {
    useTempStorage();
    vi.spyOn(console, "log").mockImplementation(() => {});

    // 401 unauthenticated
    cookieMockState.sessionToken = undefined;
    const res401 = await cleanupMediaPost(new Request("http://localhost:3000/api/admin/cleanup-media", { method: "POST" }));
    expect(res401.status).toBe(401);

    // 403 non-admin (moderator)
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.moderator);
    const res403 = await cleanupMediaPost(new Request("http://localhost:3000/api/admin/cleanup-media", { method: "POST" }));
    expect(res403.status).toBe(403);

    // Seed an aged orphan file and invoke as Admin
    await saveMediaBuffer("orphan-old.webp", Buffer.from("orphan"), "image/webp");
    const orphanPath = join(getStoragePaths().uploadDir, "orphan-old.webp");
    const oldTime = new Date(Date.now() - 48 * 60 * 60 * 1000);
    utimesSync(orphanPath, oldTime, oldTime);

    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.admin);
    const res200 = await cleanupMediaPost(
      new Request("http://localhost:3000/api/admin/cleanup-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ olderThanMs: 3_600_000 }),
      }),
    );
    expect(res200.status).toBe(200);
    const body = (await res200.json()) as { ok: boolean; removedCount: number; removedFiles: string[] };
    expect(body).toMatchObject({ ok: true, removedCount: 1, removedFiles: ["orphan-old.webp"] });
    expect(existsSync(orphanPath)).toBe(false);
    expect(readStore().auditLogs[0]?.action).toBe("media.cleanup");
  });

  it("GET /api/health runs deep storage, upload, backup, Postgres & Redis checks while keeping counts.listings", async () => {
    useTempStorage();
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("REDIS_URL", "");

    mutateStore((s) => {
      s.settings.hotline = "1900 6868 26";
    });

    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      counts: { listings: number; projects: number; guides: number };
      diagnostics: {
        isProduction: boolean;
        demoLoginEnabled: boolean;
        demoSeedEnabled: boolean;
        integrations: {
          authSecret: string;
          otp: string;
          payments: { vnpay: boolean; momo: boolean; sandboxSimulator: boolean };
          email: string;
          storage: string;
          redis: boolean;
          postgres: boolean;
          trustProxy: boolean;
        };
        warnings: string[];
      };
      checks: {
        store: { readable: boolean; writable: boolean; backups: number };
        uploads: { writable: boolean; storageMode: string };
        postgres: { configured: boolean; status: string };
        redis: { configured: boolean; mode: string; status: string };
      };
    };
    expect(body.status).toBe("ok");
    expect(body.counts.listings).toBeGreaterThanOrEqual(20);
    expect(body.diagnostics.integrations).toMatchObject({
      otp: expect.any(String),
      storage: "local",
      redis: false,
      postgres: false,
    });
    expect(body.checks.store).toMatchObject({ readable: true, writable: true });
    expect(body.checks.store.backups).toBeGreaterThanOrEqual(1);
    expect(body.checks.uploads).toEqual({ writable: true, storageMode: "local" });
    expect(body.checks.postgres).toEqual({ configured: false, status: "disabled" });
    expect(body.checks.redis).toEqual({ configured: false, mode: "memory", status: "disabled" });

    // In strict production without SMS/payment/email/trust-proxy env vars, /api/health stays 200 ok but surfaces clear warnings
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("SEED_DEMO_DATA", "0");
    vi.stubEnv("ZALO_ZNS_TOKEN", "");
    vi.stubEnv("ESMS_API_KEY", "");
    vi.stubEnv("VNPAY_TMN_CODE", "");
    vi.stubEnv("MOMO_PARTNER_CODE", "");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("TRUST_PROXY", "");
    const prodRes = await healthGet();
    expect(prodRes.status).toBe(200);
    const prodBody = (await prodRes.json()) as typeof body;
    expect(prodBody.status).toBe("ok");
    expect(prodBody.diagnostics.isProduction).toBe(true);
    expect(prodBody.diagnostics.demoSeedEnabled).toBe(false);
    expect(prodBody.diagnostics.warnings.length).toBeGreaterThanOrEqual(4);
  });

  it("GET /api/payments/vnpay/ipn verifies HMAC-SHA512, validates order/amount, settles VIP idempotently", async () => {
    useTempStorage();
    vi.spyOn(console, "info").mockImplementation(() => {});
    const secret = "VNPAY_QA_SECRET_KEY_2026";
    vi.stubEnv("VNPAY_HASH_SECRET", secret);

    mutateStore((store) => {
      store.orders.unshift({
        id: "ORD-VNP-QA",
        planId: "vip-7d",
        planName: "VIP Nổi bật",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        listingId: "1002",
        listingTitle: "Căn hộ QA VNPay",
        provider: "vnpay",
        amount: 199_000,
        status: "pending",
        createdAt: "2026-12-06T00:00:00.000Z",
      });
    });

    const buildSignedVnPayUrl = (params: Record<string, string>) => {
      const encode = (v: string) => encodeURIComponent(v).replace(/%20/g, "+");
      const signData = Object.keys(params)
        .sort()
        .map((k) => `${encode(k)}=${encode(params[k])}`)
        .join("&");
      const hash = createHmac("sha512", secret).update(Buffer.from(signData, "utf-8")).digest("hex");
      return `http://localhost:3000/api/payments/vnpay/ipn?${signData}&vnp_SecureHash=${hash}`;
    };

    // Forged signature -> RspCode 97
    const forged = await vnpayIpnGet(
      new Request("http://localhost:3000/api/payments/vnpay/ipn?vnp_TxnRef=ORD-VNP-QA&vnp_Amount=19900000&vnp_SecureHash=deadbeef"),
    );
    expect(await forged.json()).toEqual({ RspCode: "97", Message: "Invalid Checksum" });

    // Unknown order -> RspCode 01
    const unknown = await vnpayIpnGet(
      new Request(buildSignedVnPayUrl({ vnp_TxnRef: "ORD-NONE", vnp_Amount: "19900000", vnp_ResponseCode: "00" })),
    );
    expect(await unknown.json()).toEqual({ RspCode: "01", Message: "Order not found" });

    // Wrong amount -> RspCode 04
    const badAmount = await vnpayIpnGet(
      new Request(buildSignedVnPayUrl({ vnp_TxnRef: "ORD-VNP-QA", vnp_Amount: "10000000", vnp_ResponseCode: "00" })),
    );
    expect(await badAmount.json()).toEqual({ RspCode: "04", Message: "Invalid amount" });

    // Valid IPN -> RspCode 00, transitions to paid & upgrades listing #1002 to VIP
    const validUrl = buildSignedVnPayUrl({
      vnp_TxnRef: "ORD-VNP-QA",
      vnp_Amount: "19900000",
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "14998877",
    });
    const okRes = await vnpayIpnGet(new Request(validUrl));
    expect(await okRes.json()).toEqual({ RspCode: "00", Message: "Confirm Success" });
    expect(readStore().orders.find((o) => o.id === "ORD-VNP-QA")?.status).toBe("paid");
    expect(readStore().listingOverrides["1002"]?.tier).toBe("vip");

    // Replay -> RspCode 02 (idempotent)
    const replayRes = await vnpayIpnGet(new Request(validUrl));
    expect(await replayRes.json()).toEqual({ RspCode: "02", Message: "Order already confirmed" });
  });

  it("POST /api/payments/momo/ipn verifies HMAC-SHA256, validates order/amount, and settles VIP idempotently", async () => {
    useTempStorage();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("MOMO_ACCESS_KEY", "MOMO_QA_ACCESS");
    vi.stubEnv("MOMO_SECRET_KEY", "MOMO_QA_SECRET");

    mutateStore((store) => {
      store.orders.unshift({
        id: "ORD-MOMO-QA",
        planId: "diamond-15d",
        planName: "Kim Cương 15 ngày",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        listingId: "1003",
        listingTitle: "Căn hộ QA MoMo",
        provider: "momo",
        amount: 499_000,
        status: "pending",
        createdAt: "2026-12-06T00:00:00.000Z",
      });
    });

    const postMoMo = (body: Record<string, unknown>) =>
      momoIpnPost(
        new Request("http://localhost:3000/api/payments/momo/ipn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );

    const makeSignedMoMoBody = (overrides: Partial<Record<string, string | number>> = {}) => {
      const fields = {
        accessKey: "MOMO_QA_ACCESS",
        amount: 499_000,
        extraData: "",
        message: "Success",
        orderId: "ORD-MOMO-QA",
        orderInfo: "Thanh toan goi Kim Cuong",
        orderType: "momo_wallet",
        partnerCode: "MOMO_ANCU",
        payType: "qr",
        requestId: "REQ-MOMO-1",
        responseTime: 1796495000000,
        resultCode: 0,
        transId: 888777666,
        ...overrides,
      };
      return {
        ...fields,
        signature: buildMoMoSignature(fields, "MOMO_QA_SECRET"),
      };
    };

    // Invalid signature -> 400 resultCode 13
    const badSig = await postMoMo({ ...makeSignedMoMoBody(), signature: "0000deadbeef" });
    expect(badSig.status).toBe(400);
    expect(await badSig.json()).toMatchObject({ resultCode: 13 });

    // Unknown order -> 404 resultCode 11
    const unknown = await postMoMo(makeSignedMoMoBody({ orderId: "ORD-UNKNOWN" }));
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toMatchObject({ resultCode: 11 });

    // Wrong amount -> 400 resultCode 12
    const wrongAmt = await postMoMo(makeSignedMoMoBody({ amount: 123_000 }));
    expect(wrongAmt.status).toBe(400);
    expect(await wrongAmt.json()).toMatchObject({ resultCode: 12 });

    // Valid IPN -> 200 resultCode 0 + VIP upgrade
    const validPayload = makeSignedMoMoBody();
    const okRes = await postMoMo(validPayload);
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ resultCode: 0, message: "Confirm Success" });
    expect(readStore().orders.find((o) => o.id === "ORD-MOMO-QA")?.status).toBe("paid");
    expect(readStore().listingOverrides["1003"]?.tier).toBe("vip");

    // Replay -> 200 alreadyConfirmed: true (idempotent)
    const replay = await postMoMo(validPayload);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ resultCode: 0, alreadyConfirmed: true });
  });

  it("WebAuthn Passkey routes enforce auth on registration and issue challenges cleanly", async () => {
    useTempStorage();

    // Unauthenticated register-options & register-verify -> 401
    cookieMockState.sessionToken = undefined;
    const unauthRegOpt = await passkeyRegisterOptionsPost(
      new Request("http://localhost:3000/api/auth/passkey/register-options", { method: "POST" }),
    );
    expect(unauthRegOpt.status).toBe(401);

    const unauthRegVer = await passkeyRegisterVerifyPost(
      new Request("http://localhost:3000/api/auth/passkey/register-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(unauthRegVer.status).toBe(401);

    // Authenticated register-options -> 200 with rp.id & stored challenge
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);
    const regOptRes = await passkeyRegisterOptionsPost(
      new Request("http://localhost:3000/api/auth/passkey/register-options", { method: "POST" }),
    );
    expect(regOptRes.status).toBe(200);
    const regBody = (await regOptRes.json()) as {
      ok: boolean;
      challengeId: string;
      options: { challenge: string; rp: { id: string } };
    };
    expect(regBody.ok).toBe(true);
    expect(regBody.challengeId).toMatch(/^reg-/);
    expect(regBody.options.rp.id).toBe("localhost");
    expect(readStore().webauthnChallenges[regBody.challengeId]?.userId).toBe(DEMO_ACCOUNTS.agent.id);

    // Public login-options -> 200 with challenge
    cookieMockState.sessionToken = undefined;
    const loginOptRes = await passkeyLoginOptionsPost(
      new Request("http://localhost:3000/api/auth/passkey/login-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: "0903 456 789" }),
      }),
    );
    expect(loginOptRes.status).toBe(200);
    const loginBody = (await loginOptRes.json()) as {
      ok: boolean;
      challengeId: string;
      options: { challenge: string; rpId: string };
    };
    expect(loginBody.ok).toBe(true);
    expect(loginBody.challengeId).toMatch(/^auth-/);
    expect(loginBody.options.rpId).toBe("localhost");

    // login-verify with unknown challenge -> 401
    const badLoginVer = await passkeyLoginVerifyPost(
      new Request("http://localhost:3000/api/auth/passkey/login-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: "auth-nonexistent",
          response: { id: "cred-1", rawId: "cred-1", type: "public-key", response: {} },
        }),
      }),
    );
    expect(badLoginVer.status).toBe(401);
  });

  it("POST /api/payments/sandbox/complete gates simulator, verifies ownership, signs/verifies HMAC-SHA512 & HMAC-SHA256 IPN, and handles cancel", async () => {
    useTempStorage();
    vi.spyOn(console, "info").mockImplementation(() => {});

    const postSandbox = (payload: Record<string, unknown>) =>
      sandboxCompletePost(
        new Request("http://localhost:3000/api/payments/sandbox/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );

    // 1. Returns 403 in strict production even when PAYMENT_SANDBOX_SIMULATOR=1
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "0");
    expect((await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" })).status).toBe(403);

    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "1");
    expect((await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" })).status).toBe(403);

    // Enable simulator in non-production with separate sandbox secret (never signs with live secrets)
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "1");
    vi.stubEnv("VNPAY_HASH_SECRET", "LIVE_VNPAY_SECRET_DO_NOT_USE");
    vi.stubEnv("MOMO_SECRET_KEY", "LIVE_MOMO_SECRET_DO_NOT_USE");
    vi.stubEnv("AUTH_SECRET", "sandbox-qa-secret-key-2026-ancu");
    mutateStore((store) => {
      store.orders.unshift(
        {
          id: "ORD-SIM-VNP",
          planId: "vip-7d",
          planName: "VIP Nổi bật (7 ngày)",
          buyerId: DEMO_ACCOUNTS.agent.id,
          buyerName: DEMO_ACCOUNTS.agent.name,
          listingId: "1004",
          listingTitle: "Căn hộ Sandbox VNPay",
          provider: "vnpay",
          amount: 199_000,
          status: "pending",
          createdAt: "2026-12-06T00:00:00.000Z",
        },
        {
          id: "ORD-SIM-MOMO",
          planId: "diamond-15d",
          planName: "Kim Cương + AI Video (15 ngày)",
          buyerId: DEMO_ACCOUNTS.agent.id,
          buyerName: DEMO_ACCOUNTS.agent.name,
          listingId: "1005",
          listingTitle: "Căn hộ Sandbox MoMo",
          provider: "momo",
          amount: 499_000,
          status: "pending",
          createdAt: "2026-12-06T00:01:00.000Z",
        },
        {
          id: "ORD-SIM-QR",
          planId: "vip-7d",
          planName: "VIP Nổi bật (7 ngày)",
          buyerId: DEMO_ACCOUNTS.agent.id,
          buyerName: DEMO_ACCOUNTS.agent.name,
          provider: "vietqr",
          amount: 199_000,
          status: "pending",
          createdAt: "2026-12-06T00:02:00.000Z",
        },
      );
    });

    // 2. Unauthenticated -> 401
    cookieMockState.sessionToken = undefined;
    expect((await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" })).status).toBe(401);

    // 3. Non-owner buyer -> 403
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.buyer);
    expect((await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" })).status).toBe(403);

    // 4. Owner cancels -> 200, order stays pending, listing NOT upgraded
    cookieMockState.sessionToken = encodeSession(DEMO_ACCOUNTS.agent);
    const cancelRes = await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "cancel" });
    expect(cancelRes.status).toBe(200);
    expect(await cancelRes.json()).toMatchObject({
      ok: true,
      outcome: "cancelled",
      redirectUrl: "/thanh-toan/ket-qua?orderId=ORD-SIM-VNP&status=cancelled&provider=vnpay",
    });
    expect(readStore().orders.find((o) => o.id === "ORD-SIM-VNP")?.status).toBe("pending");
    expect(readStore().listingOverrides["1004"]?.tier).toBeUndefined();

    // 5. VietQR cannot be settled through sandbox endpoint -> 400
    const qrRes = await postSandbox({ orderId: "ORD-SIM-QR", outcome: "success" });
    expect(qrRes.status).toBe(400);

    // 6. VNPay success -> signs & verifies HMAC-SHA512, settles to paid & upgrades listing #1004 to VIP
    const vnpRes = await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" });
    expect(vnpRes.status).toBe(200);
    const vnpBody = (await vnpRes.json()) as {
      ok: boolean;
      outcome: string;
      hmacVerified: boolean;
      hmacAlgorithm: string;
      redirectUrl: string;
    };
    expect(vnpBody).toMatchObject({
      ok: true,
      outcome: "settled",
      hmacVerified: true,
      hmacAlgorithm: "HMAC-SHA512",
      redirectUrl: "/thanh-toan/ket-qua?orderId=ORD-SIM-VNP&status=paid&provider=vnpay&sim=1",
    });
    expect(readStore().orders.find((o) => o.id === "ORD-SIM-VNP")?.status).toBe("paid");
    expect(readStore().listingOverrides["1004"]?.tier).toBe("vip");

    // 7. Replay on already-paid order is idempotent
    const replayRes = await postSandbox({ orderId: "ORD-SIM-VNP", outcome: "success" });
    expect(replayRes.status).toBe(200);
    expect(await replayRes.json()).toMatchObject({ ok: true, outcome: "already_paid", hmacVerified: true });

    // 8. MoMo success -> signs & verifies HMAC-SHA256, settles to paid & upgrades listing #1005 to VIP
    const momoRes = await postSandbox({ orderId: "ORD-SIM-MOMO", outcome: "success" });
    expect(momoRes.status).toBe(200);
    expect(await momoRes.json()).toMatchObject({
      ok: true,
      outcome: "settled",
      hmacVerified: true,
      hmacAlgorithm: "HMAC-SHA256",
      redirectUrl: "/thanh-toan/ket-qua?orderId=ORD-SIM-MOMO&status=paid&provider=momo&sim=1",
    });
    expect(readStore().orders.find((o) => o.id === "ORD-SIM-MOMO")?.status).toBe("paid");
    expect(readStore().listingOverrides["1005"]?.tier).toBe("vip");
  });

  it("POST /api/listings/[id]/view increments real views, rejects bad IDs (400), ignores bots, and enforces 60/min rate limit", async () => {
    useTempStorage();
    resetActionRateLimits();

    const callView = (id: string, userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0") =>
      listingViewPost(
        new Request(`http://localhost:3000/api/listings/${encodeURIComponent(id)}/view`, {
          method: "POST",
          headers: { "user-agent": userAgent },
        }),
        { params: Promise.resolve({ id }) },
      );

    // 1. Invalid ID formats return 400
    expect((await callView("../store.json")).status).toBe(400);
    expect((await callView("bad id!")).status).toBe(400);
    expect((await callView("a".repeat(65))).status).toBe(400);

    // 2. Crawler user-agent returns 200 ignored: true without incrementing
    const botRes = await callView("1001", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)");
    expect(botRes.status).toBe(200);
    expect(await botRes.json()).toEqual({ ok: true, id: "1001", views: 0, ignored: true });
    expect(readStore().listingViews["1001"]).toBeUndefined();

    // 3. Real browser views increment atomically; unknown-but-well-formed IDs are rejected (404) without writes
    resetActionRateLimits();
    const v1 = await callView("1001");
    expect(v1.status).toBe(200);
    expect(await v1.json()).toEqual({ ok: true, id: "1001", views: 1 });

    const v2 = await callView("1001");
    expect(v2.status).toBe(200);
    expect(await v2.json()).toEqual({ ok: true, id: "1001", views: 2 });
    expect(readStore().listingViews["1001"]).toBe(2);

    const unknownValid = await callView("unknown-id-99");
    expect(unknownValid.status).toBe(404);
    expect(readStore().listingViews["unknown-id-99"]).toBeUndefined();

    // 4. Rate limit: 57 more calls succeed (total 60), 61st returns 429 + Retry-After: 60
    for (let i = 0; i < 57; i++) {
      const ok = await callView("1001");
      expect(ok.status).toBe(200);
    }
    const throttled = await callView("1001");
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBe("60");
  });
});

describe("Final API Hardening — Clean-Prod /api/suggest, Passkey Secure Cookies, Per-Route Rate Limits & AI Assistant Safety", () => {
  let tempDir: string | undefined;

  function useTempStorage() {
    tempDir = mkdtempSync(join(tmpdir(), "ancu-sec-api-"));
    const dataDir = join(tempDir, "data");
    vi.stubEnv("DATA_DIR", dataDir);
    vi.stubEnv("UPLOAD_DIR", join(dataDir, "uploads"));
  }

  afterEach(() => {
    cookieMockState.sessionToken = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  it("GET /api/suggest reads live store projects (never dead static demo projects in Clean-Prod)", async () => {
    useTempStorage();
    vi.stubEnv("SEED_DEMO_DATA", "0");

    // Empty Clean-Prod store: must NOT suggest static demo "The Metropole Thủ Thiêm"
    const emptyRes = await suggestGet(new Request("http://localhost:3000/api/suggest?q=Metropole"));
    expect(emptyRes.status).toBe(200);
    const emptyBody = (await emptyRes.json()) as { items: SuggestionItem[] };
    expect(emptyBody.items.some((i) => i.kind === "project")).toBe(false);

    // Adding a live CMS project immediately surfaces in /api/suggest
    mutateStore((store) => {
      store.projects = [
        {
          id: "prj-clean-live",
          slug: "clean-prod-horizon",
          name: "Clean Prod Horizon",
          developer: "AnCư Live Dev",
          status: "dang-ban-giao",
          handover: "Q4/2027",
          scale: "2 tháp",
          priceFromPerM2: 95_000_000,
          address: "01 Đại lộ Sạch",
          ward: "An Khánh",
          district: "Thủ Đức",
          districtSlug: "thu-duc",
          city: "TP. Hồ Chí Minh",
          citySlug: "ho-chi-minh",
          lat: 10.78,
          lng: 106.72,
          coverImage: "/images/listings/apt-tower.jpg",
          images: ["/images/listings/apt-tower.jpg"],
          highlights: ["Sổ hồng lâu dài"],
          description: "Dự án thực tế Clean-Prod.",
        },
      ];
    });

    const liveRes = await suggestGet(new Request("http://localhost:3000/api/suggest?q=Horizon"));
    expect(liveRes.status).toBe(200);
    const liveBody = (await liveRes.json()) as { items: SuggestionItem[] };
    expect(
      liveBody.items.some((i) => i.kind === "project" && i.href === "/du-an/clean-prod-horizon"),
    ).toBe(true);
  });

  it("sets Secure flag on Passkey cookies behind TLS reverse proxy while keeping local HTTP non-secure", async () => {
    useTempStorage();
    vi.stubEnv("TRUST_PROXY", "1");
    vi.stubEnv("COOKIE_SECURE", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    const proxyHttpsRes = await passkeyLoginOptionsPost(
      new Request("http://127.0.0.1:3000/api/auth/passkey/login-options", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.61",
          "x-forwarded-proto": "https",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(proxyHttpsRes.status).toBe(200);
    expect(proxyHttpsRes.headers.get("set-cookie")).toContain("Secure");

    const localHttpRes = await passkeyLoginOptionsPost(
      new Request("http://localhost:3000/api/auth/passkey/login-options", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.62",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(localHttpRes.status).toBe(200);
    expect(localHttpRes.headers.get("set-cookie")).not.toContain("Secure");

    // Explicit COOKIE_SECURE=0 overrides HTTPS site URL
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ancu.vn");
    vi.stubEnv("COOKIE_SECURE", "0");
    const forcedOffRes = await passkeyLoginOptionsPost(
      new Request("https://ancu.vn/api/auth/passkey/login-options", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.63",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(forcedOffRes.status).toBe(200);
    expect(forcedOffRes.headers.get("set-cookie")).not.toContain("Secure");
  });

  it("enforces per-route distributed rate limits on /api/upload (20/min) and passkey login routes (10/min)", async () => {
    useTempStorage();
    vi.stubEnv("TRUST_PROXY", "1");
    cookieMockState.sessionToken = undefined;

    // 1. /api/upload: 20 req/min
    const uploadIpA = "198.51.100.71";
    const uploadIpB = "198.51.100.72";
    for (let i = 0; i < 20; i++) {
      const r = await uploadPost(
        new Request("http://localhost:3000/api/upload", {
          method: "POST",
          headers: { "x-forwarded-for": uploadIpA },
        }),
      );
      expect(r.status).toBe(401);
    }
    const uploadBlocked = await uploadPost(
      new Request("http://localhost:3000/api/upload", {
        method: "POST",
        headers: { "x-forwarded-for": uploadIpA },
      }),
    );
    expect(uploadBlocked.status).toBe(429);
    expect(Number(uploadBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(
      (
        await uploadPost(
          new Request("http://localhost:3000/api/upload", {
            method: "POST",
            headers: { "x-forwarded-for": uploadIpB },
          }),
        )
      ).status,
    ).toBe(401);

    // 2. /api/auth/passkey/login-options: 10 req/min
    const optIp = "198.51.100.73";
    for (let i = 0; i < 10; i++) {
      const r = await passkeyLoginOptionsPost(
        new Request("http://localhost:3000/api/auth/passkey/login-options", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": optIp },
          body: JSON.stringify({}),
        }),
      );
      expect(r.status).toBe(200);
    }
    const optBlocked = await passkeyLoginOptionsPost(
      new Request("http://localhost:3000/api/auth/passkey/login-options", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": optIp },
        body: JSON.stringify({}),
      }),
    );
    expect(optBlocked.status).toBe(429);
    expect(Number(optBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);

    // 3. /api/auth/passkey/login-verify: 10 req/min
    const verIp = "198.51.100.74";
    for (let i = 0; i < 10; i++) {
      const r = await passkeyLoginVerifyPost(
        new Request("http://localhost:3000/api/auth/passkey/login-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": verIp },
          body: JSON.stringify({}),
        }),
      );
      expect(r.status).toBe(400);
    }
    const verBlocked = await passkeyLoginVerifyPost(
      new Request("http://localhost:3000/api/auth/passkey/login-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": verIp },
        body: JSON.stringify({}),
      }),
    );
    expect(verBlocked.status).toBe(429);
    expect(Number(verBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  it("hardens /api/ai/assistant with 500-char cap, 30/min rate limit, x-goog-api-key header, and AbortSignal timeout", async () => {
    vi.stubEnv("TRUST_PROXY", "1");

    // 1. Over-length message (> 500 chars) returns 400
    const tooLongRes = await assistantPost(
      new Request("http://localhost:3000/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.81" },
        body: JSON.stringify({ message: "a".repeat(501) }),
      }),
    );
    expect(tooLongRes.status).toBe(400);

    // 2. Gemini fetch sends key via x-goog-api-key header (never ?key= query string) with AbortSignal
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-secret-key-999");
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedSignal: AbortSignal | null | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      capturedSignal = init?.signal;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Gợi ý tư vấn từ Gemini an toàn." }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const geminiRes = await assistantPost(
      new Request("http://localhost:3000/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.82" },
        body: JSON.stringify({ message: "Biệt thự Thảo Điền có hồ bơi" }),
      }),
    );
    expect(geminiRes.status).toBe(200);
    const geminiBody = (await geminiRes.json()) as AssistantReply;
    expect(geminiBody.text).toBe("Gợi ý tư vấn từ Gemini an toàn.");
    expect(capturedUrl).not.toContain("key=");
    expect(capturedUrl).not.toContain("test-gemini-secret-key-999");
    expect(capturedHeaders["x-goog-api-key"]).toBe("test-gemini-secret-key-999");
    expect(capturedSignal).toBeInstanceOf(AbortSignal);

    // 3. Rate limit: 30 req/min -> 31st returns 429
    vi.stubEnv("GEMINI_API_KEY", "");
    const rlIp = "198.51.100.83";
    for (let i = 0; i < 30; i++) {
      const r = await assistantPost(
        new Request("http://localhost:3000/api/ai/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": rlIp },
          body: JSON.stringify({ message: "Vay 5 tỷ 20 năm" }),
        }),
      );
      expect(r.status).toBe(200);
    }
    const aiBlocked = await assistantPost(
      new Request("http://localhost:3000/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": rlIp },
        body: JSON.stringify({ message: "Vay 5 tỷ 20 năm" }),
      }),
    );
    expect(aiBlocked.status).toBe(429);
    expect(Number(aiBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });
});
