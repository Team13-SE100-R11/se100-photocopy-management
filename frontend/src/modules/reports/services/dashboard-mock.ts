import type {
  DailyStat,
  DashboardKpi,
  PrinterStatus,
  RecentOrder,
} from "../dto";

// Dữ liệu mẫu cho giao diện BM11 – thay bằng repository khi nối Supabase.
export const dashboardKpi: DashboardKpi = {
  revenueToday: 720_000,
  revenueTarget: 800_000,
  revenueGrowthPct: 6.5,
  ordersDone: 21,
  ordersTotal: 25,
  ordersInProgress: 4,
  printersActive: 3,
  printersTotal: 4,
  printerAlerts: 1,
  printerAlertText: "MI-02 Photocopy đen trắng A4–A3: Kẹt giấy khay 2",
  debtPending: 186_000,
  debtCustomers: 3,
  debtOverdueOrders: 1,
};

export const weeklyStats: DailyStat[] = [
  { label: "18/05", counter: 14, remote: 7, revenueMillion: 0.61 },
  { label: "19/05", counter: 17, remote: 9, revenueMillion: 0.74 },
  { label: "20/05", counter: 15, remote: 8, revenueMillion: 0.66 },
  { label: "21/05", counter: 19, remote: 10, revenueMillion: 0.83 },
  { label: "22/05", counter: 16, remote: 9, revenueMillion: 0.71 },
  { label: "23/05", counter: 13, remote: 7, revenueMillion: 0.58 },
  { label: "24/05", counter: 16, remote: 9, revenueMillion: 0.72 },
];

export const printers: PrinterStatus[] = [
  {
    id: "ricoh",
    name: "MI-03 In laser màu A4–A3",
    state: "printing",
    stateLabel: "Đang in 45%",
    supplies: [
      { label: "Mực màu", percent: 64 },
      { label: "Giấy A4", percent: 78 },
    ],
  },
  {
    id: "konica",
    name: "MI-01 Photocopy đen trắng A4–A3",
    state: "printing",
    stateLabel: "Đang in 78%",
    supplies: [
      { label: "Mực đen", percent: 92 },
      { label: "Giấy A3/A4", percent: 85 },
    ],
  },
  {
    id: "hp",
    name: "MI-04 In đen trắng A4 (dự phòng)",
    state: "ready",
    stateLabel: "Sẵn sàng",
    supplies: [
      { label: "Mực đen", percent: 58 },
      { label: "Giấy A4", percent: 45 },
    ],
  },
  {
    id: "xerox",
    name: "MI-02 Photocopy đen trắng A4–A3",
    state: "jam",
    stateLabel: "Kẹt giấy khay 2",
    supplies: [
      { label: "Mực đen", percent: 71 },
      { label: "Khay 2", percent: 30 },
    ],
  },
];

export const recentOrders: RecentOrder[] = [
  { code: "DH-250523-014", customer: "Trần Thị Mai", source: "remote", document: "Tài liệu ôn thi Giải tích 2 (2 bản)", status: "printing", paymentLabel: "Trả khi nhận", payment: "unpaid", total: 46_000 },
  { code: "DH-250524-012", customer: "Lớp KHMT2023", source: "remote", document: "Đề cương ôn tập cho lớp (50 bản)", status: "pending", paymentLabel: "Chuyển khoản (cọc 50%)", payment: "partial", total: 300_000 },
  { code: "DH-250524-085", customer: "Nguyễn Đức Huy", source: "counter", document: "Luận văn tốt nghiệp (3 cuốn)", status: "finishing", paymentLabel: "Chưa thanh toán", payment: "unpaid", total: 186_000 },
  { code: "DH-250524-079", customer: "Võ Minh Thư", source: "counter", document: "Photocopy CCCD và giấy tờ", status: "done", paymentLabel: "Tiền mặt", payment: "paid", total: 18_000 },
];
