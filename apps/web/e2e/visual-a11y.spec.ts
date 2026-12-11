import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type ModeConfig = {
  id: "desktop-light" | "desktop-dark" | "mobile-light";
  viewport: { width: number; height: number };
  colorScheme: "light" | "dark";
  theme: "light" | "dark";
};

type RouteSpec = {
  slug: string;
  path: string;
};

type AuditRecord = {
  route: string;
  slug: string;
  mode: ModeConfig["id"];
  pageErrors: string[];
  scrollWidth: number;
  innerWidth: number;
  overflowPx: number;
  overflowOffenders: string[];
  headerHeights: number[];
  publicHeaderCount: number;
  brokenImages: string[];
  blockingAxe: Array<{
    id: string;
    impact: string;
    help: string;
    nodes: Array<{ target: string[]; failureSummary?: string; html: string }>;
  }>;
  screenshotPath: string;
};

const MODES: ModeConfig[] = [
  { id: "desktop-light", viewport: { width: 1440, height: 900 }, colorScheme: "light", theme: "light" },
  { id: "desktop-dark", viewport: { width: 1440, height: 900 }, colorScheme: "dark", theme: "dark" },
  { id: "mobile-light", viewport: { width: 390, height: 844 }, colorScheme: "light", theme: "light" },
];

const PUBLIC_ROUTES: RouteSpec[] = [
  { slug: "home", path: "/" },
  { slug: "search", path: "/tim-kiem" },
  { slug: "projects", path: "/du-an" },
  {
    slug: "listing-detail",
    path: "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
  },
  { slug: "project-detail", path: "/du-an/the-metropole-thu-thiem" },
  { slug: "market-2026-2027", path: "/thi-truong" },
  { slug: "agent-profile", path: "/moi-gioi/ag-minh" },
];

const ADMIN_ROUTES: RouteSpec[] = [
  { slug: "admin-dashboard", path: "/admin" },
  { slug: "admin-listings", path: "/admin/tin-dang" },
  { slug: "admin-moderation", path: "/admin/kiem-duyet" },
  { slug: "admin-agents-reviews", path: "/admin/moi-gioi" },
  { slug: "admin-orders", path: "/admin/don-hang" },
  { slug: "admin-users", path: "/admin/nguoi-dung" },
  { slug: "admin-settings", path: "/admin/cai-dat" },
];

const ACCOUNT_CRM_ROUTES: RouteSpec[] = [
  { slug: "account-profile", path: "/tai-khoan" },
  { slug: "account-listings", path: "/tai-khoan/tin-cua-toi" },
  { slug: "agent-crm", path: "/quan-ly" },
];

const SCREENSHOT_DIR =
  process.env.QA_SCREENSHOT_DIR || join(process.cwd(), "test-results", "qa-screenshots");
const HIGHLIGHTS_DIR = process.env.QA_HIGHLIGHTS_DIR || "";
const DIAGNOSTIC_REPORT_PATH = process.env.QA_REPORT_PATH || "";
const COLLECT_ONLY = process.env.QA_COLLECT_ONLY === "1";

async function loginAsDemo(page: Page, accountName: RegExp) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.context().clearCookies();
  await page.goto("/dang-nhap", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.setItem("ancu:cookie-consent", "all");
  });
  await page.getByRole("button", { name: /Demo nhanh/i }).click();
  await page.getByRole("button", { name: accountName }).click();
  await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();
}

async function auditRouteInMode(page: Page, route: RouteSpec, mode: ModeConfig): Promise<AuditRecord> {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const pageErrors: string[] = [];
  const onPageError = (err: Error) => pageErrors.push(err.message);
  page.on("pageerror", onPageError);

  try {
    await page.setViewportSize(mode.viewport);
    await page.emulateMedia({ colorScheme: mode.colorScheme });

    if (page.url().startsWith("http")) {
      await page.evaluate((theme) => {
        localStorage.setItem("ancu:theme", theme);
        localStorage.setItem("ancu:cookie-consent", "all");
        document.documentElement.dataset.theme = theme;
      }, mode.theme);
    }

    await page.goto(route.path, { waitUntil: "load" });
    await page.evaluate((theme) => {
      localStorage.setItem("ancu:theme", theme);
      localStorage.setItem("ancu:cookie-consent", "all");
      document.documentElement.dataset.theme = theme;
    }, mode.theme);

    // Wait for fonts, hydration, and layout settle
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          document.fonts.ready.then(() => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          });
        }),
    );
    await page.waitForTimeout(250);

    // Wait briefly for in-viewport images to finish decoding
    await page
      .waitForFunction(
        () => {
          const imgs = Array.from(document.querySelectorAll("img"));
          return imgs.every((img) => {
            const rect = img.getBoundingClientRect();
            const style = getComputedStyle(img);
            const isVisible =
              rect.width > 0 &&
              rect.height > 0 &&
              style.display !== "none" &&
              style.visibility !== "hidden" &&
              Number(style.opacity) > 0;
            const inViewport = rect.top < window.innerHeight && rect.bottom > 0;
            if (!isVisible || !inViewport) return true;
            return img.complete;
          });
        },
        undefined,
        { timeout: 6_000 },
      )
      .catch(() => {});

    // Re-apply theme right before measurements in case a client effect synced storage
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, mode.theme);

    const metrics = await page.evaluate(() => {
      const innerWidth = window.innerWidth;
      const scrollWidth = document.documentElement.scrollWidth;

      const overflowOffenders: string[] = [];
      if (scrollWidth > innerWidth + 2) {
        const all = Array.from(document.querySelectorAll<HTMLElement>("*"));
        for (const el of all) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.right > innerWidth + 2) {
            const tag = el.tagName.toLowerCase();
            const cls = typeof el.className === "string" ? el.className.split(/\s+/).slice(0, 4).join(".") : "";
            overflowOffenders.push(`${tag}${cls ? `.${cls}` : ""} (right=${Math.round(rect.right)}px)`);
            if (overflowOffenders.length >= 8) break;
          }
        }
      }

      const headerHeights = Array.from(document.querySelectorAll("body > header, header.sticky"))
        .map((h) => Math.round(h.getBoundingClientRect().height))
        .filter((h) => h > 0);
      const publicHeaderCount = document.querySelectorAll("body > header").length;

      const brokenImages: string[] = [];
      for (const img of Array.from(document.querySelectorAll("img"))) {
        const rect = img.getBoundingClientRect();
        const style = getComputedStyle(img);
        const isVisible =
          rect.width > 0 &&
          rect.height > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          Number(style.opacity) > 0;
        if (!isVisible) continue;

        const inViewport = rect.top < window.innerHeight && rect.bottom > 0;
        if ((img.complete && img.naturalWidth === 0) || (inViewport && img.naturalWidth === 0)) {
          brokenImages.push(img.getAttribute("src") || img.alt || "<img without src>");
        }
      }

      return {
        innerWidth,
        scrollWidth,
        overflowOffenders,
        headerHeights,
        publicHeaderCount,
        brokenImages,
      };
    });

    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blockingAxe = axeResults.violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => ({
        id: v.id,
        impact: v.impact ?? "unknown",
        help: v.help,
        nodes: v.nodes.map((n) => ({
          target: n.target.map(String),
          failureSummary: n.failureSummary,
          html: n.html.slice(0, 220),
        })),
      }));

    const screenshotPath = join(SCREENSHOT_DIR, `${route.slug}--${mode.id}.png`);
    await page.screenshot({
      path: screenshotPath,
      fullPage: route.slug === "agent-profile" && mode.id === "desktop-light",
    });

    return {
      route: route.path,
      slug: route.slug,
      mode: mode.id,
      pageErrors,
      scrollWidth: metrics.scrollWidth,
      innerWidth: metrics.innerWidth,
      overflowPx: Math.max(0, metrics.scrollWidth - metrics.innerWidth),
      overflowOffenders: metrics.overflowOffenders,
      headerHeights: metrics.headerHeights,
      publicHeaderCount: metrics.publicHeaderCount,
      brokenImages: metrics.brokenImages,
      blockingAxe,
      screenshotPath,
    };
  } finally {
    page.off("pageerror", onPageError);
  }
}

function assertAuditRecord(rec: AuditRecord) {
  const ctx = `${rec.route} [${rec.mode}]`;

  expect.soft(rec.pageErrors, `${ctx}: uncaught pageerror`).toEqual([]);
  expect
    .soft(
      rec.scrollWidth,
      `${ctx}: horizontal overflow (scrollWidth=${rec.scrollWidth} > innerWidth=${rec.innerWidth}, offenders=${rec.overflowOffenders.join("; ")})`,
    )
    .toBeLessThanOrEqual(rec.innerWidth + 2);
  expect.soft(rec.brokenImages, `${ctx}: broken visible images`).toEqual([]);

  if (rec.route.startsWith("/admin")) {
    expect
      .soft(rec.publicHeaderCount, `${ctx}: duplicate public SiteHeader must not mount on /admin/*`)
      .toBe(0);
    expect
      .soft(rec.headerHeights.length, `${ctx}: expected exactly 1 single AdminShell sticky header`)
      .toBe(1);
  }

  if (rec.mode !== "mobile-light") {
    expect.soft(rec.headerHeights.length, `${ctx}: expected visible header`).toBeGreaterThan(0);
    for (const h of rec.headerHeights) {
      expect.soft(h, `${ctx}: desktop header height (${h}px) exceeds single-line 76px`).toBeLessThanOrEqual(76);
    }
  }

  expect
    .soft(
      rec.blockingAxe,
      `${ctx}: WCAG 2.1 AA critical/serious axe violations:\n${JSON.stringify(rec.blockingAxe, null, 2)}`,
    )
    .toEqual([]);
}

const collectedRecords: AuditRecord[] = [];

test.describe("Phase Q — Visual QA (Desktop 1440 Light/Dark & Mobile 390) + WCAG 2.1 AA Axe Audit", () => {
  test.setTimeout(300_000);

  test.afterAll(() => {
    if (DIAGNOSTIC_REPORT_PATH) {
      writeFileSync(DIAGNOSTIC_REPORT_PATH, JSON.stringify(collectedRecords, null, 2), "utf8");
    }
  });

  test("1. Public pages (Home, Search, Listing Detail, Project Detail, Agent Profile & Reviews)", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:cookie-consent", "all");
      localStorage.setItem("ancu:theme", "light");
    });

    for (const route of PUBLIC_ROUTES) {
      for (const mode of MODES) {
        const record = await auditRouteInMode(page, route, mode);
        collectedRecords.push(record);
        if (!COLLECT_ONLY) {
          assertAuditRecord(record);
        }
      }
    }
  });

  test("2. Admin Portal pages (Dashboard, Listings, Moderation, Agents & Reviews, Orders, Users, Settings)", async ({
    page,
  }) => {
    await loginAsDemo(page, /Quản trị viên sàn AnCư/i);

    for (const route of ADMIN_ROUTES) {
      for (const mode of MODES) {
        const record = await auditRouteInMode(page, route, mode);
        collectedRecords.push(record);
        if (!COLLECT_ONLY) {
          assertAuditRecord(record);
        }
      }
    }
  });

  test("3. Account Portal & Agent CRM pages (Profile, My Listings, CRM Board)", async ({ page }) => {
    await loginAsDemo(page, /Nguyễn Hoàng Minh/i);

    for (const route of ACCOUNT_CRM_ROUTES) {
      for (const mode of MODES) {
        const record = await auditRouteInMode(page, route, mode);
        collectedRecords.push(record);
        if (!COLLECT_ONLY) {
          assertAuditRecord(record);
        }
      }
    }
  });

  test("4. Redesign Highlights: Cormorant Garamond check & Optional QA Highlight Screenshots", async ({ page }) => {
    await page.context().clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:cookie-consent", "all");
      localStorage.setItem("ancu:theme", "light");
      document.documentElement.dataset.theme = "light";
      return document.fonts.ready;
    });

    const fontCheck = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      return {
        h1Family: h1 ? getComputedStyle(h1).fontFamily : "",
        hasCormorant: Array.from(document.fonts).some(
          (f) => f.family.toLowerCase().includes("cormorant garamond") && f.status === "loaded",
        ),
      };
    });
    expect(fontCheck.h1Family.toLowerCase()).toContain("cormorant garamond");
    expect(fontCheck.hasCormorant).toBe(true);

    if (!HIGHLIGHTS_DIR) return;

    mkdirSync(HIGHLIGHTS_DIR, { recursive: true });
    const settle = async () => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          }),
      );
      await page.waitForTimeout(500);
    };

    // Dismiss cookie banner if visible so highlight screenshots are unobstructed
    const cookieDialog = page.getByRole("dialog", { name: /Tùy chọn cookie/i });
    if (await cookieDialog.isVisible()) {
      await cookieDialog.getByRole("button", { name: /Chấp nhận tất cả/i }).click();
      await expect(cookieDialog).toBeHidden();
    }

    // 1. Clean Modern Homepage + Open AiSearchBox Dropdown Check overlapping Category Dock (1440x900 Light & Dark)
    const homeSearchInput = page.locator("input[data-ai-search-input]").first();
    await homeSearchInput.click();
    await homeSearchInput.fill("");
    await page.locator("#ai-suggest-lg").waitFor({ state: "visible", timeout: 8_000 }).catch(() => {});
    await page.waitForTimeout(450);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "home-modern-clean.png"), fullPage: false });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:theme", "dark");
      document.documentElement.dataset.theme = "dark";
    });
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "home-modern-clean-dark.png"), fullPage: false });

    // Restore light theme for subsequent full-window highlight captures
    await page.emulateMedia({ colorScheme: "light" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:theme", "light");
      document.documentElement.dataset.theme = "light";
    });

    // 2. Satellite Hybrid + Three.js Curtain-Wall 3D Map Onshore on /tim-kiem (1440x900 full-window)
    await page.goto("/tim-kiem?city=ho-chi-minh&view=map", { waitUntil: "load" });
    await page
      .getByRole("button", { name: "Sa bàn 3D", exact: true })
      .waitFor({ state: "visible", timeout: 12_000 })
      .catch(() => {});
    await page.locator('[data-saban-3d="serviced-only"]').evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    const mapCallout = page.locator('.saban-callout-badge[data-mode="3d"]').filter({ hasText: "12,5 tỷ" }).first();
    await mapCallout.waitFor({ state: "visible", timeout: 12_000 }).catch(() => {});
    if ((await mapCallout.count()) > 0) {
      await mapCallout.dispatchEvent("click");
    }
    await page.waitForTimeout(3_000);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "map-3d-satellite-glass.png"), fullPage: false });

    // 3. Cohesive 3-Photo Project Gallery on /du-an/the-metropole-thu-thiem (no Bitexco mismatch, no "phòng" labels)
    await page.goto("/du-an/the-metropole-thu-thiem", { waitUntil: "load" });
    await page.locator('[aria-label="Chuỗi phối cảnh và không gian dự án"]').evaluate((el) => {
      const galleryWrap = el.parentElement ?? el;
      const y = galleryWrap.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(600);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "project-gallery-cohesive.png"), fullPage: false });

    // 4. Tower3DExplorer ArchViz Complex Maquette + Clicked Unit Interior Drill-Down (1440x900 full-window)
    const towerSection = page.locator('section[aria-label*="Mô hình kiến trúc 3D tương tác"]');
    await towerSection.evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    const slider = towerSection.locator("#floor-slicer-the-metropole-thu-thiem");
    if (await slider.isVisible()) {
      await slider.fill("22");
    }
    await page.waitForTimeout(1_000);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "project-3d-archviz-maquette.png"), fullPage: false });

    // Also capture clicked-into-unit interior drill-down on Tower3DExplorer for complete visual inspection
    const enterInteriorBtn = towerSection
      .getByRole("status")
      .getByRole("button", { name: /Vào xem không gian & nội thất 3D/i });
    if (await enterInteriorBtn.isVisible()) {
      await enterInteriorBtn.click();
      await page.waitForTimeout(900);
      await settle();
      await page.screenshot({ path: join(HIGHLIGHTS_DIR, "project-3d-unit-interior.png"), fullPage: false });
    }

    // 5. Dollhouse3DViewer Inside-Room Eye-Level View + Open Furniture Spec Hotspot on /bat-dong-san/[slug] (1440x900)
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
      { waitUntil: "load" },
    );
    const tab3d = page.getByRole("tab", { name: /Mô hình 3D/i });
    await tab3d.click();
    const fpPanel = page.locator("#floorplan-panel");
    await fpPanel
      .getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i })
      .getByRole("button", { name: /Phòng khách/i })
      .click();
    await page.waitForTimeout(900);
    const sofaHotspot = fpPanel.getByRole("button", { name: /Sofa nỉ Bouclé Ý/i });
    if ((await sofaHotspot.count()) > 0) {
      await sofaHotspot.dispatchEvent("click");
    }
    await fpPanel.evaluate((el) => {
      const section = el.closest("section") ?? el;
      const y = section.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(800);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "listing-3d-inside-room.png"), fullPage: false });

    // ─── QA v4 CANONICAL 5 FULL-WINDOW 1440×900 HIGHLIGHTS ───

    // QA v4 #1: `cad-2d-3pn-blueprint.png` — Real-market 3PN CAD 2D Floor Plan (doors, 90° swing arcs, 2 separate WCs, laundry loggia & furniture symbols)
    await page.goto(
      "/bat-dong-san/can-ho-3pn-phu-my-hung-view-cong-vien-gan-truong-quoc-te-1006",
      { waitUntil: "load" },
    );
    await page.locator("#floorplan-panel").evaluate((el) => {
      const section = el.closest("section") ?? el;
      const y = section.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(600);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "cad-2d-3pn-blueprint.png"), fullPage: false });

    // QA v4 #2: `cad-land-lot-survey.png` — #3003 1/500 CAD Land Parcel Survey Blueprint (`<LandLotPlan />`)
    await page.goto("/bat-dong-san/dat-nen-100m-khu-do-thi-ven-song-han-da-co-so-3003", { waitUntil: "load" });
    await page.getByTestId("land-lot-plan").evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(600);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "cad-land-lot-survey.png"), fullPage: false });

    // QA v4 #3: `interior-3d-open-doors-appliances.png` — 3D Cutaway Interior showing open 38° doorways, TV, full kitchen sink/stove/fridge, separate WCs & AO shadows
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
      { waitUntil: "load" },
    );
    await page.getByRole("tab", { name: /Mô hình 3D/i }).click();
    const fp1001 = page.locator("#floorplan-panel");
    const pauseRotateBtn = fp1001.getByRole("button", { name: "Dừng xoay mô hình 3D" });
    if (await pauseRotateBtn.isVisible().catch(() => false)) {
      await pauseRotateBtn.click();
    }
    await fp1001.evaluate((el) => {
      const section = el.closest("section") ?? el;
      const y = section.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(1_200);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "interior-3d-open-doors-appliances.png"), fullPage: false });

    // QA v4 #4: `project-property-sets-3d.png` — `/du-an/the-metropole-thu-thiem` Architectural Scale-Model 3D + Typical Unit `PropertyImageSet` Showcase
    await page.goto("/du-an/the-metropole-thu-thiem", { waitUntil: "load" });
    const propSetShowcase = page.locator(
      'section[aria-label*="Bộ sưu tập Loại hình Căn hộ và Không gian mẫu"]',
    );
    const setTabs = propSetShowcase.getByRole("tablist", { name: "Chọn loại hình căn hộ mẫu" }).getByRole("tab");
    if ((await setTabs.count()) >= 2) {
      await setTabs.nth(1).click();
    }
    const tower3dSec = page.locator('section[aria-label*="Mô hình kiến trúc 3D tương tác"]');
    const pauseTowerBtn = tower3dSec.getByRole("button", { name: /Dừng xoay/i });
    if (await pauseTowerBtn.isVisible().catch(() => false)) {
      await pauseTowerBtn.click();
    }
    // Frame both the 3D Architectural Scale-Model Complex AND the 3-tab Typical Unit PropertyImageSet Showcase together in 1440×900
    await tower3dSec.evaluate((el) => {
      const canvasWrap = el.querySelector("canvas")?.parentElement ?? el;
      const y = canvasWrap.getBoundingClientRect().top + window.scrollY + 85;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(1_200);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "project-property-sets-3d.png"), fullPage: false });

    // QA v4 #5: `gis-satellite-parcel-saban.png` — `/tim-kiem` Satellite 3D Sa Bàn aligned to street bearing with projected solar ground shadow
    await page.goto("/tim-kiem?city=ho-chi-minh&view=map", { waitUntil: "load" });
    await page
      .getByRole("button", { name: "Sa bàn 3D", exact: true })
      .waitFor({ state: "visible", timeout: 12_000 })
      .catch(() => {});
    await page.locator('[data-saban-3d="serviced-only"]').evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    const sabanPin = page.locator('.saban-callout-badge[data-mode="3d"]').filter({ hasText: "12,5 tỷ" }).first();
    await sabanPin.waitFor({ state: "visible", timeout: 12_000 }).catch(() => {});
    if ((await sabanPin.count()) > 0) {
      await sabanPin.dispatchEvent("click");
    }
    await page.waitForTimeout(3_500);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "gis-satellite-parcel-saban.png"), fullPage: false });

    // ─── QA v5 CANONICAL 4 FULL-WINDOW 1440×900 HIGHLIGHTS ───

    // QA v5 #1: `cards-equal-height-borderless.png` — 4 mixed cards in a row (Đất nền #3003, Văn phòng #1011, Nhà phố 5PN #1010, Căn hộ VIP #1001) with 0px height delta & ZERO horizontal divider lines
    await page.context().clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:cookie-consent", "all");
      localStorage.setItem("ancu:theme", "light");
      localStorage.setItem("ancu:favorites", JSON.stringify(["3003", "1011", "1010", "1001"]));
      localStorage.removeItem("ancu:recent");
      document.documentElement.dataset.theme = "light";
    });
    await page.goto("/da-luu", { waitUntil: "load" });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(600);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "cards-equal-height-borderless.png"), fullPage: false });

    // QA v5 #2: `home-animated-marquee-tabs.png` — Homepage with MarketPulseMarquee ticker, AnimatedCounter Trust Bar, interactive category tabs & borderless cards
    await page.evaluate(() => {
      localStorage.removeItem("ancu:recent");
    });
    await page.goto("/", { waitUntil: "load" });
    const homeFilterGroup = page.getByRole("group", { name: /Lọc nhanh loại hình bất động sản nổi bật/i });
    await homeFilterGroup.getByRole("button", { name: /^Căn hộ/i }).click();
    await page.waitForTimeout(500);
    await page
      .getByRole("region", { name: /Nhịp đập thị trường bất động sản trực tiếp \d{4}/i })
      .evaluate((marqueeEl) => {
        // Frame Trust Proof Bar + MarketPulseMarquee + Interactive Category Tabs + Full 4-Card Row together in 1440×900
        const y = marqueeEl.getBoundingClientRect().top + window.scrollY - 175;
        window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
      });
    await page.waitForTimeout(700);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "home-animated-marquee-tabs.png"), fullPage: false });

    // QA v5 #3: `dang-tin-2d-3d-studio.png` — /dang-tin 2-column Creator Studio with architectural/GIS/360° inputs on left & live CAD 2D / 3D preview on right
    await loginAsDemo(page, /Nguyễn Hoàng Minh/i);
    await page.evaluate(() => {
      localStorage.setItem("ancu:theme", "light");
      document.documentElement.dataset.theme = "light";
    });
    await page.goto("/dang-tin", { waitUntil: "load" });
    await page.locator('select[name="projectSlug"]').selectOption("the-metropole-thu-thiem");
    const mtp2BrBtn = page.getByRole("button", { name: /MTP-2BR-CORNER/i });
    if (await mtp2BrBtn.isVisible().catch(() => false)) {
      await mtp2BrBtn.click();
    }
    await page.getByRole("heading", { name: /2\. Công năng Kiến trúc & Pháp lý/i }).evaluate((h2) => {
      const card = h2.closest("section") ?? h2;
      const y = card.getBoundingClientRect().top + window.scrollY - 78;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    });
    await page.waitForTimeout(700);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "dang-tin-2d-3d-studio.png"), fullPage: false });

    // QA v5 #4: `admin-project-3d-studio.png` — /admin/du-an editor with custom 3D Towers & GIS Satellite parcel controls
    await loginAsDemo(page, /Quản trị viên sàn AnCư/i);
    await page.evaluate(() => {
      localStorage.setItem("ancu:theme", "light");
      document.documentElement.dataset.theme = "light";
    });
    await page.goto("/admin/du-an", { waitUntil: "load" });
    await page.getByRole("button", { name: /Thêm dự án mới/i }).click();
    await page.getByPlaceholder("VD: The Global City Thủ Đức").fill("The Horizon Thủ Thiêm");
    await page.getByPlaceholder("VD: Masterise Homes").fill("Masterise Homes");
    await page.getByPlaceholder("Số đường, đại lộ…").fill("88 Đại lộ Vòng Cung");
    await page.getByRole("button", { name: /Thêm toà tháp \(2\/4\)/i }).click();
    await page.getByRole("heading", { name: /2\. Cấu hình Quần thể Toà tháp 3D/i }).evaluate((h3) => {
      const section = h3.closest("section") ?? h3;
      section.scrollIntoView({ block: "start", behavior: "instant" });
    });
    await page.waitForTimeout(700);
    await settle();
    await page.screenshot({ path: join(HIGHLIGHTS_DIR, "admin-project-3d-studio.png"), fullPage: false });
  });
});
