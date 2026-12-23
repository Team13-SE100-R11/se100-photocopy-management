import type { StockItem } from "../dto";
import { closingStock } from "./stock";

/** Một dòng đối chiếu: tồn lý thuyết (theo sổ) so với số đếm thực tế cuối kỳ. */
export interface ReconcileRow {
  code: string;
  name: string;
  unit: string;
  opening: number;
  received: number;
  /** Đã dùng cho bản in đạt */
  used: number;
  /** Bản hỏng đã được nhân viên ghi nhận (hao phí hợp lệ) */
  waste: number;
  /** Tồn lý thuyết = đầu kỳ + nhập − dùng − hao phí */
  theoretical: number;
  /** null: chưa đếm trong kỳ */
  counted: number | null;
  /** Điều chỉnh đã ghi sổ trong kỳ */
  adjusted?: number;
  /** Phiếu chốt ca chứa số đếm */
  closingCode?: string | null;
  /** Lý do Admin đã duyệt điều chỉnh */
  reason?: string | null;
  /** Đơn giá theo đơn vị tồn kho (đ) */
  unitCost: number;
}

// Số đếm thực tế mẫu theo mã vật tư (mặc định khớp sổ)
const countedMock: Record<string, number> = {
  "VT-A4-DA80": 3,
  "VT-BIA-A4": 2,
  "VT-LX-12MM": 15,
};

export function buildReconcileRows(stock: StockItem[]): ReconcileRow[] {
  return stock.map((i) => {
    const waste = Math.round(i.issued * 0.04);
    const used = i.issued - waste;
    const theoretical = closingStock(i);
    return {
      code: i.code,
      name: i.name,
      unit: i.unit,
      opening: i.opening,
      received: i.received,
      used,
      waste,
      theoretical,
      counted: countedMock[i.code] ?? theoretical,
      unitCost: Math.round(i.unitCost / i.receiveUnit.factor),
    };
  });
}

/** Chênh lệch chưa giải thích: âm là thiếu, dương là thừa */
export const diffQty = (r: ReconcileRow) => (r.counted === null ? 0 : Math.round((r.counted - r.theoretical) * 100) / 100);
export const diffValue = (r: ReconcileRow) => diffQty(r) * r.unitCost;
export const wasteRate = (r: ReconcileRow) =>
  r.used + r.waste ? (r.waste / (r.used + r.waste)) * 100 : 0;
