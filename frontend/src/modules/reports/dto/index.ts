export type OrderSource = "remote" | "counter";
export type OrderStatus = "pending" | "queued" | "printing" | "finishing" | "done";
export type PaymentState = "unpaid" | "partial" | "paid";
export type PrinterState = "printing" | "ready" | "out_of_ink" | "jam" | "stopped";

export interface DashboardKpi {
  revenueToday: number;
  /** Mốc so sánh của thanh tiến độ: mục tiêu ngày, hoặc doanh thu hôm qua khi dùng dữ liệu thật */
  revenueTarget: number;
  revenueTargetLabel?: string;
  /** null khi hôm qua không có doanh thu để so */
  revenueGrowthPct: number | null;
  ordersDone: number;
  ordersTotal: number;
  ordersInProgress: number;
  printersActive: number;
  printersTotal: number;
  printerAlerts: number;
  printerAlertText: string;
  debtPending: number;
  debtCustomers: number;
  debtOverdueOrders: number;
}

export interface DailyStat {
  label: string;
  counter: number;
  remote: number;
  revenueMillion: number;
}

export interface SupplyLevel {
  label: string;
  percent: number;
}

export interface PrinterStatus {
  id: string;
  name: string;
  state: PrinterState;
  stateLabel: string;
  /** Trống khi chưa có số liệu vật tư theo máy */
  supplies: SupplyLevel[];
}

export interface RecentOrder {
  code: string;
  customer: string;
  source: OrderSource;
  document: string;
  status: OrderStatus;
  paymentLabel: string;
  payment: PaymentState;
  total: number;
}

export type PayMethod = "cash" | "transfer";

/** Một giao dịch thu/hoàn tiền trong ca (dữ liệu nguồn của phiếu chốt ca) */
export interface ShiftPayment {
  code: string;
  customer: string;
  channel: OrderSource;
  method: PayMethod;
  /** Số tiền dương; refund = true thì là tiền hoàn trả khách */
  amount: number;
  refund?: boolean;
  /** Mã giao dịch ngân hàng do nhân viên nhập (chỉ với chuyển khoản) */
  txnId?: string;
  time: string;
}

export interface ShiftInfo {
  code: string;
  date: string;
  window: string;
  staff: string;
  /** Tiền lẻ để sẵn trong két đầu ca */
  openingFloat: number;
}

/** Vật tư chính cần đếm khi chốt ca, kèm tồn theo sổ */
export interface ShiftStockItem {
  code: string;
  name: string;
  unit: string;
  system: number;
}

/** Ca đang mở lấy từ database */
export interface ShiftState extends Omit<ShiftInfo, "code"> {
  openedAt: string;
  payments: ShiftPayment[];
  stock: ShiftStockItem[];
}

export interface ShiftClosingInput {
  openingFloat: number;
  /** Tiền phải có mà nhân viên đang thấy; database tính lại và từ chối nếu khác */
  expectedCash: number;
  denominations: Record<string, number>;
  cashNote: string;
  stock: { code: string; counted: number }[];
  stockNote: string;
}

export interface DashboardData {
  today: string;
  kpi: DashboardKpi;
  days: DailyStat[];
  printers: PrinterStatus[];
  recent: RecentOrder[];
}

export type ReconcileStatus = "matched" | "pending" | "resolved";

/** Một ca đã chốt, hiển thị trong sổ chốt ca của Admin */
export interface ClosedShift {
  code: string;
  date: string;
  window: string;
  staff: string;
  expectedCash: number;
  countedCash: number;
  transferTotal: number;
  note?: string;
  /** Lý do Admin xác nhận khi ca bị lệch */
  resolution?: string;
  status: ReconcileStatus;
}

export interface PeriodRevenue {
  label: string;
  counterRevenue: number;
  remoteRevenue: number;
  counterOrders: number;
  remoteOrders: number;
  cash: number;
  transfer: number;
  refunds: number;
}

export type * from "./contracts";
