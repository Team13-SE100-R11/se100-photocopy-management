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
  window: "07:00 – 13:00",
  staff: "Lê Văn Hùng",
  openingFloat: 500_000,
};

export const shiftPayments: ShiftPayment[] = [
  { code: "DH-250524-001", customer: "Khách vãng lai 0977 888 999", channel: "counter", method: "cash", amount: 18_000, time: "08:05" },
  { code: "DH-250524-002", customer: "Nguyễn Thị Mai", channel: "counter", method: "cash", amount: 45_000, time: "08:40" },
  { code: "DH-250524-003", customer: "Trần Quốc Huy", channel: "counter", method: "transfer", amount: 120_000, txnId: "FT25144XK91", time: "09:15" },
  { code: "DH-250524-012", customer: "Lớp KHMT2023", channel: "remote", method: "transfer", amount: 150_000, txnId: "FT25144LB07", time: "09:50" },
  { code: "DH-250524-004", customer: "Khách vãng lai 0987 111 222", channel: "counter", method: "cash", amount: 6_500, time: "10:20" },
  { code: "DH-250524-005", customer: "Lê Minh Châu", channel: "counter", method: "cash", amount: 64_000, time: "11:05" },
  { code: "DH-250524-006", customer: "Phạm Gia Bảo", channel: "counter", method: "transfer", amount: 85_000, time: "13:30" },
  { code: "DH-250523-018", customer: "Nguyễn Thị Mai", channel: "counter", method: "cash", amount: 30_000, refund: true, time: "14:10" },
  { code: "DH-250522-011", customer: "Trần Thị Mai", channel: "remote", method: "transfer", amount: 42_000, txnId: "FT25144QM33", time: "15:25" },
  { code: "DH-250524-007", customer: "Khách vãng lai 0933 456 789", channel: "counter", method: "cash", amount: 72_000, time: "16:00" },
];

export const closedShifts: ClosedShift[] = [
  { code: "CA-250523-01", date: "23/05/2025", window: "07:00 – 13:00", staff: "Lê Văn Hùng", expectedCash: 461_000, countedCash: 461_000, transferTotal: 577_000, status: "matched" },
  { code: "CA-250522-01", date: "22/05/2025", window: "13:00 – 19:00", staff: "Ngô Thu Hà", expectedCash: 302_000, countedCash: 297_000, transferTotal: 362_000, note: "Thối thiếu 5.000đ cho khách đơn gáy xoắn.", resolution: "Đã trừ vào quỹ lẻ, nhắc nhân viên kiểm lại tiền thối.", status: "resolved" },
  { code: "CA-250521-01", date: "21/05/2025", window: "07:00 – 13:00", staff: "Lê Văn Hùng", expectedCash: 507_000, countedCash: 507_000, transferTotal: 780_000, status: "matched" },
  { code: "CA-250520-01", date: "20/05/2025", window: "13:00 – 19:00", staff: "Ngô Thu Hà", expectedCash: 245_000, countedCash: 246_000, transferTotal: 190_000, note: "Thừa 2.000đ, chưa rõ nguyên nhân.", status: "pending" },
  { code: "CA-250519-01", date: "19/05/2025", window: "07:00 – 13:00", staff: "Lê Văn Hùng", expectedCash: 390_000, countedCash: 390_000, transferTotal: 495_000, status: "matched" },
  { code: "CA-250518-01", date: "18/05/2025", window: "13:00 – 19:00", staff: "Ngô Thu Hà", expectedCash: 330_000, countedCash: 292_000, transferTotal: 260_000, status: "pending" },
];

export const periodRevenue: PeriodRevenue = {
  label: "Tháng 05/2025",
  counterRevenue: 11_900_000,
  remoteRevenue: 7_100_000,
  counterOrders: 420,
  remoteOrders: 230,
  cash: 10_400_000,
  transfer: 8_600_000,
  refunds: 240_000,
};
