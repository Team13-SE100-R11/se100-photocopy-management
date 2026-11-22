import type {
  ClosedShift,
  PeriodRevenue,
  ShiftInfo,
  ShiftPayment,
} from "../dto";

// Dữ liệu mẫu cho phiếu chốt ca và đối chiếu kỳ – thay bằng repository khi nối Supabase.
export const currentShift: ShiftInfo = {
  code: "CA-250524-01",
  date: "24/05/2025",
  window: "07:30 – 17:30",
  staff: "Nhân viên quầy",
  openingFloat: 500_000,
};

export const shiftPayments: ShiftPayment[] = [
  { code: "DH-250524-001", customer: "Khách vãng lai 0912 345 678", channel: "counter", method: "cash", amount: 18_000, time: "08:05" },
  { code: "DH-250524-002", customer: "Nguyễn Thị Mai", channel: "counter", method: "cash", amount: 45_000, time: "08:40" },
  { code: "DH-250524-003", customer: "Trần Quốc Huy", channel: "counter", method: "transfer", amount: 120_000, txnId: "FT25144XK91", time: "09:15" },
  { code: "DH-250523-014", customer: "Công ty Kiến trúc Á Châu", channel: "remote", method: "transfer", amount: 500_000, txnId: "FT25144LB07", time: "09:50" },
  { code: "DH-250524-004", customer: "Khách vãng lai 0987 111 222", channel: "counter", method: "cash", amount: 6_500, time: "10:20" },
  { code: "DH-250524-005", customer: "Lê Minh Châu", channel: "counter", method: "cash", amount: 210_000, time: "11:05" },
  { code: "DH-250524-006", customer: "Phạm Gia Bảo", channel: "counter", method: "transfer", amount: 85_000, time: "13:30" },
  { code: "DH-250523-018", customer: "Nguyễn Thị Mai", channel: "counter", method: "cash", amount: 30_000, refund: true, time: "14:10" },
  { code: "DH-250522-011", customer: "Studio Nội thất Lam", channel: "remote", method: "transfer", amount: 420_000, txnId: "FT25144QM33", time: "15:25" },
  { code: "DH-250524-007", customer: "Khách vãng lai 0933 456 789", channel: "counter", method: "cash", amount: 72_000, time: "16:00" },
];

export const closedShifts: ClosedShift[] = [
  { code: "CA-250523-01", date: "23/05/2025", window: "07:30 – 17:30", staff: "Nhân viên quầy", expectedCash: 1_845_000, countedCash: 1_845_000, transferTotal: 2_310_000, status: "matched" },
  { code: "CA-250522-01", date: "22/05/2025", window: "07:30 – 17:30", staff: "Lê Thu Hà", expectedCash: 1_210_000, countedCash: 1_190_000, transferTotal: 1_450_000, note: "Thối thiếu 20.000đ cho khách đơn gáy xoắn.", resolution: "Đã trừ vào quỹ lẻ, nhắc nhân viên kiểm lại tiền thối.", status: "resolved" },
  { code: "CA-250521-01", date: "21/05/2025", window: "07:30 – 17:30", staff: "Nhân viên quầy", expectedCash: 2_030_000, countedCash: 2_030_000, transferTotal: 3_120_000, status: "matched" },
  { code: "CA-250520-01", date: "20/05/2025", window: "07:30 – 17:30", staff: "Lê Thu Hà", expectedCash: 980_000, countedCash: 985_000, transferTotal: 760_000, note: "Thừa 5.000đ, chưa rõ nguyên nhân.", status: "pending" },
  { code: "CA-250519-01", date: "19/05/2025", window: "07:30 – 17:30", staff: "Nhân viên quầy", expectedCash: 1_560_000, countedCash: 1_560_000, transferTotal: 1_980_000, status: "matched" },
  { code: "CA-250518-01", date: "18/05/2025", window: "07:30 – 17:30", staff: "Lê Thu Hà", expectedCash: 1_320_000, countedCash: 1_170_000, transferTotal: 1_040_000, status: "pending" },
];

export const periodRevenue: PeriodRevenue = {
  label: "Tháng 05/2025",
  counterRevenue: 38_600_000,
  remoteRevenue: 52_400_000,
  counterOrders: 412,
  remoteOrders: 156,
  cash: 36_450_000,
  transfer: 54_550_000,
  refunds: 1_350_000,
};
