import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("AnCư Real Estate Marketplace E2E", () => {
  test("1. Homepage AI search -> Listing Detail (Virtual Staging, 2D Floor Plan, DTI Mortgage)", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("một câu nói");

    const searchBox = page.getByRole("combobox");
    await searchBox.fill("căn hộ 2PN Quận 7 dưới 9 tỷ");
    await searchBox.press("Enter");

    await expect(page).toHaveURL(/\/tim-kiem\?q=/);
    await expect(page.getByText("AI hiểu bạn cần:")).toBeVisible();
    await expect(page.getByText("1 kết quả")).toBeVisible();

    await page.getByRole("link", { name: /Phú Mỹ Hưng/i }).first().click();
    await expect(page).toHaveURL(/\/bat-dong-san\//);

    // AI Virtual Staging & 2D Floor Plan
    await expect(page.getByRole("heading", { name: /AI Virtual Staging/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Mặt bằng 2D tương tác/i })).toBeVisible();
    await page.getByRole("button", { name: "ft²" }).click();
    await expect(page.getByText(/ft²/).first()).toBeVisible();

    // Bank Mortgage Reducing Balance & DTI check
    await page.getByRole("button", { name: "Dư nợ giảm dần" }).click();
    await expect(page.getByText(/Tháng cuối chỉ còn:/)).toBeVisible();
    await page.getByLabel(/Thu nhập hộ gia đình/i).fill("250");
    await expect(page.getByText(/Đủ điều kiện duyệt vay sơ bộ/)).toBeVisible();
  });

  test("2. Standalone AI Property Valuation (/dinh-gia) updates estimate live", async ({ page }) => {
    await page.goto("/dinh-gia");
    await expect(page.getByRole("heading", { level: 1, name: /AI Định giá nhà đất \d{4}/i })).toBeVisible();
    await expect(page.getByText(/~\$\d+/)).toBeVisible();

    const priceLocator = page.locator("p.text-4xl");
    const initialPrice = await priceLocator.textContent();
    await page.locator('select[name="avmType"]').selectOption("biet-thu");
    await expect(priceLocator).not.toHaveText(initialPrice ?? "");
  });

  test("3. Legal OCR Title Check & SHA-256 Digital Deposit Contract (/cong-cu)", async ({ page }) => {
    await page.goto("/cong-cu");
    await page.getByRole("button", { name: "Quét thử Sổ hồng khớp chuẩn" }).click();
    await expect(page.getByText("Pháp lý khớp 100% với tin đăng")).toBeVisible();

    await page.getByRole("button", { name: /Hợp đồng đặt cọc ký số/i }).click();
    await page.getByRole("button", { name: /Ký điện tử & Tạo dấu vân tay SHA-256/i }).click();
    await expect(page.getByText("Đã ký điện tử & niêm phong toàn vẹn SHA-256")).toBeVisible();
    await expect(page.locator("main p.font-mono").first()).toHaveText(/^[a-f0-9]{64}$/);
  });

  test("4. Programmatic SEO landing page (/nha-dat/ban-can-ho-thu-duc) & Compare (/so-sanh)", async ({ page }) => {
    await page.goto("/nha-dat/ban-can-ho-thu-duc");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Thủ Đức");
    await expect(page.getByText("112 triệu/m²", { exact: true })).toBeVisible();
    await expect(page.getByText(/Câu hỏi thường gặp/)).toBeVisible();

    await page.goto("/so-sanh");
    const quickBtns = page.locator("button").filter({ hasText: /m² ·/ });
    await quickBtns.nth(0).click();
    await page.getByLabel("Thêm bất động sản vào bảng so sánh").selectOption({ index: 1 });
    await expect(page.getByRole("heading", { name: /So sánh bất động sản \(2\/4\)/ })).toBeVisible();
    await expect(page.getByText("Rộng nhất")).toBeVisible();
  });

  test("5. Health API & MCP JSON-RPC Server respond with Rate Limit headers", async ({ request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(health.headers()["x-ratelimit-limit"]).toBe("120");
    const healthJson = await health.json();
    expect(healthJson.status).toBe("ok");
    expect(healthJson.counts.listings).toBeGreaterThanOrEqual(20);

    const mcp = await request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(mcp.status()).toBe(200);
    const mcpJson = await mcp.json();
    expect(mcpJson.result.tools).toHaveLength(5);
  });

  test("6. Transfer Taxes, 5Y Investment Simulator, Bát Trạch Feng Shui & Dynamic OG Image", async ({ page, request }) => {
    await page.goto("/cong-cu?tab=finance");
    await expect(page.getByRole("heading", { name: /Tính thuế phí sang tên/i })).toBeVisible();
    await expect(page.getByText(/Tổng thuế phí Bên mua/i)).toBeVisible();
    await expect(page.getByText(/Tổng ROI 5 năm/i)).toBeVisible();

    await page.getByRole("button", { name: /Phong thủy Bát Trạch/i }).click();
    await expect(page.getByText(/Cung Khảm · Hành Thủy/i)).toBeVisible();
    await expect(page.getByText(/Thuộc Đông Tứ Mệnh/i)).toBeVisible();

    // Đổi năm sinh sang 1992 (Nam -> Cung Cấn, Tây Tứ Mệnh)
    await page.locator('input[name="birthYear"]').fill("1992");
    await expect(page.getByText(/Cung Cấn · Hành Thổ/i)).toBeVisible();

    // Kiểm tra dynamic OpenGraph PNG được tạo từ next/og cho trang chi tiết tin
    const ogRes = await request.get(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001/opengraph-image",
    );
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()["content-type"]).toContain("image/png");
    expect((await ogRes.body()).byteLength).toBeGreaterThan(5_000);
  });

  test("7. Demo Agent Login (/dang-nhap) -> CRM Board (/quan-ly) & Live AI Chat (/tin-nhan)", async ({ page }) => {
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();
    await expect(page.getByText(/CCHN-79-2026-01234/)).toBeVisible();

    await page.goto("/quan-ly");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Quản lý khách hàng/i);
    await expect(page.getByText(/Tổng khách tiềm năng \(Lead\)/i)).toBeVisible();

    await page.goto("/tin-nhan");
    await expect(page.getByText(/Hội thoại \(/)).toBeVisible();
    const brokerQuickReply = "Mình gửi anh/chị thêm thông tin sổ hồng và mặt bằng nhé.";
    await page.getByRole("button", { name: brokerQuickReply }).click();
    await expect(page.getByText("Bạn (Môi giới)").last()).toBeVisible();
    await expect(page.locator("div.bg-brand").filter({ hasText: brokerQuickReply }).last()).toBeVisible();
  });

  test("8. Global Command Palette (Ctrl+K) & Floating AI Assistant Generative UI", async ({ page }) => {
    await page.goto("/dinh-gia");

    // Mở Command Palette bằng phím tắt Ctrl+K, gõ "Phong thủy" và điều hướng nhanh
    await page.keyboard.press("Control+k");
    const cmdDialog = page.getByRole("dialog", { name: /Tìm kiếm nhanh AnCư/i });
    await expect(cmdDialog).toBeVisible();
    await cmdDialog.locator('input[name="commandQuery"]').fill("Phong thủy");
    await cmdDialog.getByRole("button", { name: /Tra cứu Phong thủy Bát Trạch/i }).click();
    await expect(page).toHaveURL(/\/cong-cu\?tab=fengshui/);

    // Mở Trợ lý AI nổi và hỏi Phong thủy -> kiểm tra Generative UI card trả về trong khung chat
    await page.getByRole("button", { name: /Mở Trợ lý AI/i }).click();
    const aiDialog = page.getByRole("dialog", { name: /Trợ lý AI AnCư/i });
    await expect(aiDialog).toBeVisible();
    await aiDialog.getByRole("button", { name: /Sinh năm 1990 nam hợp hướng nhà nào\?/i }).click();
    await expect(aiDialog.getByText(/Cung Khảm \(Thủy\) · Đông Tứ Mệnh/)).toBeVisible();
  });

  test("9. Project Unit Inventory Matrix (/du-an/[slug]), Price History Watch & Report Listing", async ({ page }) => {
    await page.goto("/du-an/the-metropole-thu-thiem");
    await expect(page.getByRole("heading", { name: /Giỏ hàng theo Tòa & Tầng/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Tiến độ pháp lý & Xây dựng/i })).toBeVisible();

    // Chọn gói Thanh toán nhanh chiết khấu 6% -> hiển thị giá gốc gạch ngang & tiết kiệm
    await page.getByRole("button", { name: /Thanh toán nhanh \(95%\)/i }).click();
    await expect(page.getByText(/Tiết kiệm ngay/i)).toBeVisible();

    // Kiểm tra Lịch sử biến động giá, nút Theo dõi giảm giá & Báo cáo tin sai sự thật trên chi tiết tin
    await page.goto("/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001");
    await expect(page.getByRole("heading", { name: /Lịch sử biến động giá/i })).toBeVisible();
    await page.getByRole("button", { name: /Nhận cảnh báo giảm giá/i }).click();
    await expect(page.getByRole("button", { name: /Đang theo dõi giảm giá/i })).toBeVisible();

    await page.getByRole("button", { name: /Báo cáo tin sai sự thật/i }).click();
    const reportDialog = page.getByRole("dialog", { name: /Báo cáo tin đăng sai sự thật/i });
    await expect(reportDialog).toBeVisible();
    await expect(reportDialog.getByText(/Giá đăng ảo/)).toBeVisible();
  });

  test("10. RBAC & Security: unauthenticated redirects, Buyer 403, Moderator scoped access", async ({ page }) => {
    const loginDemo = async (accountRegex: RegExp) => {
      await page.context().clearCookies();
      await page.goto("/dang-nhap");
      await page.getByRole("button", { name: /Demo nhanh/i }).click();
      await page.getByRole("button", { name: accountRegex }).click();
      await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();
    };

    // 1. Unauthenticated access to /admin and /quan-ly redirects to /dang-nhap?next=...
    await page.context().clearCookies();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dang-nhap\?next=%2Fadmin/);
    await page.goto("/quan-ly");
    await expect(page).toHaveURL(/\/dang-nhap\?next=%2Fquan-ly/);

    // 2. Demo Buyer hitting /admin or /quan-ly gets /forbidden
    await loginDemo(/Trần Gia Huy/i);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/forbidden/);
    await expect(page.getByRole("heading", { name: /không có quyền xem trang này/i })).toBeVisible();

    await page.goto("/quan-ly");
    await expect(page).toHaveURL(/\/forbidden/);

    // 3. Demo Moderator accesses /admin & /admin/kiem-duyet cleanly, but /admin/nguoi-dung -> /forbidden
    await loginDemo(/Lê Minh Quân/i);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: /Xin chào, Lê Minh Quân/i })).toBeVisible();

    await page.goto("/admin/kiem-duyet");
    await expect(page.getByRole("heading", { name: /Hàng đợi kiểm duyệt tin đăng/i })).toBeVisible();

    await page.goto("/admin/nguoi-dung");
    await expect(page).toHaveURL(/\/forbidden/);
  });

  test("11. Admin Portal (/admin): KPI dashboard, 30d chart & all 13 admin pages render cleanly", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Quản trị viên sàn AnCư/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    // Dashboard: KPIs + 30-day SVG activity chart
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /Xin chào, Quản trị viên AnCư/i })).toBeVisible();
    await expect(page.getByText("Tin đang hiển thị")).toBeVisible();
    await expect(page.getByText("Doanh thu đã thanh toán")).toBeVisible();
    await expect(page.locator("svg").first()).toBeVisible();

    const adminPages: [string, RegExp][] = [
      ["/admin/tin-dang", /Quản lý toàn bộ Tin đăng/i],
      ["/admin/kiem-duyet", /Hàng đợi kiểm duyệt tin đăng/i],
      ["/admin/bao-cao", /Báo cáo vi phạm từ người dùng/i],
      ["/admin/du-an", /Quản lý Dự án & Bảng hàng/i],
      ["/admin/cam-nang", /Quản lý bài viết Cẩm nang/i],
      ["/admin/nguoi-dung", /Quản lý Người dùng & Vai trò/i],
      ["/admin/moi-gioi", /Duyệt hồ sơ Môi giới/i],
      ["/admin/don-hang", /Đơn hàng & Hoàn tiền/i],
      ["/admin/goi-dich-vu", /Gói dịch vụ & Mã khuyến mãi/i],
      ["/admin/lien-he", /Hộp thư Liên hệ & Hỗ trợ/i],
      ["/admin/nhat-ky", /Nhật ký kiểm toán/i],
      ["/admin/cai-dat", /Cài đặt nền tảng AnCư/i],
    ];

    for (const [path, headingRegex] of adminPages) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path.replace("/", "\\/")}$`));
      await expect(page.getByRole("heading", { name: headingRegex })).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  test("12. Account Portal, Agent Kanban CRM, Legal/Support Pages & Search Pagination", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Demo Agent: Account Portal & Personal Kanban/Calendar CRM
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/tai-khoan");
    await expect(page.getByRole("heading", { name: /Nguyễn Hoàng Minh/i })).toBeVisible();

    await page.goto("/tai-khoan/tin-cua-toi");
    await expect(page.getByRole("heading", { name: /Tin của tôi/i })).toBeVisible();

    await page.goto("/tai-khoan/thong-bao");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Thông báo/i);

    await page.goto("/tai-khoan/cai-dat");
    await expect(page.getByText(/Nghị định 13\/2023/i).first()).toBeVisible();

    await page.goto("/quan-ly");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Quản lý khách hàng/i);
    await expect(page.getByRole("button", { name: /Phễu Kanban/i })).toBeVisible();
    await page.getByRole("button", { name: /Lịch hẹn xem nhà \(Tuần\)/i }).click();
    await expect(page.getByText("T2", { exact: true })).toBeVisible();

    // Legal pages + Cookie Banner
    await page.goto("/quy-che-hoat-dong");
    await expect(page.getByRole("heading", { name: /Quy chế hoạt động Sàn giao dịch TMĐT AnCư/i })).toBeVisible();
    const cookieDialog = page.getByRole("dialog", { name: /Tùy chọn cookie/i });
    if (await cookieDialog.isVisible()) {
      await cookieDialog.getByRole("button", { name: /Chấp nhận tất cả/i }).click();
      await expect(cookieDialog).toBeHidden();
    }

    await page.goto("/chinh-sach-bao-mat");
    await expect(page.getByRole("heading", { name: /Chính sách bảo mật/i })).toBeVisible();

    // Help Center live FAQ search
    await page.goto("/tro-giup");
    await expect(page.getByRole("heading", { name: /Chúng tôi có thể giúp gì cho bạn/i })).toBeVisible();
    await page.locator("#faq-search").fill("SHA-256");
    await expect(page.getByText(/Soi Sổ hồng OCR và Hợp đồng đặt cọc ký số SHA-256/i)).toBeVisible();

    // Contact form submission
    await page.goto("/lien-he");
    await page.locator("#contact-name").fill("Nguyễn Kiểm Thử E2E");
    await page.locator("#contact-phone").fill("0901 222 333");
    await page.locator("#contact-email").fill("e2e@ancu.vn");
    await page.locator("#contact-message").fill("Kiểm thử gửi yêu cầu hỗ trợ tự động từ Playwright E2E.");
    await page.getByRole("button", { name: /Gửi yêu cầu hỗ trợ/i }).click();
    await expect(page.getByText(/Đã tiếp nhận yêu cầu hỗ trợ/i)).toBeVisible();
    await expect(page.getByText(/Mã hồ sơ:/)).toBeVisible();

    // Search Pagination (?trang=2)
    await page.goto("/tim-kiem");
    const pagination = page.getByRole("navigation", { name: "Phân trang" });
    await expect(pagination).toBeVisible();
    await pagination.getByRole("link", { name: "Trang 2" }).click();
    await expect(page).toHaveURL(/\/tim-kiem\?trang=2/);
    await expect(page.getByText(/Hiển thị 13–/)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("13. Phase A Security: /tin-nhan & /dang-tin auth gates, /api/upload 401, Scoped Chat Privacy & SEO", async ({
    page,
    request,
  }) => {
    await page.context().clearCookies();

    // 1. Unauthenticated access to /tin-nhan & /dang-tin redirects to /dang-nhap?next=...
    await page.goto("/tin-nhan");
    await expect(page).toHaveURL(/\/dang-nhap\?next=%2Ftin-nhan/);
    await page.goto("/dang-tin");
    await expect(page).toHaveURL(/\/dang-nhap\?next=%2Fdang-tin/);

    // 2. Unauthenticated POST /api/upload returns 401
    const unauthUpload = await request.post("/api/upload", {
      multipart: {
        files: {
          name: "unauth.png",
          mimeType: "image/png",
          buffer: Buffer.from("89504e470d0a1a0a", "hex"),
        },
      },
    });
    expect(unauthUpload.status()).toBe(401);

    // 3. SEO hardening: robots.txt disallow rules & sitemap.xml legal/support coverage
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    for (const blocked of ["/admin", "/tai-khoan", "/dang-tin", "/tin-nhan", "/bao-tri"]) {
      expect(robotsTxt).toContain(`Disallow: ${blocked}`);
    }

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    for (const seoRoute of ["/quy-che-hoat-dong", "/chinh-sach-bao-mat", "/tro-giup", "/lien-he"]) {
      expect(sitemapXml).toContain(seoRoute);
    }

    // 4. Scoped private inbox: Moderator (non-participant) sees 0 threads, Buyer sees own thread without AI toggle button
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Lê Minh Quân/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/tin-nhan");
    await expect(page.getByText("Hội thoại (0)")).toBeVisible();
    await expect(page.locator("main").getByText(/The Metropole Thủ Thiêm/i)).toHaveCount(0);

    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Trần Gia Huy/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/tin-nhan");
    await expect(page.getByText(/Hội thoại \(1\)/)).toBeVisible();
    await expect(page.getByText(/Trợ lý AI 24\/7: Đang hỗ trợ/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Trợ lý AI 24\/7:/ })).toHaveCount(0);
  });

  test("14. Phase B/C1 Real WebP Upload (/api/media), Server pHash Duplicate Warning, AI Auto-Approve & Banned Keyword Gate", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/dang-tin");
    await expect(page.getByRole("heading", { name: /Đăng tin bất động sản/i })).toBeVisible();

    // Fill high-quality Thủ Đức apartment matching AVM (~10.6 tỷ / 95m²) first (also confirms React hydration)
    await page.locator('select[name="city"]').selectOption("ho-chi-minh");
    await page.locator('select[name="district"]').selectOption("thu-duc");
    await page
      .locator("#post-title")
      .fill("Bán căn hộ 2PN 95m² tại Thủ Đức, tầng cao view sông Sài Gòn thoáng mát");
    await page.locator('input[name="streetAddress"]').fill("15 Nguyễn Cơ Thạch, Phường An Lợi Đông");
    await page.locator('input[name="area"]').fill("95");
    await page.locator('input[name="price"]').fill("10.6");
    await page
      .locator('textarea[name="description"]')
      .fill(
        "Căn góc tầng cao ban công hướng Đông Nam đón gió mát quanh năm, nội thất cao cấp đồng bộ, pháp lý sổ hồng lâu dài sẵn sàng công chứng sang tên ngay.",
      );
    await expect(page.getByText(/Điểm chất lượng tin AI: (8\d|9\d|100)\/100/)).toBeVisible();

    // Upload 3 real photos -> server sharp optimizes to /uploads/*.webp + computes 64-bit pHash
    const sampleDir = join(process.cwd(), "public", "images", "listings");
    const uploadDone1 = page.waitForResponse(
      (res) => res.url().includes("/api/upload") && res.request().method() === "POST",
    );
    await page.locator('input[type="file"][multiple]').setInputFiles([
      join(sampleDir, "apt-living.jpg"),
      join(sampleDir, "apt-bedroom.jpg"),
      join(sampleDir, "apt-kitchen.jpg"),
    ]);
    expect((await uploadDone1).status()).toBe(200);

    const uploadedImgs = page.locator('img[src^="/api/media/"]');
    await expect(uploadedImgs).toHaveCount(3);
    await expect(page.getByText("Ảnh bìa")).toBeVisible();

    // Verify dynamic /api/media/[filename] route serves immutable WebP with ETag
    const firstMediaSrc = await uploadedImgs.first().getAttribute("src");
    expect(firstMediaSrc).toMatch(/^\/api\/media\/.+\.webp$/);
    const mediaRes = await request.get(firstMediaSrc!);
    expect(mediaRes.status()).toBe(200);
    expect(mediaRes.headers()["content-type"]).toBe("image/webp");
    expect(mediaRes.headers()["cache-control"]).toContain("immutable");
    expect(mediaRes.headers()["etag"]).toBeTruthy();

    await expect(page.getByText(/Điểm chất lượng tin AI: (9\d|100)\/100/)).toBeVisible();
    await page.getByRole("button", { name: /^Đăng tin$/ }).click();

    await expect(
      page.getByRole("heading", { name: /đã được AI duyệt tự động & hiển thị công khai!/i }),
    ).toBeVisible();

    // Verify public listing detail renders cleanly
    await page.getByRole("link", { name: /Xem tin công khai/i }).click();
    await expect(page).toHaveURL(/\/bat-dong-san\//);
    await expect(
      page.getByRole("heading", {
        name: /Bán căn hộ 2PN 95m² tại Thủ Đức, tầng cao view sông Sài Gòn thoáng mát/i,
      }),
    ).toBeVisible();

    // Re-uploading the same photo on /dang-tin triggers Server pHash duplicate warning, and banned keyword forces pending
    await page.goto("/dang-tin");
    await page.locator('select[name="city"]').selectOption("ho-chi-minh");
    await page.locator('select[name="district"]').selectOption("thu-duc");
    await page
      .locator("#post-title")
      .fill("Bán căn hộ 2PN 95m² tại Thủ Đức, vị trí trung tâm gần tuyến Metro");
    await expect(page.getByText(/Điểm chất lượng tin AI: 57\/100/)).toBeVisible();

    const uploadDone2 = page.waitForResponse(
      (res) => res.url().includes("/api/upload") && res.request().method() === "POST",
    );
    await page.locator('input[type="file"][multiple]').setInputFiles([join(sampleDir, "apt-living.jpg")]);
    expect((await uploadDone2).status()).toBe(200);
    await expect(page.getByText(/Server pHash/i)).toBeVisible();

    await page.locator('input[name="streetAddress"]').fill("18 Mai Chí Thọ, Phường An Phú");
    await page.locator('input[name="area"]').fill("95");
    await page.locator('input[name="price"]').fill("10.6");
    await page
      .locator('textarea[name="description"]')
      .fill(
        "Căn hộ hoàn thiện đầy đủ nội thất, chủ nhà cam kết lợi nhuận cao mỗi năm cho khách mua đầu tư cho thuê dài hạn.",
      );
    await page.getByRole("button", { name: /^Đăng tin$/ }).click();
    await expect(page.getByRole("heading", { name: /Đang chờ kiểm duyệt/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("15. Phase B/C3 Live HTTP 503 Maintenance Mode: Proxy 503 + Retry-After vs Admin Bypass & Clean Restore", async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    // 1. Public /bao-tri page works cleanly in normal mode
    await page.context().clearCookies();
    await page.goto("/bao-tri");
    await expect(page.getByText(/Hệ thống hoạt động bình thường/i)).toBeVisible();

    // 2. Login as Admin to toggle Maintenance Mode
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Quản trị viên sàn AnCư/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/admin/cai-dat");
    const maintCheckbox = page
      .locator("section")
      .filter({ hasText: /Chế độ bảo trì hệ thống/i })
      .locator('input[type="checkbox"]');
    await expect(maintCheckbox).toBeVisible();

    try {
      if (!(await maintCheckbox.isChecked())) {
        await maintCheckbox.check();
      }
      await page.getByRole("button", { name: /Lưu toàn bộ cài đặt/i }).click();
      await expect(page.getByText(/Đã lưu cài đặt sàn/i)).toBeVisible();

      // Admin browsing homepage gets HTTP 200 and sees compact amber warning banner, NOT full-screen lock overlay
      const adminHomeRes = await page.goto("/");
      expect(adminHomeRes?.status()).toBe(200);
      await expect(
        page.getByText(/Chế độ bảo trì đang BẬT — khách vãng lai đang thấy màn hình bảo trì/i),
      ).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);

      // Non-allowlisted public API returns real HTTP 503 + Retry-After: 3600 while /api/health stays 200
      const apiBlocked = await request.get("/api/listings");
      expect(apiBlocked.status()).toBe(503);
      expect(apiBlocked.headers()["retry-after"]).toBe("3600");
      expect(await apiBlocked.json()).toEqual({ error: "Hệ thống đang bảo trì" });

      const apiHealth = await request.get("/api/health");
      expect(apiHealth.status()).toBe(200);

      // Anonymous visitor in isolated context gets HTTP 503 + Retry-After: 3600 on /, while /bao-tri & /dang-nhap remain reachable (200)
      const guestCtx = await browser.newContext();
      try {
        const guestPage = await guestCtx.newPage();
        const guestHomeRes = await guestPage.goto("/");
        expect(guestHomeRes?.status()).toBe(503);
        expect(guestHomeRes?.headers()["retry-after"]).toBe("3600");
        const overlay = guestPage.getByRole("alertdialog");
        await expect(overlay).toBeVisible();
        await expect(overlay.getByText(/Sàn AnCư đang nâng cấp định kỳ/i)).toBeVisible();
        await expect(overlay.getByRole("link", { name: /Đăng nhập Quản trị viên/i })).toBeVisible();

        const baoTriRes = await guestPage.goto("/bao-tri");
        expect(baoTriRes?.status()).toBe(200);
        await expect(
          guestPage.getByRole("heading", { name: /Sàn bất động sản AnCư đang bảo trì nâng cấp/i }),
        ).toBeVisible();

        const loginRes = await guestPage.goto("/dang-nhap");
        expect(loginRes?.status()).toBe(200);
        await expect(guestPage.getByRole("alertdialog")).toHaveCount(0);
        await expect(guestPage.getByRole("heading", { name: /Đăng nhập AnCư/i })).toBeVisible();
      } finally {
        await guestCtx.close();
      }
    } finally {
      // Always turn Maintenance Mode back OFF as Admin
      await page.goto("/admin/cai-dat");
      const restoreCheckbox = page
        .locator("section")
        .filter({ hasText: /Chế độ bảo trì hệ thống/i })
        .locator('input[type="checkbox"]');
      if (await restoreCheckbox.isChecked()) {
        await restoreCheckbox.uncheck();
        await page.getByRole("button", { name: /Lưu toàn bộ cài đặt/i }).click();
        await expect(page.getByText(/Đã lưu cài đặt sàn/i)).toBeVisible();
      }
    }
  });

  test("16. Phase C1/C2/C3: Deep Health, Media Validation, Cryptographic OTP Login, Passkey UI & IPN Forgery Rejection", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Deep /api/health probe verifies store, backups, uploads & optional services
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      checks: {
        store: { readable: boolean; writable: boolean; backups: number };
        uploads: { writable: boolean; storageMode: string };
      };
    };
    expect(health.status).toBe("ok");
    expect(health.checks.store.readable).toBe(true);
    expect(health.checks.store.writable).toBe(true);
    expect(health.checks.uploads.writable).toBe(true);
    expect(["local", "s3"]).toContain(health.checks.uploads.storageMode);

    // 2. /api/media rejects invalid extensions (400) & missing files (404); /api/admin/cleanup-media rejects unauth (401)
    expect((await request.get("/api/media/bad.svg")).status()).toBe(400);
    expect((await request.get("/api/media/nonexistent-qa-file.webp")).status()).toBe(404);
    expect((await request.post("/api/admin/cleanup-media")).status()).toBe(401);

    // 3. Forged VNPay & MoMo IPN webhooks are rejected by HMAC signature verification
    const badVnPay = await request.get(
      "/api/payments/vnpay/ipn?vnp_TxnRef=ORD-2612-001&vnp_Amount=89000000&vnp_ResponseCode=00&vnp_SecureHash=deadbeef",
    );
    expect(badVnPay.status()).toBe(200);
    expect(await badVnPay.json()).toEqual({ RspCode: "97", Message: "Invalid Checksum" });

    const badMoMo = await request.post("/api/payments/momo/ipn", {
      data: {
        partnerCode: "MOMO_ANCU",
        orderId: "ORD-2612-001",
        requestId: "REQ-FORGED",
        amount: 890000,
        transId: 123456,
        resultCode: 0,
        responseTime: 1796495000000,
        signature: "forged-hmac-signature",
      },
    });
    expect(badMoMo.status()).toBe(400);
    expect(await badMoMo.json()).toMatchObject({ resultCode: 13 });

    // 4. Real cryptographic OTP request -> verify login flow & WebAuthn Passkey registration UI
    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.locator('input[name="phone"]').fill("0909 555 777");
    await page.getByRole("button", { name: /^Gửi mã OTP$/ }).click();
    await expect(page.getByText(/Đã phát hành mã OTP mã hoá SHA-256/i)).toBeVisible();
    await page.getByRole("button", { name: /Xác nhận & Đăng nhập/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Đăng ký Passkey mới/i })).toBeVisible();
    await page.getByRole("button", { name: /^Đăng xuất$/ }).click();
    await expect(page.getByRole("heading", { name: /Đăng nhập AnCư/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("17. P0 VNPay Sandbox Checkout -> /thanh-toan/sandbox/[orderId] -> Signed HMAC IPN -> /thanh-toan/ket-qua Paid & VIP", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Unauthenticated checkout on /bang-gia prompts login instead of creating an order
    await page.context().clearCookies();
    await page.goto("/bang-gia");
    const vipCard = page.locator("article").filter({ hasText: "VIP Nổi bật" }).first();
    await vipCard.getByRole("button", { name: /Chọn gói này/i }).click();
    const dialog = page.getByRole("dialog", { name: /Thanh toán VIP Nổi bật/i });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /VNPay QR/i }).click();
    await dialog.getByRole("button", { name: /Tiếp tục thanh toán qua VNPay QR/i }).click();
    await expect(dialog.getByRole("alert")).toContainText(/Vui lòng đăng nhập/i);
    await expect(dialog.getByRole("link", { name: /Đăng nhập ngay để tiếp tục/i })).toHaveAttribute(
      "href",
      "/dang-nhap?next=/bang-gia",
    );

    // 2. Login as Demo Agent and checkout VIP 7d via VNPay QR with promo ANCU2026 (-15% -> 169.150 đ)
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/bang-gia");
    await page
      .locator("article")
      .filter({ hasText: "VIP Nổi bật" })
      .first()
      .getByRole("button", { name: /Chọn gói này/i })
      .click();
    const authDialog = page.getByRole("dialog", { name: /Thanh toán VIP Nổi bật/i });
    await expect(authDialog).toBeVisible();
    await authDialog.getByRole("button", { name: /ANCU2026/i }).click();
    await expect(authDialog.getByText(/Đã áp dụng mã/i)).toBeVisible();
    await authDialog.getByRole("button", { name: /VNPay QR/i }).click();
    await authDialog.getByRole("button", { name: /Tiếp tục thanh toán qua VNPay QR/i }).click();

    // 3. Lands on standalone Sandbox Gateway Simulator (no public SiteHeader)
    await expect(page).toHaveURL(/\/thanh-toan\/sandbox\/ORD-/);
    const sandboxOrderId = new URL(page.url()).pathname.split("/").pop()!;
    await expect(page.locator("body > header")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /VNPay Sandbox/i })).toBeVisible();
    await expect(page.getByText("HMAC-SHA512").first()).toBeVisible();
    await expect(page.getByText("9704198526191432198")).toBeVisible();
    await expect(page.getByText("Chờ thanh toán", { exact: true })).toBeVisible();
    await expect(page.getByText(/169\.150/).first()).toBeVisible();

    // 4. Complete payment via real HMAC-SHA512 signed IPN -> redirects to /thanh-toan/ket-qua
    await page.getByRole("button", { name: /Thanh toán thành công \(Gửi IPN xác thực HMAC\)/i }).click();
    await expect(page).toHaveURL(new RegExp(`/thanh-toan/ket-qua\\?orderId=${sandboxOrderId}.*status=paid`));
    await expect(page.getByRole("heading", { name: /Đã thanh toán & kích hoạt VIP/i })).toBeVisible();
    await expect(page.getByText(/Xác thực IPN Sandbox \(HMAC\)/i)).toBeVisible();
    await expect(page.getByText(/VNPAY-SIM-/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Xem tin đã nâng cấp VIP/i })).toBeVisible();

    // 5. Order shows as "Đã thanh toán" in Account Billing History
    await page.goto("/tai-khoan/thanh-toan");
    const orderRow = page.locator("tr").filter({ hasText: sandboxOrderId });
    await expect(orderRow).toBeVisible();
    await expect(orderRow.getByText("Đã thanh toán")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("18. P0 VietQR Pending Checkout -> Admin Manual Confirmation in /admin/don-hang -> Paid & Single-Header Admin", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Login as Demo Agent and create a VietQR order (Kim Cương 499.000 đ)
    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/bang-gia");
    await page
      .locator("article")
      .filter({ hasText: "Kim Cương + AI Video" })
      .first()
      .getByRole("button", { name: /Chọn gói này/i })
      .click();
    const dialog = page.getByRole("dialog", { name: /Thanh toán Kim Cương/i });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /VietQR 24\/7/i }).click();
    await dialog.getByRole("button", { name: /Tạo đơn & Lấy mã chuyển khoản VietQR/i }).click();

    // 2. Lands on Payment Result page showing pending VietQR transfer instructions
    await expect(page).toHaveURL(/\/thanh-toan\/ket-qua\?orderId=ORD-.*status=pending&provider=vietqr/);
    const orderId = new URL(page.url()).searchParams.get("orderId")!;
    await expect(page.getByRole("heading", { name: /Đang chờ xác nhận chuyển khoản VietQR/i })).toBeVisible();
    await expect(page.getByText(`ANCU ${orderId}`).first()).toBeVisible();

    // 3. Billing history accurately labels pending order as "Chờ thanh toán"
    await page.goto("/tai-khoan/thanh-toan");
    const pendingRow = page.locator("tr").filter({ hasText: orderId });
    await expect(pendingRow).toBeVisible();
    await expect(pendingRow.getByText("Chờ thanh toán")).toBeVisible();

    // 4. Admin logs in, opens /admin/don-hang (single-header layout), and confirms bank transfer
    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Quản trị viên sàn AnCư/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/admin/don-hang");
    await expect(page.locator("body > header")).toHaveCount(0);
    await expect(page.locator("header.sticky")).toHaveCount(1);

    const adminRow = page.locator("tr").filter({ hasText: orderId });
    await expect(adminRow).toBeVisible();
    await expect(adminRow.getByText("Chờ thanh toán")).toBeVisible();
    await adminRow.getByRole("button", { name: /Xác nhận đã nhận tiền/i }).click();

    await expect(page.getByText(new RegExp(`Đã xác nhận nhận tiền cho đơn ${orderId}`))).toBeVisible();
    await expect(adminRow.getByText("Đã thanh toán")).toBeVisible();
    await expect(adminRow.getByText(`Ref: MANUAL-${orderId}`)).toBeVisible();

    // 5. Re-visiting /thanh-toan/ket-qua reflects the real settled Paid & VIP state
    await page.goto(`/thanh-toan/ket-qua?orderId=${encodeURIComponent(orderId)}&provider=vietqr`);
    await expect(page.getByRole("heading", { name: /Đã thanh toán & kích hoạt VIP/i })).toBeVisible();
    await expect(page.getByText(`MANUAL-${orderId}`)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("19. P3.1 Payment Result IDOR Protection: blocks unauth & other buyers, allows owner & admin", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const loginDemo = async (accountRegex: RegExp) => {
      await page.context().clearCookies();
      await page.goto("/dang-nhap");
      await page.getByRole("button", { name: /Demo nhanh/i }).click();
      await page.getByRole("button", { name: accountRegex }).click();
      await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();
    };

    // 1. Agent creates a VietQR order
    await loginDemo(/Nguyễn Hoàng Minh/i);
    await page.goto("/bang-gia");
    await page
      .locator("article")
      .filter({ hasText: "VIP Nổi bật" })
      .first()
      .getByRole("button", { name: /Chọn gói này/i })
      .click();
    const dialog = page.getByRole("dialog", { name: /Thanh toán VIP Nổi bật/i });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /VietQR 24\/7/i }).click();
    await dialog.getByRole("button", { name: /Tạo đơn & Lấy mã chuyển khoản VietQR/i }).click();

    await expect(page).toHaveURL(/\/thanh-toan\/ket-qua\?orderId=ORD-/);
    const orderId = new URL(page.url()).searchParams.get("orderId")!;
    const resultUrl = `/thanh-toan/ket-qua?orderId=${encodeURIComponent(orderId)}&provider=vietqr`;

    // 2. Anonymous visitor sees login-required gate with zero leaked order details
    await page.context().clearCookies();
    await page.goto(resultUrl);
    await expect(page.getByRole("heading", { name: /Đăng nhập để xem kết quả thanh toán/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Đăng nhập để tiếp tục/i })).toHaveAttribute(
      "href",
      new RegExp(`/dang-nhap\\?next=.*${orderId}`),
    );
    await expect(page.getByText(`ANCU ${orderId}`)).toHaveCount(0);
    await expect(page.getByText(/199\.000/)).toHaveCount(0);

    // 3. Different non-admin buyer sees 403 Access Denied with zero leaked order details
    await loginDemo(/Trần Gia Huy/i);
    await page.goto(resultUrl);
    await expect(page.getByText(/403 · Truy cập bị từ chối/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Bạn không có quyền xem đơn hàng này/i })).toBeVisible();
    await expect(page.getByText(`ANCU ${orderId}`)).toHaveCount(0);
    await expect(page.getByText(/199\.000/)).toHaveCount(0);

    // 4. Owner and Admin can view full order details
    await loginDemo(/Nguyễn Hoàng Minh/i);
    await page.goto(resultUrl);
    await expect(page.getByText(`ANCU ${orderId}`).first()).toBeVisible();

    await loginDemo(/Quản trị viên sàn AnCư/i);
    await page.goto(resultUrl);
    await expect(page.getByText(`ANCU ${orderId}`).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("20. P3.3 Verified Agent Reviews (/moi-gioi/ag-minh) & Admin Moderation (/admin/moi-gioi)", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const uniqueComment = `Chuyên viên Minh tư vấn pháp lý rõ ràng và dẫn xem căn hộ rất đúng giờ (${Date.now().toString().slice(-4)}).`;

    // 1. Anonymous visitor sees average rating & login CTA
    await page.context().clearCookies();
    await page.goto("/moi-gioi/ag-minh");
    await expect(page.getByRole("heading", { name: /Đánh giá & Chấm sao/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Đăng nhập để viết đánh giá/i })).toBeVisible();

    // 2. Demo Buyer (who has a seeded conversation with ag-minh) submits a 5-star verified review
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Trần Gia Huy/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/moi-gioi/ag-minh");
    await page.getByRole("radio", { name: /^5 sao/i }).click();
    await page.locator("#agent-review-comment").fill(uniqueComment);
    await page.getByRole("button", { name: /^Gửi đánh giá$/ }).click();

    await expect(page.locator("#danh-gia").getByRole("status")).toContainText(/Đã xác thực xem nhà/i);
    const reviewItem = page.locator("li").filter({ hasText: uniqueComment });
    await expect(reviewItem).toBeVisible();
    await expect(reviewItem.getByText("Đã xác thực xem nhà")).toBeVisible();

    // Persists across full reload
    await page.reload();
    await expect(page.locator("li").filter({ hasText: uniqueComment })).toBeVisible();

    // 3. Admin hides then restores the review in /admin/moi-gioi
    await page.context().clearCookies();
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Quản trị viên sàn AnCư/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/admin/moi-gioi");
    await expect(page.getByRole("heading", { name: /Kiểm duyệt đánh giá môi giới/i })).toBeVisible();
    const reviewCard = page.locator("article").filter({ hasText: uniqueComment });
    await expect(reviewCard).toBeVisible();
    await reviewCard.getByRole("button", { name: /Ẩn đánh giá/i }).click();
    await expect(reviewCard.getByText("Đã ẩn", { exact: true })).toBeVisible();

    // Hidden review no longer appears on public agent profile
    await page.goto("/moi-gioi/ag-minh");
    await expect(page.getByText(uniqueComment)).toHaveCount(0);

    // Restore visibility in /admin/moi-gioi
    await page.goto("/admin/moi-gioi");
    const hiddenCard = page.locator("article").filter({ hasText: uniqueComment });
    await hiddenCard.getByRole("button", { name: /Hiển thị lại/i }).click();
    await expect(hiddenCard.getByText("Đang hiển thị", { exact: true })).toBeVisible();

    await page.goto("/moi-gioi/ag-minh");
    await expect(page.getByText(uniqueComment)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("21. P3.4 Real View Counter & Analytics + P3.5 .ics Calendar Export & Full VI/EN + USD Toggle", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Visiting listing detail fires POST /api/listings/1001/view & booking exposes RFC 5545 .ics export
    await page.context().clearCookies();
    const viewRespPromise = page.waitForResponse(
      (res) => res.url().includes("/api/listings/1001/view") && res.request().method() === "POST",
    );
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
    );
    const viewResp = await viewRespPromise;
    expect(viewResp.status()).toBe(200);
    const viewJson = (await viewResp.json()) as { ok: boolean; id: string; views: number };
    expect(viewJson.ok).toBe(true);
    expect(viewJson.id).toBe("1001");
    expect(viewJson.views).toBeGreaterThanOrEqual(1);

    await page.locator('input[name="name"]').fill("Phạm Minh Tuấn");
    await page.locator('input[name="phone"]').fill("0908 123 456");
    await page.locator('input[name="date"]').fill("2026-12-22");
    await page.locator('input[name="note"]').fill("Xem căn hộ buổi sáng");
    await page.getByRole("button", { name: /^Gửi yêu cầu$/ }).click();

    await expect(page.getByText(/Đã lưu lịch hẹn!/i)).toBeVisible();
    const icsBtn = page.getByRole("button", { name: /Thêm vào lịch \(\.ics\)/i });
    await expect(icsBtn).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await icsBtn.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.ics$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const icsContent = readFileSync(downloadedPath!, "utf-8");
    expect(icsContent).toContain("BEGIN:VCALENDAR");
    expect(icsContent).toContain("TZID=Asia/Ho_Chi_Minh");
    expect(icsContent).toContain("DTSTART;TZID=Asia/Ho_Chi_Minh:20261222T100000");
    expect(icsContent).toContain("BEGIN:VEVENT");
    expect(icsContent).toContain("END:VCALENDAR");

    // 2. Demo Agent sees "Hiệu suất tin đăng" KPI bar in /tai-khoan/tin-cua-toi and .ics export in /quan-ly
    await page.goto("/dang-nhap");
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/tai-khoan/tin-cua-toi");
    await expect(page.getByRole("heading", { name: /Hiệu suất tin đăng/i })).toBeVisible();
    await expect(page.getByText(/Tổng lượt xem thực/i)).toBeVisible();
    await expect(page.getByText(/Tổng khách quan tâm \(Lead\)/i)).toBeVisible();
    await expect(page.getByText(/Tỷ lệ chuyển đổi TB/i)).toBeVisible();

    await page.goto("/quan-ly");
    await expect(page.getByRole("button", { name: /\.ics/i }).first()).toBeVisible();
    await page.getByRole("button", { name: /Lịch hẹn xem nhà \(Tuần\)/i }).click();
    await expect(page.getByRole("button", { name: /\.ics/i }).first()).toBeVisible();

    // 3. Full Bilingual VI -> EN toggle translates Hero, Listing cards (+ USD badge), and Footer cleanly
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm tổ ấm chỉ bằng một câu nói");
    await expect(page.getByTestId("usd-price-badge")).toHaveCount(0);

    await page.getByRole("button", { name: /VI — Switch to English/i }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Find your dream home in one sentence",
    );
    await expect(page.getByRole("heading", { name: "Featured Properties" })).toBeVisible();
    await expect(page.getByTestId("usd-price-badge").first()).toBeVisible();
    await expect(page.getByTestId("usd-price-badge").first()).toHaveText(/~\$\d+/);
    await expect(page.getByText("AnCư Ecosystem")).toBeVisible();

    // Restore Vietnamese locale cleanly
    await page.getByRole("button", { name: /EN — Chuyển sang Tiếng Việt/i }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm tổ ấm chỉ bằng một câu nói");

    expect(pageErrors).toEqual([]);
  });

  test("22. Editorial Luxury UI, Three.js 3D Tower & Dollhouse, WebGL 360° Tour, Bespoke Media & Realtime Market Insights", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const assertNoBrokenVisibleImages = async (routeLabel: string) => {
      await page
        .waitForFunction(
          () =>
            Array.from(document.querySelectorAll("img")).every((img) => {
              const r = img.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return true;
              return img.complete;
            }),
          undefined,
          { timeout: 8_000 },
        )
        .catch(() => {});

      const broken = await page.evaluate(() => {
        const list: string[] = [];
        for (const img of Array.from(document.querySelectorAll("img"))) {
          const rect = img.getBoundingClientRect();
          const style = getComputedStyle(img);
          if (
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            img.complete &&
            img.naturalWidth === 0
          ) {
            list.push(img.getAttribute("src") || img.alt || "<img without src>");
          }
        }
        return list;
      });
      expect(broken, `Broken images on ${routeLabel}`).toEqual([]);
    };

    // 1. All 8 H.264 MP4 4-chapter video tours return HTTP 200 with video/mp4 content-type
    const videoPaths = [
      "/videos/hero-saigon.mp4",
      "/videos/tour-metropole.mp4",
      "/videos/tour-vinhomes.mp4",
      "/videos/tour-penthouse.mp4",
      "/videos/tour-villa.mp4",
      "/videos/tour-beach.mp4",
      "/videos/tour-masteri.mp4",
      "/videos/tour-tayho.mp4",
    ];
    for (const vPath of videoPaths) {
      const res = await request.head(vPath);
      expect(res.status(), `Video tour ${vPath} should return 200`).toBe(200);
      expect(res.headers()["content-type"]).toContain("video/mp4");
      expect(Number(res.headers()["content-length"] ?? "0")).toBeGreaterThan(50_000);
    }

    // 2. Editorial Luxury Homepage (/): Cormorant Garamond loaded on h1, dynamic current-year eyebrow, 0 broken images
    await page.context().clearCookies();
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByText(/Bộ sưu tập Bất động sản \d{4}/i)).toBeVisible();
    const heroFont = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      const family = h1 ? getComputedStyle(h1).fontFamily : "";
      const loadedDisplay = Array.from(document.fonts).some(
        (f) => f.family.toLowerCase().includes("cormorant garamond") && f.status === "loaded",
      );
      return { family, loadedDisplay };
    });
    expect(heroFont.family.toLowerCase()).toContain("cormorant garamond");
    expect(heroFont.loadedDisplay).toBe(true);
    await assertNoBrokenVisibleImages("/");

    // 3. Projects Index (/du-an): distinct project covers & 0 broken images
    await page.goto("/du-an", { waitUntil: "load" });
    await expect(page.locator("main img").first()).toBeVisible();
    const projectImgSrcs = await page.evaluate(() =>
      Array.from(document.querySelectorAll("main img"))
        .map((img) => img.getAttribute("src") || "")
        .filter(Boolean),
    );
    expect(projectImgSrcs.length).toBeGreaterThanOrEqual(5);
    expect(new Set(projectImgSrcs).size).toBeGreaterThanOrEqual(5);
    await assertNoBrokenVisibleImages("/du-an");

    // 4. Three.js 3D Tower Explorer on /du-an/the-metropole-thu-thiem (Day / Sunset / Night toggle & 0 WebGL crashes)
    await page.goto("/du-an/the-metropole-thu-thiem", { waitUntil: "load" });
    await assertNoBrokenVisibleImages("/du-an/the-metropole-thu-thiem");

    const towerSection = page.locator('section[aria-label*="Mô hình kiến trúc 3D tương tác"]');
    await expect(towerSection).toBeVisible();
    await expect(
      towerSection.getByRole("heading", { name: /Mô hình kiến trúc 3D tương tác \(WebGL\)/i }),
    ).toBeVisible();

    const dayBtn = towerSection.getByRole("button", { name: "Ban ngày" });
    const sunsetBtn = towerSection.getByRole("button", { name: "Hoàng hôn" });
    const nightBtn = towerSection.getByRole("button", { name: "Ban đêm" });
    await expect(sunsetBtn).toHaveAttribute("aria-pressed", "true");

    await dayBtn.click();
    await expect(dayBtn).toHaveAttribute("aria-pressed", "true");
    await nightBtn.click();
    await expect(nightBtn).toHaveAttribute("aria-pressed", "true");
    await sunsetBtn.click();
    await expect(sunsetBtn).toHaveAttribute("aria-pressed", "true");

    // Verify WebGL canvas or graceful 2D fallback renders cleanly
    const towerCanvasCount = await towerSection.locator("canvas").count();
    const towerFallbackCount = await towerSection.getByText(/Chế độ mặt đứng 2D/i).count();
    expect(towerCanvasCount + towerFallbackCount).toBeGreaterThanOrEqual(1);

    // If WebGL is active, test camera presets & quick tower floor inspection badge
    if (towerCanvasCount > 0) {
      await towerSection.getByRole("button", { name: "Khối đế", exact: true }).click();
      await towerSection.getByRole("button", { name: "Trên cao", exact: true }).click();
      await towerSection.getByRole("button", { name: "Toàn cảnh", exact: true }).click();
    }
    await towerSection.getByRole("button", { name: /Tháp A \(Signature\)/i }).click();
    if (towerCanvasCount > 0) {
      await expect(towerSection.getByRole("status")).toContainText(/Tháp A \(Signature\) · Tầng 15/);
    }

    // 5. 3D Cutaway Dollhouse Floor Plan switcher (Mặt bằng 2D <-> Mô hình 3D) & WebGL 360° Tour on /bat-dong-san/[slug]
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
      { waitUntil: "load" },
    );
    await assertNoBrokenVisibleImages("/bat-dong-san/1001");

    const tab2d = page.getByRole("tab", { name: /Mặt bằng 2D/i });
    const tab3d = page.getByRole("tab", { name: /Mô hình 3D/i });
    await expect(tab2d).toHaveAttribute("aria-selected", "true");

    await tab3d.click();
    await expect(tab3d).toHaveAttribute("aria-selected", "true");
    const panel = page.locator("#floorplan-panel");
    await expect(
      panel.locator("canvas").or(panel.getByText(/Thiết bị chưa hỗ trợ tăng tốc WebGL 3D/i)),
    ).toBeVisible();

    if ((await panel.locator("canvas").count()) > 0) {
      await panel.getByRole("button", { name: "Từ trên xuống" }).click();
      await panel.getByRole("button", { name: "Toàn cảnh cắt lớp" }).click();
    }
    await panel
      .getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i })
      .getByRole("button")
      .nth(1)
      .click();

    // Switch back to 2D SVG floor plan cleanly
    await tab2d.click();
    await expect(tab2d).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("group", { name: /Mặt bằng 2D diện tích/i })).toBeVisible();

    // Open WebGL 360° Spherical Panorama Tour modal & switch rooms (clean unnumbered labels)
    await page.getByRole("button", { name: /^Tour 360°$/i }).click();
    const galleryDialog = page.getByRole("dialog", { name: /Thư viện hình ảnh, video và tour 360 độ/i });
    await expect(galleryDialog).toBeVisible();
    await expect(galleryDialog.getByRole("application", { name: /Không gian 360 độ/i })).toBeVisible();
    const scene2Btn = galleryDialog.getByRole("button", { name: /Đảo bếp đá Travertine/i }).last();
    await scene2Btn.click();
    await expect(scene2Btn).toHaveAttribute("aria-pressed", "true");
    await galleryDialog.getByRole("button", { name: /^Đóng$/ }).click();
    await expect(galleryDialog).toBeHidden();

    // 6. Real-Time Market Dashboard & 6-Quarter Trailing Series on /thi-truong
    await page.goto("/thi-truong", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Biểu đồ giá & Thị trường bất động sản \d{4}/i }),
    ).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /Tăng trưởng YoY/i })).toBeVisible();
    const quarterButtons = page.getByRole("group", { name: "Chọn quý đối chiếu" }).getByRole("button");
    await expect(quarterButtons).toHaveCount(6);
    const firstQuarterBtn = quarterButtons.first();
    const firstQuarterLabel = (await firstQuarterBtn.textContent())?.trim() ?? "";
    await firstQuarterBtn.click();
    await expect(firstQuarterBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(`${firstQuarterLabel} · Thực tế`).first()).toBeVisible();
    await expect(page.getByText(/Sân bay Quốc tế Long Thành Giai đoạn 1/i)).toBeVisible();
    await expect(page.getByText(/Bảng giá đất thị trường \d{4}/i).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("23. Modern Luxury PropTech UX, Three.js Satellite Map 3D, Project Click-Into-Unit Interior & Listing Eye-Level Furniture Hotspots", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Root dynamic OpenGraph card + cohesive 84-photo dedicated unit/project/panorama media HTTP 200 checks
    const rootOg = await request.get("/opengraph-image");
    expect(rootOg.status()).toBe(200);
    expect(rootOg.headers()["content-type"]).toContain("image/png");
    expect((await rootOg.body()).byteLength).toBeGreaterThan(5_000);

    for (const assetPath of [
      "/images/units/1001/01-exterior.jpg",
      "/images/units/1001/02-living.jpg",
      "/images/units/1001/03-interior.jpg",
      "/images/units/1011/01-facade.jpg",
      "/images/units/3003/01-riverfront-plot.jpg",
      "/images/projects/the-metropole-thu-thiem/cover-2027.jpg",
      "/images/projects/the-metropole-thu-thiem/promenade-2027.jpg",
      "/images/projects/the-metropole-thu-thiem/amenity-2027.jpg",
      "/images/panoramas/metropole/pano-penthouse.jpg",
    ]) {
      const assetRes = await request.head(assetPath);
      expect(assetRes.status(), `Expected 200 for ${assetPath}`).toBe(200);
    }

    // 2. Homepage Smoothness & Clean Modern UX (/): 0 <canvas>, 0 "//" jargon, clean AiSearchBox focus & unclipped dropdown
    await page.context().clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:cookie-consent", "all");
    });

    const cookieDialog = page.getByRole("dialog", { name: /Tùy chọn cookie/i });
    if (await cookieDialog.isVisible()) {
      await cookieDialog.getByRole("button", { name: /Chấp nhận tất cả/i }).click();
    }

    // Zero heavy WebGL <canvas> on homepage for instant 60fps performance
    await expect(page.locator("canvas")).toHaveCount(0);

    // Architectural Monogram Brand Crest & single-line header <= 72px
    const logoLink = page.locator('header a[aria-label="AnCư – Trang chủ"]');
    await expect(logoLink).toBeVisible();
    await expect(logoLink).toContainText(/AN\s*CƯ/i);
    const headerHeight = await page.locator("body > header").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(headerHeight).toBeLessThanOrEqual(72);

    // Zero "//", "SPATIAL REAL ESTATE", or "AVM //" robotic text anywhere on /
    const homeVisibleText = await page.evaluate(() => document.body.innerText);
    expect(homeVisibleText).not.toContain("//");
    expect(homeVisibleText.toUpperCase()).not.toContain("SPATIAL REAL ESTATE");
    expect(homeVisibleText.toUpperCase()).not.toContain("AVM //");

    // Verify 3 complete unclipped quick-search chips
    for (const chipText of [
      "Căn hộ 2PN Quận 7 dưới 9 tỷ",
      "Biệt thự hồ bơi Thảo Điền",
      "Thuê căn hộ gần Metro số 1",
    ]) {
      await expect(page.getByRole("button", { name: chipText, exact: true })).toBeVisible();
    }

    // AiSearchBox focus check: inner input has outlineStyle === "none", and open dropdown is NOT covered/clipped by Category Dock
    const searchInput = page.locator("input[data-ai-search-input]").first();
    await searchInput.click();
    const outlineStyle = await searchInput.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outlineStyle).toBe("none");

    await searchInput.fill("Vinhomes");
    const suggestListbox = page.locator("#ai-suggest-lg");
    await expect(suggestListbox).toBeVisible();
    const optionButtons = suggestListbox.locator('li[role="option"] > button');
    await expect(optionButtons.first()).toBeVisible();

    const dropdownHitCheck = await page.evaluate(() => {
      const listbox = document.getElementById("ai-suggest-lg");
      if (!listbox) return { ok: false, reason: "missing listbox" };
      const lbRect = listbox.getBoundingClientRect();
      const buttons = Array.from(listbox.querySelectorAll<HTMLButtonElement>('li[role="option"] > button'));
      if (buttons.length === 0) return { ok: false, reason: "no option buttons" };
      // Test both the first item and the bottom-most visible item overlapping the category dock region
      const targets = [buttons[0], buttons[buttons.length - 1]];
      for (const btn of targets) {
        const r = btn.getBoundingClientRect();
        if (r.top < lbRect.top - 1 || r.bottom > lbRect.bottom + 1) continue;
        const cx = Math.round(r.left + r.width / 2);
        const cy = Math.round(r.top + r.height / 2);
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || !btn.contains(hit)) {
          return {
            ok: false,
            reason: `elementFromPoint(${cx},${cy}) hit <${hit?.tagName.toLowerCase()} class="${hit?.className}"> instead of suggestion button`,
          };
        }
      }
      return { ok: true, count: buttons.length };
    });
    expect(dropdownHitCheck, dropdownHitCheck.reason).toMatchObject({ ok: true });

    // Close dropdown cleanly
    await searchInput.press("Escape");
    await expect(suggestListbox).toBeHidden();

    // Featured listing cards on homepage have 100% unique unit cover URLs
    const homeUnitImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('article img[src*="units"]')).map(
        (img) => img.getAttribute("src") || "",
      ),
    );
    expect(homeUnitImgs.length).toBeGreaterThanOrEqual(6);
    expect(new Set(homeUnitImgs).size).toBe(homeUnitImgs.length);

    // 3. Map 3D Realism & Onshore Serviced-Only on /tim-kiem (Three.js CustomLayerInterface + Satellite Hybrid, zero "Tháp 3D")
    await page.goto("/tim-kiem", { waitUntil: "load" });
    const searchVisibleText = await page.evaluate(() => document.body.innerText);
    expect(searchVisibleText).not.toContain("//");
    expect(searchVisibleText).not.toContain("Tháp 3D");

    const searchUnitImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('article img[src*="units"]')).map(
        (img) => img.getAttribute("src") || "",
      ),
    );
    expect(searchUnitImgs.length).toBeGreaterThanOrEqual(10);
    expect(new Set(searchUnitImgs).size).toBe(searchUnitImgs.length);

    const sabanMap = page.locator('[data-saban-3d="serviced-only"]');
    await expect(sabanMap).toBeVisible();

    // Verify compiled client chunks on /tim-kiem register Three.js CustomLayerInterface `ancu-serviced-webgl-3d` & Satellite layer, with ZERO generic building extrusions
    const chunkUrls = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLScriptElement>('script[src*="/_next/static/"]')).map(
        (s) => s.src,
      ),
    );
    let combinedMapChunks = "";
    for (const url of chunkUrls) {
      const res = await request.get(url);
      if (res.ok()) {
        combinedMapChunks += await res.text();
      }
    }
    expect(combinedMapChunks).toContain("ancu-serviced-webgl-3d");
    expect(combinedMapChunks).toContain("ancu-satellite-raster");
    expect(combinedMapChunks).toContain("ancu-serviced-parcel-glow");
    expect(combinedMapChunks).toContain("ancu-serviced-parcel-line");
    expect(combinedMapChunks).not.toContain('"source-layer":"building"');
    expect(combinedMapChunks).not.toContain("'source-layer':'building'");

    // Verify frosted-obsidian 3D callout pins render with stems and ZERO "Tháp 3D" toy text
    const calloutBtns = sabanMap.locator('.saban-callout-badge[data-mode="3d"]');
    await expect(calloutBtns.first()).toBeVisible({ timeout: 15_000 });
    const calloutTexts = await calloutBtns.allTextContents();
    expect(calloutTexts.length).toBeGreaterThan(0);
    for (const txt of calloutTexts) {
      expect(txt).not.toContain("Tháp 3D");
    }

    const stemDisplay = await sabanMap
      .locator(".saban-callout-wrapper")
      .first()
      .evaluate((el) => {
        const children = Array.from(el.children) as HTMLElement[];
        return children[1] ? getComputedStyle(children[1]).display : "none";
      });
    expect(stemDisplay).toBe("block");

    // Click "Bay tới 3D" on first listing card -> opens Quick-Inspect Floating Card with roof elevation
    await page.getByRole("button", { name: /Bay tới 3D/i }).first().click();
    const inspectRegion = page.getByRole("region", { name: /Thông tin nhanh BĐS trên Sa bàn 3D/i });
    await expect(inspectRegion).toBeVisible();
    await expect(inspectRegion.getByText(/Cao độ ~\d+m/i)).toBeVisible();
    await expect(inspectRegion.getByRole("link", { name: /Xem chi tiết & 3D\/360°/i })).toBeVisible();

    // 4. Project Gallery Mode & ArchViz 3D Click-Into-Unit Interior (/du-an/the-metropole-thu-thiem)
    await page.goto("/du-an/the-metropole-thu-thiem", { waitUntil: "load" });

    // Verify <Gallery mode="project" /> has 0 "phòng" button labels ("Đi sang phòng tiếp theo" / "Mở ảnh phòng" must NOT appear!)
    await expect(page.getByRole("button", { name: /Đi sang phòng tiếp theo|Mở ảnh phòng|Xem phim từ phòng này/i })).toHaveCount(0);
    const projectStrip = page.locator('[aria-label="Chuỗi phối cảnh và không gian dự án"]');
    await expect(projectStrip).toBeVisible();
    await expect(projectStrip.getByRole("button", { name: /Ảnh tiếp theo/i })).toBeVisible();
    await expect(projectStrip.getByRole("button", { name: /Phóng to ảnh/i })).toBeVisible();
    const projectGalleryBtnTexts = await projectStrip.locator("button").allTextContents();
    for (const label of projectGalleryBtnTexts) {
      expect(label.toLowerCase()).not.toContain("phòng");
    }

    // Tower3DExplorer: slice/click floor -> Typical Units -> click "Vào xem không gian & nội thất 3D →" -> opens inline CAD 2D & 3D Interior Modal
    const towerSection = page.locator('section[aria-label*="Mô hình kiến trúc 3D tương tác"]');
    await expect(
      towerSection.getByText(/Sa bàn Digital Twin Vệ tinh · \d+ Toà tháp đồng bộ GIS/i),
    ).toBeVisible();
    await expect(towerSection.getByRole("button", { name: /Tháp A \(Signature\)/i })).toBeVisible();
    await expect(towerSection.getByRole("button", { name: /Tháp B \(Parkview\)/i })).toBeVisible();
    await expect(towerSection.getByRole("button", { name: /Tháp C \(Opera\)/i })).toBeVisible();

    const floorSlider = towerSection.locator("#floor-slicer-the-metropole-thu-thiem");
    await expect(floorSlider).toBeVisible();
    await floorSlider.fill("22");
    await expect(towerSection.getByText(/Tầng 22 \/ 28/)).toBeVisible();
    await expect(towerSection.getByRole("status")).toContainText(/Tháp A \(Signature\) · Tầng 22/);
    await expect(
      towerSection.getByRole("status").getByRole("button", { name: /Căn 2PN Góc · 92m²/i }),
    ).toBeVisible();

    const enterUnitInteriorBtn = towerSection
      .getByRole("status")
      .getByRole("button", { name: /Vào xem không gian & nội thất 3D/i });
    await expect(enterUnitInteriorBtn).toBeVisible();
    await enterUnitInteriorBtn.click();

    // Verify inline CAD 2D & 3D Interior Modal opens, switches 2D <-> 3D tabs, and closes cleanly
    const interiorModal = page.getByRole("dialog", { name: /Khám phá không gian & nội thất 3D/i });
    await expect(interiorModal).toBeVisible();
    const modalTab2d = interiorModal.getByRole("tab", { name: /Mặt bằng 2D/i });
    const modalTab3d = interiorModal.getByRole("tab", { name: /Mô hình 3D/i });
    await expect(modalTab2d).toHaveAttribute("aria-selected", "true");

    await modalTab3d.click();
    await expect(modalTab3d).toHaveAttribute("aria-selected", "true");
    await expect(
      interiorModal.getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i }),
    ).toBeVisible();

    await modalTab2d.click();
    await expect(modalTab2d).toHaveAttribute("aria-selected", "true");

    // Return cleanly to complex exterior mode
    await interiorModal.getByRole("button", { name: "Đóng cửa sổ nội thất 3D" }).click();
    await expect(interiorModal).toBeHidden();
    await expect(towerSection.locator("#floor-slicer-the-metropole-thu-thiem")).toBeVisible();

    // 5. Listing 3D Click-Into-Room First-Person & Furniture Spec Hotspots (/bat-dong-san/[slug])
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
      { waitUntil: "load" },
    );

    // 5a. Clean Room Connection Strip (zero numbering prefixes) & Chaptered Cinema Video + 360° Radar
    const connectionStrip = page.locator('[aria-label="Chuỗi không gian liên kết từng phòng"]');
    await expect(connectionStrip).toBeVisible();
    const room1Pill = connectionStrip.locator("button[aria-pressed]").nth(0);
    const room2Pill = connectionStrip.locator("button[aria-pressed]").nth(1);
    await expect(room1Pill).toHaveAttribute("aria-pressed", "true");

    await connectionStrip.getByRole("button", { name: /Xem phòng kế tiếp/i }).click();
    await expect(room2Pill).toHaveAttribute("aria-pressed", "true");

    await connectionStrip.getByRole("button", { name: /Xem Video không gian/i }).click();
    const mediaDialog = page.getByRole("dialog", { name: /Thư viện hình ảnh, video và tour 360 độ/i });
    await expect(mediaDialog).toBeVisible();
    await expect(mediaDialog.getByText("HÀNH TRÌNH ĐIỆN ẢNH KHÔNG GIAN")).toBeVisible();

    const chapterGroup = mediaDialog.getByRole("group", { name: /Chọn phân đoạn không gian trong video tour/i });
    await expect(chapterGroup).toBeVisible();
    const ch2Btn = chapterGroup.locator("button[aria-pressed]").nth(1);
    const ch3Btn = chapterGroup.locator("button[aria-pressed]").nth(2);
    await expect(ch2Btn).toHaveAttribute("aria-pressed", "true");
    await ch3Btn.click();
    await expect(ch3Btn).toHaveAttribute("aria-pressed", "true");

    // 5b. Spatial Portal 360° Tour + Mini-Floorplan Radar
    await mediaDialog.getByRole("button", { name: /^Tour 360°$/i }).click();
    await expect(mediaDialog.locator('[data-pano-loaded="true"]')).toBeVisible();
    const radar = mediaDialog.locator('[aria-label="Radar sơ đồ không gian 360 độ"]');
    await expect(radar).toBeVisible();
    await expect(radar).toContainText("Radar 360°");

    const portalBtns = mediaDialog.locator("button").filter({ hasText: /^→/ });
    expect(await portalBtns.count()).toBeGreaterThanOrEqual(1);
    await portalBtns.first().dispatchEvent("click");
    await expect(radar).toContainText("2/3", { timeout: 6_000 });

    await mediaDialog.getByRole("button", { name: /^Đóng$/ }).click();
    await expect(mediaDialog).toBeHidden();

    // 5c. Switch to Mô hình 3D (WebGL) -> Click a room to enter Inside-Room Interior Mode -> Click Furniture Hotspot -> Interior Spec Popover!
    await page.getByRole("tab", { name: /Mô hình 3D/i }).click();
    const fpPanel = page.locator("#floorplan-panel");
    await expect(fpPanel.getByText(/Đồng bộ ảnh thực tế ·/i)).toBeVisible();

    const roomSelectorGroup = fpPanel.getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i });
    await expect(roomSelectorGroup).toBeVisible();

    // Click Kitchen ("Bếp & Bàn ăn") or Living Room ("Phòng khách") button to fly inside room at human eye-level
    await roomSelectorGroup.getByRole("button", { name: /Phòng khách/i }).click();

    if ((await fpPanel.locator("canvas").count()) > 0) {
      await expect(
        fpPanel.getByRole("button", { name: /Đang ở trong phòng \(Xoay 360° nội thất\)/i }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(fpPanel.getByText(/Trong phòng: Phòng khách · Mắt nhìn thật/i)).toBeVisible();

      // Click a 3D Furniture/Material Hotspot ("Sofa nỉ Bouclé Ý") and verify Interior Spec Popover appears!
      const sofaHotspot = fpPanel.getByRole("button", { name: /Sofa nỉ Bouclé Ý/i });
      await expect(sofaHotspot).toBeVisible();
      await sofaHotspot.dispatchEvent("click");

      const specPopover = fpPanel.getByRole("region", { name: "Thông số vật liệu và nội thất" });
      await expect(specPopover).toBeVisible();
      await expect(specPopover.getByRole("heading", { name: /Sofa nỉ Bouclé Ý/i })).toBeVisible();
      await expect(specPopover.getByText("Vật liệu hoàn thiện")).toBeVisible();
      await expect(specPopover.getByText("Tiêu chuẩn thương hiệu")).toBeVisible();
      await expect(specPopover.getByText("Quy cách")).toBeVisible();
    }

    // 5d. Land Plot 3003 uses `mode="land"` with zero "phòng" gallery controls & zero indoor FloorPlan/VirtualStaging
    await page.goto("/bat-dong-san/dat-nen-100m-khu-do-thi-ven-song-han-da-co-so-3003", { waitUntil: "load" });
    const landStrip = page.locator('[aria-label="Chuỗi góc nhìn thực địa lô đất"]');
    await expect(landStrip).toBeVisible();
    await expect(landStrip.getByRole("button", { name: /Góc nhìn tiếp theo/i })).toBeVisible();
    const landBtnTexts = await landStrip.locator("button").allTextContents();
    for (const txt of landBtnTexts) {
      expect(txt.toLowerCase()).not.toContain("phòng");
    }
    await expect(page.getByRole("heading", { name: /Mặt bằng 2D tương tác/i })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /AI Virtual Staging/i })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test("24. QA v4 — CAD 2D Blueprints (3PN, Townhouse L1/L2, Office), 1/500 Land Survey, 3D Open Doorways & Appliances, Project PropertyImageSets & GIS Solar Shadow", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.context().clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });

    // 0. New Archetype 360° Panoramas & 2027 Project Media HTTP 200 verification
    for (const assetPath of [
      "/images/panoramas/office/pano-office.jpg",
      "/images/panoramas/nordic/pano-nordic.jpg",
      "/images/panoramas/townhouse/pano-townhouse.jpg",
      "/images/projects/the-metropole-thu-thiem/cover-2027.jpg",
      "/images/projects/the-metropole-thu-thiem/promenade-2027.jpg",
      "/images/projects/the-metropole-thu-thiem/amenity-2027.jpg",
    ]) {
      const res = await request.head(assetPath);
      expect(res.status(), `Expected HTTP 200 for ${assetPath}`).toBe(200);
    }

    // 1. Real-Market 3PN CAD 2D Blueprint (#1006): Door arcs, exterior windows, 2 separate WCs, 3 separate bedrooms & full kitchen/laundry symbols
    await page.goto(
      "/bat-dong-san/can-ho-3pn-phu-my-hung-view-cong-vien-gan-truong-quoc-te-1006",
      { waitUntil: "load" },
    );
    await page.evaluate(() => localStorage.setItem("ancu:cookie-consent", "all"));

    const fp3pn = page.locator("#floorplan-panel");
    await expect(page.getByText(/Chuẩn CAD · Căn hộ 3PN/i)).toBeVisible();
    await expect(fp3pn.locator('[data-cad-door="entry"]')).toHaveCount(1);
    expect(await fp3pn.locator('[data-cad-door="swing"]').count()).toBeGreaterThanOrEqual(5);
    expect(await fp3pn.locator('[data-cad-door="sliding"]').count()).toBeGreaterThanOrEqual(1);
    expect(await fp3pn.locator("[data-cad-window]").count()).toBeGreaterThanOrEqual(3);
    expect(await fp3pn.locator("[data-cad-fixture]").count()).toBeGreaterThanOrEqual(15);
    await expect(fp3pn.locator('[data-cad-fixture="sink"]').first()).toBeAttached();
    await expect(fp3pn.locator('[data-cad-fixture="induction_stove"]').first()).toBeAttached();
    await expect(fp3pn.locator('[data-cad-fixture="fridge_double"]').first()).toBeAttached();
    await expect(fp3pn.locator('[data-cad-fixture="washer_dryer"]').first()).toBeAttached();
    expect(await fp3pn.locator('[data-cad-fixture="toilet"]').count()).toBeGreaterThanOrEqual(2);

    const fp3pnText = await fp3pn.innerText();
    expect(fp3pnText).not.toMatch(/Phòng ngủ\s*2\s*[–-]\s*3|Khu\s*2\s*Phòng tắm/i);
    await expect(fp3pn.getByRole("button", { name: /WC Master/i }).first()).toBeVisible();
    await expect(fp3pn.getByRole("button", { name: /WC Chung/i }).first()).toBeVisible();

    // 2. Townhouse #1007 (`nha-pho`): Multi-floor `Tầng trệt` <-> `Tầng lầu điển hình` switcher + WCAG AA
    await page.goto(
      "/bat-dong-san/nha-pho-4-tang-phu-my-hung-mat-tien-kinh-doanh-co-thang-may-1007",
      { waitUntil: "load" },
    );
    const floorGroup = page.getByRole("group", { name: "Chọn mặt bằng tầng nhà phố" });
    await expect(floorGroup).toBeVisible();
    const groundBtn = floorGroup.getByRole("button", { name: "Tầng trệt" });
    const upperBtn = floorGroup.getByRole("button", { name: "Tầng lầu điển hình" });
    await expect(groundBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#floorplan-panel [data-cad-fixture="car_sedan"]')).toHaveCount(1);
    await expect(page.locator('#floorplan-panel [data-cad-fixture="staircase"]')).toHaveCount(1);

    await upperBtn.click();
    await expect(upperBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#floorplan-panel [data-cad-fixture="car_sedan"]')).toHaveCount(0);
    await expect(page.locator('#floorplan-panel [data-cad-fixture="staircase"]')).toHaveCount(1);
    expect(await page.locator('#floorplan-panel [data-cad-fixture="toilet"]').count()).toBeGreaterThanOrEqual(2);

    const axeTownhouse = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      axeTownhouse.violations.filter((v) => v.impact === "critical" || v.impact === "serious"),
    ).toEqual([]);

    // 3. Commercial Office #1011 (`van-phong`): Dedicated Office CAD Blueprint (Reception, Open-Space Pods, 12-seat Boardroom, Director, Pantry, WC) + WCAG AA
    await page.goto(
      "/bat-dong-san/cho-thue-van-phong-150m-quan-3-toa-nha-hang-b-co-san-noi-that-1011",
      { waitUntil: "load" },
    );
    await expect(page.getByRole("heading", { name: /Mặt bằng 2D tương tác/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /AI Virtual Staging/i })).toHaveCount(0);
    const fpOffice = page.locator("#floorplan-panel");
    await expect(fpOffice.locator('[data-cad-fixture="reception_desk"]')).toHaveCount(1);
    expect(await fpOffice.locator('[data-cad-fixture="workstation_pod"]').count()).toBeGreaterThanOrEqual(2);
    await expect(fpOffice.locator('[data-cad-fixture="conference_table"]')).toHaveCount(1);

    const axeOffice = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axeOffice.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // 4. Land Plot #3003 (`dat-nen`): 1/500 CAD Land Parcel Survey (`<LandLotPlan />`) + M1-M4 monuments + setback filter + WCAG AA
    await page.goto("/bat-dong-san/dat-nen-100m-khu-do-thi-ven-song-han-da-co-so-3003", { waitUntil: "load" });
    const lotPlan = page.getByTestId("land-lot-plan");
    await expect(lotPlan).toBeVisible();
    await expect(lotPlan.getByRole("heading", { name: /Sơ đồ Trích lục & Quy hoạch Thửa đất/i })).toBeVisible();
    await expect(lotPlan.getByText(/Bản vẽ CAD 1\/500 · Hệ VN-2000/i)).toBeVisible();

    for (const corner of ["M1", "M2", "M3", "M4"]) {
      await expect(lotPlan.getByRole("button", { name: new RegExp(`^${corner}\\b`) }).first()).toBeVisible();
    }
    await lotPlan.getByRole("button", { name: "Chỉ giới xây dựng" }).click();
    await expect(lotPlan.getByRole("button", { name: "Chỉ giới xây dựng" })).toHaveAttribute("aria-pressed", "true");
    await lotPlan.getByRole("button", { name: "Đầy đủ 1/500" }).click();

    const axeLand = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axeLand.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // 5. 3D Interior Open Doorways & Complete Kitchen / Separate WC Fixtures on #1001
    await page.goto(
      "/bat-dong-san/can-ho-2pn-view-song-sai-gon-noi-that-cao-cap-tai-the-metropole-thu-thiem-1001",
      { waitUntil: "load" },
    );
    await page.getByRole("tab", { name: /Mô hình 3D/i }).click();
    const fp1001 = page.locator("#floorplan-panel");
    const roomGroup1001 = fp1001.getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i });
    await expect(roomGroup1001).toBeVisible();

    // Separate rooms exist in 3D selector (Foyer, Kitchen, Laundry, Master, WC Master, PN 2, WC Chung)
    await expect(roomGroup1001.getByRole("button", { name: /Sảnh đón/i })).toBeVisible();
    await expect(roomGroup1001.getByRole("button", { name: /Bếp/i })).toBeVisible();
    await expect(roomGroup1001.getByRole("button", { name: /WC Master/i })).toBeVisible();
    await expect(roomGroup1001.getByRole("button", { name: /WC Chung/i })).toBeVisible();

    if ((await fp1001.locator("canvas").count()) > 0) {
      // Enter Kitchen in Eye-Level 3D -> verify open-doorway sightline hint + Kitchen appliance hotspots (sink/stove/fridge/cabinet)
      await roomGroup1001.getByRole("button", { name: /Bếp/i }).click();
      await expect(fp1001.getByText(/nhìn xuyên qua cửa mở các phòng/i)).toBeVisible();

      const stoveOrSinkHotspot = fp1001.getByRole("button", { name: /Bếp từ|Chậu rửa|Tủ lạnh|Hệ tủ bếp/i }).first();
      await expect(stoveOrSinkHotspot).toBeVisible();
      await stoveOrSinkHotspot.dispatchEvent("click");
      const specRegion = fp1001.getByRole("region", { name: "Thông số vật liệu và nội thất" });
      await expect(specRegion).toBeVisible();
      await specRegion.getByRole("button", { name: "Đóng thông số nội thất" }).click();

      // Enter WC Master in Eye-Level 3D -> verify sanitaryware hotspots (shower/toilet/vanity)
      await roomGroup1001.getByRole("button", { name: /WC Master/i }).click();
      await expect(
        fp1001.getByRole("button", { name: /Buồng tắm|Bồn cầu|Lavabo/i }).first(),
      ).toBeVisible();
    }

    // 6. Project Unit-Type `PropertyImageSet` Showcase (`/du-an/the-metropole-thu-thiem`)
    await page.goto("/du-an/the-metropole-thu-thiem", { waitUntil: "load" });
    const showcase = page.locator(
      'section[aria-label*="Bộ sưu tập Loại hình Căn hộ và Không gian mẫu"]',
    );
    await expect(showcase).toBeVisible();
    await expect(showcase.getByText("3 loại hình điển hình")).toBeVisible();

    const setTabs = showcase.getByRole("tablist", { name: "Chọn loại hình căn hộ mẫu" }).getByRole("tab");
    await expect(setTabs).toHaveCount(3);
    await expect(showcase.getByText(/MTP-1BR/).first()).toBeVisible();

    // Switch to 2nd unit archetype (`MTP-2BR-CORNER`) -> verify unified specs & CAD breakdown update
    await setTabs.nth(1).click();
    await expect(setTabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(showcase.getByText(/Tra cứu giỏ hàng mẫu MTP-2BR-CORNER/i)).toBeVisible();

    // Switch sub-modes: Video Tour -> Nội thất 3D & CAD -> Bộ ảnh đồng bộ
    await showcase.getByRole("button", { name: /Video Tour thực tế/i }).click();
    await expect(showcase.locator("video")).toBeVisible();
    await showcase.getByRole("button", { name: /Nội thất 3D & CAD/i }).click();
    await expect(
      showcase.getByRole("group", { name: /Chọn phòng để đi vào khám phá nội thất 3D/i }),
    ).toBeVisible();
    await showcase.getByRole("button", { name: /Bộ ảnh đồng bộ/i }).click();

    // 7. GIS Satellite Parcel Alignment & Projected Solar Shadow (`ancu-serviced-shadow`) on `/tim-kiem`
    await page.goto("/tim-kiem?city=ho-chi-minh&view=map", { waitUntil: "load" });
    await expect(page.locator('[data-saban-3d="serviced-only"]')).toBeVisible();

    const mapScripts = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLScriptElement>('script[src*="/_next/static/"]')).map((s) => s.src),
    );
    let mapBundleSource = "";
    for (const url of mapScripts) {
      const res = await request.get(url);
      if (res.ok()) mapBundleSource += await res.text();
    }
    expect(mapBundleSource).toContain("ancu-serviced-shadow");
    expect(mapBundleSource).toContain("ancu-serviced-webgl-3d");
    expect(mapBundleSource).toContain("Đại lộ Vòng Cung");
    expect(mapBundleSource).not.toContain('"source-layer":"building"');

    expect(pageErrors).toEqual([]);
  });

  test("25. QA v5 — Equal-Height Borderless ListingCards, Homepage Motion & Category Tabs, /dang-tin 2D/3D Creator Studio & /admin/du-an 3D Tower Builder", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().clearCookies();

    // Helper: measure every visible ListingCard row & assert max height delta <= 2px + 0px horizontal divider borders
    const assertEqualHeightAndBorderlessCards = async (routeCtx: string, expectedMinCards: number) => {
      await expect(page.locator('article.editorial-card a[href^="/bat-dong-san/"]').first()).toBeVisible();

      // Wait for any finite entrance/tab-switch animations (e.g. staggered tab-card-in) to settle at scale(1)
      await page.evaluate(async () => {
        const finiteAnims = document
          .getAnimations()
          .filter((a) => {
            const timing = a.effect?.getComputedTiming();
            return timing && Number.isFinite(timing.iterations) && a.playState === "running";
          });
        await Promise.all(finiteAnims.map((a) => a.finished.catch(() => {})));
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      });

      const report = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll<HTMLElement>("article.editorial-card")).filter(
          (card) => {
            const rect = card.getBoundingClientRect();
            const hasListingLink = Boolean(card.querySelector('a[href^="/bat-dong-san/"]'));
            return hasListingLink && rect.width > 120 && rect.height > 120;
          },
        );

        const items = cards.map((card, index) => {
          const rect = card.getBoundingClientRect();
          const outerPhotoWrap = card.firstElementChild as HTMLElement | null;
          const innerPhotoFrame = outerPhotoWrap?.firstElementChild as HTMLElement | null;
          const specBar = card.querySelector<HTMLElement>("div.mt-auto");
          const specLeftCluster = specBar?.firstElementChild as HTMLElement | null;
          const titleText = card.querySelector("h3")?.textContent?.trim() ?? `card-${index}`;

          return {
            title: titleText.slice(0, 48),
            top: rect.top,
            height: rect.height,
            outerPhotoBorderBottom: outerPhotoWrap ? getComputedStyle(outerPhotoWrap).borderBottomWidth : "missing",
            innerPhotoBorderBottom: innerPhotoFrame ? getComputedStyle(innerPhotoFrame).borderBottomWidth : "missing",
            specBorderTop: specBar ? getComputedStyle(specBar).borderTopWidth : "missing",
            specHeight: specBar ? Math.round(specBar.getBoundingClientRect().height) : -1,
            specClipPx: specLeftCluster ? Math.max(0, specLeftCluster.scrollWidth - specLeftCluster.clientWidth) : 0,
          };
        });

        // Group cards into horizontal rows by top Y coordinate (tolerance 8px)
        const rows: Array<typeof items> = [];
        for (const item of items) {
          const matchingRow = rows.find((r) => Math.abs(r[0].top - item.top) <= 8);
          if (matchingRow) {
            matchingRow.push(item);
          } else {
            rows.push([item]);
          }
        }

        const rowDeltas = rows
          .filter((r) => r.length >= 2)
          .map((r) => {
            const heights = r.map((c) => c.height);
            return {
              cardCount: r.length,
              minHeight: Math.min(...heights),
              maxHeight: Math.max(...heights),
              deltaPx: Number((Math.max(...heights) - Math.min(...heights)).toFixed(2)),
              titles: r.map((c) => `${c.title} (${c.height.toFixed(1)}px)`),
            };
          });

        return { totalCards: items.length, items, rowDeltas };
      });

      expect(report.totalCards, `${routeCtx}: expected >= ${expectedMinCards} ListingCards`).toBeGreaterThanOrEqual(
        expectedMinCards,
      );
      expect(report.rowDeltas.length, `${routeCtx}: expected multi-column horizontal card rows`).toBeGreaterThan(0);

      for (const row of report.rowDeltas) {
        expect(
          row.deltaPx,
          `${routeCtx}: card height mismatch (${row.deltaPx}px > 2px) across row: ${row.titles.join(" | ")}`,
        ).toBeLessThanOrEqual(2);
      }

      for (const item of report.items) {
        expect(item.outerPhotoBorderBottom, `${routeCtx} [${item.title}]: outer photo borderBottomWidth`).toBe("0px");
        expect(item.innerPhotoBorderBottom, `${routeCtx} [${item.title}]: inner photo borderBottomWidth`).toBe("0px");
        expect(item.specBorderTop, `${routeCtx} [${item.title}]: bottom spec bar borderTopWidth`).toBe("0px");
        expect(
          item.specHeight,
          `${routeCtx} [${item.title}]: bottom spec bar wrapped onto 2 lines (${item.specHeight}px)`,
        ).toBeLessThanOrEqual(42);
        expect(
          item.specClipPx,
          `${routeCtx} [${item.title}]: bottom spec bar horizontally clipped text by ${item.specClipPx}px`,
        ).toBeLessThanOrEqual(1);
      }

      return report;
    };

    // 1. Homepage (/): 0 WebGL <canvas>, MarketPulseMarquee (0px overflow), interactive Featured category tabs & equal-height cards
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => {
      localStorage.setItem("ancu:cookie-consent", "all");
    });
    const cookieBanner = page.getByRole("dialog", { name: /Tùy chọn cookie/i });
    if (await cookieBanner.isVisible().catch(() => false)) {
      await cookieBanner.getByRole("button", { name: /Chấp nhận tất cả/i }).click();
    }

    await expect(page.locator("canvas")).toHaveCount(0);

    const marquee = page.getByRole("region", { name: /Nhịp đập thị trường bất động sản trực tiếp \d{4}/i });
    await expect(marquee).toBeVisible();
    await expect(marquee.getByText(/Thủ Đức · TP\.HCM/i).first()).toBeVisible();
    await expect(marquee.getByText(/tr\/m²/).first()).toBeVisible();
    await expect(marquee.getByText(/Quận 7 · TP\.HCM/i).first()).toBeVisible();

    const homeOverflowPx = await page.evaluate(
      () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    expect(homeOverflowPx).toBe(0);

    await assertEqualHeightAndBorderlessCards("Homepage (All Featured)", 8);

    // Interactive room-preview scrub dots on ListingCard
    const scrubGroup = page.getByRole("group", { name: "Xem nhanh ảnh các không gian" }).first();
    await expect(scrubGroup).toBeVisible();
    const scrubBtn2 = scrubGroup.getByRole("button", { name: /Xem ảnh 2 trên/i });
    await scrubBtn2.click();
    await expect(scrubBtn2).toHaveAttribute("aria-pressed", "true");

    // Interactive Featured category filter tabs (`Căn hộ`, `Biệt thự`, `Nhà phố`, `Văn phòng`, `Tất cả`)
    const filterGroup = page.getByRole("group", { name: /Lọc nhanh loại hình bất động sản nổi bật/i });
    await expect(filterGroup).toBeVisible();

    const aptTab = filterGroup.getByRole("button", { name: /^Căn hộ/i });
    await aptTab.click();
    await expect(aptTab).toHaveAttribute("aria-pressed", "true");
    await assertEqualHeightAndBorderlessCards("Homepage (Căn hộ tab)", 4);

    const villaTab = filterGroup.getByRole("button", { name: /^Biệt thự/i });
    await villaTab.click();
    await expect(villaTab).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: /Biệt thự Thảo Điền/i }).first()).toBeVisible();
    await assertEqualHeightAndBorderlessCards("Homepage (Biệt thự tab)", 3);

    const townhouseTab = filterGroup.getByRole("button", { name: /^Nhà phố/i });
    await townhouseTab.click();
    await expect(townhouseTab).toHaveAttribute("aria-pressed", "true");
    await assertEqualHeightAndBorderlessCards("Homepage (Nhà phố tab)", 4);

    const officeTab = filterGroup.getByRole("button", { name: /^Văn phòng/i });
    await officeTab.click();
    await expect(officeTab).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: /Cho thuê văn phòng 150m² Quận 3/i }).first()).toBeVisible();

    const allTab = filterGroup.getByRole("button", { name: /^Tất cả/i });
    await allTab.click();
    await expect(allTab).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("canvas")).toHaveCount(0);

    // 2. Search (/tim-kiem & /tim-kiem?trang=2) + Saved (/da-luu) Mixed Row: Đất nền + Văn phòng + Nhà phố 5PN + Căn hộ VIP
    await page.goto("/tim-kiem", { waitUntil: "load" });
    await assertEqualHeightAndBorderlessCards("/tim-kiem Split 2-col", 6);
    await page.getByRole("button", { name: "Lưới 3 cột" }).click();
    await assertEqualHeightAndBorderlessCards("/tim-kiem Grid 3-col", 6);

    // Page 2 naturally includes mixed Đất nền (#3003), Văn phòng (#1011), and Nhà phố 5PN (#1010)
    await page.goto("/tim-kiem?trang=2", { waitUntil: "load" });
    await page.getByRole("button", { name: "Lưới 3 cột" }).click();
    await expect(page.getByRole("link", { name: /Đất nền 100m² khu đô thị ven sông Hàn/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cho thuê văn phòng 150m² Quận 3/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nhà phố Phú Nhuận 5 tầng/i })).toBeVisible();
    await assertEqualHeightAndBorderlessCards("/tim-kiem?trang=2 Mixed Grid 3-col", 6);

    // Explicit 4-card mixed horizontal row on /da-luu: Đất nền (#3003) + Văn phòng (#1011) + Nhà phố 5PN (#1010) + Căn hộ VIP (#1001)
    await page.evaluate(() => {
      localStorage.setItem("ancu:favorites", JSON.stringify(["3003", "1011", "1010", "1001"]));
    });
    await page.goto("/da-luu", { waitUntil: "load" });
    const mixedRowReport = await assertEqualHeightAndBorderlessCards("/da-luu 4-Card Mixed Row", 4);
    expect(mixedRowReport.rowDeltas[0].cardCount).toBe(4);
    expect(mixedRowReport.rowDeltas[0].deltaPx).toBeLessThanOrEqual(2);

    // 3. /dang-tin 2-Column PropTech 2D/3D Creator Studio (Live CAD 2D <-> 3D <-> 1/500 Land Survey + Project PropertyImageSets)
    await page.goto("/dang-nhap", { waitUntil: "load" });
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Nguyễn Hoàng Minh/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/dang-tin", { waitUntil: "load" });
    const previewStudio = page.locator(
      'aside[aria-label="Studio Xem trước Mặt bằng 2D, Nội thất 3D & Lô đất Vệ tinh"]',
    );
    await expect(previewStudio).toBeVisible();
    await expect(page.locator('select[name="projectSlug"]')).toBeVisible();
    await expect(page.locator('select[name="bathrooms"]')).toBeVisible();
    await expect(page.locator('select[name="direction"]')).toBeVisible();
    await expect(page.locator('select[name="legal"]')).toBeVisible();
    await expect(page.locator("#post-bearing-slider")).toBeVisible();
    await expect(page.locator('input[name="lotWidthM"]')).toBeVisible();
    await expect(page.locator('input[name="lotDepthM"]')).toBeVisible();

    // Selecting a project offers 1-click PropertyImageSet templates & auto-populates room-tagged photos
    await page.locator('select[name="projectSlug"]').selectOption("the-metropole-thu-thiem");
    const unitChip = page.getByRole("button", { name: /MTP-2BR-CORNER/i });
    await expect(unitChip).toBeVisible();
    await unitChip.click();
    await expect(previewStudio.getByText(/4 phòng gắn ảnh/i)).toBeVisible();

    // Live CAD 2D <-> 3D Interior toggle inside Creator Studio right column (FloorPlanExplorer built-in tabs)
    await expect(
      previewStudio.getByText(/Xem trước trực tiếp Mặt bằng CAD 2D & Nội thất 3D/i),
    ).toBeVisible();
    const tabLive2d = previewStudio.locator("#floorplan-tab-2d");
    const tabLive3d = previewStudio.locator("#floorplan-tab-3d");
    await expect(tabLive2d).toHaveAttribute("aria-selected", "true");
    await expect(previewStudio.locator("#floorplan-panel")).toBeVisible();

    await tabLive3d.click();
    await expect(tabLive3d).toHaveAttribute("aria-selected", "true");
    await tabLive2d.click();
    await expect(tabLive2d).toHaveAttribute("aria-selected", "true");

    // Blueprint-to-3D Studio: "Thử với bản vẽ CAD mẫu" button triggers real POST /api/blueprint/analyze -> renders custom blueprint in sticky preview
    const sampleCadBtn = page.getByRole("button", { name: /Thử với bản vẽ CAD mẫu/i }).first();
    await expect(sampleCadBtn).toBeVisible();
    const analyzeDone = page.waitForResponse(
      (res) => res.url().includes("/api/blueprint/analyze") && res.request().method() === "POST",
    );
    await sampleCadBtn.click();
    expect((await analyzeDone).status()).toBe(200);
    await expect(page.getByText(/Đã dựng Mô hình 3D từ bản vẽ của bạn/i)).toBeVisible();
    await expect(previewStudio.locator("#floorplan-tab-original")).toBeVisible();

    // Switching Căn hộ -> Đất nền swaps right column live to 1/500 CAD Land Survey (<LandLotPlan />)
    await page.locator('select[name="propertyType"]').selectOption("dat-nen");
    await expect(previewStudio.getByText(/Bản vẽ Trích lục Địa chính CAD 1\/500 trực tiếp/i)).toBeVisible();
    await expect(previewStudio.getByTestId("land-lot-plan")).toBeVisible();
    await expect(page.locator('select[name="bathrooms"]')).toHaveCount(0);

    const axeStudio = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axeStudio.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // 4. /admin/du-an 3D Tower & GIS Studio -> Custom 3D Towers & Fallback PropertyImageSets on /du-an/[slug]
    await page.context().clearCookies();
    await page.goto("/dang-nhap", { waitUntil: "load" });
    await page.getByRole("button", { name: /Demo nhanh/i }).click();
    await page.getByRole("button", { name: /Quản trị viên sàn AnCư/i }).click();
    await expect(page.getByRole("button", { name: /^Đăng xuất$/ })).toBeVisible();

    await page.goto("/admin/du-an", { waitUntil: "load" });
    await page.getByRole("button", { name: /Thêm dự án mới/i }).click();
    await expect(page.getByText(/Admin 3D Project & GIS Studio/i)).toBeVisible();
    await expect(page.getByText(/2\. Cấu hình Quần thể Toà tháp 3D/i)).toBeVisible();
    await expect(page.getByText(/3\. Định vị Vệ tinh GIS & Khu đất Dự án/i)).toBeVisible();

    // Add a 3rd custom tower & toggle live 3D Tower preview inside modal
    await page.getByRole("button", { name: /Thêm toà tháp \(2\/4\)/i }).click();
    await expect(page.getByRole("button", { name: /Thêm toà tháp \(3\/4\)/i })).toBeVisible();

    await page.getByRole("button", { name: /Xem trước Toà tháp 3D/i }).click();
    await expect(page.getByText(/Mô phỏng trực tiếp Quần thể Toà tháp 3D/i)).toBeVisible();
    await page.getByRole("button", { name: /Ẩn Xem trước 3D/i }).click();

    // Save custom 3-tower project, verify /du-an/[slug] mounts custom towers + 3 auto-generated PropertyImageSets, then delete cleanly
    const tempProjectName = "The Horizon Studio QA";
    await page.getByPlaceholder("VD: The Global City Thủ Đức").fill(tempProjectName);
    await page.getByPlaceholder("VD: Masterise Homes").fill("AnCư PropTech Dev");
    await page.getByPlaceholder("Số đường, đại lộ…").fill("68 Đại lộ Vòng Cung");
    await page.getByRole("button", { name: /^Tạo dự án$/i }).click();
    await expect(page.getByText(/3D: Tháp A \(28T\) · Tháp B \(24T\) · Tháp C \(24T\)/i)).toBeVisible();

    try {
      await page.goto("/du-an/the-horizon-studio-qa", { waitUntil: "load" });
      const customTowerSec = page.locator('section[aria-label*="Mô hình kiến trúc 3D tương tác"]');
      await expect(customTowerSec).toBeVisible();
      await expect(customTowerSec.getByRole("button", { name: /Tháp C/i })).toBeVisible();

      const fallbackShowcase = page.locator(
        'section[aria-label*="Bộ sưu tập Loại hình Căn hộ và Không gian mẫu"]',
      );
      await expect(fallbackShowcase).toBeVisible();
      await expect(
        fallbackShowcase.getByRole("tablist", { name: "Chọn loại hình căn hộ mẫu" }).getByRole("tab"),
      ).toHaveCount(3);
    } finally {
      await page.goto("/admin/du-an", { waitUntil: "load" });
      page.once("dialog", (dlg) => dlg.accept());
      const createdRow = page.locator("tr").filter({ hasText: tempProjectName });
      if ((await createdRow.count()) > 0) {
        await createdRow.getByTitle("Xoá dự án").click();
        await expect(page.locator("tr").filter({ hasText: tempProjectName })).toHaveCount(0);
      }
    }

    expect(pageErrors).toEqual([]);
  });
});
