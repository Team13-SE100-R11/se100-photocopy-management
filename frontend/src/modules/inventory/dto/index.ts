export type StockKind = "paper" | "ink" | "supply";
export type StockLevel = "ok" | "low" | "critical";

export interface StockItem {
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
