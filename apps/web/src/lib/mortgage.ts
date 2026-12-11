export type MortgageMethod = "annuity" | "reducing";

export interface BankOffer {
  id: string;
  name: string;
  rate: number;
  maxLtv: number;
  note: string;
}

export const BANK_OFFERS: BankOffer[] = [
  { id: "vcb", name: "Vietcombank", rate: 7.5, maxLtv: 70, note: "Ưu đãi 18 tháng đầu" },
  { id: "bidv", name: "BIDV", rate: 7.8, maxLtv: 75, note: "Ân hạn gốc 24 tháng" },
  { id: "tcb", name: "Techcombank", rate: 8.2, maxLtv: 80, note: "Phê duyệt online 24h" },
  { id: "vpb", name: "VPBank", rate: 8.5, maxLtv: 80, note: "Kỳ hạn tới 35 năm" },
];

export interface MortgageResult {
  loanAmount: number;
  upfront: number;
  firstMonthPayment: number;
  lastMonthPayment: number;
  totalInterest: number;
  totalPayable: number;
}

/** Tính toán khoản vay mua nhà theo Trả góp đều (Annuity) hoặc Dư nợ giảm dần (Reducing Balance) */
export function calculateMortgage(input: {
  price: number;
  loanPercent: number;
  years: number;
  annualRate: number;
  method: MortgageMethod;
}): MortgageResult {
  const loanAmount = Math.round((input.price * input.loanPercent) / 100);
  const upfront = Math.max(0, input.price - loanAmount);
  const n = Math.max(1, Math.round(input.years * 12));
  const r = input.annualRate / 100 / 12;

  if (input.method === "reducing") {
    const monthlyPrincipal = loanAmount / n;
    const firstMonthPayment = monthlyPrincipal + loanAmount * r;
    const lastMonthPayment = monthlyPrincipal + monthlyPrincipal * r;
    const totalInterest = (loanAmount * r * (n + 1)) / 2;
    return {
      loanAmount,
      upfront,
      firstMonthPayment,
      lastMonthPayment,
      totalInterest,
      totalPayable: loanAmount + totalInterest,
    };
  }

  const monthly = r === 0 ? loanAmount / n : (loanAmount * r) / (1 - Math.pow(1 + r, -n));
  const totalInterest = monthly * n - loanAmount;
  return {
    loanAmount,
    upfront,
    firstMonthPayment: monthly,
    lastMonthPayment: monthly,
    totalInterest,
    totalPayable: loanAmount + totalInterest,
  };
}

export interface PreApprovalResult {
  approved: boolean;
  dtiPercent: number;
  level: "good" | "tight" | "high";
  message: string;
}

/** Đánh giá duyệt vay sơ bộ dựa trên tỷ lệ trả nợ / thu nhập (DTI ≤ 50% chuẩn ngân hàng VN) */
export function evaluatePreApproval(monthlyPayment: number, monthlyIncomeVnd: number): PreApprovalResult {
  if (monthlyIncomeVnd <= 0) {
    return {
      approved: false,
      dtiPercent: 100,
      level: "high",
      message: "Nhập thu nhập hộ gia đình hàng tháng để kiểm tra khả năng duyệt vay sơ bộ.",
    };
  }
  const dtiPercent = Math.round((monthlyPayment / monthlyIncomeVnd) * 1000) / 10;
  if (dtiPercent <= 50) {
    return {
      approved: true,
      dtiPercent,
      level: "good",
      message: `Đủ điều kiện duyệt vay sơ bộ (DTI ${dtiPercent}% ≤ 50% thu nhập hàng tháng).`,
    };
  }
  if (dtiPercent <= 65) {
    return {
      approved: false,
      dtiPercent,
      level: "tight",
      message: `Áp lực trả nợ khá cao (DTI ${dtiPercent}%). Gợi ý giảm tỷ lệ vay hoặc kéo dài kỳ hạn.`,
    };
  }
  return {
    approved: false,
    dtiPercent,
    level: "high",
    message: `Vượt ngưỡng an toàn phê duyệt ngân hàng (DTI ${dtiPercent}% > 65%).`,
  };
}
