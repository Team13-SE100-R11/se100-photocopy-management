export { closingStock, initialStock, levelFor, stockLevel } from "./stock";

/** Mã phiếu nhập kế tiếp theo tháng, ví dụ "#PN-2505-007" */
export function nextReceiptCode(seq: number, now = new Date()) {
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return `#PN-${yymm}-${String(seq).padStart(3, "0")}`;
}

export const suppliers = [
  "Công ty TNHH Phụng Dương",
  "Công ty CP Giấy Sài Gòn",
  "Đại lý vật tư văn phòng",
  "Văn phòng phẩm Hưng Thịnh",
];
export { buildReconcileRows, diffQty, diffValue, wasteRate } from "./reconcile";
export type { ReconcileRow } from "./reconcile";
export type * from "./contracts";
export {
  buildPrintDeductionKey,
  computeReceiptStockDelta,
  computeStockAlertLevel,
  pagesToReams,
  paperQuantity,
  pickPaper,
} from "./deduction";
