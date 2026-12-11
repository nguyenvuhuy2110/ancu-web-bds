import type { PropertyType } from "./types";

/* ───────────────────────── 1. Thuế phí sang tên BĐS VN (2026) ───────────────────────── */

export interface TransferCostInput {
  price: number;
  propertyType: PropertyType;
  /** Có phải lần đầu nhận bàn giao từ chủ đầu tư (đóng quỹ bảo trì 2% cho chung cư) */
  isNewFromDeveloper?: boolean;
  /** Bên bán được miễn thuế TNCN 2% do là tài sản nhà ở duy nhất */
  isOnlyProperty?: boolean;
}

export interface TransferCostBreakdown {
  /** Lệ phí trước bạ 0,5% (trần tối đa 500 triệu VND theo NĐ 10/2022/NĐ-CP) */
  registrationFee: number;
  /** Thuế TNCN chuyển nhượng 2% (0 nếu được miễn nhà ở duy nhất) */
  personalIncomeTax: number;
  /** Phí công chứng theo khung lũy tiến Thông tư 257/2016/TT-BTC */
  notaryFee: number;
  /** Phí thẩm định hồ sơ & lệ phí cấp đổi Giấy chứng nhận */
  appraisalAndCertFee: number;
  /** Kinh phí bảo trì 2% (chỉ áp dụng căn hộ mua mới từ CĐT) */
  maintenanceFund: number;
  buyerTotal: number;
  sellerTotal: number;
  grandTotal: number;
  buyerTotalCashNeeded: number;
}

/** Phí công chứng hợp đồng chuyển nhượng theo Thông tư 257/2016/TT-BTC (trần 70 triệu VND) */
export function calculateNotaryFee(price: number): number {
  const b = 1_000_000_000;
  const m = 1_000_000;
  if (price <= 0) return 0;
  if (price < 50 * m) return 50_000;
  if (price <= 100 * m) return 100_000;
  if (price <= 1 * b) return Math.round(price * 0.001);
  if (price <= 3 * b) return Math.round(1 * m + (price - 1 * b) * 0.0006);
  if (price <= 5 * b) return Math.round(2.2 * m + (price - 3 * b) * 0.0005);
  if (price <= 10 * b) return Math.round(3.2 * m + (price - 5 * b) * 0.0004);
  if (price <= 100 * b) return Math.round(5.2 * m + (price - 10 * b) * 0.0003);
  return Math.min(70 * m, Math.round(32.2 * m + (price - 100 * b) * 0.0002));
}

export function calculateTransferCosts({
  price,
  propertyType,
  isNewFromDeveloper = false,
  isOnlyProperty = false,
}: TransferCostInput): TransferCostBreakdown {
  const safePrice = Math.max(0, price);
  const registrationFee = Math.min(500_000_000, Math.round(safePrice * 0.005));
  const personalIncomeTax = isOnlyProperty || isNewFromDeveloper ? 0 : Math.round(safePrice * 0.02);
  const notaryFee = isNewFromDeveloper ? 0 : calculateNotaryFee(safePrice);
  const appraisalAndCertFee = Math.min(7_500_000, Math.max(1_500_000, Math.round(safePrice * 0.0015)));
  const maintenanceFund =
    isNewFromDeveloper && propertyType === "can-ho" ? Math.round(safePrice * 0.02) : 0;

  const buyerTotal = registrationFee + notaryFee + appraisalAndCertFee + maintenanceFund;
  const sellerTotal = personalIncomeTax;
  const grandTotal = buyerTotal + sellerTotal;

  return {
    registrationFee,
    personalIncomeTax,
    notaryFee,
    appraisalAndCertFee,
    maintenanceFund,
    buyerTotal,
    sellerTotal,
    grandTotal,
    buyerTotalCashNeeded: safePrice + buyerTotal,
  };
}

/* ───────────────────────── 2. Mô phỏng dòng tiền đầu tư 5 năm ───────────────────────── */

export interface InvestmentInput {
  purchasePrice: number;
  /** Tiền mua + thuế phí sang tên ban đầu (nếu bỏ trống tự cộng 1%) */
  closingCosts?: number;
  /** Tỷ lệ vốn tự có (% giá mua), vd: 40 nghĩa là vay 60% */
  equityPercent: number;
  /** Lãi suất vay bình quân %/năm */
  loanRatePercent: number;
  /** Thời hạn vay (năm) */
  loanYears: number;
  /** Doanh thu cho thuê ước tính (VND/tháng) */
  monthlyRent: number;
  /** Tỷ lệ lấp đầy (%), vd: 90 */
  occupancyPercent: number;
  /** Chi phí vận hành, quản lý, bảo trì (% doanh thu thuê), vd: 12 */
  operatingExpensePercent: number;
  /** Tốc độ tăng giá BĐS kỳ vọng %/năm, vd: 7 */
  annualAppreciationPercent: number;
}

export interface InvestmentYearPoint {
  year: number;
  propertyValue: number;
  remainingDebt: number;
  annualNetRent: number;
  annualDebtService: number;
  annualCashflow: number;
  cumulativeCashflow: number;
  netEquity: number;
  totalProfit: number;
}

export interface InvestmentSimulation {
  initialCashInvested: number;
  loanAmount: number;
  monthlyMortgage: number;
  grossYieldPercent: number;
  netYieldPercent: number;
  year1Cashflow: number;
  year5PropertyValue: number;
  year5TotalProfit: number;
  fiveYearRoiPercent: number;
  annualizedRoiPercent: number;
  years: InvestmentYearPoint[];
}

export function simulateInvestment5Y(input: InvestmentInput): InvestmentSimulation {
  const price = Math.max(100_000_000, input.purchasePrice);
  const closing = input.closingCosts ?? Math.round(price * 0.01);
  const eqPct = Math.min(100, Math.max(15, input.equityPercent));
  const loanAmount = Math.round(price * (1 - eqPct / 100));
  const initialCashInvested = Math.round(price * (eqPct / 100)) + closing;

  const r = Math.max(0, input.loanRatePercent) / 100 / 12;
  const n = Math.max(1, Math.round(input.loanYears)) * 12;
  const monthlyMortgage =
    loanAmount <= 0
      ? 0
      : r === 0
        ? Math.round(loanAmount / n)
        : Math.round((loanAmount * (r * (1 + r) ** n)) / ((1 + r) ** n - 1));

  const effectiveGrossRentY1 = input.monthlyRent * 12 * (Math.min(100, Math.max(0, input.occupancyPercent)) / 100);
  const operatingRatio = Math.min(60, Math.max(0, input.operatingExpensePercent)) / 100;
  const netRentY1 = effectiveGrossRentY1 * (1 - operatingRatio);

  const grossYieldPercent = Number((((input.monthlyRent * 12) / price) * 100).toFixed(2));
  const netYieldPercent = Number(((netRentY1 / price) * 100).toFixed(2));

  const growth = input.annualAppreciationPercent / 100;
  const rentGrowth = Math.max(0, Math.min(0.06, growth * 0.5)); // tiền thuê tăng nhẹ ~3%/năm

  let remainingDebt = loanAmount;
  let cumulativeCashflow = 0;
  const years: InvestmentYearPoint[] = [];

  for (let year = 1; year <= 5; year++) {
    let annualDebtService = 0;
    for (let m = 0; m < 12; m++) {
      if (remainingDebt <= 0) break;
      const interest = remainingDebt * r;
      const payment = Math.min(remainingDebt + interest, monthlyMortgage);
      const principal = Math.max(0, payment - interest);
      remainingDebt = Math.max(0, remainingDebt - principal);
      annualDebtService += payment;
    }

    const annualNetRent = Math.round(netRentY1 * (1 + rentGrowth) ** (year - 1));
    const annualCashflow = Math.round(annualNetRent - annualDebtService);
    cumulativeCashflow += annualCashflow;

    const propertyValue = Math.round(price * (1 + growth) ** year);
    const netEquity = Math.round(propertyValue - remainingDebt);
    const totalProfit = Math.round(netEquity + cumulativeCashflow - initialCashInvested);

    years.push({
      year,
      propertyValue,
      remainingDebt: Math.round(remainingDebt),
      annualNetRent,
      annualDebtService: Math.round(annualDebtService),
      annualCashflow,
      cumulativeCashflow: Math.round(cumulativeCashflow),
      netEquity,
      totalProfit,
    });
  }

  const last = years[years.length - 1];
  const fiveYearRoiPercent = Number(((last.totalProfit / initialCashInvested) * 100).toFixed(1));
  const finalMultiple = Math.max(0.01, (initialCashInvested + last.totalProfit) / initialCashInvested);
  const annualizedRoiPercent = Number(((finalMultiple ** (1 / 5) - 1) * 100).toFixed(1));

  return {
    initialCashInvested,
    loanAmount,
    monthlyMortgage,
    grossYieldPercent,
    netYieldPercent,
    year1Cashflow: years[0].annualCashflow,
    year5PropertyValue: last.propertyValue,
    year5TotalProfit: last.totalProfit,
    fiveYearRoiPercent,
    annualizedRoiPercent,
    years,
  };
}

/* ───────────────────────── 3. Phong thủy Bát Trạch (Việt Nam) ───────────────────────── */

export type Gender = "nam" | "nu";
export type Direction8 =
  | "Bắc"
  | "Đông Bắc"
  | "Đông"
  | "Đông Nam"
  | "Nam"
  | "Tây Nam"
  | "Tây"
  | "Tây Bắc";

export type StarName =
  | "Sinh Khí"
  | "Thiên Y"
  | "Diên Niên"
  | "Phục Vị"
  | "Họa Hại"
  | "Lục Sát"
  | "Ngũ Quỷ"
  | "Tuyệt Mệnh";

export interface DirectionVerdict {
  direction: Direction8;
  star: StarName;
  auspicious: boolean;
  score: number; // 100, 90, 82, 74 (tốt) | 48, 38, 28, 18 (cần hóa giải)
  meaning: string;
}

export interface FengShuiProfile {
  birthYear: number;
  gender: Gender;
  kuaNumber: number;
  trigram: string;
  element: "Thủy" | "Thổ" | "Mộc" | "Kim" | "Hỏa";
  group: "Đông Tứ Mệnh" | "Tây Tứ Mệnh";
  goodDirections: DirectionVerdict[];
  badDirections: DirectionVerdict[];
  allDirections: Record<Direction8, DirectionVerdict>;
}

const TRIGRAM_META: Record<
  number,
  {
    trigram: string;
    element: FengShuiProfile["element"];
    group: FengShuiProfile["group"];
    stars: Record<Direction8, StarName>;
  }
> = {
  1: {
    trigram: "Khảm",
    element: "Thủy",
    group: "Đông Tứ Mệnh",
    stars: {
      "Đông Nam": "Sinh Khí",
      Đông: "Thiên Y",
      Nam: "Diên Niên",
      Bắc: "Phục Vị",
      Tây: "Họa Hại",
      "Đông Bắc": "Ngũ Quỷ",
      "Tây Bắc": "Lục Sát",
      "Tây Nam": "Tuyệt Mệnh",
    },
  },
  2: {
    trigram: "Khôn",
    element: "Thổ",
    group: "Tây Tứ Mệnh",
    stars: {
      "Đông Bắc": "Sinh Khí",
      Tây: "Thiên Y",
      "Tây Bắc": "Diên Niên",
      "Tây Nam": "Phục Vị",
      Đông: "Họa Hại",
      "Đông Nam": "Ngũ Quỷ",
      Nam: "Lục Sát",
      Bắc: "Tuyệt Mệnh",
    },
  },
  3: {
    trigram: "Chấn",
    element: "Mộc",
    group: "Đông Tứ Mệnh",
    stars: {
      Nam: "Sinh Khí",
      Bắc: "Thiên Y",
      "Đông Nam": "Diên Niên",
      Đông: "Phục Vị",
      "Tây Nam": "Họa Hại",
      "Tây Bắc": "Ngũ Quỷ",
      "Đông Bắc": "Lục Sát",
      Tây: "Tuyệt Mệnh",
    },
  },
  4: {
    trigram: "Tốn",
    element: "Mộc",
    group: "Đông Tứ Mệnh",
    stars: {
      Bắc: "Sinh Khí",
      Nam: "Thiên Y",
      Đông: "Diên Niên",
      "Đông Nam": "Phục Vị",
      "Tây Bắc": "Họa Hại",
      "Tây Nam": "Ngũ Quỷ",
      Tây: "Lục Sát",
      "Đông Bắc": "Tuyệt Mệnh",
    },
  },
  6: {
    trigram: "Càn",
    element: "Kim",
    group: "Tây Tứ Mệnh",
    stars: {
      Tây: "Sinh Khí",
      "Đông Bắc": "Thiên Y",
      "Tây Nam": "Diên Niên",
      "Tây Bắc": "Phục Vị",
      "Đông Nam": "Họa Hại",
      Đông: "Ngũ Quỷ",
      Bắc: "Lục Sát",
      Nam: "Tuyệt Mệnh",
    },
  },
  7: {
    trigram: "Đoài",
    element: "Kim",
    group: "Tây Tứ Mệnh",
    stars: {
      "Tây Bắc": "Sinh Khí",
      "Tây Nam": "Thiên Y",
      "Đông Bắc": "Diên Niên",
      Tây: "Phục Vị",
      Bắc: "Họa Hại",
      Nam: "Ngũ Quỷ",
      "Đông Nam": "Lục Sát",
      Đông: "Tuyệt Mệnh",
    },
  },
  8: {
    trigram: "Cấn",
    element: "Thổ",
    group: "Tây Tứ Mệnh",
    stars: {
      "Tây Nam": "Sinh Khí",
      "Tây Bắc": "Thiên Y",
      Tây: "Diên Niên",
      "Đông Bắc": "Phục Vị",
      Nam: "Họa Hại",
      Bắc: "Ngũ Quỷ",
      Đông: "Lục Sát",
      "Đông Nam": "Tuyệt Mệnh",
    },
  },
  9: {
    trigram: "Ly",
    element: "Hỏa",
    group: "Đông Tứ Mệnh",
    stars: {
      Đông: "Sinh Khí",
      "Đông Nam": "Thiên Y",
      Bắc: "Diên Niên",
      Nam: "Phục Vị",
      "Đông Bắc": "Họa Hại",
      Tây: "Ngũ Quỷ",
      "Tây Nam": "Lục Sát",
      "Tây Bắc": "Tuyệt Mệnh",
    },
  },
};

const STAR_INFO: Record<StarName, { auspicious: boolean; score: number; meaning: string }> = {
  "Sinh Khí": { auspicious: true, score: 100, meaning: "Đại cát — thu hút tài lộc, thăng tiến sự nghiệp" },
  "Thiên Y": { auspicious: true, score: 92, meaning: "Thượng cát — tốt cho sức khỏe, gặp quý nhân phù trợ" },
  "Diên Niên": { auspicious: true, score: 85, meaning: "Trung cát — củng cố gia đạo, hòa thuận bền lâu" },
  "Phục Vị": { auspicious: true, score: 78, meaning: "Tiểu cát — bình an, tinh thần vững vàng, thuận học hành" },
  "Họa Hại": { auspicious: false, score: 48, meaning: "Tránh cửa chính trực xung; nên bố trí bếp/ban công tọa hung hướng cát" },
  "Lục Sát": { auspicious: false, score: 38, meaning: "Nên hóa giải bằng hướng bàn thờ & bếp quay về hướng tốt" },
  "Ngũ Quỷ": { auspicious: false, score: 28, meaning: "Cần bố trí thêm cây xanh, ánh sáng và xoay hướng nội thất hợp mệnh" },
  "Tuyệt Mệnh": { auspicious: false, score: 18, meaning: "Hướng kỵ nhất — ưu tiên chọn căn hộ hướng thuộc nhóm mệnh hoặc dùng sảnh đệm" },
};

function digitSumToSingle(num: number): number {
  let n = Math.abs(Math.trunc(num));
  while (n > 9) {
    n = String(n)
      .split("")
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return n === 0 ? 9 : n;
}

/** Tính Quái số Bát Trạch chuẩn cho cả năm sinh < 2000 và >= 2000 */
export function computeKuaNumber(birthYear: number, gender: Gender): number {
  const maxYear = new Date().getFullYear();
  const year = Math.min(maxYear, Math.max(1930, Math.trunc(birthYear)));
  const lastTwoSum = digitSumToSingle(year % 100);
  let kua: number;

  if (year < 2000) {
    kua = gender === "nam" ? 10 - lastTwoSum : digitSumToSingle(5 + lastTwoSum);
  } else {
    kua = gender === "nam" ? 9 - lastTwoSum : digitSumToSingle(6 + lastTwoSum);
    if (kua <= 0) kua = 9;
  }

  // Quy ước Bát Trạch: Quái số 5 → Nam quy về 2 (Khôn), Nữ quy về 8 (Cấn)
  if (kua === 5) return gender === "nam" ? 2 : 8;
  return kua;
}

export function evaluateFengShui(birthYear: number, gender: Gender): FengShuiProfile {
  const kuaNumber = computeKuaNumber(birthYear, gender);
  const meta = TRIGRAM_META[kuaNumber];
  const entries = (Object.entries(meta.stars) as [Direction8, StarName][]).map(([direction, star]) => ({
    direction,
    star,
    ...STAR_INFO[star],
  }));

  const allDirections = Object.fromEntries(entries.map((e) => [e.direction, e])) as Record<
    Direction8,
    DirectionVerdict
  >;
  const goodDirections = entries.filter((e) => e.auspicious).sort((a, b) => b.score - a.score);
  const badDirections = entries.filter((e) => !e.auspicious).sort((a, b) => b.score - a.score);

  return {
    birthYear,
    gender,
    kuaNumber,
    trigram: meta.trigram,
    element: meta.element,
    group: meta.group,
    goodDirections,
    badDirections,
    allDirections,
  };
}

/** Chuẩn hóa chuỗi hướng từ tin đăng (vd: "Đông Nam", "Tây Bắc") */
export function matchListingDirection(
  profile: FengShuiProfile,
  direction?: string,
): DirectionVerdict | null {
  if (!direction) return null;
  const trimmed = direction.trim() as Direction8;
  return profile.allDirections[trimmed] ?? null;
}
