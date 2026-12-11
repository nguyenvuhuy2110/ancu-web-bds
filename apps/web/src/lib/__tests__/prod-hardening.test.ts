import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  io: async () => {},
  updateTag: () => {},
}));

import { getUserListings } from "../account-queries";
import { mergeAllAdminListings } from "../admin-queries";
import { extractClientIp, isTrustedProxyEnabled } from "../client-ip";
import { getProductionConfigDiagnostics, isDemoSeedEnabled } from "../config-diagnostics";
import { checkPostgresHealth, isPostgresConfigured } from "../db/postgres-adapter";
import { isEmailProviderConfigured, sendTransactionalEmail } from "../integrations/email-provider";
import {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  getActiveOtpProvider,
  hashOtpCode,
  isValidVietnamPhone,
  issueOtpChallenge,
  normalizeVietnamPhone,
  verifyOtpChallenge,
} from "../integrations/otp-provider";
import {
  buildMoMoSignature,
  buildVnPayCheckoutUrl,
  getPaymentGatewayStatus,
  getSandboxHmacSecret,
  isPaymentSandboxSimulatorEnabled,
  settleOrderFromIpn,
  verifyMoMoIpnSignature,
  verifyVnPaySignature,
  type MoMoIpnPayload,
} from "../integrations/payment-gateway";
import { formatDate } from "../format";
import { isSafeLocalMediaUrl } from "../listing-compliance";
import { logger, redactSensitiveValue } from "../logger";
import {
  getAgentById,
  getAllAgents,
  getAllListings,
  getCityStats,
  getListingBySlug,
  getListingPreviewBySlug,
  getSimilarListings,
} from "../queries";
import { getSiteUrl, resetSiteUrlWarningForTests, toAbsoluteUrl } from "../site";
import { computeKuaNumber } from "../vietnam-tools";
import { createDistributedRateLimiter, isUpstashRedisConfigured } from "../redis-rate-limit";
import {
  buildAwsSigV4Headers,
  cleanupOrphanMedia,
  isValidMediaFilename,
  readLocalMedia,
  saveMediaBuffer,
} from "../storage/media-storage";
import { getStoragePaths, mutateStore, readStore } from "../store";

let tempRoot: string;

function setupIsolatedStorage() {
  tempRoot = mkdtempSync(join(tmpdir(), "ancu-prod-qa-"));
  const dataDir = join(tempRoot, "data");
  const uploadDir = join(dataDir, "uploads");
  vi.stubEnv("DATA_DIR", dataDir);
  vi.stubEnv("UPLOAD_DIR", uploadDir);
  return { dataDir, uploadDir };
}

function cleanupIsolatedStorage() {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  if (tempRoot && existsSync(tempRoot)) {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

describe("Phase C1 — ACID Store Locking, Stale Lock Recovery & Rolling Daily Backups (store.ts)", () => {
  beforeEach(() => {
    setupIsolatedStorage();
  });

  afterEach(() => {
    cleanupIsolatedStorage();
  });

  it("resolves DATA_DIR / UPLOAD_DIR via getStoragePaths(), performs re-entrant mutateStore, and releases store.lock", () => {
    const paths = getStoragePaths();
    expect(paths.dataDir).toBe(process.env.DATA_DIR);
    expect(paths.uploadDir).toBe(process.env.UPLOAD_DIR);
    expect(paths.backupDir).toBe(join(paths.dataDir, "backups"));

    const result = mutateStore((store) => {
      store.settings.announcementBanner = "Kiểm thử ACID C1";
      // Nested re-entrant mutateStore must not deadlock
      mutateStore((inner) => {
        inner.revokedSids.push("sid-nested-1");
      });
      return store.settings.announcementBanner;
    });

    expect(result).toBe("Kiểm thử ACID C1");
    expect(existsSync(join(paths.dataDir, "store.lock"))).toBe(false);
    expect(existsSync(paths.storePath)).toBe(true);

    const reread = readStore();
    expect(reread.settings.announcementBanner).toBe("Kiểm thử ACID C1");
    expect(reread.revokedSids).toContain("sid-nested-1");
  });

  it("recovers automatically from a stale store.lock (>10s) and prunes rolling daily backups to 7 files", () => {
    const paths = getStoragePaths();
    mkdirSync(paths.backupDir, { recursive: true });

    // Create a stale lockfile dated 30 seconds in the past
    const lockPath = join(paths.dataDir, "store.lock");
    writeFileSync(lockPath, "999999:0\n", "utf-8");
    const staleDate = new Date(Date.now() - 30_000);
    utimesSync(lockPath, staleDate, staleDate);

    // Pre-seed 8 historical daily backups so pruning retains only the 7 newest (including today)
    const oldDays = [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
      "2026-01-08",
    ];
    for (const day of oldDays) {
      writeFileSync(join(paths.backupDir, `store-${day}.json`), "{}", "utf-8");
    }

    mutateStore((store) => {
      store.settings.hotline = "1900 9999";
    });

    expect(readStore().settings.hotline).toBe("1900 9999");
    expect(existsSync(lockPath)).toBe(false);

    const backups = readdirSync(paths.backupDir)
      .filter((f) => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort();
    expect(backups).toHaveLength(7);
    const todayName = `store-${new Date().toISOString().slice(0, 10)}.json`;
    expect(backups).toContain(todayName);
    expect(backups).not.toContain("store-2026-01-01.json");
    expect(backups).not.toContain("store-2026-01-02.json");
  });
});

describe("Phase C3 — Structured JSON Logger & PII Redaction (logger.ts)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("recursively redacts PII/secrets across nested objects and arrays and handles circular references", () => {
    const circular: Record<string, unknown> = { ok: true };
    circular.self = circular;

    const sanitized = redactSensitiveValue({
      phone: "0909123456",
      cccd: "079200012345",
      token: "jwt-secret-token",
      secret: "top-secret",
      password: "Password123!",
      authorization: "Bearer abc",
      codeHash: "deadbeef",
      salt: "randomsalt",
      apiKey: "re_12345",
      safeField: "public-value",
      nested: [{ userPhone: "0912345678", title: "Căn hộ Quận 7" }],
      err: new Error("DB timeout"),
      circular,
    }) as Record<string, unknown>;

    expect(sanitized.phone).toBe("[REDACTED]");
    expect(sanitized.cccd).toBe("[REDACTED]");
    expect(sanitized.token).toBe("[REDACTED]");
    expect(sanitized.secret).toBe("[REDACTED]");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.authorization).toBe("[REDACTED]");
    expect(sanitized.codeHash).toBe("[REDACTED]");
    expect(sanitized.salt).toBe("[REDACTED]");
    expect(sanitized.apiKey).toBe("[REDACTED]");
    expect(sanitized.safeField).toBe("public-value");
    expect((sanitized.nested as Record<string, unknown>[])[0]).toEqual({
      userPhone: "[REDACTED]",
      title: "Căn hộ Quận 7",
    });
    expect(sanitized.err).toMatchObject({ name: "Error", message: "DB timeout" });
    expect((sanitized.circular as Record<string, unknown>).self).toBe("[Circular]");
  });

  it("emits valid structured JSON logs and forwards error events to Sentry when SENTRY_DSN is set", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SENTRY_DSN", "https://publickey123@o123.ingest.sentry.io/456789");

    const infoEntry = logger.info("qa-mod", "user_login", { phone: "0909123456", role: "agent" });
    expect(infoEntry.level).toBe("info");
    expect(infoEntry.meta).toEqual({ phone: "[REDACTED]", role: "agent" });
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(logSpy.mock.calls[0][0] as string)).toMatchObject({
      level: "info",
      module: "qa-mod",
      event: "user_login",
    });

    logger.warn("qa-mod", "slow_query", { latencyMs: 520 });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();

    logger.error("qa-mod", "unhandled_failure", { secret: "xyz", orderId: "ORD-1" });
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [sentryUrl, sentryInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(sentryUrl).toBe("https://o123.ingest.sentry.io/api/456789/store/");
    expect(String(sentryInit.body)).not.toContain("xyz");
    expect(String(sentryInit.body)).toContain("[REDACTED]");
  });
});

describe("Phase C1 — Persistent Media Storage, AWS SigV4 & Orphan Cleanup (media-storage.ts)", () => {
  beforeEach(() => {
    setupIsolatedStorage();
  });

  afterEach(() => {
    cleanupIsolatedStorage();
  });

  it("validates filenames strictly, saves/reads local media, and signs S3/R2 SigV4 PUT requests when configured", async () => {
    expect(isValidMediaFilename("1700-abcd1234.webp")).toBe(true);
    expect(isValidMediaFilename("photo.jpg")).toBe(true);
    expect(isValidMediaFilename("../store.json")).toBe(false);
    expect(isValidMediaFilename("sub/dir.webp")).toBe(false);
    expect(isValidMediaFilename("vector.svg")).toBe(false);

    const payload = Buffer.from("RIFFxxxxWEBPVP8 ", "utf-8");
    const saved = await saveMediaBuffer("1700-sample01.webp", payload, "image/webp");
    expect(saved).toEqual({
      url: "/api/media/1700-sample01.webp",
      storage: "local",
      key: "1700-sample01.webp",
    });

    const readBack = await readLocalMedia("1700-sample01.webp");
    expect(readBack).not.toBeNull();
    expect(readBack?.contentType).toBe("image/webp");
    expect(readBack?.size).toBe(payload.byteLength);
    expect(readBack?.etag).toMatch(/^"[0-9a-f]{24}"$/);
    expect(await readLocalMedia("../secret.webp")).toBeNull();

    // Verify AWS SigV4 headers & S3 PUT path
    const sigHeaders = buildAwsSigV4Headers({
      method: "PUT",
      url: new URL("https://r2.example.com/ancu-bucket/uploads/sample.webp"),
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "SECRETEXAMPLE",
      region: "auto",
      payload,
      contentType: "image/webp",
      now: new Date("2026-12-06T00:00:00.000Z"),
    });
    expect(sigHeaders.Authorization).toContain("AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261206/auto/s3/aws4_request");
    expect(sigHeaders["x-amz-date"]).toBe("20261206T000000Z");
    expect(sigHeaders["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/);

    vi.stubEnv("S3_ENDPOINT", "https://r2.example.com");
    vi.stubEnv("S3_BUCKET", "ancu-media");
    vi.stubEnv("S3_ACCESS_KEY_ID", "AKIAEXAMPLE");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "SECRETEXAMPLE");
    vi.stubEnv("S3_PUBLIC_URL", "https://cdn.ancu.vn");
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const s3Saved = await saveMediaBuffer("1700-cloud01.webp", payload, "image/webp");
    expect(s3Saved).toEqual({
      url: "https://cdn.ancu.vn/uploads/1700-cloud01.webp",
      storage: "s3",
      key: "uploads/1700-cloud01.webp",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("prunes only unreferenced media files older than threshold while keeping referenced and recent uploads", async () => {
    const { uploadDir } = getStoragePaths();
    await saveMediaBuffer("keep-referenced.webp", Buffer.from("ref"), "image/webp");
    await saveMediaBuffer("keep-recent.webp", Buffer.from("recent"), "image/webp");
    await saveMediaBuffer("delete-orphan-old.webp", Buffer.from("orphan"), "image/webp");

    // Backdate both keep-referenced and delete-orphan-old to 48 hours ago
    const oldTime = new Date(Date.now() - 48 * 60 * 60 * 1000);
    utimesSync(join(uploadDir, "keep-referenced.webp"), oldTime, oldTime);
    utimesSync(join(uploadDir, "delete-orphan-old.webp"), oldTime, oldTime);

    mutateStore((store) => {
      store.articles[0].coverImage = "/api/media/keep-referenced.webp";
      store.mediaHashes["1111111111111111"] = {
        listingId: "1001",
        url: "/api/media/keep-referenced.webp",
        createdAt: oldTime.toISOString(),
      };
      store.mediaHashes["2222222222222222"] = {
        listingId: "deleted-listing-999",
        url: "/api/media/delete-orphan-old.webp",
        createdAt: oldTime.toISOString(),
      };
    });

    const result = await cleanupOrphanMedia(24 * 60 * 60 * 1000);
    expect(result.removedCount).toBe(1);
    expect(result.removedFiles).toEqual(["delete-orphan-old.webp"]);
    expect(result.removedHashes).toBe(1);

    expect(existsSync(join(uploadDir, "delete-orphan-old.webp"))).toBe(false);
    expect(existsSync(join(uploadDir, "keep-referenced.webp"))).toBe(true);
    expect(existsSync(join(uploadDir, "keep-recent.webp"))).toBe(true);

    const storeAfter = readStore();
    expect(storeAfter.mediaHashes["1111111111111111"]).toBeDefined();
    expect(storeAfter.mediaHashes["2222222222222222"]).toBeUndefined();
  });

  it("preserves old uploads referenced only by listing.linkedRooms[].image or project.tourScenes[].src", async () => {
    const { uploadDir } = getStoragePaths();
    await saveMediaBuffer("keep-linked-room.webp", Buffer.from("room"), "image/webp");
    await saveMediaBuffer("keep-project-tour.webp", Buffer.from("tour"), "image/webp");
    await saveMediaBuffer("delete-unreferenced.webp", Buffer.from("orphan"), "image/webp");

    const oldTime = new Date(Date.now() - 48 * 60 * 60 * 1000);
    utimesSync(join(uploadDir, "keep-linked-room.webp"), oldTime, oldTime);
    utimesSync(join(uploadDir, "keep-project-tour.webp"), oldTime, oldTime);
    utimesSync(join(uploadDir, "delete-unreferenced.webp"), oldTime, oldTime);

    mutateStore((store) => {
      store.customListings.push({
        id: "9201",
        slug: "tin-linked-room-9201",
        title: "Căn hộ kiểm thử linkedRooms",
        description: "Mô tả đủ dài để kiểm thử dọn ảnh rác linkedRooms.",
        transaction: "ban",
        propertyType: "can-ho",
        price: 5_000_000_000,
        area: 72,
        bedrooms: 2,
        bathrooms: 2,
        legal: "so-hong",
        furnished: true,
        amenities: ["Hồ bơi"],
        images: ["/images/listings/apt-living.jpg"],
        linkedRooms: [
          {
            id: "room-living",
            label: "Phòng khách",
            image: "/api/media/keep-linked-room.webp",
            connectedTo: [],
          },
        ],
        address: "10 Nguyễn Cơ Thạch",
        ward: "An Lợi Đông",
        district: "Thủ Đức",
        districtSlug: "thu-duc",
        city: "TP.HCM",
        citySlug: "tp-hcm",
        lat: 10.77,
        lng: 106.72,
        agent: { id: "ag-minh", name: "Minh", phone: "0903 456 789", verified: true, responseRate: 98 },
        tier: "standard",
        verified: true,
        has3dTour: false,
        views: 1,
        postedAt: "2026-12-08",
        moderationStatus: "active",
      });
      store.projects.push({
        id: "prj-tour-test",
        slug: "du-an-tour-test",
        name: "Dự án kiểm thử Tour 360",
        developer: "AnCư Dev",
        status: "dang-ban-giao",
        handover: "Q4/2027",
        scale: "2 tháp",
        priceFromPerM2: 85_000_000,
        address: "100 Mai Chí Thọ",
        ward: "An Phú",
        district: "Thủ Đức",
        districtSlug: "thu-duc",
        city: "TP.HCM",
        citySlug: "tp-hcm",
        lat: 10.78,
        lng: 106.74,
        coverImage: "/images/listings/apt-living.jpg",
        images: ["/images/listings/apt-living.jpg"],
        tourScenes: [
          {
            label: "Sảnh đón 360",
            src: "/api/media/keep-project-tour.webp",
          },
        ],
        highlights: ["Công viên"],
        description: "Dự án kiểm thử giữ ảnh tourScenes khi dọn ảnh rác.",
      });
    });

    const result = await cleanupOrphanMedia(24 * 60 * 60 * 1000);
    expect(result.removedFiles).toEqual(["delete-unreferenced.webp"]);
    expect(existsSync(join(uploadDir, "keep-linked-room.webp"))).toBe(true);
    expect(existsSync(join(uploadDir, "keep-project-tour.webp"))).toBe(true);
    expect(existsSync(join(uploadDir, "delete-unreferenced.webp"))).toBe(false);
  });

  it("validates S3/R2 media URLs via S3_ENDPOINT/S3_BUCKET fallback when S3_PUBLIC_URL is unset", () => {
    vi.stubEnv("S3_PUBLIC_URL", "");
    vi.stubEnv("S3_ENDPOINT", "https://r2.example.com/");
    vi.stubEnv("S3_BUCKET", "ancu-media");

    expect(isSafeLocalMediaUrl("https://r2.example.com/ancu-media/uploads/1700-sample.webp")).toBe(true);
    expect(isSafeLocalMediaUrl("https://r2.example.com/ancu-media-evil/uploads/1700-sample.webp")).toBe(false);
    expect(isSafeLocalMediaUrl("https://evil.example.com/ancu-media/uploads/1700-sample.webp")).toBe(false);
    expect(isSafeLocalMediaUrl("https://r2.example.com/ancu-media/uploads/../secret.webp")).toBe(false);
    expect(isSafeLocalMediaUrl("/api/media/1700-sample.webp")).toBe(true);
    expect(isSafeLocalMediaUrl("/api/media/\tbad.webp")).toBe(false);

    // Explicit S3_PUBLIC_URL takes precedence over endpoint/bucket fallback
    vi.stubEnv("S3_PUBLIC_URL", "https://cdn.ancu.vn/");
    expect(isSafeLocalMediaUrl("https://cdn.ancu.vn/uploads/1700-sample.webp")).toBe(true);
    expect(isSafeLocalMediaUrl("https://r2.example.com/ancu-media/uploads/1700-sample.webp")).toBe(false);
  });
});

describe("Phase C1/C2 — Trusted Proxy IP, Distributed Redis Rate Limit & Postgres Health Probe", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("ignores spoofed forwarding headers when TRUST_PROXY is off and respects header precedence when enabled", () => {
    const spoofedHeaders = new Headers({
      "cf-connecting-ip": "198.51.100.7",
      "x-forwarded-for": "203.0.113.5, 10.0.0.1",
      "x-real-ip": "192.0.2.9",
    });

    vi.stubEnv("TRUST_PROXY", "");
    expect(isTrustedProxyEnabled()).toBe(false);
    expect(extractClientIp(spoofedHeaders)).toBe("direct-local");
    expect(extractClientIp(spoofedHeaders, "custom-fallback")).toBe("custom-fallback");

    vi.stubEnv("TRUST_PROXY", "1");
    expect(isTrustedProxyEnabled()).toBe(true);
    expect(extractClientIp(spoofedHeaders)).toBe("198.51.100.7");

    vi.stubEnv("TRUST_PROXY", "true");
    expect(extractClientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1", "x-real-ip": "192.0.2.9" }))).toBe(
      "203.0.113.5",
    );
    expect(extractClientIp(new Headers({ "x-real-ip": "192.0.2.9" }))).toBe("192.0.2.9");
    expect(extractClientIp(new Headers())).toBe("direct-local");
  });

  it("uses Upstash Redis REST pipeline when configured and gracefully falls back to memory on failure", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(isUpstashRedisConfigured()).toBe(false);

    const limiter = createDistributedRateLimiter("qa-test", 2, 60_000);
    const mem1 = await limiter.check("client-a", 1_000);
    expect(mem1).toMatchObject({ allowed: true, remaining: 1, backend: "memory" });

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example-redis.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");
    expect(isUpstashRedisConfigured()).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 2 }, { result: 1 }, { result: 45_000 }]), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 3 }, { result: 0 }, { result: 40_000 }]), { status: 200 }),
      )
      .mockRejectedValueOnce(new Error("ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);

    const upstashOk = await limiter.check("client-a", 2_000);
    expect(upstashOk).toMatchObject({ allowed: true, remaining: 0, backend: "upstash", resetAt: 47_000 });

    const upstashBlocked = await limiter.check("client-a", 3_000);
    expect(upstashBlocked).toMatchObject({ allowed: false, remaining: 0, backend: "upstash" });

    // Network error falls back cleanly to local memory limiter
    const fallbackRes = await limiter.check("client-b", 4_000);
    expect(fallbackRes).toMatchObject({ allowed: true, remaining: 1, backend: "memory" });
  });

  it("reports PostgreSQL disabled when DATABASE_URL is unset and driver_missing when set without pg package", async () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(isPostgresConfigured()).toBe(false);
    expect(await checkPostgresHealth()).toEqual({ configured: false, status: "disabled" });

    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", "postgresql://ancu:pass@localhost:5432/ancu");
    expect(isPostgresConfigured()).toBe(true);
    const health = await checkPostgresHealth();
    expect(health.configured).toBe(true);
    expect(health.status).toBe("driver_missing");
  });
});

describe("Phase C2 — Cryptographic OTP Provider (otp-provider.ts)", () => {
  beforeEach(() => {
    setupIsolatedStorage();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanupIsolatedStorage();
  });

  it("normalizes Vietnamese phone numbers and hashes OTPs with unique salts (never storing plaintext)", async () => {
    expect(normalizeVietnamPhone("+84 909.123-456")).toBe("0909123456");
    expect(normalizeVietnamPhone("84912345678")).toBe("0912345678");
    expect(isValidVietnamPhone("+84909123456")).toBe(true);
    expect(isValidVietnamPhone("12345")).toBe(false);

    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    const issued = await issueOtpChallenge("+84 909 777 888", 1_000_000);
    expect(issued.ok).toBe(true);
    expect(issued.provider).toBe("console");
    expect(issued.devCode).toMatch(/^\d{6}$/);
    expect(issued.expiresAt).toBe(1_000_000 + OTP_TTL_MS);

    const stored = readStore().otpChallenges[0];
    expect(stored.phone).toBe("0909777888");
    expect(stored.codeHash).not.toContain(issued.devCode!);
    expect(stored.codeHash).toBe(hashOtpCode(issued.devCode!, stored.salt));
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/);

    // Verify succeeds once, then replay fails
    expect(verifyOtpChallenge("0909 777 888", issued.devCode!, 1_001_000)).toEqual({ ok: true });
    expect(verifyOtpChallenge("0909 777 888", issued.devCode!, 1_002_000)).toMatchObject({
      ok: false,
      reason: "not_found",
    });
  });

  it("enforces 5-minute TTL expiry and 5-attempt brute-force lockout", async () => {
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    const t0 = 2_000_000;
    const issued = await issueOtpChallenge("0901222333", t0);
    expect(issued.ok).toBe(true);

    // Expired at t0 + OTP_TTL_MS
    const expired = verifyOtpChallenge("0901222333", issued.devCode!, t0 + OTP_TTL_MS);
    expect(expired).toMatchObject({ ok: false, reason: "expired" });

    // Re-issue and trigger max 5 failed attempts
    const issued2 = await issueOtpChallenge("0901222333", t0 + 10_000);
    const wrongCode = issued2.devCode === "000000" ? "999999" : "000000";

    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      const attempt = verifyOtpChallenge("0901222333", wrongCode, t0 + 10_000 + i * 1000);
      expect(attempt).toMatchObject({
        ok: false,
        reason: "mismatch",
        remainingAttempts: OTP_MAX_ATTEMPTS - i,
      });
    }

    const fifth = verifyOtpChallenge("0901222333", wrongCode, t0 + 20_000);
    expect(fifth).toMatchObject({ ok: false, reason: "max_attempts", remainingAttempts: 0 });

    // Even the genuine OTP is rejected once maxAttempts is reached
    const afterLockout = verifyOtpChallenge("0901222333", issued2.devCode!, t0 + 21_000);
    expect(afterLockout).toMatchObject({ ok: false, reason: "max_attempts", remainingAttempts: 0 });
  });

  it("selects and delivers via Zalo ZNS or eSMS when configured and omits devCode in production mode", async () => {
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("ZALO_ZNS_TOKEN", "zalo-live-token");
    expect(getActiveOtpProvider()).toBe("zalo-zns");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ CodeResult: "100" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const zaloRes = await issueOtpChallenge("0908111222");
    expect(zaloRes).toMatchObject({ ok: true, provider: "zalo-zns", delivered: true });
    expect(zaloRes.devCode).toBeUndefined();

    vi.stubEnv("ZALO_ZNS_TOKEN", "");
    vi.stubEnv("ESMS_API_KEY", "esms-key");
    vi.stubEnv("ESMS_SECRET_KEY", "esms-secret");
    expect(getActiveOtpProvider()).toBe("esms");

    const esmsRes = await issueOtpChallenge("0908111222");
    expect(esmsRes).toMatchObject({ ok: true, provider: "esms", delivered: true });
    expect(esmsRes.devCode).toBeUndefined();
  });
});

describe("Phase C2 — Payment Gateway HMAC Verification, Idempotent Settlement & Email Provider", () => {
  beforeEach(() => {
    setupIsolatedStorage();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanupIsolatedStorage();
  });

  it("builds and verifies VNPay v2.1.0 HMAC-SHA512 checkout URLs and rejects tampered parameters", () => {
    vi.stubEnv("VNPAY_TMN_CODE", "ANCU2026");
    vi.stubEnv("VNPAY_HASH_SECRET", "VNPAY_SUPER_SECRET_KEY_2026");

    expect(getPaymentGatewayStatus().vnpay).toEqual({ configured: true, mode: "sandbox" });

    const checkoutUrl = buildVnPayCheckoutUrl({
      orderId: "ORD-VNP-100",
      amountVnd: 199_000,
      orderInfo: "Nang cap goi VIP 7 ngay",
      ipAddr: "127.0.0.1",
      createDate: new Date("2026-12-06T01:00:00.000Z"),
    });

    const parsed = new URL(checkoutUrl);
    expect(parsed.searchParams.get("vnp_Amount")).toBe("19900000");
    expect(parsed.searchParams.get("vnp_SecureHash")).toMatch(/^[0-9a-f]{128}$/);
    expect(verifyVnPaySignature(parsed.searchParams)).toBe(true);

    // Tampered amount fails verification
    const tampered = new URLSearchParams(parsed.searchParams);
    tampered.set("vnp_Amount", "100000");
    expect(verifyVnPaySignature(tampered)).toBe(false);

    // Wrong secret or missing hash fails verification
    expect(verifyVnPaySignature(parsed.searchParams, "WRONG_SECRET")).toBe(false);
    const missingHash = new URLSearchParams(parsed.searchParams);
    missingHash.delete("vnp_SecureHash");
    expect(verifyVnPaySignature(missingHash)).toBe(false);
  });

  it("builds and verifies MoMo v2 HMAC-SHA256 IPN payloads and rejects tampering", () => {
    vi.stubEnv("MOMO_PARTNER_CODE", "MOMO_ANCU");
    vi.stubEnv("MOMO_ACCESS_KEY", "MOMO_ACCESS_2026");
    vi.stubEnv("MOMO_SECRET_KEY", "MOMO_SECRET_2026");

    expect(getPaymentGatewayStatus().momo).toEqual({ configured: true, mode: "sandbox" });

    const baseFields = {
      accessKey: "MOMO_ACCESS_2026",
      amount: 499_000,
      extraData: "",
      message: "Successful.",
      orderId: "ORD-MOMO-200",
      orderInfo: "Goi Kim Cuong 15 ngay",
      orderType: "momo_wallet",
      partnerCode: "MOMO_ANCU",
      payType: "qr",
      requestId: "REQ-200",
      responseTime: 1796490000000,
      resultCode: 0,
      transId: 900123456,
    };
    const signature = buildMoMoSignature(baseFields);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);

    const payload: MoMoIpnPayload = { ...baseFields, signature };
    expect(verifyMoMoIpnSignature(payload)).toBe(true);
    expect(verifyMoMoIpnSignature({ ...payload, amount: 1000 })).toBe(false);
    expect(verifyMoMoIpnSignature({ ...payload, resultCode: 1006 })).toBe(false);
    expect(verifyMoMoIpnSignature(payload, { secretKey: "WRONG_SECRET" })).toBe(false);
  });

  it("settles pending orders idempotently via settleOrderFromIpn, upgrades listing to VIP, and prevents double-processing", async () => {
    mutateStore((store) => {
      store.orders.unshift({
        id: "ORD-PENDING-1",
        planId: "vip-7d",
        planName: "VIP Nổi bật",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        listingId: "1001",
        listingTitle: "Căn hộ 2PN The Metropole",
        provider: "vnpay",
        amount: 199_000,
        status: "pending",
        createdAt: "2026-12-06T00:00:00.000Z",
      });
    });

    expect(
      (
        await settleOrderFromIpn({
          orderId: "ORD-MISSING",
          expectedAmountVnd: 199_000,
          provider: "vnpay",
          paymentSucceeded: true,
        })
      ).outcome,
    ).toBe("not_found");

    expect(
      (
        await settleOrderFromIpn({
          orderId: "ORD-PENDING-1",
          expectedAmountVnd: 99_000,
          provider: "vnpay",
          paymentSucceeded: true,
        })
      ).outcome,
    ).toBe("amount_mismatch");

    expect(
      (
        await settleOrderFromIpn({
          orderId: "ORD-PENDING-1",
          expectedAmountVnd: 199_000,
          provider: "vnpay",
          paymentSucceeded: false,
          gatewayStatusNote: "vnp_ResponseCode=24",
        })
      ).outcome,
    ).toBe("payment_failed");

    const settled = await settleOrderFromIpn({
      orderId: "ORD-PENDING-1",
      expectedAmountVnd: 199_000,
      provider: "vnpay",
      providerRef: "VNP14558899",
      paymentSucceeded: true,
    });
    expect(settled.outcome).toBe("settled");
    expect(settled.order?.status).toBe("paid");
    expect(settled.order?.providerRef).toBe("VNP14558899");
    expect(settled.order?.paidAt).toBeTruthy();

    const storeAfter = readStore();
    expect(storeAfter.listingOverrides["1001"]?.tier).toBe("vip");
    expect(storeAfter.auditLogs[0]?.action).toBe("order.ipn_paid");
    expect(storeAfter.notifications.some((n) => n.userId === "ag-minh" && n.title.includes("ORD-PENDING-1"))).toBe(
      true,
    );

    // Replay is idempotent and does NOT emit duplicate audit logs
    const auditCountBeforeReplay = storeAfter.auditLogs.length;
    const replay = await settleOrderFromIpn({
      orderId: "ORD-PENDING-1",
      expectedAmountVnd: 199_000,
      provider: "vnpay",
      providerRef: "VNP14558899",
      paymentSucceeded: true,
    });
    expect(replay.outcome).toBe("already_paid");
    expect(readStore().auditLogs.length).toBe(auditCountBeforeReplay);
  });

  it("falls back to console logging when RESEND_API_KEY is absent and sends via Resend API when configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(isEmailProviderConfigured()).toBe(false);

    const consoleRes = await sendTransactionalEmail({
      to: "buyer@ancu.vn",
      subject: "Biên lai test",
      html: "<p>OK</p>",
    });
    expect(consoleRes).toEqual({ delivered: false, provider: "console" });

    vi.stubEnv("RESEND_API_KEY", "re_live_123456");
    expect(isEmailProviderConfigured()).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "em_987654" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "Invalid key" }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const okRes = await sendTransactionalEmail({
      to: "buyer@ancu.vn",
      subject: "Xác nhận thanh toán",
      html: "<p>OK</p>",
      text: "OK",
    });
    expect(okRes).toEqual({ delivered: true, provider: "resend", messageId: "em_987654" });

    const errRes = await sendTransactionalEmail({
      to: "buyer@ancu.vn",
      subject: "Test error",
      html: "<p>Err</p>",
    });
    expect(errRes).toEqual({ delivered: false, provider: "resend", error: "Invalid key" });
  });
});

describe("P0 — Clean Production Boot (SEED_DEMO_DATA=0), Config Diagnostics, Fail-Loud Prod OTP & create-admin CLI", () => {
  beforeEach(() => {
    setupIsolatedStorage();
  });

  afterEach(() => {
    cleanupIsolatedStorage();
  });

  it("evaluates isDemoSeedEnabled() and getProductionConfigDiagnostics() warnings accurately", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SEED_DEMO_DATA", "");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("ZALO_ZNS_TOKEN", "");
    vi.stubEnv("ESMS_API_KEY", "");
    vi.stubEnv("ESMS_SECRET_KEY", "");
    vi.stubEnv("VNPAY_TMN_CODE", "");
    vi.stubEnv("VNPAY_HASH_SECRET", "");
    vi.stubEnv("MOMO_PARTNER_CODE", "");
    vi.stubEnv("MOMO_ACCESS_KEY", "");
    vi.stubEnv("MOMO_SECRET_KEY", "");
    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "0");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("TRUST_PROXY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    expect(isDemoSeedEnabled()).toBe(false);
    const missingDiag = getProductionConfigDiagnostics();
    expect(missingDiag.isProduction).toBe(true);
    expect(missingDiag.demoLoginEnabled).toBe(false);
    expect(missingDiag.demoSeedEnabled).toBe(false);
    expect(missingDiag.integrations).toMatchObject({
      authSecret: "fallback",
      otp: "console",
      payments: { vnpay: false, momo: false, sandboxSimulator: false },
      email: "console",
      trustProxy: false,
    });
    expect(missingDiag.warnings.length).toBeGreaterThanOrEqual(6);
    expect(missingDiag.warnings.some((w) => w.includes("NEXT_PUBLIC_SITE_URL"))).toBe(true);

    // Explicit SEED_DEMO_DATA=1 overrides production default; SEED_DEMO_DATA=0 overrides dev/demo
    vi.stubEnv("SEED_DEMO_DATA", "1");
    expect(isDemoSeedEnabled()).toBe(true);

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    vi.stubEnv("SEED_DEMO_DATA", "0");
    expect(isDemoSeedEnabled()).toBe(false);

    // Fully configured production clears all operational warnings
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SEED_DEMO_DATA", "0");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ancu.vn");
    vi.stubEnv("AUTH_SECRET", "prod-secret-minimum-16-chars-ancu");
    vi.stubEnv("ZALO_ZNS_TOKEN", "zalo-live-token");
    vi.stubEnv("VNPAY_TMN_CODE", "ANCU_LIVE");
    vi.stubEnv("VNPAY_HASH_SECRET", "VNPAY_LIVE_SECRET");
    vi.stubEnv("RESEND_API_KEY", "re_live_token");
    vi.stubEnv("TRUST_PROXY", "1");

    const readyDiag = getProductionConfigDiagnostics();
    expect(readyDiag.warnings).toEqual([]);
    expect(readyDiag.integrations).toMatchObject({
      authSecret: "configured",
      otp: "zalo-zns",
      payments: { vnpay: true, momo: false, sandboxSimulator: false },
      email: "resend",
      trustProxy: true,
    });
  });

  it("boots cleanly with SEED_DEMO_DATA=0 (empty operational arrays, zero hardcoded demo listings/agents)", async () => {
    vi.stubEnv("SEED_DEMO_DATA", "0");

    const cleanStore = readStore();
    expect(cleanStore.users).toEqual([]);
    expect(cleanStore.kycSubmissions).toEqual([]);
    expect(cleanStore.projects).toEqual([]);
    expect(cleanStore.articles).toEqual([]);
    expect(cleanStore.leads).toEqual([]);
    expect(cleanStore.orders).toEqual([]);
    expect(cleanStore.conversations).toEqual([]);
    expect(cleanStore.reports).toEqual([]);
    expect(cleanStore.contactMessages).toEqual([]);
    expect(cleanStore.notifications).toEqual([]);
    expect(cleanStore.auditLogs).toEqual([]);
    expect(cleanStore.promoCodes).toEqual([]);
    expect(cleanStore.agentReviews).toEqual([]);
    expect(cleanStore.listingViews).toEqual({});
    expect(cleanStore.servicePlans.length).toBeGreaterThanOrEqual(4);
    expect(cleanStore.settings.announcementBanner).toBe("");

    expect(await getAllListings()).toEqual([]);
    expect(await getAllAgents()).toEqual([]);
    expect(await getCityStats()).toEqual([]);
    expect(await getAgentById("ag-minh")).toBeUndefined();
    expect(mergeAllAdminListings(cleanStore)).toEqual([]);

    // Adding a real verified agent & approved custom listing surfaces ONLY real data
    mutateStore((store) => {
      store.users.push({
        id: "usr-real-agent",
        name: "Môi giới Thật",
        phone: "0908 111 999",
        role: "agent",
        kycStatus: "verified",
        locked: false,
        company: "AnCư Real",
        licenseNo: "CCHN-79-2026-99999",
        createdAt: "2026-12-06T00:00:00.000Z",
      });
      store.customListings.push({
        id: "9001",
        slug: "can-ho-that-quan-7-9001",
        title: "Căn hộ thật Quận 7",
        transaction: "ban",
        propertyType: "can-ho",
        price: 6_500_000_000,
        area: 80,
        bedrooms: 2,
        bathrooms: 2,
        direction: "Đông Nam",
        legal: "so-hong",
        furnished: true,
        address: "100 Nguyễn Lương Bằng",
        ward: "Tân Phú",
        district: "Quận 7",
        districtSlug: "quan-7",
        city: "TP. Hồ Chí Minh",
        citySlug: "ho-chi-minh",
        lat: 10.729,
        lng: 106.722,
        images: ["/images/listings/apt-living.jpg"],
        description: "Căn hộ thực tế đăng trên production sạch.",
        amenities: ["Hồ bơi"],
        tier: "standard",
        verified: true,
        has3dTour: false,
        views: 12,
        postedAt: "2026-12-06",
        moderationStatus: "active",
        ownerId: "usr-real-agent",
        agent: {
          id: "usr-real-agent",
          name: "Môi giới Thật",
          phone: "0908 111 999",
          verified: true,
          responseRate: 98,
        },
      });
    });

    const realListings = await getAllListings();
    expect(realListings).toHaveLength(1);
    expect(realListings[0].id).toBe("9001");
    expect(realListings[0].views).toBe(12);
    expect(await getSimilarListings(realListings[0])).toEqual([]);
    expect(await getCityStats()).toHaveLength(1);

    // P3.4: Real view counter stored in store.listingViews merges live into queries.ts & account-queries.ts
    mutateStore((store) => {
      store.listingViews["9001"] = 7;
    });
    const listingsWithViews = await getAllListings();
    expect(listingsWithViews[0].views).toBe(19);
    const ownerListings = await getUserListings("usr-real-agent");
    expect(ownerListings).toHaveLength(1);
    expect(ownerListings[0].views).toBe(19);
    expect(ownerListings[0].realViews).toBe(7);

    const realAgents = await getAllAgents();
    expect(realAgents).toHaveLength(1);
    expect(realAgents[0]).toMatchObject({ id: "usr-real-agent", listingCount: 1 });
    expect((await getAgentById("usr-real-agent"))?.listings).toHaveLength(1);
    expect(mergeAllAdminListings(readStore())).toHaveLength(1);
  });

  it("fails loud in issueOtpChallenge() in production when no SMS OTP gateway is configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("ZALO_ZNS_TOKEN", "");
    vi.stubEnv("ESMS_API_KEY", "");
    vi.stubEnv("ESMS_SECRET_KEY", "");

    const res = await issueOtpChallenge("0909 123 456");
    expect(res).toMatchObject({
      ok: false,
      provider: "console",
      delivered: false,
    });
    expect(res.error).toContain("Production");
    expect(readStore().otpChallenges).toHaveLength(0);
  });

  it("bootstraps and upserts the first production Admin via scripts/create-admin.mjs in isolated DATA_DIR", () => {
    const scriptPath = join(process.cwd(), "scripts", "create-admin.mjs");
    const env = {
      ...process.env,
      DATA_DIR: process.env.DATA_DIR!,
    };

    // Invalid phone exits non-zero
    expect(() =>
      execFileSync(process.execPath, [scriptPath, "--phone", "12345", "--name", "Admin"], {
        env,
        stdio: "pipe",
      }),
    ).toThrow();

    // Missing name exits non-zero
    expect(() =>
      execFileSync(process.execPath, [scriptPath, "--phone", "0901234567"], {
        env,
        stdio: "pipe",
      }),
    ).toThrow();

    // First run creates clean non-demo store.json + admin user + CLI audit log
    const out1 = execFileSync(
      process.execPath,
      [scriptPath, "--phone", "+84901234567", "--name", "Nguyễn Quản Trị", "--email", "admin@ancu.vn"],
      { env, encoding: "utf-8" },
    );
    expect(out1).toContain("khởi tạo tài khoản Quản trị viên");

    vi.stubEnv("SEED_DEMO_DATA", "0");
    const rawCreated = JSON.parse(readFileSync(join(process.env.DATA_DIR!, "store.json"), "utf-8")) as {
      settings: { hotline: string };
      listingViews: Record<string, number>;
      agentReviews: unknown[];
    };
    expect(rawCreated.settings.hotline).toBe("1900 6868");
    expect(rawCreated.listingViews).toEqual({});
    expect(rawCreated.agentReviews).toEqual([]);

    const store1 = readStore();
    expect(store1.users).toHaveLength(1);
    expect(store1.users[0]).toMatchObject({
      name: "Nguyễn Quản Trị",
      phone: "0901 234 567",
      email: "admin@ancu.vn",
      role: "admin",
      kycStatus: "verified",
      locked: false,
    });
    expect(store1.orders).toEqual([]);
    expect(store1.leads).toEqual([]);
    expect(store1.servicePlans.length).toBeGreaterThanOrEqual(4);
    expect(store1.auditLogs[0]).toMatchObject({
      actorName: "CLI create-admin",
      action: "user.create_admin_cli",
      targetId: store1.users[0].id,
    });

    // Second run with same phone upserts cleanly without duplicating user
    const out2 = execFileSync(
      process.execPath,
      [scriptPath, "--phone", "0901 234 567", "--name", "Nguyễn Quản Trị Cập Nhật"],
      { env, encoding: "utf-8" },
    );
    expect(out2).toContain("cập nhật và cấp quyền Quản trị viên");

    const store2 = readStore();
    expect(store2.users).toHaveLength(1);
    expect(store2.users[0].name).toBe("Nguyễn Quản Trị Cập Nhật");
    expect(store2.users[0].role).toBe("admin");
    expect(store2.auditLogs[0]).toMatchObject({
      actorName: "CLI create-admin",
      action: "user.promote_admin_cli",
    });
  });

  it("enforces listing moderation in getListingBySlug and exposes non-active listings only via getListingPreviewBySlug", async () => {
    vi.stubEnv("SEED_DEMO_DATA", "0");
    mutateStore((store) => {
      const baseListing = {
        description: "Căn hộ kiểm thử quy trình kiểm duyệt tin đăng AnCư.",
        transaction: "ban" as const,
        propertyType: "can-ho" as const,
        price: 5_200_000_000,
        area: 78,
        bedrooms: 2,
        bathrooms: 2,
        legal: "so-hong" as const,
        furnished: true,
        amenities: ["Hồ bơi"],
        images: ["https://media.ancu.vn/uploads/demo-1.webp"],
        address: "100 Nguyễn Hữu Cảnh",
        ward: "Phường 22",
        district: "Bình Thạnh",
        districtSlug: "binh-thanh",
        city: "TP.HCM",
        citySlug: "tp-hcm",
        lat: 10.79,
        lng: 106.72,
        agent: { id: "usr-owner", name: "Chủ Tin", phone: "0901 000 111", verified: false, responseRate: 90 },
        tier: "standard" as const,
        verified: false,
        has3dTour: false,
        views: 1,
        postedAt: "2026-12-07",
        ownerId: "usr-owner",
      };
      store.customListings = [
        { ...baseListing, id: "9101", slug: "tin-cho-duyet-9101", title: "Tin chờ duyệt", moderationStatus: "pending" },
        { ...baseListing, id: "9102", slug: "tin-tu-choi-9102", title: "Tin từ chối", moderationStatus: "rejected", rejectionReason: "Thiếu ảnh thật" },
        { ...baseListing, id: "9103", slug: "tin-luu-tru-9103", title: "Tin lưu trữ", moderationStatus: "active", archived: true },
        { ...baseListing, id: "9104", slug: "tin-bi-an-9104", title: "Tin bị ẩn", moderationStatus: "active" },
        { ...baseListing, id: "9105", slug: "tin-cong-khai-9105", title: "Tin công khai", moderationStatus: "active" },
      ];
      store.listingOverrides["9104"] = { hidden: true };
    });

    expect(await getListingBySlug("tin-cho-duyet-9101")).toBeUndefined();
    expect(await getListingBySlug("tin-tu-choi-9102")).toBeUndefined();
    expect(await getListingBySlug("tin-luu-tru-9103")).toBeUndefined();
    expect(await getListingBySlug("tin-bi-an-9104")).toBeUndefined();
    expect((await getListingBySlug("tin-cong-khai-9105"))?.id).toBe("9105");

    const pendingPreview = await getListingPreviewBySlug("tin-cho-duyet-9101");
    expect(pendingPreview).toMatchObject({ state: "pending", ownerId: "usr-owner" });
    const rejectedPreview = await getListingPreviewBySlug("tin-tu-choi-9102");
    expect(rejectedPreview).toMatchObject({ state: "rejected", rejectionReason: "Thiếu ảnh thật" });
    const archivedPreview = await getListingPreviewBySlug("tin-luu-tru-9103");
    expect(archivedPreview?.state).toBe("archived");
    const hiddenPreview = await getListingPreviewBySlug("tin-bi-an-9104");
    expect(hiddenPreview?.state).toBe("hidden");
    expect(await getListingPreviewBySlug("tin-cong-khai-9105")).toBeUndefined();
  });

  it("handles absolute S3 URLs without prefixing SITE.url and warns once in prod when NEXT_PUBLIC_SITE_URL is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ancu.vn/");
    expect(getSiteUrl()).toBe("https://ancu.vn");
    expect(toAbsoluteUrl("https://media.ancu.vn/uploads/a.webp")).toBe("https://media.ancu.vn/uploads/a.webp");
    expect(toAbsoluteUrl("/images/units/1001/01-exterior.jpg")).toBe(
      "https://ancu.vn/images/units/1001/01-exterior.jpg",
    );

    resetSiteUrlWarningForTests();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(getSiteUrl()).toBe("http://localhost:3000");
    expect(getSiteUrl()).toBe("http://localhost:3000");
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("isolates payment sandbox secrets from live keys and refuses sandbox simulator in strict production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "1");
    expect(isPaymentSandboxSimulatorEnabled()).toBe(false);
    expect(() => getSandboxHmacSecret("vnpay")).toThrow(/Production/);

    // Even if ENABLE_DEMO_LOGIN=1 in prod, configured LIVE gateway disables simulator
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    vi.stubEnv("VNPAY_TMN_CODE", "ANCU_LIVE");
    vi.stubEnv("VNPAY_HASH_SECRET", "LIVE_VNPAY_SECRET_999");
    vi.stubEnv("VNPAY_URL", "https://pay.vnpay.vn/vpcpay.html");
    expect(isPaymentSandboxSimulatorEnabled()).toBe(false);

    // Non-production simulator NEVER signs with live VNPAY/MOMO secrets
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VNPAY_HASH_SECRET", "LIVE_VNPAY_SECRET_999");
    vi.stubEnv("MOMO_SECRET_KEY", "LIVE_MOMO_SECRET_999");
    vi.stubEnv("PAYMENT_SANDBOX_SECRET", "");
    expect(isPaymentSandboxSimulatorEnabled()).toBe(true);
    expect(getSandboxHmacSecret("vnpay")).not.toBe("LIVE_VNPAY_SECRET_999");
    expect(getSandboxHmacSecret("momo")).not.toBe("LIVE_MOMO_SECRET_999");

    // Reusing a live secret as PAYMENT_SANDBOX_SECRET throws explicitly
    vi.stubEnv("PAYMENT_SANDBOX_SECRET", "LIVE_VNPAY_SECRET_999");
    expect(() => getSandboxHmacSecret("vnpay")).toThrow(/không được trùng/);
  });

  it("formats dates deterministically in Asia/Ho_Chi_Minh timezone and clamps birthYear to current year", () => {
    // 2026-12-31T18:00:00Z is 2027-01-01 01:00 in Asia/Ho_Chi_Minh (UTC+7)
    expect(formatDate("2026-12-31T18:00:00.000Z")).toBe("01/01/2027");
    expect(formatDate("2026-06-15")).toBe("15/06/2026");

    const currentYear = new Date().getFullYear();
    expect(computeKuaNumber(currentYear + 20, "nam")).toBe(computeKuaNumber(currentYear, "nam"));
    if (currentYear >= 2026) {
      expect(computeKuaNumber(2026, "nam")).not.toBe(computeKuaNumber(2025, "nam"));
    }
  });
});
