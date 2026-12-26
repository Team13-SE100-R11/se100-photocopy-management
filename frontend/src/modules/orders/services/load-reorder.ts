import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { configFromDb, type DbReorderConfig, type ReorderPreset } from "./reorder";

type Row = { print_files: { original_name: string; print_configs: DbReorderConfig[] | DbReorderConfig | null }[] | null };

/** Đọc cấu hình in của một đơn; RLS chỉ cho khách đọc đơn của mình */
export async function loadReorderPreset(orderCode: string): Promise<ReorderPreset> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Chưa cấu hình kết nối Supabase.");
  const { data, error } = await supabase
    .from("print_orders")
    .select("print_files ( original_name, print_configs ( paper_size, paper_gsm, print_side, color_mode, copies, finishing_options ) )")
    .eq("order_code", orderCode)
    .maybeSingle();
  const items = ((data as Row | null)?.print_files ?? []).flatMap((f) => {
    const config = Array.isArray(f.print_configs) ? f.print_configs[0] : f.print_configs;
    return config ? [{ name: f.original_name, config: configFromDb(config) }] : [];
  });
  if (error || !items.length) throw new Error("Không đọc được cấu hình của đơn này.");
  return { orderCode, items };
}
