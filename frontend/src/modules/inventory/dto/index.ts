export type StockKind = "paper" | "ink" | "supply";
export type StockLevel = "ok" | "low" | "critical";
export type StockAlertStatus = "open" | "acknowledged" | "resolved";

export interface StockItem {
  /** UUID trong bảng public.supplies (chỉ có khi nối Supabase) */
  id?: string;
  /** ID cảnh báo đang mở (nếu có) */
  alertId?: string;
  alertStatus?: StockAlertStatus;
  code: string;
  name: string;
  /** Đơn vị tồn kho (cơ sở), ví dụ "Ram" */
  unit: string;
  kind: StockKind;
  /** Thông số kỹ thuật ngắn, ví dụ "Độ trắng 148% CIE" */
  spec?: string;
  opening: number;
  received: number;
  issued: number;
  /** Dưới hoặc bằng ngưỡng này thì cảnh báo sắp hết */
  minLevel: number;
  /** Định mức tồn tối đa dùng cho kế hoạch nhập */
  maxLevel: number;
  /** Bật/tắt cảnh báo tồn thấp cho vật tư này */
  alertEnabled: boolean;
  /** Dung lượng còn lại (%) của vật tư đang dùng, nếu đo được (ví dụ hộp mực) */
  levelPct?: number;
  /** Đơn vị nhập từ nhà cung cấp: 1 đơn vị nhập = factor × đơn vị tồn kho */
  receiveUnit: { label: string; factor: number };
  /** Đơn giá tham khảo theo đơn vị nhập (đ) */
  unitCost: number;
}

export interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  phone: string;
  contactName?: string;
  email?: string;
  isActive: boolean;
}

export interface SupplyUpsertInput {
  id?: string;
  code: string;
  name: string;
  kind: StockKind;
  paperSize?: string;
  unit: string;
  spec?: string;
  receiveUnitLabel: string;
  receiveFactor: number;
  minLevel: number;
  maxLevel: number;
  unitCost: number;
  alertEnabled: boolean;
  initialQty?: number;
}

export interface SupplierUpsertInput {
  id?: string;
  code: string;
  name: string;
  phone: string;
  contactName?: string;
  email?: string;
}

export interface StockAlertRecord {
  id: string;
  supplyId: string;
  alertLevel: "low" | "critical" | "out_of_stock";
  qtyAtAlert: number;
  thresholdAtAlert: number;
  status: StockAlertStatus;
}

export interface StockReceiptSummary {
  id: string;
  receiptCode: string;
  supplierId: string;
  totalAmount: number;
  invoiceNumber?: string;
  status: string;
  receivedAt: string;
}

export interface ReceiptLine {
  code: string;
  /** Số lượng theo đơn vị nhập */
  quantity: number;
  unitCost: number;
}

export interface StockSettings {
  minLevel: number;
  maxLevel: number;
  alertEnabled: boolean;
}

export interface ReceiptInput {
  receiptCode: string;
  supplier: string;
  invoiceNo: string;
  invoiceDate: string;
  lines: ReceiptLine[];
  /** Thiết lập định mức đã chỉnh trong phiếu, theo mã vật tư */
  settings: Record<string, StockSettings>;
  attachments: string[];
}

export type * from "./contracts";
