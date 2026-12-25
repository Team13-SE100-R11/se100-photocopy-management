import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parsePriceRulesWithFallback,
  type OrderPriceConfig,
  type OrderPriceRuleRow,
} from "../services/order-pricing";

export class PriceConfigUnavailableError extends Error {
  constructor(message = "Không tải được bảng giá hiện hành. Vui lòng thử lại sau.") {
    super(message);
    this.name = "PriceConfigUnavailableError";
  }
}

const vnToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

/**
 * Đọc bảng giá đang hiệu lực từ Supabase (múi giờ Việt Nam), dùng admin client ở API server
 * để khách vãng lai tạo đơn vẫn lấy được đúng đơn giá hiện hành.
 * Lỗi đọc DB hoặc thiếu bảng giá sẽ ném PriceConfigUnavailableError để API trả 503,
 * tránh âm thầm lưu sai tiền theo bảng giá mặc định.
 */
export async function loadActivePriceConfig(admin: SupabaseClient): Promise<OrderPriceConfig> {
  try {
    const today = vnToday();
    const { data, error } = await admin
      .from("price_versions")
      .select("id, price_rules ( rule_type, rule_key, value, qty_min, qty_max )")
      .in("status", ["active", "scheduled"])
      .lte("effective_from", today)
      .order("effective_from", { ascending: false })
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("[loadActivePriceConfig] Không đọc được bảng giá từ DB:", error.message);
      throw new PriceConfigUnavailableError();
    }
    const rules = (data as { price_rules?: OrderPriceRuleRow[] } | null)?.price_rules;
    if (!data || !Array.isArray(rules) || rules.length === 0) {
      console.error("[loadActivePriceConfig] Không có phiên bản bảng giá đang hiệu lực hoặc thiếu price_rules.");
      throw new PriceConfigUnavailableError();
    }
    return parsePriceRulesWithFallback(rules);
  } catch (e) {
    if (e instanceof PriceConfigUnavailableError) throw e;
    console.error(
      "[loadActivePriceConfig] Lỗi ngoài dự kiến:",
      e instanceof Error ? e.message : e,
    );
    throw new PriceConfigUnavailableError();
  }
}
