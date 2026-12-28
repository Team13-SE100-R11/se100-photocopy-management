import { computeDeposit, type DepositPolicy } from "./quote-rules";

/**
 * Lõi tính giá đơn phía server (#212, #213), đồng bộ công thức với #75 (PR #214)
 * để giá API tạo/sửa đơn luôn khớp cổng khách và quầy mà không xung đột tệp PR #214–#220.
 * Hàm thuần, không import server-only hay DB.
 */
export type OrderSizeKey = "A4" | "A3";
export type OrderPaperKey = "ford80" | "couche150" | "couche300";
export type OrderFinishKey = "spiral" | "glue" | "plastic" | "trim";
export type OrderColorKey = "color" | "bw";

export interface OrderQtyTier {
  min: number;
  /** null = không giới hạn trên */
  max: number | null;
  factor: number;
}

export interface OrderPriceConfig {
  base: Record<OrderSizeKey, Record<OrderColorKey, number>>;
  paperFactor: Record<OrderPaperKey, number>;
  finishing: Record<OrderFinishKey, number>;
  qtyTiers: OrderQtyTier[];
  urgentFeePct: number;
  fileEditFee: number;
  roundingUnit: number;
  quoteHoldMinutes: number;
}

export interface OrderPriceRuleRow {
  rule_type: string;
  rule_key: string;
  value: number | string;
  qty_min: number | null;
  qty_max: number | null;
}

export const DEFAULT_ORDER_PRICE_CONFIG: OrderPriceConfig = {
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

/** Khử sai số dấu phẩy động trước khi làm tròn, khớp price-engine.ts (#75) */
const exact = (n: number) => Number(n.toPrecision(12));

export const roundTo = (n: number, unit: number) =>
  unit > 0 ? Math.round(exact(n / unit)) * unit : n;

export interface OrderPrintSpec {
  size: OrderSizeKey;
  paper: OrderPaperKey;
  color: OrderColorKey;
}

/** Đơn giá niêm yết một trang, chưa giảm theo số lượng */
export const pagePrice = (c: OrderPriceConfig, v: OrderPrintSpec) =>
  roundTo(c.base[v.size][v.color] * c.paperFactor[v.paper], c.roundingUnit);

export const qtyFactor = (c: OrderPriceConfig, qty: number) =>
  c.qtyTiers.find((t) => qty >= t.min && (t.max === null || qty <= t.max))?.factor ?? 1;

/**
 * Tiền in của một tệp. Hệ số số lượng nhân vào thành tiền rồi mới làm tròn
 * (300đ × 100 × 0,95 = 28.500đ; 300đ × 500 × 0,9 = 135.000đ).
 */
export function printPrice(
  c: OrderPriceConfig,
  v: OrderPrintSpec & { pages: number; copies: number },
) {
  const unit = pagePrice(c, v);
  const qty = Math.max(0, Math.trunc(v.pages)) * Math.max(0, Math.trunc(v.copies));
  const factor = qtyFactor(c, qty);
  return { unit, factor, qty, total: roundTo(unit * qty * factor, c.roundingUnit) };
}

/** Đọc các dòng price_rules từ DB; khóa nào thiếu hoặc không hợp lệ sẽ fallback về mặc định */
export function parsePriceRulesWithFallback(
  rows: OrderPriceRuleRow[] | null | undefined,
): OrderPriceConfig {
  const d = DEFAULT_ORDER_PRICE_CONFIG;
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      base: { A4: { ...d.base.A4 }, A3: { ...d.base.A3 } },
      paperFactor: { ...d.paperFactor },
      finishing: { ...d.finishing },
      qtyTiers: d.qtyTiers.map((t) => ({ ...t })),
      urgentFeePct: d.urgentFeePct,
      fileEditFee: d.fileEditFee,
      roundingUnit: d.roundingUnit,
      quoteHoldMinutes: d.quoteHoldMinutes,
    };
  }

  const byKey = new Map<string, number>();
  for (const r of rows) {
    const val = Number(r.value);
    if (Number.isFinite(val) && val >= 0) {
      byKey.set(`${r.rule_type}/${r.rule_key}`, val);
    }
  }
  const get = (type: string, key: string, fallback: number) =>
    byKey.get(`${type}/${key}`) ?? fallback;

  const parsedTiers = rows
    .filter((r) => r.rule_type === "qty_tier")
    .map((r) => {
      const factor = Number(r.value);
      const min = r.qty_min !== null ? Math.trunc(Number(r.qty_min)) : 1;
      const max = r.qty_max !== null ? Math.trunc(Number(r.qty_max)) : null;
      return { min, max, factor };
    })
    .filter((t) => Number.isFinite(t.factor) && t.factor > 0 && Number.isFinite(t.min) && t.min >= 1)
    .sort((a, b) => a.min - b.min);

  return {
    base: {
      A4: {
        color: get("base", "A4:color", d.base.A4.color),
        bw: get("base", "A4:bw", d.base.A4.bw),
      },
      A3: {
        color: get("base", "A3:color", d.base.A3.color),
        bw: get("base", "A3:bw", d.base.A3.bw),
      },
    },
    paperFactor: {
      ford80: get("paper", "ford80", d.paperFactor.ford80),
      couche150: get("paper", "couche150", d.paperFactor.couche150),
      couche300: get("paper", "couche300", d.paperFactor.couche300),
    },
    finishing: {
      spiral: get("finishing", "spiral", d.finishing.spiral),
      glue: get("finishing", "glue", d.finishing.glue),
      plastic: get("finishing", "plastic", d.finishing.plastic),
      trim: get("finishing", "trim", d.finishing.trim),
    },
    qtyTiers: parsedTiers.length > 0 ? parsedTiers : d.qtyTiers.map((t) => ({ ...t })),
    urgentFeePct: get("surcharge", "urgent_pct", d.urgentFeePct),
    fileEditFee: get("surcharge", "file_edit_fee", d.fileEditFee),
    roundingUnit: get("setting", "rounding_unit", d.roundingUnit),
    quoteHoldMinutes: get("setting", "quote_hold_minutes", d.quoteHoldMinutes),
  };
}

export class OrderPricingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderPricingValidationError";
  }
}

export const SUPPORTED_PAPER_SIZES = new Set<OrderSizeKey>(["A4", "A3"]);
export const SUPPORTED_PAPER_TYPES = new Set(["normal", "thick", "glossy", "cardstock"]);
export const SUPPORTED_BINDING_TYPES = new Set(["none", "spiral", "thermal"]);
export const SUPPORTED_COVER_TYPES = new Set(["none", "laminated"]);

export const FINISH_LABELS: Record<OrderFinishKey, string> = {
  spiral: "Đóng gáy lò xo",
  glue: "Đóng gáy keo",
  plastic: "Ép plastic",
  trim: "Cắt viền",
};

export function resolveSizeKey(paperSize: string | null | undefined): OrderSizeKey {
  if (paperSize === "A4" || paperSize === "A3") {
    return paperSize;
  }
  throw new OrderPricingValidationError(
    `Khổ giấy "${paperSize ?? ""}" không có trong bảng giá hiện hành (chỉ hỗ trợ A4, A3).`,
  );
}

export function resolveColorKey(colorMode: string | null | undefined): OrderColorKey {
  return colorMode === "color" ? "color" : "bw";
}

/**
 * Suy luận loại giấy tính giá từ cặp (paper_type, paper_gsm) trong DB/payload
 * để đồng nhất giữa cổng khách (ford80/couche150/couche300) và quầy (plain70/plain80/couche150).
 */
export function resolvePaperKey(input: {
  paperType?: string | null;
  paperGsm?: number | null;
}): OrderPaperKey {
  const type = input.paperType ?? "normal";
  if (!SUPPORTED_PAPER_TYPES.has(type)) {
    throw new OrderPricingValidationError(
      `Loại giấy "${type}" không có trong bảng giá hiện hành.`,
    );
  }
  const gsm = Number(input.paperGsm ?? 0);
  if (type === "cardstock" || gsm >= 200 || (type === "thick" && gsm === 160)) {
    return "couche300";
  }
  if (type === "thick" || type === "glossy" || gsm >= 100) {
    return "couche150";
  }
  return "ford80";
}

function mapFinishId(raw: unknown): OrderFinishKey | null {
  switch (raw) {
    case "spiral":
      return "spiral";
    case "glue":
    case "thermal":
      return "glue";
    case "plastic":
    case "laminate":
    case "laminated":
      return "plastic";
    case "trim":
      return "trim";
    default:
      return null;
  }
}

export function resolveFinishKeys(input: {
  finishingOptions?: Record<string, unknown> | null;
  bindingType?: string | null;
  coverType?: string | null;
}): OrderFinishKey[] {
  if (input.bindingType != null && !SUPPORTED_BINDING_TYPES.has(input.bindingType)) {
    throw new OrderPricingValidationError(
      `Kiểu đóng gáy "${input.bindingType}" không có trong bảng giá hiện hành.`,
    );
  }
  if (input.coverType != null && !SUPPORTED_COVER_TYPES.has(input.coverType)) {
    throw new OrderPricingValidationError(
      `Loại bìa "${input.coverType}" không có trong bảng giá hiện hành.`,
    );
  }

  const result = new Set<OrderFinishKey>();
  if (
    input.finishingOptions != null &&
    "ids" in input.finishingOptions &&
    input.finishingOptions.ids !== undefined
  ) {
    const rawIds = input.finishingOptions.ids;
    if (!Array.isArray(rawIds)) {
      throw new OrderPricingValidationError("Danh sách mã gia công không hợp lệ.");
    }
    for (const id of rawIds) {
      const mapped = mapFinishId(id);
      if (!mapped) {
        throw new OrderPricingValidationError(
          `Mã gia công "${String(id)}" không có trong bảng giá hiện hành.`,
        );
      }
      result.add(mapped);
    }
  }

  // Luôn hợp thêm từ bindingType và coverType để chặn lách giá bằng ids: []
  if (input.bindingType === "spiral") result.add("spiral");
  else if (input.bindingType === "thermal") result.add("glue");
  if (input.coverType === "laminated") result.add("plastic");
  return [...result];
}

export interface CanonicalFinishing {
  bindingType: "none" | "spiral" | "thermal";
  coverType: "none" | "laminated";
  finishingOptions: {
    ids: OrderFinishKey[];
    labels: string[];
  };
}

/** Chuẩn hóa trường gia công và tự sinh labels phía server từ các mã đã xác thực */
export function canonicalizeFinishing(keys: OrderFinishKey[]): CanonicalFinishing {
  return {
    bindingType: keys.includes("glue")
      ? "thermal"
      : keys.includes("spiral")
        ? "spiral"
        : "none",
    coverType: keys.includes("plastic") ? "laminated" : "none",
    finishingOptions: {
      ids: [...keys],
      labels: keys.map((k) => FINISH_LABELS[k]),
    },
  };
}

export interface OrderFilePricingInput {
  paperSize?: string | null;
  printSide?: string | null;
  colorMode?: string | null;
  paperType?: string | null;
  paperGsm?: number | null;
  selectedPages: number;
  copies: number;
  bindingType?: string | null;
  coverType?: string | null;
  finishingOptions?: Record<string, unknown> | null;
}

export interface PricedOrderFile {
  unitPrice: number;
  qtyFactor: number;
  printTotal: number;
  finishingTotal: number;
  lineTotal: number;
  finishes: OrderFinishKey[];
  canonicalFinishing: CanonicalFinishing;
}

export function priceOrderFile(
  prices: OrderPriceConfig,
  spec: OrderFilePricingInput,
): PricedOrderFile {
  const pages = Math.max(1, Math.trunc(spec.selectedPages) || 1);
  const copies = Math.max(1, Math.trunc(spec.copies) || 1);
  const sides = spec.printSide === "single" ? 1 : 2;
  const size = resolveSizeKey(spec.paperSize);
  const color = resolveColorKey(spec.colorMode);
  const paper = resolvePaperKey({ paperType: spec.paperType, paperGsm: spec.paperGsm });

  const printed = printPrice(prices, { size, paper, color, pages, copies });
  const sheetsPerCopy = Math.ceil(pages / sides);
  const finishes = resolveFinishKeys({
    finishingOptions: spec.finishingOptions,
    bindingType: spec.bindingType,
    coverType: spec.coverType,
  });

  let finishingTotal = 0;
  for (const key of finishes) {
    const qty = key === "spiral" || key === "glue" ? copies : sheetsPerCopy * copies;
    finishingTotal += qty * prices.finishing[key];
  }

  return {
    unitPrice: printed.unit,
    qtyFactor: printed.factor,
    printTotal: printed.total,
    finishingTotal,
    lineTotal: printed.total + finishingTotal,
    finishes,
    canonicalFinishing: canonicalizeFinishing(finishes),
  };
}

export function priceOrder(
  prices: OrderPriceConfig,
  files: OrderFilePricingInput[],
  opts: { prepayRequired?: boolean; policy?: DepositPolicy } = {},
) {
  const pricedFiles = files.map((f) => priceOrderFile(prices, f));
  const subtotal = pricedFiles.reduce((sum, f) => sum + f.lineTotal, 0);
  const totalAmount = subtotal > 0 ? Math.ceil(subtotal / 1000) * 1000 : 0;
  const depositRequired = computeDeposit({
    total: totalAmount,
    prepayRequired: opts.prepayRequired === true,
    policy: opts.policy,
  });
  return {
    files: pricedFiles,
    subtotal,
    totalAmount,
    depositRequired,
  };
}

const CUSTOMER_ALLOWED_CONFIG_SPEC_KEYS = [
  "paper_size",
  "print_side",
  "color_mode",
  "paper_type",
  "paper_gsm",
  "page_range",
  "copies",
  "binding_type",
  "cover_type",
  "finishing_options",
] as const;

export interface CustomerConfigSpecPatch {
  config_id: string;
  spec: Partial<Record<(typeof CUSTOMER_ALLOWED_CONFIG_SPEC_KEYS)[number], unknown>>;
}

/**
 * Lọc patch của khách khi gọi PATCH /api/orders/[code] với action = update_config (#212):
 * bỏ hoàn toàn các trường tiền và tách riêng thay đổi thông số in để server tự tính lại giá.
 */
export function sanitizeCustomerUpdatePatch(patch: Record<string, unknown> | null): {
  hasSpecChanges: boolean;
  sanitizedTopPatch: Record<string, unknown> | null;
  configSpecPatches: CustomerConfigSpecPatch[];
} {
  if (!patch) {
    return { hasSpecChanges: false, sanitizedTopPatch: null, configSpecPatches: [] };
  }

  const sanitizedTopPatch: Record<string, unknown> = {};
  if ("due_at" in patch) sanitizedTopPatch.due_at = patch.due_at;
  if ("note" in patch) sanitizedTopPatch.note = patch.note;

  const configSpecPatches: CustomerConfigSpecPatch[] = [];
  if (Array.isArray(patch.configs)) {
    for (const rawCfg of patch.configs) {
      if (!rawCfg || typeof rawCfg !== "object") continue;
      const cfg = rawCfg as Record<string, unknown>;
      const configId = typeof cfg.config_id === "string" ? cfg.config_id.trim() : "";
      if (!configId) continue;

      const spec: CustomerConfigSpecPatch["spec"] = {};
      let touched = false;
      for (const key of CUSTOMER_ALLOWED_CONFIG_SPEC_KEYS) {
        if (key in cfg && cfg[key] !== undefined) {
          spec[key] = cfg[key];
          touched = true;
        }
      }
      if (touched) {
        configSpecPatches.push({ config_id: configId, spec });
      }
    }
  }

  return {
    hasSpecChanges: configSpecPatches.length > 0,
    sanitizedTopPatch: Object.keys(sanitizedTopPatch).length > 0 ? sanitizedTopPatch : null,
    configSpecPatches,
  };
}
