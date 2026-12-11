# AnCư Web (`apps/web`)

> **AnCư Spatial Realty · by NguyenVuHuy**

Ứng dụng web chính của nền tảng bất động sản **AnCư** (thiết kế & phát triển bởi **NguyenVuHuy**), xây dựng trên **Next.js 16.5** (App Router, Cache Components), **React 19**, **Tailwind CSS 4**, **Three.js** (Sa bàn dự án 3D & Nội thất Dollhouse 3D), **MapLibre GL** (Bản đồ vệ tinh GIS 3D), **sharp** (xử lý ảnh WebP & aHash) và bộ phông chữ tự đóng gói `@fontsource/be-vietnam-pro` + `@fontsource/cormorant-garamond`.

## Lệnh phát triển & kiểm thử

Chạy từ thư mục `apps/web` (hoặc từ thư mục gốc monorepo kèm `-w web`; trên Windows PowerShell dùng `npm.cmd` / `npx.cmd`):

```powershell
npm.cmd run dev          # Máy chủ phát triển tại http://localhost:3000
npm.cmd run lint         # Kiểm tra ESLint
npm.cmd run test         # Chạy toàn bộ bộ kiểm thử Vitest
npm.cmd run test:e2e     # Chạy Playwright E2E + Visual/WCAG 2.1 AA
npm.cmd run build        # Build production (Next.js)
npm.cmd run start        # Khởi chạy bản build production
npm.cmd run create-admin -- --phone 0901234567 --name "Quản trị viên AnCư" --email admin@ancu.vn
```

## Chế độ vận hành & Lưu trữ

- **Kho dữ liệu mặc định (File-backed ACID JSON Store)**: Lưu tại `DATA_DIR/store.json` (mặc định `apps/web/.data`), dùng khoá tệp `store.lock` (tự khôi phục stale lock `> 10s`), ghi nguyên tử temp+rename và tự động sao lưu xoay vòng 7 ngày tại `DATA_DIR/backups/`.
- **Lưu trữ media**: Mặc định lưu tệp `.webp` tối ưu bằng `sharp` tại `UPLOAD_DIR` (`DATA_DIR/uploads`) và phục vụ qua `GET /api/media/[filename]`. Khi cấu hình `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (tuỳ chọn `S3_PUBLIC_URL`), ảnh tải lên sẽ tự động chuyển sang S3 / Cloudflare R2.
- **PostgreSQL / Prisma (Tuỳ chọn)**: Schema mục tiêu nằm tại `packages/db/prisma/schema.prisma` và adapter giao dịch tại `src/lib/db/postgres-adapter.ts`. Runtime không tự kích hoạt PostgreSQL trừ khi cài thêm driver `pg` và cung cấp `DATABASE_URL`.
- **Clean-Prod vs Demo**:
  - Production sạch: `SEED_DEMO_DATA=0`, `ENABLE_DEMO_LOGIN=0`, `PAYMENT_SANDBOX_SIMULATOR=0`, bắt buộc đặt `AUTH_SECRET` (`>= 16` ký tự) và `NEXT_PUBLIC_SITE_URL`.
  - Môi trường Demo / QA / E2E: build và chạy đồng bộ với `ENABLE_DEMO_LOGIN=1 SEED_DEMO_DATA=1`.

## Đóng gói Docker Standalone

`apps/web/Dockerfile` xây dựng ảnh Next.js standalone (`NEXT_STANDALONE=1`), gắn `VOLUME ["/app/.data"]` và kiểm tra sức khoẻ qua `GET /api/health`. Truyền `NEXT_PUBLIC_SITE_URL` (và tuỳ chọn `NEXT_PUBLIC_MAP_STYLE_URL`) làm build arg khi build ảnh:

```bash
docker build -f apps/web/Dockerfile \
  --build-arg NEXT_PUBLIC_SITE_URL=https://ancu.vn \
  -t ancu-web .
```

Xem hướng dẫn kiến trúc đầy đủ, Docker Compose Production và danh mục biến môi trường tại [README.md](../../README.md) và [.env.example](../../.env.example).

---

*✦ AnCư Spatial Realty — Crafted & Engineered **by NguyenVuHuy**.*
