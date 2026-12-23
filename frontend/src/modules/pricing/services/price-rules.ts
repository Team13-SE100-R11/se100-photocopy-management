import { FINISH_IDS, PAPER_IDS, SIZE_IDS, type PriceConfig } from "./price-engine";

/** Đổi qua lại giữa PriceConfig và các dòng price_rules (#74) */
export interface PriceRuleRow {
  rule_type: string;
  rule_key: string;
  value: number | string;
  qty_min: number | null;
  qty_max: number | null;
}

export interface PriceRuleInput {
  type: string;
  key: string;
  value: number;
  unit: string;
  min?: number;
  max?: number | null;
}

/** Thiếu quy tắc thì báo lỗi, không tự điền giá mặc định để tránh báo giá sai cho khách */
export function rulesToConfig(rows: PriceRuleRow[]): PriceConfig {
  const byKey = new Map(rows.map((r) => [`${r.rule_type}/${r.rule_key}`, Number(r.value)]));
  const get = (type: string, key: string) => {
    const v = byKey.get(`${type}/${key}`);
    if (v === undefined || !Number.isFinite(v)) throw new Error(`Bảng giá thiếu quy tắc ${type}/${key}`);
    return v;
  };
  const group = <K extends string>(type: string, keys: K[]) => Object.fromEntries(keys.map((k) => [k, get(type, k)])) as Record<K, number>;
  const qtyTiers = rows
    .filter((r) => r.rule_type === "qty_tier")
    .map((r) => ({ min: r.qty_min ?? 1, max: r.qty_max, factor: Number(r.value) }))
    .sort((a, b) => a.min - b.min);
  if (!qtyTiers.length) throw new Error("Bảng giá thiếu bậc số lượng");
  return {
    base: Object.fromEntries(SIZE_IDS.map((s) => [s, { color: get("base", `${s}:color`), bw: get("base", `${s}:bw`) }])) as PriceConfig["base"],
    paperFactor: group("paper", PAPER_IDS),
    finishing: group("finishing", FINISH_IDS),
    qtyTiers,
    urgentFeePct: get("surcharge", "urgent_pct"),
    fileEditFee: get("surcharge", "file_edit_fee"),
    roundingUnit: get("setting", "rounding_unit"),
    quoteHoldMinutes: get("setting", "quote_hold_minutes"),
  };
}

const finishUnit = { spiral: "đ/cuốn", glue: "đ/cuốn", plastic: "đ/tờ", trim: "đ/bản" } as const;

export const configToRules = (c: PriceConfig): PriceRuleInput[] => [
  ...SIZE_IDS.flatMap((s) => (["color", "bw"] as const).map((m) => ({ type: "base", key: `${s}:${m}`, value: c.base[s][m], unit: "đ/trang" }))),
  ...PAPER_IDS.map((p) => ({ type: "paper", key: p, value: c.paperFactor[p], unit: "hệ số" })),
  ...FINISH_IDS.map((f) => ({ type: "finishing", key: f, value: c.finishing[f], unit: finishUnit[f] })),
  ...c.qtyTiers.map((t, i) => ({ type: "qty_tier", key: `tier${i + 1}`, value: t.factor, unit: "hệ số", min: t.min, max: t.max })),
  { type: "surcharge", key: "urgent_pct", value: c.urgentFeePct, unit: "%" },
  { type: "surcharge", key: "file_edit_fee", value: c.fileEditFee, unit: "đ/tệp" },
  { type: "setting", key: "rounding_unit", value: c.roundingUnit, unit: "đ" },
  { type: "setting", key: "quote_hold_minutes", value: c.quoteHoldMinutes, unit: "phút" },
];
