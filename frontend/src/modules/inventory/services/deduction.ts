/**
 * Các hàm tính toán thuần cho phân hệ Kho vật tư (#108, #109, #110).
 */

export function pagesToReams(
  pages: number,
  sides: 1 | 2 = 2,
  pagesPerUnit = 500,
): number {
  if (!Number.isFinite(pages) || pages <= 0 || pagesPerUnit <= 0) return 0;
  const sheets = Math.ceil(pages / sides);
  const reams = Math.round((sheets / pagesPerUnit) * 100) / 100;
  return Math.max(0.01, reams);
}

export interface PaperSupply {
  id: string;
  code: string;
  name: string;
  spec: string | null;
  paperSize: string | null;
  unit: string;
  pagesPerUnit: number | null;
}

const hasGsm = (s: PaperSupply, gsm: number) =>
  new RegExp(`(^|\\D)${gsm}\\s*(gsm|g/m2|g/m²|g)(?![a-z])`, "i").test(`${s.name} ${s.spec ?? ""}`);

/**
 * Chọn giấy trong kho khớp khổ và định lượng của lệnh in. Không khớp định lượng thì chỉ
 * nhận khi khổ đó có đúng một loại giấy; còn lại trả null để báo nhân viên trừ tay.
 */
export function pickPaper(supplies: PaperSupply[], size: string, gsm: number | null): PaperSupply | null {
  const sameSize = supplies.filter((s) => s.paperSize === size);
  const exact = gsm ? sameSize.filter((s) => hasGsm(s, gsm)) : [];
  if (exact.length) return exact[0];
  return sameSize.length === 1 ? sameSize[0] : null;
}

/** Số lượng cần trừ theo đơn vị tồn kho: tờ thì trừ theo tờ, ram thì quy đổi theo số tờ mỗi ram */
export function paperQuantity(pages: number, sides: 1 | 2, supply: Pick<PaperSupply, "unit" | "pagesPerUnit">): number {
  if (supply.unit === "sheet") return pages > 0 ? Math.ceil(pages / sides) : 0;
  return pagesToReams(pages, sides, supply.pagesPerUnit ?? 500);
}

export function buildPrintDeductionKey(
  progressOrJobId: string,
  supplyCodeOrId: string,
  stepTag: string,
): string {
  const clean = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  return `deduct:${clean(progressOrJobId)}:${clean(supplyCodeOrId)}:${clean(stepTag)}`;
}

export function computeReceiptStockDelta(quantity: number, receiveFactor: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(receiveFactor)) return 0;
  if (quantity <= 0 || receiveFactor <= 0) return 0;
  return Math.round(quantity * receiveFactor * 100) / 100;
}

export function computeStockAlertLevel(
  currentQty: number,
  minThreshold: number,
  alertEnabled = true,
): "ok" | "low" | "critical" | "out_of_stock" {
  if (!alertEnabled || currentQty > minThreshold) return "ok";
  if (currentQty <= 0) return "out_of_stock";
  if (minThreshold > 0 && currentQty / minThreshold <= 0.4) return "critical";
  return "low";
}
