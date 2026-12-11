<div align="center">

# AnCư Spatial Realty

**Nền tảng Bất động sản AI-first & PropTech 3D / GIS**

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-GIS_3D-396CB2?style=flat-square&logo=maplibre&logoColor=white)](https://maplibre.org/)
[![Vitest](https://img.shields.io/badge/Vitest-192%20passed-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#kiểm-thử--chất-lượng)
[![Playwright](https://img.shields.io/badge/Playwright-29%20E2E%20%2B%20WCAG%20AA-2EAD33?style=flat-square&logo=playwright&logoColor=white)](#kiểm-thử--chất-lượng)

[Tính năng](#tính-năng-nổi-bật) · [Công nghệ](#công-nghệ-sử-dụng) · [Kiến trúc](#kiến-trúc-hệ-thống) · [Cài đặt](#cài-đặt--chạy-local) · [Production & Docker](#triển-khai-production--docker) · [Kiểm thử](#kiểm-thử--chất-lượng)

</div>

---

## Tổng quan

**AnCư Spatial Realty** là nền tảng mua bán và cho thuê bất động sản tại Việt Nam (TP.HCM, Hà Nội, Đà Nẵng) xây dựng theo kiến trúc **Full-Stack Next.js 16.5 (App Router + Cache Components)**. Hệ thống kết hợp **Computer Vision chuyển bản vẽ CAD 2D thành mô hình nội thất 3D WebGL**, **Sa bàn vệ tinh GIS 3D theo ranh đất thực**, **Trợ lý AI & định giá AVM thời gian thực**, cùng đầy đủ nghiệp vụ vận hành Production (RBAC 4 vai trò, CRM môi giới, cổng quản trị `/admin`, thanh toán VNPay/MoMo/VietQR, OTP & WebAuthn Passkey).

---

## Tính năng nổi bật

### 🏛️ Không gian 3D, Bản vẽ CAD & Bản đồ Vệ tinh GIS
- **AI Blueprint → 2D CAD & 3D WebGL (v3):** Tải ảnh bản vẽ mặt bằng 1–6 tầng (tự động tách nhiều tầng trong 1 ảnh hoặc ghép nhiều ảnh rời); hỗ trợ 4 chế độ tách tường (`Tự động`, `Tường đậm CAD`, `Nét mảnh / Bản vẽ màu`, `AutoCAD nét xám & cột`), tự khử bậc cầu thang, chống tràn nền ngoài và chia vùng không gian mở.
- **Mini-CAD Editor trực quan:** 6 công cụ chỉnh sửa ngay trên `/dang-tin` (`Chọn phòng`, `Vẽ tường`, `Xoá tường`, `Đặt cửa đi`, `Đặt cửa sổ`, `Vẽ phòng`, 20 bước hoàn tác) đồng bộ tức thì sang 2D và 3D.
- **Nội thất 3D Dollhouse & Trích lục 1/500:** Hiển thị tường xẻ ô cửa thực, 26 loại thiết bị/nội thất theo tỷ lệ mét, xếp chồng/tách lớp đa tầng 3D và sơ đồ trích lục địa chính 1/500 cho đất nền.
- **Sa bàn Dự án 3D & Bản đồ Vệ tinh GIS:** `Tower3DExplorer` cắt lớp cao độ vào từng loại căn hộ, kết hợp lớp Three.js WebGL đặt đúng phương vị thửa đất và bóng đổ mặt trời trên nền vệ tinh thực.
- **Đa phương tiện đồng bộ:** Bộ ảnh riêng biệt cho từng BĐS & dự án, Tour 360° equirectangular, Video Tour H.264 `faststart` và Virtual Staging.

### 🤖 AI, Tìm kiếm & Dữ liệu Thời gian thực
- **Tìm kiếm AI & Trợ lý 24/7:** Tìm kiếm ngôn ngữ tự nhiên, giọng nói, `Ctrl+K`, lọc theo bán kính bản đồ và Trợ lý AI trả về thẻ BĐS, tính vay, thuế phí, phong thủy Bát Trạch.
- **Thị trường & Định giá AVM thời gian thực:** Tự động đồng bộ năm/quý hiện tại (`Asia/Ho_Chi_Minh`), tổng hợp đơn giá/m², tỷ suất cho thuê và chuỗi **6 quý gần nhất** qua `GET /api/metrics/realtime`.
- **Bộ công cụ pháp lý & Open API:** Soi Sổ hồng OCR, Cọc ký số SHA-256, Thuế phí & ROI 5 năm, Phong thủy Bát Trạch, Programmatic SEO `/nha-dat/[slug]`, `/llms.txt` và `/api/mcp` (JSON-RPC 2.0).

### 💼 Vận hành Sàn, CRM & Cổng Quản trị
- **Studio Đăng tin 2 cột (`/dang-tin`, `/dang-tin/[id]/sua`):** Xem trước song song 2D CAD / 3D WebGL / Trích lục 1/500 theo thời gian thực khi nhập thông số.
- **CRM Môi giới (`/quan-ly`):** Bảng Kanban 4 cột kéo-thả, lịch xem nhà theo tuần, chấm điểm Lead bằng AI, xuất lịch `.ics` (RFC 5545) và CSV UTF-8 BOM.
- **Cổng Quản trị (`/admin`):** 13 trang quản lý (Tổng quan KPI, Tin đăng, Kiểm duyệt, Báo cáo, Dự án 3D Builder, Cẩm nang, Người dùng, Môi giới, Đơn hàng, Gói dịch vụ, Liên hệ, Nhật ký, Cài đặt sàn).
- **Tương tác & Thông báo:** Hộp thư riêng tư `/tin-nhan`, đánh giá môi giới 1–5 sao xác thực lịch hẹn, cảnh báo giảm giá & tin mới khớp bộ lọc, theo dõi lượt xem thực và tỷ lệ chuyển đổi.

### 🔐 Bảo mật, Thanh toán & Production-Ready
- **Xác thực & Phân quyền 4 vai trò:** Khách, Môi giới, Kiểm duyệt viên, Quản trị viên; OTP CSPRNG qua eSMS/Zalo ZNS (fail-loud ở Production), WebAuthn FIDO2 Passkey và phiên HMAC-SHA256.
- **Thanh toán chuẩn máy chủ:** Tính giá phía server, đơn hàng `pending` xác thực qua webhook **VNPay (HMAC-SHA512)**, **MoMo (HMAC-SHA256)**, VietQR duyệt thủ công và biên lai email (Resend).
- **Lưu trữ linh hoạt & Bảo vệ vận hành:** Kho ACID JSON mặc định (`store.json` + `store.lock` + backup xoay vòng 7 ngày), hỗ trợ mở rộng **S3/Cloudflare R2**, **Upstash Redis**, **PostgreSQL + PostGIS (Prisma)**, chế độ bảo trì HTTP `503` và song ngữ **VI / EN** (quy đổi USD).

---

## Công nghệ sử dụng

| Tầng hệ thống | Công nghệ |
|---|---|
| **Framework & UI** | Next.js 16.5 (App Router, Cache Components), React 19.3, TypeScript 5, Tailwind CSS 4, Lucide Icons |
| **3D, CAD & GIS** | Three.js (WebGL Dollhouse & Tower 3D), MapLibre GL JS (Satellite GIS 3D), Sharp (CV Blueprint Engine & WebP/aHash) |
| **Lưu trữ & Hạ tầng** | ACID File Store mặc định · Tuỳ chọn PostgreSQL 17 + PostGIS / Prisma, Redis 7 / Upstash, S3 / Cloudflare R2, Typesense 27 |
| **Xác thực & Thanh toán** | WebAuthn (`@simplewebauthn`), eSMS / Zalo ZNS OTP, VNPay v2.1.0, MoMo v2, VietQR, Resend Email |
| **Media Studio** | Remotion 4 (`tools/remotion-studio`) xuất video tour H.264 faststart |
| **Kiểm thử & CI** | Vitest 5, Playwright (`@axe-core/playwright` WCAG 2.1 AA), ESLint 10, GitHub Actions |

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
  User["Trình duyệt (VI / EN)"] --> Web["Next.js 16.5 App Router\n(Proxy · RBAC · Cache Components)"]
  Web --> Spatial["Engine 2D/3D & GIS\n(Blueprint CV · Three.js · MapLibre)"]
  Web --> Domain["Nghiệp vụ & API\n(Search · AVM · CRM · Admin · MCP)"]
  Domain --> Store["Kho dữ liệu ACID\n(.data/store.json + Backup 7 ngày)"]
  Domain --> Media["Lưu trữ Media\n(Local Volume / S3 · R2)"]
  Domain -. "Tuỳ chọn Production" .-> External["PostgreSQL PostGIS · Redis\nVNPay · MoMo · OTP · Gemini · Sentry"]
```

---

## Cấu trúc thư mục

```text
.
├── apps/
│   └── web/                      # Ứng dụng Next.js chính
│       ├── e2e/                  # Kiểm thử Playwright E2E + Visual/WCAG AA
│       ├── public/               # Ảnh BĐS/dự án, Panorama 360°, Video MP4, PWA icons
│       ├── scripts/              # copy-map-worker.mjs & create-admin.mjs
│       ├── src/
│       │   ├── app/              # App Router pages & REST/MCP API routes
│       │   ├── components/       # UI, CAD 2D/Editor, Three.js 3D, MapLibre GIS, Admin
│       │   └── lib/              # Blueprint CV, FloorPlan BIM, Store ACID, Auth, Integrations
│       └── Dockerfile            # Docker standalone production
├── packages/
│   └── db/prisma/                # Schema mục tiêu PostgreSQL 17 + PostGIS + pgvector
├── infra/
│   ├── docker-compose.yml        # Hạ tầng phát triển (Postgres, Redis, Typesense)
│   └── docker-compose.prod.yml   # Hạ tầng Production (kèm profile --profile postgres)
├── tools/
│   └── remotion-studio/          # Studio dựng video tour kiến trúc bằng Remotion 4
├── .github/workflows/ci.yml      # Pipeline CI tự động (Lint, Typecheck, Test, Dual Build, E2E)
└── .env.example                  # Danh mục đầy đủ biến môi trường
```

---

## Cài đặt & Chạy local

**Yêu cầu:** Node.js `>= 22` và npm `>= 10`.

```bash
# 1. Tải mã nguồn
git clone https://github.com/nguyenvuhuy2110/ancu-web-bds.git
cd ancu-web-bds

# 2. Cài đặt dependencies
npm install

# 3. (Tuỳ chọn) Sao chép biến môi trường mẫu
cp .env.example .env.local

# 4. Khởi chạy môi trường phát triển tại http://localhost:3000
npm run dev
```

> **Lưu ý trên Windows PowerShell:** Nếu PowerShell chặn chạy script `npm.ps1`, hãy thay `npm` / `npx` bằng `npm.cmd` / `npx.cmd` (hoặc chạy trong CMD / Git Bash).

### Lệnh thường dùng

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy dev server tại `http://localhost:3000` |
| `npm run build` | Build bản Production (`apps/web`) |
| `npm run start` | Khởi chạy bản build Production |
| `npm run lint` | Kiểm tra ESLint (0 cảnh báo) |
| `npm run test` | Chạy bộ kiểm thử Vitest (Unit, CV, Media, Security, API) |
| `npm run test:e2e` | Chạy bộ kiểm thử Playwright E2E + Visual/WCAG AA |
| `npm run create-admin -- --phone 0901234567 --name "Admin"` | Khởi tạo tài khoản Quản trị viên đầu tiên |

---

## Triển khai Production & Docker

Mặc định ở Production, hệ thống chạy **kho tệp ACID bền vững** (`DATA_DIR/store.json` + `UPLOAD_DIR`), **tắt** đăng nhập Demo (`ENABLE_DEMO_LOGIN=0`), dữ liệu mẫu (`SEED_DEMO_DATA=0`) và cổng giả lập thanh toán (`PAYMENT_SANDBOX_SIMULATOR=0`). Xem đầy đủ biến môi trường tại [.env.example](./.env.example).

### 1. Tạo tài khoản Admin đầu tiên (Clean-Prod)
```bash
DATA_DIR=./apps/web/.data \
  npm run create-admin -- --phone 0901234567 --name "Quản trị viên AnCư" --email admin@ancu.vn
```

### 2. Chạy với Docker Compose
```bash
# Mặc định (ACID volume /app/.data + Redis + Typesense)
AUTH_SECRET="chuoi-bi-mat-ngau-nhien-toi-thieu-32-ky-tu" \
TYPESENSE_API_KEY="khoa-typesense-production-manh" \
NEXT_PUBLIC_SITE_URL="https://ancu.vn" \
SEED_DEMO_DATA=0 \
  docker compose -f infra/docker-compose.prod.yml up -d --build
```

```bash
# Tuỳ chọn: kích hoạt thêm PostgreSQL 17 + PostGIS
AUTH_SECRET="chuoi-bi-mat-ngau-nhien-toi-thieu-32-ky-tu" \
TYPESENSE_API_KEY="khoa-typesense-production-manh" \
POSTGRES_PASSWORD="mat-khau-postgres-manh" \
DATABASE_URL="postgresql://ancu:mat-khau-postgres-manh@postgres:5432/ancu?schema=public" \
NEXT_PUBLIC_SITE_URL="https://ancu.vn" \
SEED_DEMO_DATA=0 \
  docker compose -f infra/docker-compose.prod.yml --profile postgres up -d --build
```

> **Lưu ý bảo mật:** Bắt buộc cấu hình `AUTH_SECRET` (`>= 32` ký tự) khi chạy Production. Chỉ bật `TRUST_PROXY=1` khi chạy sau reverse proxy tin cậy (Cloudflare, Nginx, ALB). Kiểm tra tình trạng hệ thống và cảnh báo cấu hình tại `GET /api/health`.

---

## Kiểm thử & Chất lượng

Toàn bộ cổng kiểm định được cấu hình tự động trong [.github/workflows/ci.yml](./.github/workflows/ci.yml):

- **TypeScript & ESLint:** `next typegen`, `tsc --noEmit` và `eslint --max-warnings=0` — **0 lỗi, 0 cảnh báo**.
- **Vitest (192 tests / 6 files):** Kiểm tra Blueprint CV 2D/3D (kể cả mẫu AutoCAD xám/cột & đa tầng), BIM 7 loại hình, GIS ranh đất trên đất liền, tính duy nhất của bộ ảnh/video (`aHash`), Real-Time Metrics, RBAC, IDOR, Thanh toán HMAC IPN, ACID Store & API.
- **Playwright (29 specs):** 25 luồng E2E nghiệp vụ end-to-end + 4 bộ Visual & Trợ năng **WCAG 2.1 AA** (`@axe-core/playwright`) phủ **51 khung hình** (17 tuyến đường × Desktop Sáng/Tối & Mobile).
- **Dual Production Build:** Kiểm chứng xanh đồng thời cả bản **Clean-Prod** (`SEED_DEMO_DATA=0`) và bản **Demo** (`SEED_DEMO_DATA=1`).

---

## Tác giả

Thiết kế thương hiệu, kiến trúc hệ thống Full-Stack & trải nghiệm 3D/GIS bởi **NguyenVuHuy**.

- Repository: [github.com/nguyenvuhuy2110/ancu-web-bds](https://github.com/nguyenvuhuy2110/ancu-web-bds)
