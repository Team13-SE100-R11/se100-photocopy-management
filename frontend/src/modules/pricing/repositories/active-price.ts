import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_ORDER_PRICE_CONFIG,
  parsePriceRulesWithFallback,
  type OrderPriceConfig,
  type OrderPriceRuleRow,
} from "../services/order-pricing";

const vnToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

/**
 * Đọc bảng giá đang hiệu lực từ Supabase (múi giờ Việt Nam), dùng admin client ở API server
 * để khách vãng lai tạo đơn vẫn lấy được đúng đơn giá hiện hành.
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
      console.warn("[loadActivePriceConfig] Không đọc được bảng giá từ DB, dùng mặc định:", error.message);
      return DEFAULT_ORDER_PRICE_CONFIG;
    }
    const rules = (data as { price_rules?: OrderPriceRuleRow[] } | null)?.price_rules;
    return parsePriceRulesWithFallback(rules);
  } catch (e) {
    console.warn(
      "[loadActivePriceConfig] Lỗi ngoài dự kiến, dùng mặc định:",
      e instanceof Error ? e.message : e,
    );
    return DEFAULT_ORDER_PRICE_CONFIG;
  }
}
