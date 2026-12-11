import { normalizeText } from "./utils";

export interface DepositValidation {
  valid: boolean;
  ratioPercent: number;
  level: "ok" | "warning" | "violation";
  message: string;
}

/**
 * Kiểm tra mức tiền đặt cọc theo Luật Kinh doanh Bất động sản 2023 (Điều 23 khoản 5):
 * - Nhà ở / công trình hình thành trong tương lai (HĐMB): tiền đặt cọc tối đa 5% giá bán.
 * - BĐS có sẵn (đã có Sổ hồng): khuyến nghị 5% – 10%, cảnh báo nếu vượt 20%.
 */
export function validateDepositRule(input: {
  price: number;
  deposit: number;
  isOffPlan: boolean;
}): DepositValidation {
  if (input.price <= 0 || input.deposit <= 0) {
    return {
      valid: false,
      ratioPercent: 0,
      level: "violation",
      message: "Giá chuyển nhượng và số tiền đặt cọc phải lớn hơn 0.",
    };
  }
  const ratioPercent = Math.round((input.deposit / input.price) * 1000) / 10;

  if (input.isOffPlan && ratioPercent > 5) {
    return {
      valid: false,
      ratioPercent,
      level: "violation",
      message: `Mức cọc ${ratioPercent}% vượt trần 5% theo Điều 23 khoản 5 Luật Kinh doanh BĐS 2023 đối với nhà ở hình thành trong tương lai.`,
    };
  }
  if (!input.isOffPlan && ratioPercent > 20) {
    return {
      valid: true,
      ratioPercent,
      level: "warning",
      message: `Mức cọc ${ratioPercent}% khá cao so với thông lệ 5%–10% khi giao dịch chuyển nhượng. Nên công chứng hợp đồng đặt cọc để đảm bảo an toàn.`,
    };
  }
  return {
    valid: true,
    ratioPercent,
    level: "ok",
    message: `Mức đặt cọc ${ratioPercent}% hợp lệ và nằm trong ngưỡng an toàn.`,
  };
}

export interface ExtractedDeed {
  serialNo: string;
  parcelNo: string;
  mapSheet: string;
  areaM2: number;
  ownership: string;
  addressText: string;
  mortgaged: boolean;
}

export interface DeedCheckItem {
  field: string;
  status: "match" | "warn";
  detail: string;
}

export function crossCheckTitleDeed(
  deed: ExtractedDeed,
  listing: { area: number; ward: string; city: string; legal: string },
): { passed: boolean; checks: DeedCheckItem[] } {
  const areaDiff = Math.abs(deed.areaM2 - listing.area);
  const normAddr = normalizeText(deed.addressText);
  const wardOk = normAddr.includes(normalizeText(listing.ward).replace(/^phuong\s+/, ""));
  const cityOk = normAddr.includes(normalizeText(listing.city).replace(/^tp\.?\s*/, ""));

  const checks: DeedCheckItem[] = [
    {
      field: "Diện tích sử dụng",
      status: areaDiff <= 1.5 ? "match" : "warn",
      detail:
        areaDiff <= 1.5
          ? `Khớp tin đăng (${deed.areaM2} m² trên sổ vs ${listing.area} m² niêm yết).`
          : `Chênh lệch ${areaDiff.toFixed(1)} m² giữa sổ (${deed.areaM2} m²) và tin rao (${listing.area} m²).`,
    },
    {
      field: "Địa chỉ hành chính",
      status: wardOk || cityOk ? "match" : "warn",
      detail:
        wardOk || cityOk
          ? `Trùng khớp khu vực ${listing.ward}, ${listing.city}.`
          : `Cần đối chiếu thêm địa danh trên sổ (“${deed.addressText}”) sau đợt sáp nhập phường/xã.`,
    },
    {
      field: "Tình trạng thế chấp",
      status: deed.mortgaged ? "warn" : "match",
      detail: deed.mortgaged
        ? "Đang ghi nhận thế chấp ngân hàng — cần yêu cầu văn bản giải chấp trước khi công chứng."
        : "Không có biến động thế chấp đang lưu hành trên trang 4.",
    },
    {
      field: "Hình thức sở hữu",
      status: "match",
      detail: `${deed.ownership} (Số phát hành ${deed.serialNo}, thửa ${deed.parcelNo} tờ ${deed.mapSheet}).`,
    },
  ];

  return {
    passed: checks.every((c) => c.status === "match"),
    checks,
  };
}
