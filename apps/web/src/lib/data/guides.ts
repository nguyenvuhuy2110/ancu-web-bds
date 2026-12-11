import { CURRENT_QUARTER_LABEL, CURRENT_YEAR } from "../current-time";
import { IMAGES } from "./images";

export interface GuideArticle {
  slug: string;
  title: string;
  category: string;
  readMinutes: number;
  publishedAt: string;
  author: string;
  coverImage: string;
  excerpt: string;
  sections: { heading: string; body: string }[];
}

export const GUIDES: GuideArticle[] = [
  {
    slug: "luat-kinh-doanh-bds-2023-va-luat-dat-dai-2024-nguoi-mua-can-biet",
    title: `Bảng giá đất thị trường ${CURRENT_YEAR} & Chiến lược đầu tư BĐS`,
    category: "Pháp lý & Chiến lược",
    readMinutes: 6,
    publishedAt: "2026-11-28",
    author: "Ban Pháp lý & Nghiên cứu AnCư",
    coverImage: IMAGES.metropoleExterior,
    excerpt: `Cập nhật tác động của Bảng giá đất thị trường ${CURRENT_YEAR}, trần đặt cọc 5% và chuẩn minh bạch giao dịch theo Luật Kinh doanh BĐS 2023 & Luật Đất đai 2024.`,
    sections: [
      {
        heading: `1. Bảng giá đất thị trường ${CURRENT_YEAR} định hình lại mặt bằng định giá`,
        body: `Trong năm ${CURRENT_YEAR}, bảng giá đất tiệm cận giá thị trường được cập nhật thường niên theo khung pháp lý BĐS hiện hành (Luật Kinh doanh BĐS 2023 & Luật Đất đai 2024). Điều này giúp chuẩn hóa nghĩa vụ tài chính, xóa bỏ rủi ro hợp đồng hai giá và tạo nền định giá minh bạch cho thị trường.`,
      },
      {
        heading: "2. Trần đặt cọc 5% & bắt buộc công khai pháp lý dự án",
        body: "Chủ đầu tư chỉ được thu tiền đặt cọc tối đa 5% giá bán khi nhà ở hình thành trong tương lai đủ điều kiện đưa vào kinh doanh, đồng thời phải công khai giấy phép xây dựng, nghiệm thu phần móng và tình trạng giải chấp. Môi giới hành nghề bắt buộc có chứng chỉ hành nghề và hoạt động trong tổ chức hợp pháp.",
      },
      {
        heading: `3. Chiến lược chọn tài sản đón đầu hạ tầng ${CURRENT_YEAR}`,
        body: `Trong bối cảnh dòng tiền ưu tiên tài sản pháp lý sạch và khai thác thực năm ${CURRENT_YEAR}, nhóm căn hộ dọc Metro số 1 TP.HCM, khu Đông kết nối Sân bay Quốc tế Long Thành Giai đoạn 1 và các trục Vành đai 3 TP.HCM – Vành đai 4 Hà Nội tiếp tục dẫn dắt thanh khoản bền vững.`,
      },
    ],
  },
  {
    slug: "checklist-kiem-tra-so-hong-va-giai-chap-truoc-khi-dat-coc",
    title: `Checklist kiểm tra Sổ hồng điện tử & giải chấp chuẩn ${CURRENT_YEAR}`,
    category: "Kinh nghiệm mua nhà",
    readMinutes: 5,
    publishedAt: "2026-12-01",
    author: "Nguyễn Hoàng Minh",
    coverImage: IMAGES.tayhoLiving,
    excerpt:
      "Hướng dẫn 4 bước đối chiếu Sổ hồng điện tử có mã QR, xác minh hiện trạng hoàn công, kiểm tra giải chấp ba bên và ký hợp đồng đặt cọc niêm phong SHA-256.",
    sections: [
      {
        heading: "1. Quét mã QR & đối chiếu thực địa với sơ đồ thửa đất",
        body: "Kiểm tra số tờ, số thửa, mã định danh điện tử trên Giấy chứng nhận, diện tích sử dụng riêng/chung và hiện trạng hoàn công thực tế (số tầng, ban công, mật độ xây dựng). Sai lệch hoàn công sẽ làm chậm hoặc bị từ chối đăng bộ sang tên.",
      },
      {
        heading: "2. Xác minh tình trạng thế chấp & quy trình giải chấp ba bên",
        body: "Đối chiếu mục biến động trên trang bổ sung và hệ thống đăng ký giao dịch bảo đảm. Nếu tài sản đang thế chấp ngân hàng, các bên cần lập biên bản cam kết giải chấp ba bên có xác nhận bằng văn bản của tổ chức tín dụng trước khi công chứng chuyển nhượng.",
      },
      {
        heading: `3. Dùng công cụ Soi Sổ hồng OCR & Hợp đồng đặt cọc ký số ${CURRENT_YEAR}`,
        body: `Tải ảnh Sổ hồng lên Công cụ Soi Sổ hồng trên AnCư để tự động đối chiếu diện tích, tên phường/xã theo địa giới hành chính hiện hành năm ${CURRENT_YEAR} và khởi tạo hợp đồng đặt cọc điện tử có dấu vân tay toàn vẹn SHA-256.`,
      },
    ],
  },
  {
    slug: "phan-tich-dong-tien-cho-thue-can-ho-2026",
    title: `Phân tích dòng tiền cho thuê căn hộ & Thị trường ${CURRENT_YEAR}`,
    category: "Phân tích thị trường",
    readMinutes: 7,
    publishedAt: "2026-12-04",
    author: "Nhóm Dữ liệu Thị trường AnCư",
    coverImage: IMAGES.mykheBalcony,
    excerpt: `Đánh giá tỷ suất khai thác thực tế ${CURRENT_QUARTER_LABEL} tại TP.HCM, Hà Nội và Đà Nẵng khi Metro số 1 vận hành ổn định và du lịch quốc tế tăng trưởng mạnh.`,
    sections: [
      {
        heading: `Đà Nẵng dẫn đầu tỷ suất cho thuê (5,8% – 6,1%/năm) năm ${CURRENT_YEAR}`,
        body: `Căn hộ ven biển Mỹ Khê (Sơn Trà) và trục sông Hàn đạt công suất lấp đầy cao từ chuyên gia quốc tế và khách lưu trú dài ngày, trong khi mặt bằng đơn giá ${CURRENT_QUARTER_LABEL} ở mức 64–72 triệu/m² với biên độ tăng trưởng ổn định.`,
      },
      {
        heading: "Trục Metro Thảo Điền – Thủ Thiêm & Bình Thạnh giữ đỉnh thanh khoản",
        body: `Nhờ Metro số 1 vận hành toàn tuyến rút ngắn thời gian vào Quận 1 còn 8–12 phút và động lực Sân bay Long Thành Giai đoạn 1 trong năm ${CURRENT_YEAR}, căn hộ 1–2PN khu Đông đạt tỷ suất thuê 4,8%–5,1%/năm cùng thanh khoản dẫn đầu thị trường.`,
      },
      {
        heading: "Hà Nội: Tây Hồ Tây & Cầu Giấy bền vững nhờ nguồn cầu chuyên gia R&D",
        body: `Mặt bằng giá Tây Hồ và Cầu Giấy duy trì đà tăng trưởng vững chắc trong năm ${CURRENT_YEAR} cùng tỷ lệ lấp đầy cho thuê trên 90% (tỷ suất 4,4%–4,7%/năm), được củng cố bởi tiến độ Vành đai 4 Vùng Thủ đô.`,
      },
    ],
  },
];

export function getGuideBySlug(slug: string) {
  return GUIDES.find((g) => g.slug === slug);
}
