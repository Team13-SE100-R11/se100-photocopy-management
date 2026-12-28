import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { isLive } from "@/lib/mock-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { PriceVersion, PriceVersionStatus } from "../services/price-config";
import { DEFAULT_PRICE_CONFIG, type PriceConfig } from "../services/price-engine";
import { DEFAULT_DEPOSIT_POLICY, type DepositPolicy } from "../services/quote-rules";
import { loadDepositPolicy } from "./policy-repository";
import { configToRules, rulesToConfig, type PriceRuleRow } from "../services/price-rules";

/** Bảng giá đang áp dụng, dùng cho trang đặt in, trang bảng giá và quầy. Khách vãng lai cũng đọc được. */
export async function getCurrentPrices(): Promise<PriceConfig> {
  if (!isLive("pricing")) return DEFAULT_PRICE_CONFIG;
  const db = await createClient();
  const { data, error } = await db.rpc("current_price_rules");
  if (error) throw error;
  return rulesToConfig(data as PriceRuleRow[]);
}

/** Quy tắc cọc đang hiệu lực để báo giá cho khách, kể cả khách vãng lai. */
export async function getCurrentDepositPolicy(): Promise<DepositPolicy> {
  if (!isLive("pricing")) return DEFAULT_DEPOSIT_POLICY;
  await connection();
  return loadDepositPolicy(createAdminClient());
}

interface VersionRow {
  id: string;
  version_no: number;
  effective_from: string;
  status: PriceVersionStatus;
  created_by: string | null;
  created_at: string;
  price_rules: PriceRuleRow[];
  quotes: { count: number }[];
}

export async function listPriceVersionsFromDb(db: SupabaseClient): Promise<PriceVersion[]> {
  const [versions, employees] = await Promise.all([
    db
      .from("price_versions")
      .select("id, version_no, effective_from, status, created_by, created_at, price_rules(rule_type, rule_key, value, qty_min, qty_max), quotes(count)")
      .neq("status", "draft")
      .order("version_no", { ascending: false }),
    db.from("employees").select("account_id, full_name"),
  ]);
  if (versions.error) throw versions.error;
  if (employees.error) throw employees.error;
  const names = new Map(employees.data.map((e) => [e.account_id as string, e.full_name as string]));
  return (versions.data as VersionRow[]).map((v) => ({
    id: v.id,
    versionNo: v.version_no,
    effectiveFrom: v.effective_from,
    status: v.status,
    createdBy: names.get(v.created_by ?? "") ?? "Hệ thống",
    createdAt: v.created_at,
    ordersUsing: v.quotes[0]?.count ?? 0,
    config: rulesToConfig(v.price_rules),
  }));
}

export async function createPriceVersionInDb(db: SupabaseClient, input: { effectiveFrom: string; config: PriceConfig; replaceId?: string }): Promise<string> {
  const { data, error } = await db.rpc("create_price_version", {
    p_effective_from: input.effectiveFrom,
    p_rules: configToRules(input.config),
    p_replace: input.replaceId ?? null,
  });
  if (error) throw error;
  return data as string;
}

/** Trả về false nếu phiên bản không còn ở trạng thái chờ hiệu lực */
export async function cancelPriceVersionInDb(db: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await db.from("price_versions").delete().eq("id", id).eq("status", "scheduled").select("id");
  if (error) throw error;
  return data.length > 0;
}
