import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Cookie, Database, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";

export const metadata: Metadata = {
  title: "Chính sách bảo mật & Bảo vệ dữ liệu cá nhân",
  description:
    "Chính sách thu thập, xử lý, lưu trữ và bảo vệ dữ liệu cá nhân người dùng trên AnCư theo Nghị định 13/2023/NĐ-CP và quy định pháp luật Việt Nam.",
  alternates: { canonical: "/chinh-sach-bao-mat" },
};

const TOC = [
  { id: "pham-vi", label: "1. Phạm vi áp dụng & cơ sở pháp lý" },
  { id: "loai-du-lieu", label: "2. Loại dữ liệu cá nhân được xử lý" },
  { id: "muc-dich", label: "3. Mục đích xử lý dữ liệu" },
  { id: "cookie", label: "4. Chính sách Cookie & lưu trữ cục bộ" },
  { id: "chia-se", label: "5. Chia sẻ & chuyển giao dữ liệu" },
  { id: "bao-mat", label: "6. Biện pháp kỹ thuật & thời hạn lưu trữ" },
  { id: "quyen-chu-the", label: "7. Quyền của chủ thể dữ liệu (Điều 9)" },
  { id: "lien-he-dpo", label: "8. Liên hệ Bộ phận Bảo vệ dữ liệu" },
] as const;

export default function PrivacyPolicyPage() {
  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Chính sách bảo mật</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <Lock className="size-3.5" /> Tuân thủ Nghị định 13/2023/NĐ-CP (BVDLCN)
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Chính sách bảo mật &amp; Bảo vệ dữ liệu cá nhân
        </h1>
        <p className="text-base leading-relaxed text-muted">
          AnCư cam kết tôn trọng quyền riêng tư, thu thập dữ liệu tối thiểu, minh bạch mục đích xử lý và bảo đảm đầy đủ 11 quyền của chủ thể dữ liệu theo Nghị định 13/2023/NĐ-CP của Chính phủ về Bảo vệ dữ liệu cá nhân.
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span className="rounded-full border border-border bg-surface px-3 py-1">Cập nhật: 01/01/{CURRENT_YEAR}</span>
          <span className="rounded-full border border-border bg-surface px-3 py-1">Bên kiểm soát &amp; xử lý dữ liệu: AnCư</span>
        </div>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <nav
            aria-label="Mục lục chính sách bảo mật"
            className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Mục lục</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {TOC.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className="block text-muted transition hover:text-brand-strong">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Văn bản liên quan</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/quy-che-hoat-dong" className="block font-medium text-brand hover:underline">
                  Quy chế hoạt động Sàn TMĐT
                </Link>
              </li>
              <li>
                <Link href="/dieu-khoan-su-dung" className="block font-medium text-brand hover:underline">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/giai-quyet-khieu-nai" className="block font-medium text-brand hover:underline">
                  Giải quyết khiếu nại
                </Link>
              </li>
            </ul>
          </div>
        </aside>

        <article className="space-y-6">
          <section
            id="pham-vi"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">1. Phạm vi áp dụng &amp; cơ sở pháp lý</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Chính sách này điều chỉnh việc thu thập, ghi, phân tích, lưu trữ, chỉnh sửa, chia sẻ và xóa dữ liệu cá nhân của cá nhân truy cập website, ứng dụng web, API và các dịch vụ hỗ trợ của AnCư. Việc xử lý dữ liệu tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân, Luật An toàn thông tin mạng, Luật An ninh mạng và Nghị định 52/2013/NĐ-CP.
            </p>
          </section>

          <section
            id="loai-du-lieu"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Database className="size-5 text-brand" /> 2. Loại dữ liệu cá nhân được xử lý
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm leading-relaxed text-foreground/85">
              <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
                <h3 className="font-semibold text-foreground">Dữ liệu cá nhân cơ bản</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4">
                  <li>Họ tên, số điện thoại, địa chỉ email, ảnh đại diện.</li>
                  <li>Thông tin tin đăng, khu vực tìm kiếm, tin đã lưu, lịch hẹn xem nhà và nội dung hội thoại.</li>
                  <li>Dữ liệu kỹ thuật: địa chỉ IP, loại trình duyệt, phiên đăng nhập và tùy chọn giao diện.</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
                <h3 className="font-semibold text-foreground">Dữ liệu cá nhân nhạy cảm (chỉ khi xác thực)</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4">
                  <li>Thông tin CCCD đã che mờ và Chứng chỉ hành nghề môi giới (CCHN) khi đăng ký huy hiệu xác thực eKYC.</li>
                  <li>Bản chụp Giấy chứng nhận quyền sử dụng đất/nhà ở khi người đăng yêu cầu gắn nhãn xác thực pháp lý.</li>
                  <li>Lịch sử giao dịch thanh toán gói dịch vụ (không lưu mã CVV hay mật khẩu ngân hàng).</li>
                </ul>
              </div>
            </div>
          </section>

          <section
            id="muc-dich"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">3. Mục đích xử lý dữ liệu</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Tạo lập, xác thực và duy trì phiên đăng nhập an toàn cho tài khoản người dùng và môi giới.</li>
              <li>Hiển thị tin bất động sản, chuyển yêu cầu đặt lịch xem nhà đến đúng môi giới/chủ nhà được chọn.</li>
              <li>Kiểm duyệt nội dung, phát hiện tin giả, phòng chống gian lận và thực thi quy định Luật Kinh doanh BĐS 2023.</li>
              <li>Gửi thông báo biến động giá, trạng thái duyệt tin và hỗ trợ giải quyết khiếu nại theo tùy chọn của người dùng.</li>
              <li>Thực hiện nghĩa vụ kế toán, phát hành hóa đơn và cung cấp thông tin khi cơ quan nhà nước có thẩm quyền yêu cầu bằng văn bản.</li>
            </ul>
          </section>

          <section
            id="cookie"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Cookie className="size-5 text-brand" /> 4. Chính sách Cookie &amp; lưu trữ cục bộ
            </h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/85">
              <p>
                AnCư sử dụng cookie phiên và bộ nhớ cục bộ trình duyệt (<code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">localStorage</code>) theo hai nhóm tách biệt:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Cookie thiết yếu (luôn hoạt động):</strong> Duy trì phiên đăng nhập (<code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">ancu_session</code>), bảo vệ chống tấn công CSRF, ghi nhớ lựa chọn cookie và tùy chọn giao diện Sáng/Tối.
                </li>
                <li>
                  <strong>Cookie &amp; lưu trữ trải nghiệm (tùy chọn):</strong> Ghi nhớ tin yêu thích, bảng so sánh, tìm kiếm đã lưu, lịch sử tin đã xem và cá nhân hóa gợi ý tìm kiếm AI. Bạn có thể chọn &ldquo;Chỉ cookie thiết yếu&rdquo; ngay trên thanh thông báo cookie hoặc xóa bất kỳ lúc nào trong cài đặt trình duyệt.
                </li>
              </ul>
            </div>
          </section>

          <section
            id="chia-se"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">5. Chia sẻ &amp; chuyển giao dữ liệu</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              AnCư <strong>không bán, không cho thuê</strong> dữ liệu cá nhân của bạn cho bất kỳ bên thứ ba nào vì mục đích tiếp thị trái phép. Dữ liệu chỉ được chia sẻ trong các trường hợp cần thiết:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Chia sẻ số điện thoại và ghi chú đặt lịch của bạn cho đúng người đăng tin/môi giới khi bạn chủ động bấm &ldquo;Đặt lịch xem nhà&rdquo; hoặc &ldquo;Nhắn tin&rdquo;.</li>
              <li>Đối tác hạ tầng đám mây, cổng thanh toán (VNPay, MoMo, ZaloPay) và dịch vụ gửi OTP theo hợp đồng ràng buộc bảo mật nghiêm ngặt.</li>
              <li>Cơ quan quản lý nhà nước, tòa án hoặc cơ quan điều tra khi có yêu cầu hợp pháp theo quy định pháp luật Việt Nam.</li>
            </ul>
          </section>

          <section
            id="bao-mat"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <ShieldCheck className="size-5 text-brand" /> 6. Biện pháp kỹ thuật &amp; thời hạn lưu trữ
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Mã hóa đường truyền TLS/HTTPS, ký xác thực phiên đăng nhập bằng HMAC-SHA256 kèm thời hạn hết hạn và cơ chế thu hồi phiên từ xa.</li>
              <li>Phân quyền truy cập theo vai trò (RBAC) tối thiểu, ghi nhật ký kiểm toán (Audit Log) toàn bộ thao tác quản trị đối với dữ liệu người dùng.</li>
              <li>Che mờ thông tin nhạy cảm trên ảnh CCCD/CCHN khi hiển thị kiểm duyệt và giới hạn tốc độ truy cập (Rate Limiting) để phòng chống thu thập dữ liệu trái phép.</li>
              <li>Dữ liệu tài khoản được lưu trữ trong suốt thời gian hoạt động và xóa/ẩn danh trong vòng 72 giờ kể từ khi bạn gửi yêu cầu xóa tài khoản, trừ các chứng từ kế toán bắt buộc lưu trữ theo Luật Kế toán.</li>
            </ul>
          </section>

          <section
            id="quyen-chu-the"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <UserCheck className="size-5 text-brand" /> 7. Quyền của chủ thể dữ liệu (Điều 9 – NĐ 13/2023/NĐ-CP)
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Bạn có toàn quyền thực hiện các quyền sau đối với dữ liệu cá nhân của mình trên AnCư:
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm text-foreground/85">
              {[
                "Quyền được biết về hoạt động xử lý dữ liệu cá nhân.",
                "Quyền đồng ý hoặc rút lại sự đồng ý bất kỳ lúc nào.",
                "Quyền truy cập, xem, chỉnh sửa hoặc yêu cầu chỉnh sửa dữ liệu.",
                "Quyền yêu cầu cung cấp bản sao dữ liệu cá nhân (tải xuống JSON).",
                "Quyền yêu cầu hạn chế xử lý hoặc phản đối xử lý dữ liệu tiếp thị.",
                "Quyền yêu cầu xóa dữ liệu và đóng vĩnh viễn tài khoản.",
              ].map((right) => (
                <div key={right} className="rounded-xl border border-border bg-surface-2/60 px-4 py-3">
                  {right}
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-muted">
              Người dùng đã đăng nhập có thể tự xuất dữ liệu cá nhân hoặc gửi yêu cầu xóa tài khoản trực tiếp tại mục{" "}
              <Link href="/tai-khoan/cai-dat" className="font-semibold text-brand hover:underline">
                Cài đặt tài khoản
              </Link>
              , hoặc gửi yêu cầu qua trang{" "}
              <Link href="/lien-he" className="font-semibold text-brand hover:underline">
                Liên hệ
              </Link>
              . AnCư phản hồi trong vòng 72 giờ kể từ khi nhận yêu cầu hợp lệ.
            </p>
          </section>

          <section
            id="lien-he-dpo"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/40 p-6 sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">8. Bộ phận Bảo vệ dữ liệu cá nhân (DPO)</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Mọi câu hỏi, yêu cầu rút lại sự đồng ý, trích xuất dữ liệu hoặc phản ánh sự cố an toàn thông tin vui lòng liên hệ:
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-foreground/90">
              <li>
                <strong>Bộ phận:</strong> Ban Bảo vệ Dữ liệu Cá nhân – Công ty CP Công nghệ BĐS AnCư
              </li>
              <li>
                <strong>Email chuyên trách:</strong>{" "}
                <a href="mailto:privacy@ancu.vn" className="font-semibold text-brand-strong hover:underline">
                  privacy@ancu.vn
                </a>
              </li>
              <li>
                <strong>Hotline:</strong> 1900 6868 (nhánh 2)
              </li>
            </ul>
            <div className="mt-5">
              <Link
                href="/lien-he"
                className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
              >
                Gửi yêu cầu về dữ liệu cá nhân
              </Link>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}
