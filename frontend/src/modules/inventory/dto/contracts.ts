// DTO hợp đồng của phân hệ inventory (docs/data/inventory.md).
export interface SupplyView {
  id: string;
  code: string;
  name: string;
  unit: string;
  currentQty: number;
  alertThreshold: number;
  version: number;
}

export interface StockReceiptInput {
  supplierId: string;
  lines: { supplyId: string; qty: number; unitCost?: number }[];
  note?: string;
}

export interface StockAdjustInput {
  supplyId: string;
  /** Số lượng đếm thực tế khi kiểm kê */
  countedQty: number;
  reason: string;
}
