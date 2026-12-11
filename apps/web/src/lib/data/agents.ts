import type { Agent } from "../types";

export const AGENTS: Record<string, Agent> = {
  minh: {
    id: "ag-minh",
    name: "Nguyễn Hoàng Minh",
    phone: "0903 456 789",
    company: "AnCư Realty",
    verified: true,
    /** Chứng chỉ hành nghề môi giới còn hiệu lực giai đoạn 2026–2031 */
    licenseNo: "CCHN-79-2026-01234",
    responseRate: 98,
  },
  lan: {
    id: "ag-lan",
    name: "Trần Ngọc Lan",
    phone: "0918 222 333",
    company: "Sài Gòn Homes",
    verified: true,
    licenseNo: "CCHN-79-2026-02891",
    responseRate: 96,
  },
  tuan: {
    id: "ag-tuan",
    name: "Lê Anh Tuấn",
    phone: "0987 654 321",
    company: "Hà Nội Land",
    verified: true,
    licenseNo: "CCHN-01-2026-04512",
    responseRate: 94,
  },
  hoa: {
    id: "ag-hoa",
    name: "Phạm Thu Hoà",
    phone: "0935 111 999",
    company: "Đà Nẵng Coastal",
    verified: true,
    licenseNo: "CCHN-48-2026-00987",
    responseRate: 97,
  },
  owner: {
    id: "ag-owner",
    name: "Chủ nhà (chính chủ)",
    phone: "0909 000 111",
    verified: false,
    responseRate: 82,
  },
};
