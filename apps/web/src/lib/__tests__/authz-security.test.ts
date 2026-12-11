import { createHmac } from "node:crypto";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertActionRateLimit,
  checkActionRateLimit,
  resetActionRateLimits,
} from "../action-rate-limit";
import {
  DEMO_ACCOUNTS,
  ROLE_LABEL,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  decodeSession,
  encodeSession,
  getAuthSecret,
  isDemoLoginEnabled,
  type SessionUser,
  type UserRole,
} from "../auth";
import { can, sanitizeNextPath, shouldUseSecureCookie, type PermissionAction } from "../authz";
import { sendPaymentReceiptEmail } from "../integrations/email-provider";
import InboxPage from "../../app/tin-nhan/page";
import { proxy } from "../../proxy";

// Mocks for testing secured Server Actions in isolation without mutating .data/store.json
const mockState = vi.hoisted(() => ({
  currentUser: null as SessionUser | null,
  storeData: {
    customListings: [
      {
        id: "4001",
        slug: "test-listing-4001",
        title: "Căn hộ test kiểm duyệt Quận 7",
        transaction: "ban" as "ban" | "thue",
        propertyType: "can-ho" as "can-ho" | "nha-pho" | "biet-thu" | "dat-nen" | "van-phong",
        price: 8_500_000_000,
        area: 88,
        bedrooms: 2,
        bathrooms: 2,
        legal: "so-hong" as const,
        furnished: true,
        address: "88 Nguyễn Văn Linh",
        ward: "Tân Phong",
        district: "Quận 7",
        districtSlug: "quan-7",
        city: "TP. Hồ Chí Minh",
        citySlug: "ho-chi-minh",
        lat: 10.729,
        lng: 106.721,
        description: "Căn hộ 2PN Quận 7 sạch đẹp, sổ hồng đầy đủ.",
        amenities: ["Hồ bơi", "Ban công"],
        tier: "standard" as "standard" | "vip",
        moderationStatus: "pending" as "draft" | "pending" | "active" | "rejected",
        verified: false,
        archived: false as boolean | undefined,
        sold: false as boolean | undefined,
        has3dTour: false,
        views: 15,
        postedAt: "2026-12-05",
        ownerId: "ag-minh",
        images: ["/images/listings/apt-living.jpg"],
        agent: { id: "ag-minh", name: "Nguyễn Hoàng Minh", phone: "0903 456 789", verified: true, responseRate: 95 },
      },
    ],
    listingOverrides: {} as Record<
      string,
      { tier?: "vip" | "standard"; hidden?: boolean; sold?: boolean; expiresAt?: string }
    >,
    leads: [
      {
        id: "lead-minh",
        agentId: "ag-minh",
        name: "Phạm Quốc Bảo",
        phone: "0908 777 666",
        status: "new",
      },
      {
        id: "lead-lan",
        agentId: "ag-lan",
        name: "Lê Minh Thư",
        phone: "0907 555 444",
        status: "contacted",
      },
    ],
    reports: [
      {
        id: "rpt-501",
        listingId: "4001",
        listingSlug: "test-listing-4001",
        listingTitle: "Căn hộ test kiểm duyệt",
        reason: "Giá ảo",
        status: "open",
        createdAt: "2026-12-05T00:00:00.000Z",
      },
    ],
    auditLogs: [] as unknown[],
    notifications: [] as unknown[],
    users: [
      {
        id: "usr-buyer",
        name: "Trần Gia Huy",
        phone: "0909 123 456",
        role: "user" as UserRole,
        kycStatus: "none" as "none" | "pending" | "verified" | "rejected",
        locked: false,
        createdAt: "2026-10-12T08:00:00.000Z",
      },
      {
        id: "ag-minh",
        name: "Nguyễn Hoàng Minh",
        phone: "0903 456 789",
        role: "agent" as UserRole,
        kycStatus: "verified" as "none" | "pending" | "verified" | "rejected",
        locked: false,
        createdAt: "2026-08-05T03:00:00.000Z",
      },
      {
        id: "usr-admin",
        name: "Quản trị viên AnCư",
        phone: "0900 000 001",
        role: "admin" as UserRole,
        kycStatus: "verified" as "none" | "pending" | "verified" | "rejected",
        locked: false,
        createdAt: "2026-07-01T00:00:00.000Z",
      },
    ],
    revokedSids: [] as string[],
    revokedBefore: {} as Record<string, number>,
    projects: [] as { id: string; slug: string; name: string }[],
    articles: [] as { slug: string; title: string }[],
    kycSubmissions: [
      {
        id: "kyc-201",
        userId: "usr-buyer",
        userName: "Trần Gia Huy",
        phone: "0909 123 456",
        cccdMasked: "0790****7821",
        status: "pending" as "pending" | "approved" | "rejected",
        submittedAt: "2026-12-04T09:30:00.000Z",
      },
    ],
    orders: [
      {
        id: "ORD-1",
        planId: "vip-7d",
        planName: "VIP Nổi bật (7 ngày)",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        provider: "vietqr" as "vietqr" | "vnpay" | "momo" | "zalopay",
        amount: 199_000,
        status: "paid" as "paid" | "pending" | "refunded",
        createdAt: "2026-12-04T09:30:00.000Z",
      },
      {
        id: "ORD-PENDING-QR",
        planId: "vip-7d",
        planName: "VIP Nổi bật (7 ngày)",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        listingId: "4001",
        listingTitle: "Căn hộ test kiểm duyệt",
        provider: "vietqr" as "vietqr" | "vnpay" | "momo" | "zalopay",
        amount: 169_150,
        status: "pending" as "paid" | "pending" | "refunded",
        promoCode: "ANCU2026",
        createdAt: "2026-12-05T10:00:00.000Z",
      },
    ] as Array<{
      id: string;
      planId: string;
      planName: string;
      buyerId?: string;
      buyerName: string;
      listingId?: string;
      listingTitle?: string;
      provider: "vietqr" | "vnpay" | "momo" | "zalopay";
      amount: number;
      status: "paid" | "pending" | "refunded";
      promoCode?: string;
      providerRef?: string;
      paidAt?: string;
      createdAt: string;
    }>,
    servicePlans: [
      {
        id: "standard-free",
        name: "Tin Thường",
        tagline: "Miễn phí",
        price: 0,
        period: "14 ngày",
        appliesToListing: false,
        features: ["Đăng tin cơ bản"],
        active: true,
      },
      {
        id: "vip-7d",
        name: "VIP Nổi bật",
        tagline: "Ghim đầu trang",
        price: 199_000,
        period: "7 ngày",
        appliesToListing: true,
        features: ["Huy hiệu VIP"],
        active: true,
      },
      {
        id: "diamond-15d",
        name: "Kim Cương + AI Video",
        tagline: "Trọn bộ đa phương tiện",
        price: 499_000,
        period: "15 ngày",
        appliesToListing: true,
        features: ["Video Tour"],
        active: true,
      },
      {
        id: "legacy-inactive",
        name: "Gói cũ",
        tagline: "Tạm ngưng",
        price: 99_000,
        period: "3 ngày",
        appliesToListing: false,
        features: [],
        active: false,
      },
    ],
    promoCodes: [{ code: "ANCU2026", discountPercent: 15, active: true, uses: 0, maxUses: 100 }],
    contactMessages: [
      {
        id: "ct-101",
        name: "Nguyễn Thảo",
        phone: "0902 741 852",
        email: "thao@ancu.vn",
        topic: "Hỗ trợ",
        message: "Cần hỗ trợ",
        status: "open" as "open" | "replied" | "closed",
        createdAt: "2026-12-05T01:45:00.000Z",
      },
    ],
    settings: {
      hotline: "1900 6868",
      supportEmail: "hotro@ancu.vn",
      announcementBanner: "",
      bannedKeywords: ["cam kết lợi nhuận", "lãi suất 100%"],
      autoApproveMinScore: 90,
      defaultSeoTitle: "AnCư",
      maintenanceMode: false,
    },
    conversations: [
      {
        id: "conv-1001",
        listingId: "1001",
        listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
        listingTitle: "Căn hộ 2PN view sông Sài Gòn",
        listingPrice: "12,5 tỷ",
        listingImage: "/images/listings/apt-living.jpg",
        buyerId: "usr-buyer",
        agentId: "ag-minh",
        agentName: "Nguyễn Hoàng Minh",
        aiAutoReply: true,
        updatedAt: "2026-12-05T08:15:00.000Z",
        messages: [
          {
            id: "msg-1",
            sender: "ai-agent" as "buyer" | "agent" | "ai-agent",
            senderName: "Trợ lý AI của Nguyễn Hoàng Minh",
            body: "Xin chào!",
            createdAt: "2026-12-05T08:15:00.000Z",
          },
        ],
      },
    ],
    mediaHashes: {} as Record<string, { listingId: string; url: string; createdAt: string }>,
    userSyncedData: {} as Record<string, unknown>,
    otpChallenges: [] as {
      id: string;
      phone: string;
      codeHash: string;
      salt: string;
      expiresAt: number;
      attempts: number;
      maxAttempts: number;
      createdAt: string;
    }[],
    passkeys: [] as {
      id: string;
      userId: string;
      publicKey: string;
      counter: number;
      transports?: string[];
      deviceName?: string;
      createdAt: string;
    }[],
    webauthnChallenges: {} as Record<string, { challenge: string; userId?: string; expiresAt: number }>,
    agentReviews: [
      {
        id: "rev-qa-1",
        agentId: "ag-minh",
        authorId: "usr-buyer",
        authorName: "Trần Gia Huy",
        rating: 5 as 1 | 2 | 3 | 4 | 5,
        comment: "Chuyên viên nhiệt tình, pháp lý minh bạch và hỗ trợ xem nhà đúng hẹn.",
        verifiedVisit: true,
        status: "published" as "published" | "hidden",
        createdAt: "2026-12-05T10:00:00.000Z",
      },
    ],
    listingViews: {} as Record<string, number>,
  },
}));

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  io: async () => {},
  updateTag: () => {},
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  })),
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return {
    ...actual,
    getCurrentUser: vi.fn(async () => mockState.currentUser),
  };
});

vi.mock("../store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../store")>();
  return {
    ...actual,
    readStore: vi.fn(() => mockState.storeData),
    writeStore: vi.fn(),
    mutateStore: vi.fn((updater: (store: typeof mockState.storeData) => unknown) => updater(mockState.storeData)),
  };
});

import {
  createListingAction,
  createOrderAction,
  moderateListingAction,
  reportListingAction,
  resolveReportAction,
  submitAgentReviewAction,
  submitViewingLead,
  toggleListingVipAction,
  updateLeadStatusAction,
  updateListingAction,
} from "../actions";
import {
  completeEkycAction,
  loginDemoAccountAction,
  loginWithOtpAction,
  loginWithPasskeyDemoAction,
  requestOtpAction,
} from "../auth-actions";
import {
  sendChatMessageAction,
  startConversationAction,
  toggleAiAutoReplyAction,
} from "../chat-actions";
import PaymentResultPage from "../../app/thanh-toan/ket-qua/page";
import robots from "../../app/robots";
import sitemap from "../../app/sitemap";
import {
  deleteMyAccountAction,
  exportPersonalDataAction,
  markAllNotificationsReadAction,
  submitKycApplicationAction,
  syncUserLocalDataAction,
  updateMyListingAction,
  updateProfileAction,
} from "../account-actions";
import {
  adminBulkListingAction,
  adminConfirmOrderAction,
  adminDeleteArticleAction,
  adminDeleteProjectAction,
  adminRefundOrderAction,
  adminReplyContactAction,
  adminReviewKycAction,
  adminSaveArticleAction,
  adminSaveProjectAction,
  adminSavePromoAction,
  adminSaveSettingsAction,
  adminTogglePromoAction,
  adminToggleReviewVisibilityAction,
  adminToggleUserLockAction,
  adminUpdateListingAction,
  adminUpdatePlanAction,
  adminUpdateUserRoleAction,
} from "../admin-actions";
import { settlePaidOrder, verifyVnPaySignature } from "../integrations/payment-gateway";
import { assertRole, assertUser, requireRole, requireUser } from "../authz";

describe("Session Token Security (auth.ts)", () => {
  it("populates iat, 7-day exp, and unique sid for each encoded session", () => {
    const t1 = encodeSession(DEMO_ACCOUNTS.moderator);
    const t2 = encodeSession(DEMO_ACCOUNTS.moderator);
    const u1 = decodeSession(t1);
    const u2 = decodeSession(t2);

    expect(u1).not.toBeNull();
    expect(u1?.role).toBe("moderator");
    expect(u1?.exp).toBe((u1?.iat ?? 0) + SESSION_TTL_MS);
    expect(u1?.sid).toBeTruthy();
    expect(u1?.sid).not.toBe(u2?.sid);
  });

  it("rejects expired tokens and forged invalid roles while keeping legacy tokens without exp readable", () => {
    const expired = encodeSession({
      ...DEMO_ACCOUNTS.admin,
      iat: Date.now() - SESSION_TTL_MS - 5000,
      exp: Date.now() - 1000,
    });
    expect(decodeSession(expired)).toBeNull();

    const secret = process.env.AUTH_SECRET ?? "ancu-dev-session-secret-2026-vietnam-proptech";
    const signPayload = (obj: Record<string, unknown>) => {
      const b64 = Buffer.from(JSON.stringify(obj), "utf-8").toString("base64url");
      const sig = createHmac("sha256", secret).update(b64).digest("base64url");
      return `${b64}.${sig}`;
    };

    // Invalid role even with valid HMAC signature
    const badRoleToken = signPayload({ id: "u1", name: "Hacker", phone: "0900", role: "superadmin", verified: true });
    expect(decodeSession(badRoleToken)).toBeNull();

    // Backwards-compatible legacy token without exp
    const legacyToken = signPayload({ id: "u2", name: "Legacy", phone: "0901", role: "user", verified: false });
    expect(decodeSession(legacyToken)).toMatchObject({ id: "u2", role: "user" });
  });
});

describe("RBAC Permission Matrix & Open-Redirect Sanitizer (authz.ts)", () => {
  const users: Record<UserRole, SessionUser> = {
    user: DEMO_ACCOUNTS.buyer,
    agent: DEMO_ACCOUNTS.agent,
    moderator: DEMO_ACCOUNTS.moderator,
    admin: DEMO_ACCOUNTS.admin,
  };

  const matrix: Record<PermissionAction, UserRole[]> = {
    "admin:access": ["moderator", "admin"],
    "admin:users": ["admin"],
    "admin:settings": ["admin"],
    "admin:orders": ["admin"],
    "admin:cms": ["moderator", "admin"],
    "admin:moderate": ["moderator", "admin"],
    "crm:access": ["agent", "admin"],
    "listing:moderate": ["moderator", "admin"],
    "listing:vip": ["admin"],
    "report:resolve": ["moderator", "admin"],
    "listing:edit": ["admin"], // non-admin requires matching ownerId
    "lead:manage": ["agent", "admin"], // agent requires matching ownerId when supplied
  };

  it("exposes Vietnamese ROLE_LABEL for all 4 roles", () => {
    expect(ROLE_LABEL).toEqual({
      user: "Khách hàng",
      agent: "Môi giới xác thực",
      moderator: "Kiểm duyệt viên",
      admin: "Quản trị viên",
    });
  });

  it("denies every action when unauthenticated (null)", () => {
    for (const action of Object.keys(matrix) as PermissionAction[]) {
      expect(can(null, action)).toBe(false);
      expect(can(null, action, "usr-buyer")).toBe(false);
    }
  });

  it("enforces exact role permissions across all 4 roles", () => {
    for (const [action, allowedRoles] of Object.entries(matrix) as [PermissionAction, UserRole[]][]) {
      for (const role of ["user", "agent", "moderator", "admin"] as UserRole[]) {
        expect(can(users[role], action)).toBe(allowedRoles.includes(role));
      }
    }
  });

  it("enforces resource ownership for listing:edit and lead:manage", () => {
    expect(can(users.user, "listing:edit", users.user.id)).toBe(true);
    expect(can(users.user, "listing:edit", users.agent.id)).toBe(false);
    expect(can(users.agent, "listing:edit", users.agent.id)).toBe(true);
    expect(can(users.agent, "listing:edit", "ag-lan")).toBe(false);
    expect(can(users.moderator, "listing:edit", "ag-lan")).toBe(false);
    expect(can(users.admin, "listing:edit", "ag-lan")).toBe(true);

    expect(can(users.agent, "lead:manage", users.agent.id)).toBe(true);
    expect(can(users.agent, "lead:manage", "ag-lan")).toBe(false);
    expect(can(users.moderator, "lead:manage", users.moderator.id)).toBe(false);
    expect(can(users.admin, "lead:manage", "ag-lan")).toBe(true);
  });

  it("blocks open-redirect payloads including ASCII control-char bypasses in sanitizeNextPath", () => {
    expect(sanitizeNextPath("/admin/tin-dang?status=pending")).toBe("/admin/tin-dang?status=pending");
    expect(sanitizeNextPath("/tai-khoan")).toBe("/tai-khoan");
    expect(sanitizeNextPath(" /tai-khoan?tab=profile ")).toBe("/tai-khoan?tab=profile");
    expect(sanitizeNextPath("//evil.com/phish")).toBeNull();
    expect(sanitizeNextPath("//evil.com")).toBeNull();
    expect(sanitizeNextPath("https://evil.com")).toBeNull();
    expect(sanitizeNextPath("/\\evil.com")).toBeNull();
    expect(sanitizeNextPath("/\t/evil.com")).toBeNull();
    expect(sanitizeNextPath("/\r\n/evil.com")).toBeNull();
    expect(sanitizeNextPath("/\n/evil.com")).toBeNull();
    expect(sanitizeNextPath("/\u0000/evil.com")).toBeNull();
    expect(sanitizeNextPath("/\u007f/evil.com")).toBeNull();
    expect(sanitizeNextPath("javascript:alert(1)")).toBeNull();
    expect(sanitizeNextPath("")).toBeNull();
    expect(sanitizeNextPath(null)).toBeNull();
  });

  it("redirects properly in requireUser / requireRole and throws in assertUser / assertRole", async () => {
    mockState.currentUser = null;
    await expect(requireUser("/admin/tin-dang")).rejects.toThrow("NEXT_REDIRECT:/dang-nhap?next=%2Fadmin%2Ftin-dang");
    await expect(assertUser()).rejects.toThrow("UNAUTHORIZED");

    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    await expect(requireRole(["moderator", "admin"], "/admin")).rejects.toThrow("NEXT_REDIRECT:/forbidden");
    await expect(assertRole(["admin"])).rejects.toThrow("FORBIDDEN");

    mockState.currentUser = DEMO_ACCOUNTS.moderator;
    await expect(requireRole(["moderator", "admin"], "/admin")).resolves.toMatchObject({ role: "moderator" });
    await expect(assertRole(["admin"])).rejects.toThrow("FORBIDDEN");
  });
});

describe("Secured Server Actions RBAC Enforcement (actions.ts)", () => {
  beforeEach(() => {
    mockState.currentUser = null;
    mockState.storeData.auditLogs = [];
    mockState.storeData.notifications = [];
    mockState.storeData.customListings[0].moderationStatus = "pending";
    mockState.storeData.customListings[0].tier = "standard";
    mockState.storeData.leads[0].status = "new";
    mockState.storeData.leads[1].status = "contacted";
    mockState.storeData.reports[0].status = "open";
  });

  it("blocks unauthenticated callers from all privileged actions", async () => {
    await expect(moderateListingAction("4001", "active")).rejects.toThrow("UNAUTHORIZED");
    await expect(toggleListingVipAction("4001")).rejects.toThrow("UNAUTHORIZED");
    await expect(resolveReportAction("rpt-501", "dismissed")).rejects.toThrow("UNAUTHORIZED");
    await expect(updateLeadStatusAction("lead-minh", "contacted")).rejects.toThrow("UNAUTHORIZED");
  });

  it("blocks buyers and agents from moderation, VIP toggle, and report resolution", async () => {
    for (const actor of [DEMO_ACCOUNTS.buyer, DEMO_ACCOUNTS.agent]) {
      mockState.currentUser = actor;
      await expect(moderateListingAction("4001", "active")).rejects.toThrow("FORBIDDEN");
      await expect(toggleListingVipAction("4001")).rejects.toThrow("FORBIDDEN");
      await expect(resolveReportAction("rpt-501", "removed")).rejects.toThrow("FORBIDDEN");
    }
  });

  it("allows agents to update ONLY their own leads and forbids modifying other agents' leads", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent; // id = ag-minh
    await expect(updateLeadStatusAction("lead-lan", "won")).rejects.toThrow("FORBIDDEN");

    await updateLeadStatusAction("lead-minh", "viewing", "Khách chốt lịch thứ 7");
    expect(mockState.storeData.leads[0].status).toBe("viewing");
    expect(mockState.storeData.auditLogs).toHaveLength(1);
  });

  it("allows moderators to moderate listings and resolve reports, but forbids toggling VIP or managing leads", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.moderator;
    await expect(toggleListingVipAction("4001")).rejects.toThrow("FORBIDDEN");
    await expect(updateLeadStatusAction("lead-minh", "won")).rejects.toThrow("FORBIDDEN");

    await moderateListingAction("4001", "rejected", "Thiếu ảnh pháp lý sổ hồng");
    expect(mockState.storeData.customListings[0].moderationStatus).toBe("rejected");
    expect(mockState.storeData.auditLogs).toHaveLength(1);
    expect(mockState.storeData.notifications).toHaveLength(1);

    await resolveReportAction("rpt-501", "removed", "Tin ảo đã gỡ");
    expect(mockState.storeData.reports[0].status).toBe("resolved");
    expect(mockState.storeData.auditLogs).toHaveLength(2);
  });

  it("allows admin to toggle VIP and manage any lead", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.admin;
    await toggleListingVipAction("4001");
    expect(mockState.storeData.customListings[0].tier).toBe("vip");

    await updateLeadStatusAction("lead-lan", "won");
    expect(mockState.storeData.leads[1].status).toBe("won");
    expect(mockState.storeData.auditLogs).toHaveLength(2);
  });
});

describe("Admin Portal Actions RBAC Enforcement (admin-actions.ts)", () => {
  const sampleProject = {
    name: "Dự án QA Test",
    developer: "AnCư Dev",
    status: "dang-ban-giao" as const,
    handover: "Q4/2027",
    scale: "2 tháp",
    priceFromPerM2: 85_000_000,
    address: "123 Nguyễn Huệ",
    ward: "Bến Nghé",
    citySlug: "ho-chi-minh",
    districtSlug: "quan-1",
    highlights: ["View sông"],
    description: "Dự án kiểm thử phân quyền.",
  };

  const sampleArticle = {
    slug: "bai-viet-qa",
    title: "Bài viết QA kiểm thử",
    category: "Pháp lý",
    readMinutes: 5,
    publishedAt: "2026-12-05",
    author: "QA",
    coverImage: "/images/listings/apt-living.jpg",
    excerpt: "Mô tả ngắn",
    status: "draft" as const,
    sections: [{ heading: "Mục 1", body: "Nội dung" }],
  };

  beforeEach(() => {
    mockState.currentUser = null;
    mockState.storeData.auditLogs = [];
    mockState.storeData.notifications = [];
    mockState.storeData.users[0].role = "user";
    mockState.storeData.users[0].locked = false;
    mockState.storeData.orders[0].status = "paid";
    mockState.storeData.orders[1].status = "pending";
    mockState.storeData.promoCodes[0].uses = 0;
    mockState.storeData.customListings[0].tier = "standard";
    mockState.storeData.customListings[0].moderationStatus = "pending";
    mockState.storeData.customListings[0].verified = false;
    mockState.storeData.customListings[0].archived = false;
    mockState.storeData.customListings[0].sold = false;
    mockState.storeData.listingOverrides = {};
    mockState.storeData.kycSubmissions[0].status = "pending";
    mockState.storeData.contactMessages[0].status = "open";
  });

  it("blocks unauthenticated callers from all admin actions with UNAUTHORIZED", async () => {
    await expect(adminUpdateListingAction("4001", { hidden: true })).rejects.toThrow("UNAUTHORIZED");
    await expect(adminBulkListingAction(["4001"], "approve")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminSaveProjectAction(sampleProject)).rejects.toThrow("UNAUTHORIZED");
    await expect(adminDeleteProjectAction("prj-1")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminSaveArticleAction(sampleArticle)).rejects.toThrow("UNAUTHORIZED");
    await expect(adminDeleteArticleAction("bai-viet-qa")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminUpdateUserRoleAction("usr-buyer", "agent")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminToggleUserLockAction("usr-buyer")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminReviewKycAction("kyc-201", "approved")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminConfirmOrderAction("ORD-PENDING-QR")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminRefundOrderAction("ORD-1")).rejects.toThrow("UNAUTHORIZED");
    await expect(
      adminUpdatePlanAction({
        id: "vip-7d",
        name: "VIP",
        tagline: "Tag",
        price: 199_000,
        period: "7 ngày",
        appliesToListing: true,
        features: [],
        active: true,
      }),
    ).rejects.toThrow("UNAUTHORIZED");
    await expect(
      adminSavePromoAction({ code: "TEST10", discountPercent: 10, active: true, uses: 0, maxUses: 10 }),
    ).rejects.toThrow("UNAUTHORIZED");
    await expect(adminTogglePromoAction("ANCU2026")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminReplyContactAction("ct-101", "replied", "Đã trả lời")).rejects.toThrow("UNAUTHORIZED");
    await expect(adminSaveSettingsAction(mockState.storeData.settings)).rejects.toThrow("UNAUTHORIZED");
  });

  it("blocks buyers and agents from all admin actions with FORBIDDEN", async () => {
    for (const actor of [DEMO_ACCOUNTS.buyer, DEMO_ACCOUNTS.agent]) {
      mockState.currentUser = actor;
      await expect(adminUpdateListingAction("4001", { hidden: true })).rejects.toThrow("FORBIDDEN");
      await expect(adminBulkListingAction(["4001"], "hide")).rejects.toThrow("FORBIDDEN");
      await expect(adminSaveProjectAction(sampleProject)).rejects.toThrow("FORBIDDEN");
      await expect(adminSaveArticleAction(sampleArticle)).rejects.toThrow("FORBIDDEN");
      await expect(adminReplyContactAction("ct-101", "replied")).rejects.toThrow("FORBIDDEN");
      await expect(adminUpdateUserRoleAction("usr-buyer", "admin")).rejects.toThrow("FORBIDDEN");
      await expect(adminConfirmOrderAction("ORD-PENDING-QR")).rejects.toThrow("FORBIDDEN");
      await expect(adminSaveSettingsAction(mockState.storeData.settings)).rejects.toThrow("FORBIDDEN");
    }
  });

  it("enforces Moderator scope: allows content/contact actions, forbids admin-only actions (VIP, users, KYC, orders, plans, settings)", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.moderator;

    // Forbidden for moderator
    await expect(adminUpdateListingAction("4001", { tier: "vip" })).rejects.toThrow("FORBIDDEN");
    await expect(adminBulkListingAction(["4001"], "vip")).rejects.toThrow("FORBIDDEN");
    await expect(adminUpdateUserRoleAction("usr-buyer", "agent")).rejects.toThrow("FORBIDDEN");
    await expect(adminToggleUserLockAction("usr-buyer")).rejects.toThrow("FORBIDDEN");
    await expect(adminReviewKycAction("kyc-201", "approved")).rejects.toThrow("FORBIDDEN");
    await expect(adminConfirmOrderAction("ORD-PENDING-QR")).rejects.toThrow("FORBIDDEN");
    await expect(adminRefundOrderAction("ORD-1")).rejects.toThrow("FORBIDDEN");
    await expect(adminTogglePromoAction("ANCU2026")).rejects.toThrow("FORBIDDEN");
    await expect(adminSaveSettingsAction(mockState.storeData.settings)).rejects.toThrow("FORBIDDEN");

    // Allowed for moderator
    const hideRes = await adminUpdateListingAction("4001", { hidden: true });
    expect(hideRes.ok).toBe(true);
    const contactRes = await adminReplyContactAction("ct-101", "replied", "Đã phản hồi qua điện thoại");
    expect(contactRes.ok).toBe(true);
    expect(mockState.storeData.auditLogs.length).toBeGreaterThanOrEqual(2);
  });

  it("allows Admin full control while blocking self-demotion and self-lockout", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.admin;

    const selfDemote = await adminUpdateUserRoleAction(DEMO_ACCOUNTS.admin.id, "user");
    expect(selfDemote.ok).toBe(false);
    const selfLock = await adminToggleUserLockAction(DEMO_ACCOUNTS.admin.id);
    expect(selfLock.ok).toBe(false);

    const roleRes = await adminUpdateUserRoleAction("usr-buyer", "agent");
    expect(roleRes.ok).toBe(true);
    expect(mockState.storeData.users[0].role).toBe("agent");

    const kycRes = await adminReviewKycAction("kyc-201", "approved", "Hồ sơ hợp lệ");
    expect(kycRes.ok).toBe(true);
    expect(mockState.storeData.kycSubmissions[0].status).toBe("approved");

    // Pending orders cannot be refunded before payment confirmation
    const refundPending = await adminRefundOrderAction("ORD-PENDING-QR");
    expect(refundPending.ok).toBe(false);

    // Admin confirms pending VietQR order for an already-active listing -> paid, providerRef set, promo uses++, tier -> vip (without forging verified)
    mockState.storeData.customListings[0].moderationStatus = "active";
    const confirmRes = await adminConfirmOrderAction("ORD-PENDING-QR", "TCB-FT261206");
    expect(confirmRes.ok).toBe(true);
    expect(confirmRes.data?.status).toBe("paid");
    expect(confirmRes.data?.providerRef).toBe("TCB-FT261206");
    expect(confirmRes.data?.paidAt).toBeTruthy();
    expect(mockState.storeData.orders[1].status).toBe("paid");
    expect(mockState.storeData.customListings[0].tier).toBe("vip");
    expect(mockState.storeData.customListings[0].moderationStatus).toBe("active");
    expect(mockState.storeData.customListings[0].verified).toBe(false);
    expect(mockState.storeData.promoCodes[0].uses).toBe(1);

    // Re-confirming an already paid order fails cleanly
    const reconfirm = await adminConfirmOrderAction("ORD-PENDING-QR");
    expect(reconfirm.ok).toBe(false);

    const refundRes = await adminRefundOrderAction("ORD-1", "Đối soát hoàn phí");
    expect(refundRes.ok).toBe(true);
    expect(mockState.storeData.orders[0].status).toBe("refunded");
  });
});

describe("Account Portal Actions Auth & Ownership Enforcement (account-actions.ts)", () => {
  beforeEach(() => {
    mockState.currentUser = null;
    mockState.storeData.auditLogs = [];
    mockState.storeData.customListings[0].ownerId = "ag-minh";
  });

  it("blocks unauthenticated callers from all account actions with UNAUTHORIZED", async () => {
    const fd = new FormData();
    fd.set("name", "Test User");
    fd.set("cccd", "079200012345");

    await expect(updateProfileAction(fd)).rejects.toThrow("UNAUTHORIZED");
    await expect(submitKycApplicationAction(fd)).rejects.toThrow("UNAUTHORIZED");
    await expect(updateMyListingAction("4001", { action: "renew" })).rejects.toThrow("UNAUTHORIZED");
    await expect(markAllNotificationsReadAction()).rejects.toThrow("UNAUTHORIZED");
    await expect(syncUserLocalDataAction({ favorites: [], priceWatches: [], savedSearches: [] })).rejects.toThrow(
      "UNAUTHORIZED",
    );
    await expect(exportPersonalDataAction()).rejects.toThrow("UNAUTHORIZED");
    await expect(deleteMyAccountAction()).rejects.toThrow("UNAUTHORIZED");
  });

  it("prevents non-owner users from mutating another user's listing (FORBIDDEN) while allowing owner & admin", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.buyer; // usr-buyer != ag-minh
    await expect(updateMyListingAction("4001", { action: "hide" })).rejects.toThrow("FORBIDDEN");
    await expect(updateMyListingAction("4001", { action: "delete" })).rejects.toThrow("FORBIDDEN");

    mockState.currentUser = DEMO_ACCOUNTS.agent; // owner = ag-minh
    const renewRes = await updateMyListingAction("4001", { action: "renew" });
    expect(renewRes.ok).toBe(true);

    const exportRes = await exportPersonalDataAction();
    expect(exportRes.ok).toBe(true);
    expect(exportRes.filename).toContain(DEMO_ACCOUNTS.agent.id);
    expect(JSON.parse(exportRes.json)).toMatchObject({ platform: "AnCư PropTech" });
  });
});

describe("Proxy Route Protection, Rate Limiting & HTTP 503 Maintenance Mode (proxy.ts)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockState.storeData.settings.maintenanceMode = false;
    mockState.storeData.revokedSids = [];
    mockState.storeData.revokedBefore = {};
    const adminRec = mockState.storeData.users.find((u) => u.id === "usr-admin");
    if (adminRec) {
      adminRec.locked = false;
      adminRec.role = "admin";
    }
  });

  it("redirects unauthenticated requests to /admin, /tai-khoan, /quan-ly, /tin-nhan, /dang-tin with encoded ?next=", () => {
    for (const path of [
      "/admin",
      "/admin/tin-dang?status=pending",
      "/tai-khoan/tin-cua-toi",
      "/quan-ly",
      "/tin-nhan",
      "/tin-nhan?listing=test-1001",
      "/dang-tin",
      "/dang-tin/4001/sua",
    ]) {
      const req = new NextRequest(`http://localhost:3000${path}`);
      const res = proxy(req);
      expect(res.status).toBe(307);
      const location = new URL(res.headers.get("location")!);
      expect(location.pathname).toBe("/dang-nhap");
      expect(location.searchParams.get("next")).toBe(path);
    }
  });

  it("allows protected routes through when session cookie is present", () => {
    for (const path of ["/admin/tin-dang", "/tin-nhan", "/dang-tin"]) {
      const req = new NextRequest(`http://localhost:3000${path}`, {
        headers: { cookie: `${SESSION_COOKIE}=signed-token` },
      });
      const res = proxy(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    }
  });

  it("attaches X-RateLimit headers and only trusts X-Forwarded-For when TRUST_PROXY=1", () => {
    vi.stubEnv("TRUST_PROXY", "");
    const firstSpoof = proxy(
      new NextRequest("http://localhost:3000/api/suggest", {
        headers: { "x-forwarded-for": "10.99.0.10" },
      }),
    );
    const secondSpoof = proxy(
      new NextRequest("http://localhost:3000/api/suggest", {
        headers: { "x-forwarded-for": "10.99.0.20" },
      }),
    );
    expect(firstSpoof.status).toBe(200);
    expect(firstSpoof.headers.get("x-ratelimit-limit")).toBe("120");
    // Without TRUST_PROXY, both requests share the same direct-local bucket
    expect(Number(secondSpoof.headers.get("x-ratelimit-remaining"))).toBe(
      Number(firstSpoof.headers.get("x-ratelimit-remaining")) - 1,
    );

    // With TRUST_PROXY=1, distinct client IPs receive independent buckets
    vi.stubEnv("TRUST_PROXY", "1");
    const trustedA = proxy(
      new NextRequest("http://localhost:3000/api/health", {
        headers: { "x-forwarded-for": "203.0.113.10" },
      }),
    );
    const trustedB = proxy(
      new NextRequest("http://localhost:3000/api/health", {
        headers: { "x-forwarded-for": "203.0.113.20" },
      }),
    );
    expect(trustedA.headers.get("x-ratelimit-remaining")).toBe("119");
    expect(trustedB.headers.get("x-ratelimit-remaining")).toBe("119");
  });

  it("enforces real HTTP 503 + Retry-After: 3600 in Maintenance Mode while allowing allowlisted routes and valid Admin bypass", async () => {
    mockState.storeData.settings.maintenanceMode = true;

    // 1. Anonymous visitor hitting public page -> direct HTTP 503 branded HTML + Retry-After + no-store (never NextResponse.rewrite)
    const guestHome = proxy(new NextRequest("http://localhost:3000/"));
    expect(guestHome.status).toBe(503);
    expect(guestHome.headers.get("retry-after")).toBe("3600");
    expect(guestHome.headers.get("cache-control")).toBe("no-store");
    expect(guestHome.headers.get("content-type")).toContain("text/html");
    expect(guestHome.headers.get("x-middleware-rewrite")).toBeNull();
    const guestHomeHtml = await guestHome.text();
    expect(guestHomeHtml).toContain('role="alertdialog"');
    expect(guestHomeHtml).toContain("Sàn AnCư đang nâng cấp định kỳ");
    expect(guestHomeHtml).toContain("1900 6868");
    expect(guestHomeHtml).toContain("/dang-nhap?next=/admin");
    expect(guestHomeHtml).toContain("Đăng nhập Quản trị viên");

    const guestSearch = proxy(new NextRequest("http://localhost:3000/tim-kiem?q=quan+7"));
    expect(guestSearch.status).toBe(503);
    expect(guestSearch.headers.get("retry-after")).toBe("3600");
    expect(guestSearch.headers.get("cache-control")).toBe("no-store");
    expect(guestSearch.headers.get("x-middleware-rewrite")).toBeNull();

    // 2. Anonymous visitor hitting non-allowlisted API -> 503 JSON + Retry-After
    const guestApi = proxy(new NextRequest("http://localhost:3000/api/listings"));
    expect(guestApi.status).toBe(503);
    expect(guestApi.headers.get("retry-after")).toBe("3600");
    await expect(guestApi.json()).resolves.toEqual({ error: "Hệ thống đang bảo trì" });

    // 3. Allowlisted routes stay reachable without admin cookie
    expect(proxy(new NextRequest("http://localhost:3000/bao-tri")).status).toBe(200);
    expect(proxy(new NextRequest("http://localhost:3000/dang-nhap")).status).toBe(200);
    expect(proxy(new NextRequest("http://localhost:3000/api/health")).status).toBe(200);
    expect(proxy(new NextRequest("http://localhost:3000/api/auth/passkey/login-options")).status).toBe(200);
    expect(proxy(new NextRequest("http://localhost:3000/api/payments/vnpay/ipn")).status).toBe(200);
    expect(proxy(new NextRequest("http://localhost:3000/api/payments/momo/ipn")).status).toBe(200);

    // 4. Non-admin sessions (buyer / moderator) still receive HTTP 503
    const modCookie = encodeSession(DEMO_ACCOUNTS.moderator);
    const modHome = proxy(
      new NextRequest("http://localhost:3000/", {
        headers: { cookie: `${SESSION_COOKIE}=${modCookie}` },
      }),
    );
    expect(modHome.status).toBe(503);

    // 5. Valid active Admin session bypasses 503 on both pages and APIs
    const adminToken = encodeSession(DEMO_ACCOUNTS.admin);
    const adminHome = proxy(
      new NextRequest("http://localhost:3000/", {
        headers: { cookie: `${SESSION_COOKIE}=${adminToken}` },
      }),
    );
    expect(adminHome.status).toBe(200);
    const adminApi = proxy(
      new NextRequest("http://localhost:3000/api/listings", {
        headers: { cookie: `${SESSION_COOKIE}=${adminToken}` },
      }),
    );
    expect(adminApi.status).toBe(200);

    // 6. Revoked or locked admin session does NOT bypass maintenance mode
    const decodedAdmin = decodeSession(adminToken);
    mockState.storeData.revokedSids = [decodedAdmin!.sid!];
    const revokedAdminHome = proxy(
      new NextRequest("http://localhost:3000/", {
        headers: { cookie: `${SESSION_COOKIE}=${adminToken}` },
      }),
    );
    expect(revokedAdminHome.status).toBe(503);
  });
});

describe("Production Auth Hardening & Demo Flag (auth.ts & auth-actions.ts)", () => {
  const origEnv = {
    NODE_ENV: process.env.NODE_ENV,
    ENABLE_DEMO_LOGIN: process.env.ENABLE_DEMO_LOGIN,
    AUTH_SECRET: process.env.AUTH_SECRET,
    NEXT_PHASE: process.env.NEXT_PHASE,
  };

  beforeEach(() => {
    resetActionRateLimits();
    mockState.storeData.otpChallenges = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetActionRateLimits();
    if (origEnv.ENABLE_DEMO_LOGIN === undefined) delete process.env.ENABLE_DEMO_LOGIN;
    else process.env.ENABLE_DEMO_LOGIN = origEnv.ENABLE_DEMO_LOGIN;
    if (origEnv.AUTH_SECRET === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = origEnv.AUTH_SECRET;
    if (origEnv.NEXT_PHASE === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = origEnv.NEXT_PHASE;
  });

  it("evaluates isDemoLoginEnabled() across ENABLE_DEMO_LOGIN and NODE_ENV", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "");
    expect(isDemoLoginEnabled()).toBe(false);

    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    expect(isDemoLoginEnabled()).toBe(true);

    vi.stubEnv("ENABLE_DEMO_LOGIN", "true");
    expect(isDemoLoginEnabled()).toBe(true);

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    expect(isDemoLoginEnabled()).toBe(false);

    vi.stubEnv("ENABLE_DEMO_LOGIN", "false");
    expect(isDemoLoginEnabled()).toBe(false);
  });

  it("throws CRITICAL error in production runtime when AUTH_SECRET is missing or <16 chars, except during build phase", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => getAuthSecret()).toThrow(/CRITICAL: AUTH_SECRET/);
    expect(() => encodeSession(DEMO_ACCOUNTS.buyer)).toThrow(/CRITICAL: AUTH_SECRET/);

    vi.stubEnv("AUTH_SECRET", "too-short-123");
    expect(() => getAuthSecret()).toThrow(/CRITICAL: AUTH_SECRET/);

    // Allowed during static next build phase
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(getAuthSecret()).toBe("ancu-dev-session-secret-2026-vietnam-proptech");

    // Valid production secret (>= 16 chars)
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("AUTH_SECRET", "prod-strong-secret-key-2026-ancu");
    expect(getAuthSecret()).toBe("prod-strong-secret-key-2026-ancu");
    const token = encodeSession(DEMO_ACCOUNTS.admin);
    expect(decodeSession(token)).toMatchObject({ id: "usr-admin", role: "admin" });
  });

  it("blocks demo account, demo passkey, and static OTP 123456 when demo login is disabled", async () => {
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");

    const demoRes = await loginDemoAccountAction("admin");
    expect(demoRes.ok).toBe(false);
    expect(demoRes.error).toContain("Production");

    const passkeyRes = await loginWithPasskeyDemoAction();
    expect(passkeyRes.ok).toBe(false);
    expect(passkeyRes.error).toContain("Production");

    const otpFd = new FormData();
    otpFd.set("phone", "0909123456");
    otpFd.set("otp", "123456");
    const otpRes = await loginWithOtpAction(otpFd);
    expect(otpRes.ok).toBe(false);
    expect(otpRes.error).toContain("Chưa cấu hình cổng SMS OTP");
  });

  it("enforces OTP login rate limit (10 attempts/min) when demo login is enabled", async () => {
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");

    const badFd = new FormData();
    badFd.set("phone", "0909123456");
    badFd.set("otp", "000000");

    for (let i = 0; i < 10; i++) {
      const res = await loginWithOtpAction(badFd);
      expect(res.ok).toBe(false);
      expect(res.error).toContain("Mã OTP không đúng");
    }

    const eleventh = await loginWithOtpAction(badFd);
    expect(eleventh.ok).toBe(false);
    expect(eleventh.error).toContain("Quá nhiều lần thử");
  });

  it("issues single-use cryptographic OTP via requestOtpAction (rate-limited 3/min) and hides devCode when demo login is off", async () => {
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    const prodIssued = await requestOtpAction("0909 111 222");
    expect(prodIssued.ok).toBe(true);
    expect(prodIssued.devCode).toBeUndefined();
    expect(mockState.storeData.otpChallenges).toHaveLength(1);

    resetActionRateLimits();
    mockState.storeData.otpChallenges = [];
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");

    const issued = await requestOtpAction("0909 333 444");
    expect(issued.ok).toBe(true);
    expect(issued.devCode).toMatch(/^\d{6}$/);

    // Verify login succeeds once with the issued CSPRNG code
    const validFd = new FormData();
    validFd.set("phone", "0909333444");
    validFd.set("otp", issued.devCode!);
    const loginRes = await loginWithOtpAction(validFd);
    expect(loginRes.ok).toBe(true);

    // Replaying the same OTP fails (consumed on first verification)
    const replayRes = await loginWithOtpAction(validFd);
    expect(replayRes.ok).toBe(false);

    // Rate-limit requestOtpAction to 3 calls/min
    expect((await requestOtpAction("0909 333 444")).ok).toBe(true);
    expect((await requestOtpAction("0909 333 444")).ok).toBe(true);
    const fourth = await requestOtpAction("0909 333 444");
    expect(fourth.ok).toBe(false);
    expect(fourth.error).toContain("quá nhanh");
  });

  it("fails loud in production when no real SMS OTP provider (Zalo ZNS / eSMS) is configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("ZALO_ZNS_TOKEN", "");
    vi.stubEnv("ESMS_API_KEY", "");
    vi.stubEnv("ESMS_SECRET_KEY", "");

    const res = await requestOtpAction("0909 444 555");
    expect(res.ok).toBe(false);
    expect(res.provider).toBe("console");
    expect(res.error).toContain("Production");
    expect(mockState.storeData.otpChallenges).toHaveLength(0);
  });
});

describe("Server Action Rate Limits, Auth & Auto-Moderation (action-rate-limit.ts & actions.ts)", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.notifications = [];
    mockState.storeData.mediaHashes = {};
    mockState.storeData.settings.autoApproveMinScore = 90;
    mockState.storeData.settings.bannedKeywords = ["cam kết lợi nhuận", "lãi suất 100%"];
  });

  it("enforces checkActionRateLimit & assertActionRateLimit per action bucket", async () => {
    expect(await checkActionRateLimit("qa-bucket", 2)).toEqual({ allowed: true, remaining: 1 });
    expect(await checkActionRateLimit("qa-bucket", 2)).toEqual({ allowed: true, remaining: 0 });
    expect(await checkActionRateLimit("qa-bucket", 2)).toEqual({ allowed: false, remaining: 0 });
    await expect(assertActionRateLimit("qa-bucket", 2)).rejects.toThrow("RATE_LIMITED");

    resetActionRateLimits();
    await expect(assertActionRateLimit("qa-bucket", 2)).resolves.toBeUndefined();
  });

  it("requires authentication for createListingAction and enforces AI auto-approval, banned keywords & mediaHashes", async () => {
    const cleanFd = new FormData();
    cleanFd.set("transaction", "ban");
    cleanFd.set("propertyType", "can-ho");
    cleanFd.set("city", "ho-chi-minh");
    cleanFd.set("district", "thu-duc");
    cleanFd.set("streetAddress", "12 Nguyễn Cơ Thạch, Phường An Lợi Đông");
    cleanFd.set("title", "Bán căn hộ 2PN 95m² tại Thủ Đức, view sông Sài Gòn thoáng mát");
    cleanFd.set(
      "description",
      "Căn góc tầng cao ban công hướng Đông Nam, nội thất hoàn thiện hiện đại, pháp lý sổ hồng lâu dài sẵn sàng công chứng trong ngày.",
    );
    cleanFd.set("area", "95");
    cleanFd.set("price", "10.6");
    cleanFd.set("bedrooms", "2");
    cleanFd.set(
      "uploadedUrls",
      JSON.stringify(["/uploads/a1.webp", "/uploads/a2.webp", "/uploads/a3.webp", "https://evil.com/x.jpg"]),
    );
    cleanFd.set(
      "uploadedHashes",
      JSON.stringify([
        { url: "/uploads/a1.webp", pHash: "0011223344556677" },
        { url: "/uploads/a2.webp", pHash: "8899aabbccddeeff" },
      ]),
    );

    // Unauthenticated rejected
    await expect(createListingAction(cleanFd)).rejects.toThrow("UNAUTHORIZED");

    // Authenticated clean high-score listing -> AI auto-approved ("active")
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const prevCount = mockState.storeData.customListings.length;
    const approved = await createListingAction(cleanFd);
    expect(approved.ok).toBe(true);
    expect(approved.moderationStatus).toBe("active");
    expect(mockState.storeData.customListings).toHaveLength(prevCount + 1);
    const saved = mockState.storeData.customListings[0];
    expect(saved.verified).toBe(true);
    expect(saved.images).toEqual(["/uploads/a1.webp", "/uploads/a2.webp", "/uploads/a3.webp"]);
    expect(mockState.storeData.mediaHashes["0011223344556677"]).toMatchObject({
      listingId: approved.id,
      url: "/uploads/a1.webp",
    });

    // Listing containing banned keyword -> forced into "pending" moderation queue
    const bannedFd = new FormData();
    for (const [k, v] of cleanFd.entries()) bannedFd.set(k, v);
    bannedFd.set(
      "description",
      "Căn góc tầng cao ban công hướng Đông Nam, chủ nhà cam kết lợi nhuận cao mỗi năm, sổ hồng lâu dài sẵn sàng công chứng.",
    );
    const flagged = await createListingAction(bannedFd);
    expect(flagged.ok).toBe(true);
    expect(flagged.moderationStatus).toBe("pending");
    expect(mockState.storeData.customListings[0].verified).toBe(false);
  });

  it("rate-limits public/sensitive Server Actions (submitViewingLead, reportListingAction, createOrderAction)", async () => {
    const leadFd = new FormData();
    leadFd.set("name", "Khách Test");
    leadFd.set("phone", "0901234567");
    leadFd.set("date", "2026-12-20");

    for (let i = 0; i < 15; i++) {
      expect((await submitViewingLead(leadFd)).ok).toBe(true);
    }
    const blockedLead = await submitViewingLead(leadFd);
    expect(blockedLead.ok).toBe(false);

    for (let i = 0; i < 10; i++) {
      const r = await reportListingAction({
        listingId: "1001",
        listingSlug: "test-1001",
        listingTitle: "Tin 1001",
        reason: "Tin trùng lặp",
      });
      expect(r.ok).toBe(true);
    }
    const blockedReport = await reportListingAction({
      listingId: "1001",
      listingSlug: "test-1001",
      listingTitle: "Tin 1001",
      reason: "Tin trùng lặp",
    });
    expect(blockedReport.ok).toBe(false);

    mockState.currentUser = DEMO_ACCOUNTS.agent;
    for (let i = 0; i < 15; i++) {
      const o = await createOrderAction({
        planId: "vip-7d",
        provider: "vietqr",
      });
      expect(o.ok).toBe(true);
      expect(o.status).toBe("pending");
    }
    const blockedOrder = await createOrderAction({
      planId: "vip-7d",
      provider: "vietqr",
    });
    expect(blockedOrder.ok).toBe(false);
  });

  it("enforces P0 server-authoritative pricing, auth requirement, pending-only orders & prod gateway guard in createOrderAction", async () => {
    mockState.storeData.orders = mockState.storeData.orders.slice(0, 2);
    const listing4001 = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    listing4001.tier = "standard";
    listing4001.moderationStatus = "pending";
    listing4001.archived = false;
    listing4001.sold = false;
    listing4001.verified = false;
    mockState.storeData.listingOverrides = {};

    // 1. Unauthenticated caller is rejected with requiresAuth
    mockState.currentUser = null;
    const unauth = await createOrderAction({
      planId: "vip-7d",
      amount: 1,
      provider: "vnpay",
      listingId: "4001",
    });
    expect(unauth).toMatchObject({ ok: false, orderId: "", requiresAuth: true });
    expect(mockState.storeData.orders).toHaveLength(2);

    // 1b. Pending listing cannot be upgraded to VIP before moderation approval
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    vi.stubEnv("ENABLE_DEMO_LOGIN", "1");
    vi.stubEnv("VNPAY_TMN_CODE", "");
    vi.stubEnv("VNPAY_HASH_SECRET", "");
    const pendingBlocked = await createOrderAction({
      planId: "vip-7d",
      provider: "vnpay",
      listingId: "4001",
    });
    expect(pendingBlocked.ok).toBe(false);
    expect(pendingBlocked.orderId).toBe("");

    // 2. Authenticated caller passing tampered client amount (1 VND) on an ACTIVE listing gets server-authoritative plan price & pending-only status
    listing4001.moderationStatus = "active";

    const simOrder = await createOrderAction({
      planId: "vip-7d",
      planName: "Gói Giả 1đ",
      amount: 1, // tampered client amount MUST be ignored
      provider: "vnpay",
      listingId: "4001",
    });
    expect(simOrder.ok).toBe(true);
    expect(simOrder.status).toBe("pending");
    expect(simOrder.amount).toBe(199_000);
    expect(simOrder.providerMode).toBe("simulator");
    expect(simOrder.checkoutUrl).toBe(`/thanh-toan/sandbox/${simOrder.orderId}`);

    const persistedSim = mockState.storeData.orders.find((o) => o.id === simOrder.orderId);
    expect(persistedSim).toMatchObject({
      id: simOrder.orderId,
      planId: "vip-7d",
      amount: 199_000,
      status: "pending",
      buyerId: DEMO_ACCOUNTS.agent.id,
      listingId: "4001",
    });
    // Listing MUST NOT be upgraded to VIP until IPN or Admin confirmation
    expect(listing4001.tier).toBe("standard");
    expect(listing4001.moderationStatus).toBe("active");

    // 3. Server-side promo code discount calculation & invalid/free/inactive plan rejections
    const promoOrder = await createOrderAction({
      planId: "vip-7d",
      amount: 0, // tampered
      provider: "vietqr",
      promoCode: "ancu2026",
    });
    expect(promoOrder.ok).toBe(true);
    expect(promoOrder.amount).toBe(169_150);
    expect(promoOrder.providerMode).toBe("manual");
    expect(promoOrder.checkoutUrl).toBe(
      `/thanh-toan/ket-qua?orderId=${promoOrder.orderId}&status=pending&provider=vietqr`,
    );

    expect((await createOrderAction({ planId: "vip-7d", provider: "vietqr", promoCode: "INVALID" })).ok).toBe(false);
    expect((await createOrderAction({ planId: "standard-free", provider: "vietqr" })).ok).toBe(false);
    expect((await createOrderAction({ planId: "legacy-inactive", provider: "vietqr" })).ok).toBe(false);

    // 4. Configured VNPay keys produce a real signed VNPay checkout URL
    vi.stubEnv("VNPAY_TMN_CODE", "ANCU_TMN");
    vi.stubEnv("VNPAY_HASH_SECRET", "VNPAY_REAL_SECRET_2026");
    const vnpOrder = await createOrderAction({
      planId: "diamond-15d",
      provider: "vnpay",
      listingId: "4001",
    });
    expect(vnpOrder.ok).toBe(true);
    expect(vnpOrder.providerMode).toBe("sandbox");
    expect(vnpOrder.checkoutUrl).toContain("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?");
    const parsedVnp = new URL(vnpOrder.checkoutUrl!);
    expect(parsedVnp.searchParams.get("vnp_Amount")).toBe("49900000");
    expect(verifyVnPaySignature(parsedVnp.searchParams, "VNPAY_REAL_SECRET_2026")).toBe(true);

    // 5. Production without gateway keys & without simulator rejects VNPay/MoMo, while VietQR remains available
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "0");
    vi.stubEnv("PAYMENT_SANDBOX_SIMULATOR", "0");
    vi.stubEnv("VNPAY_TMN_CODE", "");
    vi.stubEnv("VNPAY_HASH_SECRET", "");
    vi.stubEnv("MOMO_PARTNER_CODE", "");
    vi.stubEnv("MOMO_ACCESS_KEY", "");
    vi.stubEnv("MOMO_SECRET_KEY", "");

    const prodVnPay = await createOrderAction({ planId: "vip-7d", provider: "vnpay" });
    expect(prodVnPay.ok).toBe(false);
    expect(prodVnPay.error).toContain("VietQR");

    const prodMoMo = await createOrderAction({ planId: "vip-7d", provider: "momo" });
    expect(prodMoMo.ok).toBe(false);

    const prodVietQr = await createOrderAction({ planId: "vip-7d", provider: "vietqr" });
    expect(prodVietQr.ok).toBe(true);
    expect(prodVietQr.status).toBe("pending");
    expect(prodVietQr.providerMode).toBe("manual");

    vi.unstubAllEnvs();
  });

  it("blocks VIP moderation bypass in createOrderAction & settlePaidOrder (never auto-publishes pending/rejected/archived/hidden listings or forges verified)", async () => {
    resetActionRateLimits();
    const target = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    target.ownerId = "ag-minh";
    target.tier = "standard";
    target.verified = false;
    target.archived = false;
    target.sold = false;
    mockState.storeData.listingOverrides = {};

    // 1. createOrderAction rejects pending, rejected, draft, archived, sold & hidden listings for both owner and admin
    const disallowedStates: Array<() => void> = [
      () => {
        target.moderationStatus = "pending";
        target.archived = false;
        target.sold = false;
        mockState.storeData.listingOverrides = {};
      },
      () => {
        target.moderationStatus = "rejected";
        target.archived = false;
        target.sold = false;
        mockState.storeData.listingOverrides = {};
      },
      () => {
        target.moderationStatus = "draft";
        target.archived = false;
        target.sold = false;
        mockState.storeData.listingOverrides = {};
      },
      () => {
        target.moderationStatus = "active";
        target.archived = true;
        target.sold = false;
        mockState.storeData.listingOverrides = {};
      },
      () => {
        target.moderationStatus = "active";
        target.archived = false;
        target.sold = true;
        mockState.storeData.listingOverrides = {};
      },
      () => {
        target.moderationStatus = "active";
        target.archived = false;
        target.sold = false;
        mockState.storeData.listingOverrides = { "4001": { hidden: true } };
      },
    ];

    for (const applyState of disallowedStates) {
      applyState();
      resetActionRateLimits();
      mockState.currentUser = DEMO_ACCOUNTS.agent;
      expect((await createOrderAction({ planId: "vip-7d", provider: "vietqr", listingId: "4001" })).ok).toBe(false);
      mockState.currentUser = DEMO_ACCOUNTS.admin;
      expect((await createOrderAction({ planId: "vip-7d", provider: "vietqr", listingId: "4001" })).ok).toBe(false);
    }

    // 2. Ownership check: non-owner cannot create VIP order for another user's active listing; owner & admin can
    target.moderationStatus = "active";
    target.archived = false;
    target.sold = false;
    mockState.storeData.listingOverrides = {};
    resetActionRateLimits();

    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    const otherUserRes = await createOrderAction({ planId: "vip-7d", provider: "vietqr", listingId: "4001" });
    expect(otherUserRes.ok).toBe(false);
    expect(otherUserRes.error).toContain("không có quyền");

    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const ownerRes = await createOrderAction({ planId: "vip-7d", provider: "vietqr", listingId: "4001" });
    expect(ownerRes.ok).toBe(true);

    // 3. Regression guard: settlePaidOrder() MUST NOT auto-publish a pending/rejected/archived/hidden listing or forge verified:true
    for (const statusCase of ["pending", "rejected", "archived", "hidden"] as const) {
      const current = mockState.storeData.customListings.find((l) => l.id === "4001")!;
      current.tier = "standard";
      current.verified = false;
      current.archived = statusCase === "archived";
      current.sold = false;
      current.moderationStatus =
        statusCase === "pending" ? "pending" : statusCase === "rejected" ? "rejected" : "active";
      mockState.storeData.listingOverrides = statusCase === "hidden" ? { "4001": { hidden: true } } : {};

      const ordId = `ORD-BYPASS-${statusCase.toUpperCase()}`;
      mockState.storeData.orders.unshift({
        id: ordId,
        planId: "vip-7d",
        planName: "VIP Nổi bật (7 ngày)",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        listingId: "4001",
        listingTitle: current.title,
        provider: "vnpay",
        amount: 199_000,
        status: "pending",
        createdAt: "2026-12-07T00:00:00.000Z",
      });

      const settled = await settlePaidOrder({
        orderId: ordId,
        expectedAmountVnd: 199_000,
        provider: "vnpay",
        providerRef: `SIM-${ordId}`,
      });
      const afterBypass = mockState.storeData.customListings.find((l) => l.id === "4001")!;
      expect(settled.outcome).toBe("settled");
      expect(afterBypass.tier).toBe("standard");
      expect(afterBypass.verified).toBe(false);
      if (statusCase === "pending") expect(afterBypass.moderationStatus).toBe("pending");
      if (statusCase === "rejected") expect(afterBypass.moderationStatus).toBe("rejected");
      if (statusCase === "archived") expect(afterBypass.archived).toBe(true);
      if (statusCase === "hidden") expect(mockState.storeData.listingOverrides["4001"]?.hidden).toBe(true);
    }

    // 4. Active listing upgrades ONLY tier -> "vip" without forging verified -> true
    const beforeActive = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    beforeActive.tier = "standard";
    beforeActive.moderationStatus = "active";
    beforeActive.archived = false;
    beforeActive.sold = false;
    beforeActive.verified = false;
    mockState.storeData.listingOverrides = {};
    mockState.storeData.orders.unshift({
      id: "ORD-ACTIVE-VIP",
      planId: "vip-7d",
      planName: "VIP Nổi bật (7 ngày)",
      buyerId: "ag-minh",
      buyerName: "Nguyễn Hoàng Minh",
      listingId: "4001",
      listingTitle: beforeActive.title,
      provider: "vnpay",
      amount: 199_000,
      status: "pending",
      createdAt: "2026-12-07T00:05:00.000Z",
    });

    const activeSettled = await settlePaidOrder({
      orderId: "ORD-ACTIVE-VIP",
      expectedAmountVnd: 199_000,
      provider: "vnpay",
      providerRef: "SIM-ACTIVE-VIP",
    });
    const afterActive = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    expect(activeSettled.outcome).toBe("settled");
    expect(afterActive.tier).toBe("vip");
    expect(afterActive.moderationStatus).toBe("active");
    expect(afterActive.verified).toBe(false);
  });
});

describe("Private Scoped Chat Actions (chat-actions.ts)", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.conversations = [
      {
        id: "conv-1001",
        listingId: "1001",
        listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
        listingTitle: "Căn hộ 2PN view sông Sài Gòn",
        listingPrice: "12,5 tỷ",
        listingImage: "/images/listings/apt-living.jpg",
        buyerId: "usr-buyer",
        agentId: "ag-minh",
        agentName: "Nguyễn Hoàng Minh",
        aiAutoReply: true,
        updatedAt: "2026-12-05T08:15:00.000Z",
        messages: [
          {
            id: "msg-1",
            sender: "ai-agent",
            senderName: "Trợ lý AI của Nguyễn Hoàng Minh",
            body: "Xin chào!",
            createdAt: "2026-12-05T08:15:00.000Z",
          },
        ],
      },
    ];
  });

  it("blocks unauthenticated callers on all chat actions with UNAUTHORIZED", async () => {
    await expect(
      startConversationAction("can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001"),
    ).rejects.toThrow("UNAUTHORIZED");
    await expect(sendChatMessageAction({ conversationId: "conv-1001", body: "Alo" })).rejects.toThrow("UNAUTHORIZED");
    await expect(toggleAiAutoReplyAction("conv-1001")).rejects.toThrow("UNAUTHORIZED");
  });

  it("prevents non-participants from reading/sending into private conversations and restricts AI toggle to agent/admin", async () => {
    const intruder: SessionUser = {
      id: "usr-intruder",
      name: "Người lạ",
      phone: "0911 000 999",
      role: "user",
      verified: false,
    };
    mockState.currentUser = intruder;

    // Intruder cannot send message into usr-buyer <-> ag-minh conversation
    const sendBlocked = await sendChatMessageAction({ conversationId: "conv-1001", body: "Xem trộm hội thoại" });
    expect(sendBlocked.ok).toBe(false);
    expect(mockState.storeData.conversations[0].messages).toHaveLength(1);

    // Intruder starting conversation on same listing gets their OWN isolated thread
    const ownConv = await startConversationAction(
      "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
    );
    expect(ownConv?.id).toBe("conv-1001-usr-intruder");
    expect(ownConv?.buyerId).toBe("usr-intruder");

    // Buyer cannot toggle the agent's AI auto-responder
    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    await expect(toggleAiAutoReplyAction("conv-1001")).rejects.toThrow("FORBIDDEN");

    // Buyer CAN send message and receives AI auto-reply
    const buyerSend = await sendChatMessageAction({
      conversationId: "conv-1001",
      body: "Căn này sổ hồng công chứng ngay được không?",
    });
    expect(buyerSend.ok).toBe(true);
    expect(buyerSend.messages).toHaveLength(3); // initial + buyer + ai-agent
    expect(buyerSend.messages?.[1].sender).toBe("buyer");
    expect(buyerSend.messages?.[2].sender).toBe("ai-agent");

    // Owning agent CAN reply directly (sender="agent", no self AI loop) and toggle AI auto-reply
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const agentSend = await sendChatMessageAction({
      conversationId: "conv-1001",
      body: "Sổ hồng cầm tay sẵn sàng công chứng anh nhé!",
    });
    expect(agentSend.ok).toBe(true);
    expect(agentSend.messages).toHaveLength(4);
    expect(agentSend.messages?.[3].sender).toBe("agent");

    const toggleRes = await toggleAiAutoReplyAction("conv-1001");
    expect(toggleRes).toEqual({ ok: true, enabled: false });
  });
});

describe("SEO Robots & Sitemap Coverage (robots.ts & sitemap.ts)", () => {
  it("disallows private, admin, auth, and maintenance paths in robots.txt", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.disallow).toEqual(
      expect.arrayContaining([
        "/admin",
        "/tai-khoan",
        "/forbidden",
        "/dang-tin",
        "/quan-ly",
        "/tin-nhan",
        "/dang-nhap",
        "/bao-tri",
        "/api/",
      ]),
    );
  });

  it("includes legal/support pages and published guide articles in sitemap.xml", async () => {
    mockState.storeData.articles = [
      { slug: "cam-nang-test-seo", title: "Bài viết SEO động" },
    ];
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    for (const requiredPath of [
      "/gioi-thieu",
      "/tro-giup",
      "/lien-he",
      "/quy-che-hoat-dong",
      "/chinh-sach-bao-mat",
      "/dieu-khoan-su-dung",
      "/giai-quyet-khieu-nai",
      "/cam-nang/cam-nang-test-seo",
    ]) {
      expect(urls.some((u) => u.endsWith(requiredPath))).toBe(true);
    }
  });
});

describe("P3.1 — Payment Result IDOR Protection (/thanh-toan/ket-qua/page.tsx)", () => {
  async function renderPaymentResultHtml(sp: Record<string, string>): Promise<string> {
    const outer = PaymentResultPage({ searchParams: Promise.resolve(sp) }) as ReactElement<{
      children: ReactElement<{
        children: ReactElement<{ searchParams: Promise<Record<string, string>> }>;
      }>;
    }>;
    const contentEl = outer.props.children.props.children;
    const asyncContent = contentEl.type as unknown as (props: {
      searchParams: Promise<Record<string, string>>;
    }) => Promise<ReactElement>;
    const resolved = await asyncContent({ searchParams: Promise.resolve(sp) });
    return renderToStaticMarkup(resolved);
  }

  beforeEach(() => {
    mockState.currentUser = null;
    if (!mockState.storeData.orders.some((o) => o.id === "ORD-1")) {
      mockState.storeData.orders.unshift({
        id: "ORD-1",
        planId: "vip-7d",
        planName: "VIP Nổi bật (7 ngày)",
        buyerId: "ag-minh",
        buyerName: "Nguyễn Hoàng Minh",
        provider: "vietqr",
        amount: 199_000,
        status: "paid",
        createdAt: "2026-12-04T09:30:00.000Z",
      });
    } else {
      const ord1 = mockState.storeData.orders.find((o) => o.id === "ORD-1")!;
      ord1.buyerId = "ag-minh";
      ord1.status = "paid";
    }
  });

  afterEach(() => {
    mockState.currentUser = null;
  });

  it("blocks unauthenticated callers without leaking order details and builds safe ?next= login link", async () => {
    mockState.currentUser = null;
    const html = await renderPaymentResultHtml({ orderId: "ORD-1", status: "paid" });
    expect(html).toContain("Đăng nhập để xem kết quả thanh toán");
    expect(html).toContain("/dang-nhap?next=%2Fthanh-toan%2Fket-qua%3ForderId%3DORD-1%26status%3Dpaid");
    expect(html).not.toContain("VIP Nổi bật");
    expect(html).not.toContain("Nguyễn Hoàng Minh");
    expect(html).not.toContain("199.000");
  });

  it("blocks authenticated non-owner non-admin users (403) without leaking order details", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.buyer; // usr-buyer != ag-minh
    const html = await renderPaymentResultHtml({ orderId: "ORD-1" });
    expect(html).toContain("403");
    expect(html).toContain("Bạn không có quyền xem đơn hàng này");
    expect(html).not.toContain("VIP Nổi bật");
    expect(html).not.toContain("Nguyễn Hoàng Minh");
    expect(html).not.toContain("199.000");
  });

  it("allows the order owner and platform Admin to view full receipt details", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent; // buyerId = ag-minh
    const ownerHtml = await renderPaymentResultHtml({ orderId: "ORD-1" });
    expect(ownerHtml).toContain("Đã thanh toán");
    expect(ownerHtml).toContain("ORD-1");
    expect(ownerHtml).toContain("VIP Nổi bật");

    mockState.currentUser = DEMO_ACCOUNTS.admin;
    const adminHtml = await renderPaymentResultHtml({ orderId: "ORD-1" });
    expect(adminHtml).toContain("Đã thanh toán");
    expect(adminHtml).toContain("ORD-1");
  });
});

describe("P3.2 — Alert Dispatch Triggers in Server Actions (actions.ts & account-actions.ts)", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.notifications = [];
    mockState.storeData.auditLogs = [];
    const target4001 = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    target4001.moderationStatus = "pending";
    target4001.price = 8_500_000_000;
    target4001.ownerId = "ag-minh";
    mockState.storeData.userSyncedData = {
      "usr-buyer": {
        favorites: [],
        priceWatches: ["4001"],
        savedSearches: [
          {
            id: "ss-q7",
            label: "Căn hộ Q7 dưới 9 tỷ",
            href: "/tim-kiem?transaction=ban&propertyType=can-ho&district=quan-7&price=0-9000000000",
            alert: true,
          },
          {
            id: "ss-td",
            label: "Căn hộ Thủ Đức dưới 12 tỷ",
            href: "/tim-kiem?transaction=ban&propertyType=can-ho&district=thu-duc&price=0-12000000000",
            alert: true,
          },
        ],
        notificationPrefs: {
          lead: true,
          moderation: true,
          price: true,
          system: true,
          priceDrop: true,
          savedSearchMatch: true,
        },
      },
    };
  });

  afterEach(() => {
    mockState.storeData.userSyncedData = {};
  });

  it("dispatches saved-search alert when moderator approves a pending listing to active", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.moderator;
    await moderateListingAction("4001", "active");

    const alertNotif = (mockState.storeData.notifications as Array<{ userId: string; kind: string; title: string }>).find(
      (n) => n.userId === "usr-buyer" && n.kind === "system",
    );
    expect(alertNotif).toBeDefined();
    expect(alertNotif?.title).toContain('Căn hộ Q7 dưới 9 tỷ');
  });

  it("dispatches saved-search alert when createListingAction auto-approves a clean listing", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const fd = new FormData();
    fd.set("transaction", "ban");
    fd.set("propertyType", "can-ho");
    fd.set("city", "ho-chi-minh");
    fd.set("district", "thu-duc");
    fd.set("streetAddress", "20 Nguyễn Cơ Thạch, An Lợi Đông");
    fd.set("title", "Bán căn hộ 2PN 95m² tại Thủ Đức, view sông Sài Gòn thoáng mát");
    fd.set(
      "description",
      "Căn góc tầng cao ban công hướng Đông Nam, nội thất hoàn thiện hiện đại, pháp lý sổ hồng lâu dài sẵn sàng công chứng trong ngày.",
    );
    fd.set("area", "95");
    fd.set("price", "10.6");
    fd.set("bedrooms", "2");
    fd.set("uploadedUrls", JSON.stringify(["/api/media/a1.webp", "/api/media/a2.webp", "/api/media/a3.webp"]));

    const res = await createListingAction(fd);
    expect(res.ok).toBe(true);
    expect(res.moderationStatus).toBe("active");

    const alertNotif = (mockState.storeData.notifications as Array<{ userId: string; kind: string; title: string }>).find(
      (n) => n.userId === "usr-buyer" && n.kind === "system",
    );
    expect(alertNotif).toBeDefined();
    expect(alertNotif?.title).toContain("Căn hộ Thủ Đức dưới 12 tỷ");
  });

  it("dispatches price-drop alert when owner lowers listing price via updateMyListingAction", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const res = await updateMyListingAction("4001", { action: "update", price: 7_650_000_000 });
    expect(res.ok).toBe(true);

    const priceNotif = (mockState.storeData.notifications as Array<{ userId: string; kind: string; title: string }>).find(
      (n) => n.userId === "usr-buyer" && n.kind === "price",
    );
    expect(priceNotif).toBeDefined();
    expect(priceNotif?.title).toContain("10%");
  });
});

describe("P3.3 — Agent Reviews Submission & Moderation RBAC (actions.ts & admin-actions.ts)", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.notifications = [];
    mockState.storeData.auditLogs = [];
    mockState.storeData.agentReviews = [
      {
        id: "rev-qa-1",
        agentId: "ag-minh",
        authorId: "usr-buyer",
        authorName: "Trần Gia Huy",
        rating: 5,
        comment: "Chuyên viên nhiệt tình, pháp lý minh bạch và hỗ trợ xem nhà đúng hẹn.",
        verifiedVisit: true,
        status: "published",
        createdAt: "2026-12-05T10:00:00.000Z",
      },
    ];
  });

  it("enforces auth, validation bounds, verifiedVisit detection, and 5/min rate limit in submitAgentReviewAction", async () => {
    await expect(
      submitAgentReviewAction({ agentId: "ag-minh", rating: 5, comment: "Tư vấn rất chuyên nghiệp!" }),
    ).rejects.toThrow("UNAUTHORIZED");

    // Authenticated buyer who has conv-1001 with ag-minh -> verifiedVisit: true
    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    expect((await submitAgentReviewAction({ agentId: "ag-minh", rating: 0, comment: "Nhận xét đủ dài hơn 10 ký tự." })).ok).toBe(
      false,
    );
    expect((await submitAgentReviewAction({ agentId: "ag-minh", rating: 6, comment: "Nhận xét đủ dài hơn 10 ký tự." })).ok).toBe(
      false,
    );
    expect((await submitAgentReviewAction({ agentId: "ag-minh", rating: 4.5, comment: "Nhận xét đủ dài hơn 10 ký tự." })).ok).toBe(
      false,
    );
    expect((await submitAgentReviewAction({ agentId: "ag-minh", rating: 5, comment: "Ngắn quá" })).ok).toBe(false);
    expect((await submitAgentReviewAction({ agentId: "ag-minh", rating: 5, comment: "A".repeat(501) })).ok).toBe(false);
    expect(
      (await submitAgentReviewAction({ agentId: "ag-unknown-999", rating: 5, comment: "Nhận xét đủ dài hơn 10 ký tự." })).ok,
    ).toBe(false);

    resetActionRateLimits();
    const verifiedRes = await submitAgentReviewAction({
      agentId: "ag-minh",
      rating: 5,
      comment: "Anh Minh tư vấn sổ hồng cực kỳ kỹ lưỡng và hỗ trợ xem nhà rất chu đáo.",
    });
    expect(verifiedRes.ok).toBe(true);
    expect(verifiedRes.review).toMatchObject({
      agentId: "ag-minh",
      authorId: DEMO_ACCOUNTS.buyer.id,
      rating: 5,
      verifiedVisit: true,
      status: "published",
    });
    expect(
      (mockState.storeData.notifications as Array<{ userId: string; title: string }>).some(
        (n) => n.userId === "ag-minh" && n.title.includes("5★"),
      ),
    ).toBe(true);
    expect(
      (mockState.storeData.auditLogs as Array<{ action: string }>).some((a) => a.action === "agent_review.create"),
    ).toBe(true);

    // User without prior lead/conversation gets verifiedVisit: false
    mockState.currentUser = {
      id: "usr-stranger",
      name: "Khách Mới",
      phone: "0988 123 000",
      role: "user",
      verified: false,
    };
    const unverifiedRes = await submitAgentReviewAction({
      agentId: "ag-minh",
      rating: 4,
      comment: "Phản hồi tin nhắn nhanh, thông tin dự án rõ ràng dễ hiểu.",
    });
    expect(unverifiedRes.ok).toBe(true);
    expect(unverifiedRes.review?.verifiedVisit).toBe(false);

    // Exhaust remaining 3 calls in the 5/min bucket -> 6th call is rate-limited
    for (let i = 0; i < 3; i++) {
      expect(
        (
          await submitAgentReviewAction({
            agentId: "ag-minh",
            rating: 4,
            comment: `Nhận xét hợp lệ lần thử thứ ${i + 3} trên hệ thống AnCư.`,
          })
        ).ok,
      ).toBe(true);
    }
    const rateLimited = await submitAgentReviewAction({
      agentId: "ag-minh",
      rating: 5,
      comment: "Lần thứ 6 phải bị chặn do vượt giới hạn tốc độ 5 lần mỗi phút.",
    });
    expect(rateLimited.ok).toBe(false);
    expect(rateLimited.error).toContain("quá nhanh");
  });

  it("enforces moderator/admin RBAC on adminToggleReviewVisibilityAction", async () => {
    await expect(adminToggleReviewVisibilityAction("rev-qa-1")).rejects.toThrow("UNAUTHORIZED");

    for (const actor of [DEMO_ACCOUNTS.buyer, DEMO_ACCOUNTS.agent]) {
      mockState.currentUser = actor;
      await expect(adminToggleReviewVisibilityAction("rev-qa-1")).rejects.toThrow("FORBIDDEN");
    }

    // Moderator can hide review
    mockState.currentUser = DEMO_ACCOUNTS.moderator;
    const hideRes = await adminToggleReviewVisibilityAction("rev-qa-1");
    expect(hideRes).toEqual({ ok: true, data: { status: "hidden" } });
    expect(mockState.storeData.agentReviews[0].status).toBe("hidden");

    // Admin can republish review
    mockState.currentUser = DEMO_ACCOUNTS.admin;
    const pubRes = await adminToggleReviewVisibilityAction("rev-qa-1");
    expect(pubRes).toEqual({ ok: true, data: { status: "published" } });
    expect(mockState.storeData.agentReviews[0].status).toBe("published");

    // Unknown review ID fails cleanly
    expect((await adminToggleReviewVisibilityAction("rev-missing")).ok).toBe(false);
  });
});

describe("QA v5 — Creator Studio 2D/3D/GIS Server Actions & Backwards Compatibility (actions.ts & admin-actions.ts)", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.auditLogs = [];
    mockState.storeData.notifications = [];
    mockState.storeData.projects = [];
  });

  it("persists full architectural, 3D, GIS & linkedRooms fields in createListingAction while keeping minimal payloads 100% backwards-compatible", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent;

    // 1. Minimal backwards-compatible payload (only basic fields, omitting all Studio 2D/3D/GIS fields)
    const minFd = new FormData();
    minFd.set("transaction", "ban");
    minFd.set("propertyType", "can-ho");
    minFd.set("city", "ho-chi-minh");
    minFd.set("district", "quan-7");
    minFd.set("streetAddress", "99 Nguyễn Lương Bằng, Tân Phú");
    minFd.set("title", "Bán căn hộ 3PN 110m² tại Quận 7, ban công thoáng mát");
    minFd.set("area", "110");
    minFd.set("price", "8.8");
    minFd.set("bedrooms", "3");
    minFd.set(
      "description",
      "Căn hộ 3PN diện tích 110m² tại Phú Mỹ Hưng Quận 7, pháp lý sổ hồng rõ ràng sẵn sàng giao dịch.",
    );

    const minRes = await createListingAction(minFd);
    expect(minRes.ok).toBe(true);
    const minSaved = mockState.storeData.customListings.find((l) => l.id === minRes.id)! as Record<
      string,
      unknown
    >;
    expect(minSaved.bathrooms).toBe(3);
    expect(minSaved.legal).toBe("so-hong");
    expect(minSaved.furnished).toBe(false);
    expect(minSaved.has3dTour).toBe(false);
    expect(minSaved.address).toBe("99 Nguyễn Lương Bằng");
    expect(minSaved.ward).toBe("Tân Phú");
    expect(typeof minSaved.lat).toBe("number");
    expect(typeof minSaved.lng).toBe("number");
    expect(minSaved.bearingDeg).toBeUndefined();
    expect(minSaved.lotWidthM).toBeUndefined();
    expect(minSaved.lotDepthM).toBeUndefined();

    // 2. Full Creator Studio 2D/3D/GIS payload (+ sanitizes unsafe URLs in linkedRooms & tourScenes)
    const studioFd = new FormData();
    studioFd.set("transaction", "ban");
    studioFd.set("propertyType", "nha-pho");
    studioFd.set("projectSlug", "the-metropole-thu-thiem");
    studioFd.set("city", "ho-chi-minh");
    studioFd.set("district", "thu-duc");
    studioFd.set("streetAddress", "18 Tố Hữu, Phường An Khánh");
    studioFd.set("ward", "Phường An Khánh");
    studioFd.set("title", "Bán nhà phố shophouse 4 tầng 200m² tại Thủ Đức, mặt tiền trục chính");
    studioFd.set("area", "200");
    studioFd.set("price", "24.5");
    studioFd.set("bedrooms", "4");
    studioFd.set("bathrooms", "5");
    studioFd.set("floors", "4");
    studioFd.set("direction", "Đông Nam");
    studioFd.set("legal", "hdmb");
    studioFd.set("furnished", "true");
    studioFd.set("lat", "10.778123");
    studioFd.set("lng", "106.712456");
    studioFd.set("bearingDeg", "32");
    studioFd.set("lotWidthM", "8");
    studioFd.set("lotDepthM", "25");
    studioFd.set("videoUrl", "/videos/tour-metropole.mp4");
    studioFd.set(
      "uploadedUrls",
      JSON.stringify(["/api/media/s1.webp", "/api/media/s2.webp", "/api/media/s3.webp"]),
    );
    studioFd.set(
      "linkedRooms",
      JSON.stringify([
        {
          id: "living-1",
          label: "Phòng khách",
          image: "/api/media/s1.webp",
          connectedTo: ["kitchen-2"],
          floorPlanRoomIndex: 0,
          yawDeg: 90,
          caption: "Phòng khách thông tầng thực tế",
        },
        {
          id: "evil-room",
          label: "Phòng độc hại",
          image: "https://evil.example/payload.jpg",
          connectedTo: [],
        },
      ]),
    );
    studioFd.set(
      "tourScenes",
      JSON.stringify([
        {
          roomId: "archetype-360",
          label: "Toàn cảnh 360° Nhà phố",
          src: "/images/panoramas/townhouse/pano-townhouse.jpg",
          hint: "Không gian 360° chuẩn kiến trúc",
          hotspots: [{ targetIndex: 0, label: "→ Phòng khách", yaw: 36, pitch: -8 }],
        },
        {
          roomId: "bad-360",
          label: "Bad External",
          src: "http://evil.example/pano.jpg",
        },
      ]),
    );
    studioFd.set(
      "description",
      "Nhà phố thương mại 4 tầng diện tích 200m² mặt tiền trục Tố Hữu, bàn giao nội thất cao cấp đồng bộ mặt bằng CAD 2D và 3D.",
    );

    const studioRes = await createListingAction(studioFd);
    expect(studioRes.ok).toBe(true);
    const studioSaved = mockState.storeData.customListings.find(
      (l) => l.id === studioRes.id,
    )! as Record<string, unknown>;
    expect(studioSaved).toMatchObject({
      propertyType: "nha-pho",
      bedrooms: 4,
      bathrooms: 5,
      floors: 4,
      direction: "Đông Nam",
      legal: "hdmb",
      furnished: true,
      project: "The Metropole Thủ Thiêm",
      projectSlug: "the-metropole-thu-thiem",
      ward: "Phường An Khánh",
      lat: 10.778123,
      lng: 106.712456,
      bearingDeg: 32,
      lotWidthM: 8,
      lotDepthM: 25,
      videoUrl: "/videos/tour-metropole.mp4",
      has3dTour: true,
    });
    expect(studioSaved.linkedRooms).toEqual([
      {
        id: "living-1",
        label: "Phòng khách",
        image: "/api/media/s1.webp",
        connectedTo: ["kitchen-2"],
        floorPlanRoomIndex: 0,
        yawDeg: 90,
        caption: "Phòng khách thông tầng thực tế",
      },
    ]);
    expect(studioSaved.tourScenes).toHaveLength(1);

    // 3. Land plot (`dat-nen`) enforces 0 bedrooms/bathrooms, no floors, furnished=false, has3dTour=false
    const landFd = new FormData();
    landFd.set("transaction", "ban");
    landFd.set("propertyType", "dat-nen");
    landFd.set("city", "da-nang");
    landFd.set("district", "hai-chau");
    landFd.set("streetAddress", "28 Như Nguyệt, Hải Châu");
    landFd.set("title", "Bán đất nền 125m² mặt tiền sông Hàn Hải Châu đã có sổ đỏ");
    landFd.set("area", "125");
    landFd.set("price", "7.5");
    landFd.set("bedrooms", "3");
    landFd.set("bathrooms", "3");
    landFd.set("floors", "4");
    landFd.set("furnished", "true");
    landFd.set("direction", "Nam");
    landFd.set("legal", "so-hong");
    landFd.set("bearingDeg", "-15");
    landFd.set("lotWidthM", "5");
    landFd.set("lotDepthM", "25");
    landFd.set("has3dTour", "1");
    landFd.set(
      "tourScenes",
      JSON.stringify([{ label: "Ignored", src: "/images/panoramas/nordic/pano-nordic.jpg" }]),
    );
    landFd.set(
      "description",
      "Lô đất vuông vức 5m x 25m mặt đường Như Nguyệt ven sông Hàn, hạ tầng điện âm, sổ đỏ lâu dài.",
    );

    const landRes = await createListingAction(landFd);
    expect(landRes.ok).toBe(true);
    const landSaved = mockState.storeData.customListings.find((l) => l.id === landRes.id)! as Record<
      string,
      unknown
    >;
    expect(landSaved.bedrooms).toBe(0);
    expect(landSaved.bathrooms).toBe(0);
    expect(landSaved.floors).toBeUndefined();
    expect(landSaved.furnished).toBe(false);
    expect(landSaved.has3dTour).toBe(false);
    expect(landSaved.tourScenes).toBeUndefined();
    expect(landSaved.bearingDeg).toBe(-15);
    expect(landSaved.lotWidthM).toBe(5);
    expect(landSaved.lotDepthM).toBe(25);
  });

  it("enforces ownership RBAC and persists 2D/3D/GIS updates in updateListingAction while preserving omitted fields", async () => {
    const patchFd = new FormData();
    patchFd.set("title", "Căn hộ test kiểm duyệt Quận 7 nâng cấp Studio 3D");
    patchFd.set("bathrooms", "3");
    patchFd.set("direction", "Đông");
    patchFd.set("legal", "dang-cho-so");
    patchFd.set("projectSlug", "vinhomes-central-park");
    patchFd.set("bearingDeg", "22");
    patchFd.set("lotWidthM", "10.5");
    patchFd.set("lotDepthM", "18");
    patchFd.set(
      "linkedRooms",
      JSON.stringify([
        {
          id: "master-1",
          label: "Phòng ngủ Master",
          image: "/images/listings/apt-living.jpg",
          connectedTo: [],
          floorPlanRoomIndex: 3,
        },
      ]),
    );

    // Unauthenticated & non-owner blocked
    await expect(updateListingAction("4001", patchFd)).rejects.toThrow("UNAUTHORIZED");
    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    await expect(updateListingAction("4001", patchFd)).rejects.toThrow("FORBIDDEN");

    // Owner updates Studio 2D/3D/GIS fields cleanly
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const updRes = await updateListingAction("4001", patchFd);
    expect(updRes.ok).toBe(true);

    const afterStudio = mockState.storeData.customListings.find((l) => l.id === "4001")! as Record<
      string,
      unknown
    >;
    expect(afterStudio).toMatchObject({
      bathrooms: 3,
      direction: "Đông",
      legal: "dang-cho-so",
      project: "Vinhomes Central Park",
      projectSlug: "vinhomes-central-park",
      bearingDeg: 22,
      lotWidthM: 10.5,
      lotDepthM: 18,
    });
    expect(afterStudio.linkedRooms).toHaveLength(1);

    // Minimal partial update omits Studio fields -> previously persisted Studio fields remain intact!
    const minimalEditFd = new FormData();
    minimalEditFd.set("title", "Căn hộ Quận 7 đã cập nhật tiêu đề ngắn gọn hợp lệ");
    const minUpdRes = await updateListingAction("4001", minimalEditFd);
    expect(minUpdRes.ok).toBe(true);

    const afterMinimal = mockState.storeData.customListings.find((l) => l.id === "4001")! as Record<
      string,
      unknown
    >;
    expect(afterMinimal.title).toBe("Căn hộ Quận 7 đã cập nhật tiêu đề ngắn gọn hợp lệ");
    expect(afterMinimal.bathrooms).toBe(3);
    expect(afterMinimal.direction).toBe("Đông");
    expect(afterMinimal.projectSlug).toBe("vinhomes-central-park");
    expect(afterMinimal.bearingDeg).toBe(22);
    expect(afterMinimal.lotWidthM).toBe(10.5);
    expect(afterMinimal.lotDepthM).toBe(18);
    expect(afterMinimal.linkedRooms).toHaveLength(1);
  });

  it("persists customTowers, GIS parcel bounds & media in adminSaveProjectAction while keeping minimal payloads backwards-compatible", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.admin;

    // 1. Minimal backwards-compatible project payload
    const minimalProj = await adminSaveProjectAction({
      name: "Khu Đô Thị Minimal QA",
      developer: "AnCư Holdings",
      status: "sap-mo-ban",
      handover: "Q2/2027",
      scale: "3 ha",
      priceFromPerM2: 72_000_000,
      address: "100 Mai Chí Thọ",
      ward: "An Phú",
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      highlights: ["Gần tuyến Metro"],
      description: "Dự án kiểm thử tương thích ngược.",
    });
    expect(minimalProj.ok).toBe(true);
    expect(minimalProj.data?.images.length).toBeGreaterThanOrEqual(3);
    expect(minimalProj.data?.customTowers).toBeUndefined();
    expect(minimalProj.data?.bearingDeg).toBeUndefined();

    // 2. Full 3D Tower & GIS Satellite Studio project payload
    const studioProj = await adminSaveProjectAction({
      name: "The Horizon 3D Studio",
      developer: "Masterise PropTech",
      status: "dang-ban-giao",
      handover: "Q4/2026 · Sổ hồng lâu dài",
      scale: "6.5 ha · 3 toà tháp biểu tượng",
      priceFromPerM2: 118_000_000,
      address: "88 Đại lộ Vòng Cung",
      ward: "Phường Thủ Thiêm",
      citySlug: "ho-chi-minh",
      districtSlug: "thu-duc",
      lat: 10.779512,
      lng: 106.714821,
      bearingDeg: -28,
      lotWidthM: 115,
      lotDepthM: 86,
      customTowers: [
        { name: "Tháp Crown A", floors: 36 },
        { name: "Tháp Sky B", floors: 28 },
        { name: "", floors: 150 }, // sanitized -> default name "Tháp C" & clamped to max 90 floors
      ],
      coverImage: "/images/projects/the-metropole-thu-thiem/masterplan.jpg",
      images: [
        "/images/projects/the-metropole-thu-thiem/cover.jpg",
        "/images/projects/the-metropole-thu-thiem/masterplan.jpg",
        "/images/projects/the-metropole-thu-thiem/amenity.jpg",
        "https://evil.example/malicious.webp",
      ],
      videoUrl: "/videos/tour-metropole.mp4",
      tourScenes: [
        {
          roomId: "panorama",
          label: "Toàn cảnh 360° The Horizon",
          src: "/images/panoramas/metropole/pano-penthouse.jpg",
          hotspots: [{ targetIndex: 0, label: "→ Tiện ích", yaw: 30, pitch: -5 }],
        },
      ],
      highlights: ["Sa bàn 3D trực tiếp", "Bến du thuyền ven sông"],
      description: "Tổ hợp căn hộ hạng sang tích hợp mô hình 3D tuỳ chỉnh.",
    });

    expect(studioProj.ok).toBe(true);
    expect(studioProj.data).toMatchObject({
      slug: "the-horizon-3d-studio",
      lat: 10.779512,
      lng: 106.714821,
      bearingDeg: -28,
      lotWidthM: 115,
      lotDepthM: 86,
      coverImage: "/images/projects/the-metropole-thu-thiem/masterplan.jpg",
      videoUrl: "/videos/tour-metropole.mp4",
      customTowers: [
        { name: "Tháp Crown A", floors: 36 },
        { name: "Tháp Sky B", floors: 28 },
        { name: "Tháp C", floors: 90 },
      ],
    });
    // Cover image is ordered first and unsafe external image is stripped
    expect(studioProj.data?.images).toEqual([
      "/images/projects/the-metropole-thu-thiem/masterplan.jpg",
      "/images/projects/the-metropole-thu-thiem/cover.jpg",
      "/images/projects/the-metropole-thu-thiem/amenity.jpg",
    ]);
    expect(studioProj.data?.tourScenes).toHaveLength(1);
  });

  it("routes completeEkycAction to admin KYC review (pending, not self-verified) and never copies unverified status onto agent.verified", async () => {
    mockState.currentUser = {
      ...DEMO_ACCOUNTS.buyer,
      verified: false,
    };
    const buyerIdx = mockState.storeData.users.findIndex((u) => u.id === DEMO_ACCOUNTS.buyer.id);
    if (buyerIdx >= 0) {
      mockState.storeData.users[buyerIdx].kycStatus = "none";
    }
    const prevKycCount = mockState.storeData.kycSubmissions.length;

    const kycFd = new FormData();
    kycFd.set("cccd", "079200012345");
    kycFd.set("fullName", "Trần Gia Huy");

    const kycRes = await completeEkycAction(kycFd);
    expect(kycRes.ok).toBe(true);
    expect(kycRes.kycStatus).toBe("pending");
    expect(kycRes.submissionId).toMatch(/^kyc-/);

    const updatedBuyer = mockState.storeData.users.find((u) => u.id === DEMO_ACCOUNTS.buyer.id);
    expect(updatedBuyer?.kycStatus).toBe("pending");
    expect(mockState.storeData.kycSubmissions).toHaveLength(prevKycCount + 1);
    expect(mockState.storeData.kycSubmissions[0]).toMatchObject({
      userId: DEMO_ACCOUNTS.buyer.id,
      status: "pending",
      cccdMasked: "0792****2345",
    });

    // Even if a session cookie claims verified=true while store kycStatus is still "pending",
    // createListingAction MUST NOT copy unverified status onto agent.verified
    mockState.currentUser = {
      ...DEMO_ACCOUNTS.buyer,
      verified: true,
    };
    const fd = new FormData();
    fd.set("transaction", "ban");
    fd.set("propertyType", "can-ho");
    fd.set("title", "Bán căn hộ 2PN 88m² Thủ Đức pháp lý rõ ràng sổ hồng");
    fd.set("price", "6.2");
    fd.set("area", "88");
    fd.set("bedrooms", "2");
    fd.set("citySlug", "tp-hcm");
    fd.set("districtSlug", "thu-duc");
    fd.set("address", "12 Xa lộ Hà Nội");
    fd.set("description", "Căn hộ đẹp thoáng mát, đầy đủ nội thất, sổ hồng chính chủ sẵn sàng sang tên.");

    const listingRes = await createListingAction(fd);
    expect(listingRes.ok).toBe(true);
    const created = mockState.storeData.customListings.find((l) => l.id === listingRes.id);
    expect(created?.agent.verified).toBe(false);
  });
});

describe("Final Security Hardening — Secure Cookie, Media URLs, Chat IDOR, Email XSS & Clean-Prod Guards", () => {
  beforeEach(() => {
    resetActionRateLimits();
    mockState.currentUser = null;
    mockState.storeData.auditLogs = [];
    mockState.storeData.notifications = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("evaluates shouldUseSecureCookie safely for reverse proxies, env overrides, and local HTTP", () => {
    vi.stubEnv("COOKIE_SECURE", "");
    vi.stubEnv("TRUST_PROXY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    // Plain local HTTP stays non-secure for dev & E2E
    expect(shouldUseSecureCookie(new Headers(), "http://localhost:3000/api/auth/passkey/login-options")).toBe(false);
    expect(shouldUseSecureCookie(new Headers(), "http://127.0.0.1:3100/dang-nhap")).toBe(false);

    // Direct HTTPS request URL -> true
    expect(shouldUseSecureCookie(new Headers(), "https://ancu.vn/api/auth/passkey/login-verify")).toBe(true);

    // Spoofed x-forwarded-proto is ignored unless TRUST_PROXY=1
    const fwdHttps = new Headers({ "x-forwarded-proto": "https, http" });
    expect(shouldUseSecureCookie(fwdHttps, "http://127.0.0.1:3000/api/auth/passkey/login-verify")).toBe(false);

    vi.stubEnv("TRUST_PROXY", "1");
    expect(shouldUseSecureCookie(fwdHttps, "http://127.0.0.1:3000/api/auth/passkey/login-verify")).toBe(true);

    // NEXT_PUBLIC_SITE_URL=https:// enables Secure cookie even without proxy header
    vi.stubEnv("TRUST_PROXY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ancu.vn");
    expect(shouldUseSecureCookie(new Headers(), "http://127.0.0.1:3000/dang-nhap")).toBe(true);

    // Explicit COOKIE_SECURE=0 / COOKIE_SECURE=1 overrides everything
    vi.stubEnv("COOKIE_SECURE", "0");
    expect(shouldUseSecureCookie(fwdHttps, "https://ancu.vn/dang-nhap")).toBe(false);

    vi.stubEnv("COOKIE_SECURE", "1");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    expect(shouldUseSecureCookie(new Headers(), "http://localhost:3000/dang-nhap")).toBe(true);
  });

  it("filters unvalidated media URLs in updateMyListingAction and rejects unsafe coverImage in adminSaveArticleAction", async () => {
    mockState.currentUser = DEMO_ACCOUNTS.agent;
    const target = mockState.storeData.customListings.find((l) => l.id === "4001")!;
    target.ownerId = DEMO_ACCOUNTS.agent.id;
    target.images = ["/images/listings/apt-living.jpg"];
    mockState.storeData.mediaHashes = {};

    // Mixed safe + unsafe URLs -> keeps only safe local URLs
    const mixedRes = await updateMyListingAction("4001", {
      action: "update",
      images: [
        "https://evil.example/xss.jpg",
        "javascript:alert(1)",
        "/images/../../etc/passwd",
        "/api/media/valid-photo.webp",
      ],
      uploadedHashes: [
        { pHash: "aaaa1111bbbb2222", url: "https://evil.example/xss.jpg" },
        { pHash: "cccc3333dddd4444", url: "/api/media/valid-photo.webp" },
      ],
    });
    expect(mixedRes.ok).toBe(true);
    expect(mockState.storeData.customListings.find((l) => l.id === "4001")?.images).toEqual([
      "/api/media/valid-photo.webp",
    ]);
    expect(mockState.storeData.mediaHashes["aaaa1111bbbb2222"]).toBeUndefined();
    expect(mockState.storeData.mediaHashes["cccc3333dddd4444"]?.url).toBe("/api/media/valid-photo.webp");

    // All-unsafe URLs -> preserves existing safe base.images
    const allUnsafeRes = await updateMyListingAction("4001", {
      action: "update",
      images: ["https://evil.example/payload.webp", "data:image/svg+xml,<svg/>"],
    });
    expect(allUnsafeRes.ok).toBe(true);
    expect(mockState.storeData.customListings.find((l) => l.id === "4001")?.images).toEqual([
      "/api/media/valid-photo.webp",
    ]);

    // adminSaveArticleAction rejects unsafe coverImage and accepts safe local coverImage
    mockState.currentUser = DEMO_ACCOUNTS.admin;
    const unsafeArticle = await adminSaveArticleAction({
      slug: "bai-viet-unsafe-cover",
      title: "Bài viết kiểm thử ảnh bìa không an toàn",
      category: "Pháp lý",
      readMinutes: 5,
      publishedAt: "2026-12-08",
      author: "Admin",
      coverImage: "https://evil.example/tracker.png",
      excerpt: "Mô tả ngắn",
      status: "draft",
      sections: [{ heading: "Mục 1", body: "Nội dung" }],
    });
    expect(unsafeArticle.ok).toBe(false);
    expect(unsafeArticle.error).toContain("Ảnh bìa");

    const safeArticle = await adminSaveArticleAction({
      slug: "bai-viet-safe-cover",
      title: "Bài viết kiểm thử ảnh bìa an toàn",
      category: "Pháp lý",
      readMinutes: 5,
      publishedAt: "2026-12-08",
      author: "Admin",
      coverImage: "/api/media/article-cover.webp",
      excerpt: "Mô tả ngắn",
      status: "draft",
      sections: [{ heading: "Mục 1", body: "Nội dung" }],
    });
    expect(safeArticle.ok).toBe(true);
    expect(safeArticle.data?.coverImage).toBe("/api/media/article-cover.webp");
  });

  it("blocks orphan-thread IDOR, enforces 2000-char chat cap, and scopes /tin-nhan buyerNames to visible participants", async () => {
    mockState.storeData.conversations = [
      {
        id: "conv-orphan",
        listingId: "1001",
        listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
        listingTitle: "Căn hộ 2PN view sông Sài Gòn",
        listingPrice: "12,5 tỷ",
        listingImage: "/images/listings/apt-living.jpg",
        buyerId: "",
        agentId: "ag-minh",
        agentName: "Nguyễn Hoàng Minh",
        aiAutoReply: true,
        updatedAt: "2026-12-05T08:15:00.000Z",
        messages: [
          {
            id: "msg-orphan-1",
            sender: "ai-agent",
            senderName: "Trợ lý AI",
            body: "Xin chào!",
            createdAt: "2026-12-05T08:15:00.000Z",
          },
        ],
      },
      {
        id: "conv-visible-minh",
        listingId: "1001",
        listingSlug: "can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
        listingTitle: "Căn hộ 2PN view sông Sài Gòn",
        listingPrice: "12,5 tỷ",
        listingImage: "/images/listings/apt-living.jpg",
        buyerId: "usr-buyer",
        agentId: "ag-minh",
        agentName: "Nguyễn Hoàng Minh",
        aiAutoReply: false,
        updatedAt: "2026-12-05T08:20:00.000Z",
        messages: [],
      },
    ];

    // usr-buyer MUST NOT access orphan thread (no fallback to "usr-buyer")
    mockState.currentUser = DEMO_ACCOUNTS.buyer;
    const orphanSend = await sendChatMessageAction({
      conversationId: "conv-orphan",
      body: "Thử xâm nhập hội thoại mồ côi",
    });
    expect(orphanSend.ok).toBe(false);
    expect(mockState.storeData.conversations[0].messages).toHaveLength(1);

    // Messages exceeding 2000 characters are rejected cleanly
    const tooLong = await sendChatMessageAction({
      conversationId: "conv-visible-minh",
      body: "a".repeat(2001),
    });
    expect(tooLong.ok).toBe(false);
    expect(tooLong.error).toContain("2.000");

    // /tin-nhan page MUST serialize ONLY participant names from visible conversations, never all store.users
    mockState.storeData.users.push({
      id: "usr-private-directory",
      name: "Người Dùng Nội Bộ Bí Mật",
      phone: "0999 888 777",
      role: "user",
      kycStatus: "none",
      locked: false,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    try {
      mockState.currentUser = DEMO_ACCOUNTS.agent; // ag-minh
      const outer = InboxPage({ searchParams: Promise.resolve({}) } as never) as ReactElement<{
        children: ReactElement[];
      }>;
      const suspenseEl = outer.props.children[2] as ReactElement<{
        children: ReactElement<{ searchParams: Promise<Record<string, string | string[] | undefined>> }>;
      }>;
      const loaderEl = suspenseEl.props.children;
      const loaderFn = loaderEl.type as unknown as (props: {
        searchParams: Promise<Record<string, string | string[] | undefined>>;
      }) => Promise<ReactElement<{ buyerNames: Record<string, string> }>>;
      const renderedInbox = await loaderFn({ searchParams: Promise.resolve({}) });
      expect(renderedInbox.props.buyerNames["usr-buyer"]).toBe("Trần Gia Huy");
      expect(renderedInbox.props.buyerNames["usr-private-directory"]).toBeUndefined();
      expect(renderedInbox.props.buyerNames["usr-admin"]).toBeUndefined();
    } finally {
      mockState.storeData.users = mockState.storeData.users.filter((u) => u.id !== "usr-private-directory");
    }
  });

  it("HTML-escapes all dynamic fields in sendPaymentReceiptEmail", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_12345");
    let sentPayload: { html?: string; subject?: string } = {};
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      sentPayload = JSON.parse(String(init?.body ?? "{}")) as { html?: string; subject?: string };
      return new Response(JSON.stringify({ id: "email-qa-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const result = await sendPaymentReceiptEmail({
      to: "buyer@ancu.vn",
      buyerName: `<script>alert("xss")</script> & 'Huy'`,
      orderId: `ORD-<img src=x onerror=alert(1)>`,
      planName: `VIP <b>7 ngày</b>`,
      amountVnd: 199_000,
      provider: `vnpay"><svg/onload=alert(1)>`,
      listingTitle: `Căn hộ <img src=x onerror=alert(2)> "VIP"`,
    });

    expect(result.delivered).toBe(true);
    expect(sentPayload.html).not.toContain("<script>");
    expect(sentPayload.html).not.toContain("<img ");
    expect(sentPayload.html).not.toContain("<svg");
    expect(sentPayload.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;Huy&#39;");
    expect(sentPayload.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(sentPayload.html).toContain("VIP &lt;b&gt;7 ngày&lt;/b&gt;");
    expect(sentPayload.html).toContain("&lt;img src=x onerror=alert(2)&gt; &quot;VIP&quot;");
  });

  it("guards static LISTINGS and PROJECTS fallbacks behind isDemoSeedEnabled() in Clean-Prod", async () => {
    vi.stubEnv("SEED_DEMO_DATA", "0");
    mockState.currentUser = DEMO_ACCOUNTS.admin;
    mockState.storeData.projects = [];

    // Static demo listing #1001 cannot be mutated when SEED_DEMO_DATA=0
    const myListingRes = await updateMyListingAction("1001", { action: "renew" });
    expect(myListingRes.ok).toBe(false);

    const editFd = new FormData();
    editFd.set("title", "Cập nhật tin mẫu không tồn tại trong Clean-Prod");
    const updateRes = await updateListingAction("1001", editFd);
    expect(updateRes.ok).toBe(false);

    // Static demo project slug does not resolve to static PROJECTS metadata in Clean-Prod
    const createFd = new FormData();
    createFd.set("transaction", "ban");
    createFd.set("propertyType", "can-ho");
    createFd.set("projectSlug", "the-metropole-thu-thiem");
    createFd.set("city", "ho-chi-minh");
    createFd.set("district", "thu-duc");
    createFd.set("streetAddress", "10 Đường Clean Prod, An Phú");
    createFd.set("title", "Bán căn hộ 2PN Clean-Prod không dùng dự án mẫu");
    createFd.set("area", "85");
    createFd.set("price", "7.5");
    createFd.set("bedrooms", "2");
    createFd.set("description", "Tin đăng kiểm thử Clean-Prod đảm bảo không rơi về danh mục dự án demo tĩnh.");

    const createRes = await createListingAction(createFd);
    expect(createRes.ok).toBe(true);
    const created = mockState.storeData.customListings.find((l) => l.id === createRes.id) as
      | Record<string, unknown>
      | undefined;
    expect(created?.project).not.toBe("The Metropole Thủ Thiêm");
  });
});
