import { describe, expect, it } from "vitest";
import { DEFAULT_PRICE_CONFIG } from "./price-engine";
import { configToRules, rulesToConfig, type PriceRuleRow } from "./price-rules";

/** Postgres trả numeric dạng chuỗi */
const rows = (): PriceRuleRow[] =>
  configToRules(DEFAULT_PRICE_CONFIG).map((r) => ({ rule_type: r.type, rule_key: r.key, value: r.value.toFixed(4), qty_min: r.min ?? null, qty_max: r.max ?? null }));

describe("price-rules", () => {
  it("ghi rồi đọc lại ra đúng bảng giá, không phụ thuộc thứ tự dòng", () => {
    expect(rulesToConfig(rows().reverse())).toEqual(DEFAULT_PRICE_CONFIG);
  });
  it("thiếu quy tắc thì báo lỗi thay vì lấy giá mặc định", () => {
    expect(() => rulesToConfig(rows().filter((r) => r.rule_key !== "A4:bw"))).toThrow("base/A4:bw");
    expect(() => rulesToConfig(rows().filter((r) => r.rule_type !== "qty_tier"))).toThrow("bậc số lượng");
    expect(() => rulesToConfig([])).toThrow();
  });
});
