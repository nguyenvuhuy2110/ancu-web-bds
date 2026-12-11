import { formatListingPrice, LEGAL_LABEL } from "./format";
import type { Listing } from "./types";
import { normalizeText } from "./utils";

/** Tạo câu trả lời tự động 24/7 của Trợ lý Môi giới AI dựa trên dữ liệu thực của tin đăng */
export function buildAgentAiReply(message: string, listing?: Listing): string {
  const norm = normalizeText(message);
  if (!listing) {
    return "Cảm ơn bạn đã nhắn tin! Môi giới phụ trách đã nhận được yêu cầu và sẽ phản hồi trực tiếp trong vài phút tới.";
  }

  if (/\b(so hong|so do|phap ly|cong chung|hdmb)\b/.test(norm)) {
    return `Về pháp lý: bất động sản này hiện có ${LEGAL_LABEL[listing.legal]}${listing.verified ? " và đã được AnCư đối chiếu xác thực" : ""}. Chủ nhà sẵn sàng cung cấp bản sao để bạn kiểm tra trước khi đặt cọc và công chứng.`;
  }
  if (/\b(xem nha|lich|hen|cuoi tuan|thu bay|chu nhat|mai)\b/.test(norm)) {
    return `Anh/chị ${listing.agent.name} đang trống khung giờ 9:00–11:30 và 15:00–18:00 các ngày trong tuần (kể cả cuối tuần). Bạn để lại ngày giờ thuận tiện hoặc gọi trực tiếp ${listing.agent.phone}, mình sẽ giữ lịch xem tại ${listing.address}, ${listing.district} ngay nhé!`;
  }
  if (/\b(vay|ngan hang|tra gop|lai suat)\b/.test(norm)) {
    if (listing.transaction === "thue") {
      return `Đây là tin cho thuê giá ${formatListingPrice(listing)}, thường thanh toán cọc 2 tháng và tiền thuê từng tháng. Bạn có thể trao đổi thêm về thời hạn hợp đồng (6–12 tháng).`;
    }
    return `Căn này giá ${formatListingPrice(listing)}, hỗ trợ vay tối đa 70% giá trị tài sản qua Vietcombank, BIDV, Techcombank với lãi suất ưu đãi từ 7,5–8,5%/năm. Bạn có thể ước tính nhanh số tiền trả hàng tháng ngay trên trang chi tiết tin.`;
  }
  if (/\b(thuong luong|giam gia|bot|gia chot|gia tot)\b/.test(norm)) {
    return `Giá niêm yết hiện tại là ${formatListingPrice(listing)} (${listing.area} m²). Chủ nhà thiện chí bán và có thương lượng trực tiếp cho khách thanh toán nhanh sau khi xem nhà thực tế.`;
  }
  if (/\b(con khong|con ban|con thue|giao dich)\b/.test(norm)) {
    return `Dạ căn "${listing.title}" (${listing.area} m², ${formatListingPrice(listing)}) hiện vẫn còn ạ! ${listing.furnished ? "Nhà bàn giao đầy đủ nội thất, có thể dọn vào ở ngay." : "Bàn giao nội thất cơ bản, tiện tự thiết kế theo ý thích."}`;
  }
  return `Cảm ơn bạn quan tâm tới "${listing.title}" (${formatListingPrice(listing)}, ${listing.area} m² tại ${listing.district}, ${listing.city}). Mình đã chuyển tin nhắn cho ${listing.agent.name} (${listing.agent.phone}) — bạn có muốn hẹn lịch xem nhà hoặc hỏi thêm về pháp lý (${LEGAL_LABEL[listing.legal]}) không ạ?`;
}
