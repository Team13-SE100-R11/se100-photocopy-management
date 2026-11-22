import type {
  DailyStat,
  DashboardKpi,
  PrinterStatus,
  RecentOrder,
} from "../dto";

// Dữ liệu mẫu cho giao diện BM11 – thay bằng repository khi nối Supabase.
export const dashboardKpi: DashboardKpi = {
  revenueToday: 14_850_000,
  revenueTarget: 19_000_000,
  revenueGrowthPct: 12.4,
  ordersDone: 68,
  ordersTotal: 82,
  ordersInProgress: 14,
  printersActive: 3,
  printersTotal: 5,
  printerAlerts: 1,
  printerAlertText: "MI-02 Photocopy đen trắng A4–A3: Kẹt giấy khay 2",
  debtPending: 3_420_000,
  debtCustomers: 7,
  debtOverdueOrders: 2,
};

export const weeklyStats: DailyStat[] = [
  { label: "18/05", counter: 43, remote: 25, revenueMillion: 52 },
  { label: "19/05", counter: 49, remote: 29, revenueMillion: 62 },
  { label: "20/05", counter: 39, remote: 32, revenueMillion: 58 },
  { label: "21/05", counter: 56, remote: 35, revenueMillion: 79 },
  { label: "22/05", counter: 51, remote: 31, revenueMillion: 70 },
  { label: "23/05", counter: 47, remote: 37, revenueMillion: 73 },
  { label: "24/05", counter: 53, remote: 32, revenueMillion: 87 },
];

export const printers: PrinterStatus[] = [
  {
    id: "ricoh",
    name: "MI-03 In laser màu A4–A3",
    state: "printing",
    stateLabel: "Đang in 45%",
    supplies: [
      { label: "Mực (K)", percent: 64 },
      { label: "Giấy A4", percent: 78 },
    ],
  },
  {
    id: "konica",
    name: "MI-01 Photocopy đen trắng A4–A3",
    state: "printing",
    stateLabel: "Đang in 78%",
    supplies: [
      { label: "Mực CMYK", percent: 92 },
      { label: "Giấy A3/A4", percent: 85 },
    ],
  },
  {
    id: "hp",
    name: "MI-04 In đen trắng A4 (dự phòng)",
    state: "ready",
    stateLabel: "Sẵn sàng",
    supplies: [
      { label: "Mực CMYK", percent: 58 },
      { label: "Cuộn A0", percent: 45 },
    ],
  },
  {
    id: "xerox",
    name: "MI-02 Photocopy đen trắng A4–A3",
    state: "jam",
    stateLabel: "Kẹt giấy khay 2",
    supplies: [
      { label: "Mực CMYK", percent: 71 },
      { label: "Khay 2", percent: 30 },
    ],
  },
];

export const recentOrders: RecentOrder[] = [
  {
    code: "DH-250523-014",
    customer: "Công ty Kiến trúc Minh Khang",
    source: "remote",
    document: "Bản vẽ A1 (24 tờ, in màu)",
    status: "printing",
    paymentLabel: "Chuyển khoản (50%)",
    payment: "partial",
    total: 1_240_000,
  },
  {
    code: "DH-250524-581",
    customer: "Nguyễn Thị Lan Anh",
    source: "remote",
    document: "Luận văn Thạc sĩ (3 cuốn, bìa cứng)",
    status: "pending",
    paymentLabel: "Chưa thanh toán",
    payment: "unpaid",
    total: 485_000,
  },
  {
    code: "DH-250520-009",
    customer: "Trần Hoàng Nam",
    source: "counter",
    document: "Catalogue sản phẩm A4 (150 cuốn)",
    status: "finishing",
    paymentLabel: "Đã thanh toán",
    payment: "paid",
    total: 3_750_000,
  },
  {
    code: "DH-250524-579",
    customer: "Văn phòng Luật An Bình",
    source: "counter",
    document: "Hợp đồng & Hồ sơ thầu (12 bộ)",
    status: "done",
    paymentLabel: "Đã thanh toán",
    payment: "paid",
    total: 620_000,
  },
];
