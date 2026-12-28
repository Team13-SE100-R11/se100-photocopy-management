/**
 * Lõi tính tiền in (#75). Cổng khách, quầy và trang tính thử đều gọi tệp này để giá luôn khớp nhau.
 * Hàm thuần, không import phân hệ khác nên dùng được ở cả server lẫn trình duyệt.
 */
export type SizeKey = "A4" | "A3";
export type PaperKey = "ford80" | "couche150" | "couche300";

/** Định lượng (gsm) đúng với tên giấy khách chọn; dùng khi lưu cấu hình in */
export const PAPER_GSM: Record<PaperKey, number> = { ford80: 70, couche150: 100, couche300: 160 };
export type FinishKey = "spiral" | "glue" | "plastic" | "trim";
export type ColorKey = "color" | "bw";

export interface QtyTier {
  min: number;
  /** null = không giới hạn trên */
  max: number | null;
  factor: number;
}

export interface PriceConfig {
  /** Đơn giá một trang giấy thường, theo khổ và chế độ màu */
  base: Record<SizeKey, Record<ColorKey, number>>;
  /** Hệ số theo loại giấy (giấy thường = 1) */
  paperFactor: Record<PaperKey, number>;
  finishing: Record<FinishKey, number>;
  /** Hệ số theo số trang in của một tệp (số trang × số bản) */
  qtyTiers: QtyTier[];
  /** Phụ phí đơn gấp (% trên thành tiền) */
  urgentFeePct: number;
  /** Phí chỉnh định dạng tệp, đ mỗi tệp */
  fileEditFee: number;
  roundingUnit: number;
  quoteHoldMinutes: number;
}

export const SIZE_IDS: SizeKey[] = ["A4", "A3"];
export const PAPER_IDS: PaperKey[] = ["ford80", "couche150", "couche300"];
export const FINISH_IDS: FinishKey[] = ["spiral", "glue", "plastic", "trim"];

/** Bảng giá mặc định, khớp phiên bản 1 trong supabase/seed.sql */
export const DEFAULT_PRICE_CONFIG: PriceConfig = {
  base: { A4: { color: 2_000, bw: 300 }, A3: { color: 4_000, bw: 600 } },
  paperFactor: { ford80: 1, couche150: 1.5, couche300: 2.5 },
  finishing: { spiral: 10_000, glue: 15_000, plastic: 4_000, trim: 0 },
  qtyTiers: [
    { min: 1, max: 99, factor: 1 },
    { min: 100, max: 499, factor: 0.95 },
    { min: 500, max: null, factor: 0.9 },
  ],
  urgentFeePct: 20,
  fileEditFee: 20_000,
  roundingUnit: 100,
  quoteHoldMinutes: 30,
};

/** Khử sai số dấu phẩy động trước khi làm tròn, ví dụ 1.005 × 100 = 100.49999… */
const exact = (n: number) => Number(n.toPrecision(12));

export const roundTo = (n: number, unit: number) => (unit > 0 ? Math.round(exact(n / unit)) * unit : n);

export interface PrintSpec {
  size: SizeKey;
  paper: PaperKey;
  color: ColorKey;
}

/** Đơn giá niêm yết một trang, chưa giảm theo số lượng */
export const pagePrice = (c: PriceConfig, v: PrintSpec) => roundTo(c.base[v.size][v.color] * c.paperFactor[v.paper], c.roundingUnit);

export const qtyFactor = (c: PriceConfig, qty: number) =>
  c.qtyTiers.find((t) => qty >= t.min && (t.max === null || qty <= t.max))?.factor ?? 1;

/**
 * Tiền in của một tệp. Hệ số số lượng nhân vào thành tiền rồi mới làm tròn: nếu làm tròn đơn giá thì
 * giá thấp không được giảm (300đ × 0,95 = 285đ, làm tròn 100đ lại thành 300đ).
 */
export function printPrice(c: PriceConfig, v: PrintSpec & { pages: number; copies: number }) {
  const unit = pagePrice(c, v);
  const qty = v.pages * v.copies;
  const factor = qtyFactor(c, qty);
  return { unit, factor, qty, total: roundTo(unit * qty * factor, c.roundingUnit) };
}

/** Phần giảm theo số lượng để hiện cho khách, ví dụ "giảm 5% theo số lượng"; rỗng nếu không giảm */
export const qtyDiscountLabel = (factor: number) =>
  factor < 1 ? `giảm ${exact((1 - factor) * 100).toLocaleString("vi-VN")}% theo số lượng` : "";
