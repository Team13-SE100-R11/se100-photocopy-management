import type { BillingOrder, InvoiceListFilter, InvoiceRecord, RefundRecord } from "../dto";

/** Thời gian chuẩn của bộ dữ liệu mẫu Hoàn tiền & Hóa đơn */
export const BILLING_DEMO_TIME = "24/05 14:20";

/** Đơn mẫu đồng bộ số liệu với settlement-mock.ts (cọc, đã thu đủ) */
export const initialBillingOrders: BillingOrder[] = [
  { code: "DH-250524-012", customer: "Lớp KHMT2023", phone: "0900 000 012", total: 300_000, paid: 150_000, unitPrice: 300, pages: 1_000 },
  { code: "DH-250524-081", customer: "Lê Quốc Bảo", phone: "0900 000 081", total: 92_000, paid: 92_000, unitPrice: 400, pages: 230 },
  { code: "DH-250524-006", customer: "Trần Minh Khoa", phone: "0900 000 006", total: 186_000, paid: 186_000, unitPrice: 300, pages: 620 },
  { code: "DH-250524-005", customer: "Lê Minh Châu", phone: "0900 000 005", total: 64_000, paid: 64_000, unitPrice: 2_000, pages: 32 },
  { code: "DH-250524-002", customer: "Nguyễn Thị Mai", phone: "0900 000 002", total: 45_000, paid: 45_000, unitPrice: 300, pages: 150 },
  { code: "DH-250524-079", customer: "Võ Minh Thư", phone: "0900 000 079", total: 18_000, paid: 18_000, unitPrice: 300, pages: 60 },
];

/** Yêu cầu hoàn tiền mẫu (gồm cả mốc biên 50.000đ và 50.001đ cho Staff/Admin) */
export const initialRefunds: RefundRecord[] = [
  {
    id: "HT-2405-005",
    order: "DH-250524-081",
    customer: "Lê Quốc Bảo",
    situation: "repriced",
    basis: "Đổi sang giấy thường 70gsm, giá mới thấp hơn đúng 50.000đ",
    amount: 50_000,
    status: "pending",
    requestedBy: "Ngô Thu Hà",
    time: "24/05 11:10",
  },
  {
    id: "HT-2405-004",
    order: "DH-250524-006",
    customer: "Trần Minh Khoa",
    situation: "repriced",
    basis: "Điều chỉnh khổ in và bỏ đóng gáy, chênh lệch hoàn 50.001đ",
    amount: 50_001,
    status: "pending",
    requestedBy: "Ngô Thu Hà",
    time: "24/05 10:40",
  },
  {
    id: "HT-2405-003",
    order: "DH-250524-005",
    customer: "Lê Minh Châu",
    situation: "cancelPrinting",
    basis: "Đã in 24 trang × 2.000đ = 48.000đ; hoàn 16.000đ",
    amount: 16_000,
    status: "pending",
    requestedBy: "Lê Văn Hùng",
    time: "24/05 09:55",
  },
  {
    id: "HT-2405-002",
    order: "DH-250521-007",
    customer: "Phạm Gia Bảo",
    situation: "shopDefect",
    basis: "In lệch lề 8 trang × 300đ",
    amount: 2_400,
    status: "done",
    requestedBy: "Ngô Thu Hà",
    handledBy: "Lê Văn Hùng",
    txnId: "FT25142AB10",
    time: "21/05 16:20",
  },
];

export const initialInvoices: InvoiceRecord[] = [
  { id: "i1", no: "HD-2505-0041", order: "DH-250520-009", buyer: "Đoàn Thanh niên Khoa CNTT", taxCode: "0312345678", total: 300_000, status: "issued", issuedAt: "21/05 16:35" },
  { id: "i2", no: "HD-2505-0042", order: "DH-250523-014", buyer: "CLB Tin học", taxCode: "0312345678", total: 60_000, status: "issued", issuedAt: "24/05 09:20" },
  { id: "i3", no: "HD-2505-0039", order: "DH-250519-004", buyer: "Van phong Khoa CNPM", taxCode: "0312000111", total: 120_000, status: "cancelled", issuedAt: "19/05 11:00", note: "Sai tên đơn vị, đã lập hóa đơn thay thế" },
  { id: "i4", no: "HD-2505-0040", order: "DH-250519-004", buyer: "Văn phòng Khoa Công nghệ Phần mềm", taxCode: "0312000111", total: 120_000, status: "issued", issuedAt: "19/05 11:20", note: "Thay thế HD-2505-0039" },
];

/** Lọc danh sách hóa đơn theo từ khóa (số HĐ, mã đơn, người mua, MST, ghi chú) và trạng thái (#175) */
export function filterInvoices(rows: InvoiceRecord[], filter?: InvoiceListFilter): InvoiceRecord[] {
  const status = filter?.status ?? "all";
  const q = filter?.query?.trim().toLowerCase() ?? "";
  return rows.filter((i) => {
    if (status !== "all" && i.status !== status) return false;
    if (!q) return true;
    return [i.no, i.order, i.buyer, i.taxCode ?? "", i.note ?? ""].join(" ").toLowerCase().includes(q);
  });
}
