import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_DEPOSIT_POLICY, DEFAULT_STAFF_REFUND_LIMIT, type DepositPolicy } from "../services/quote-rules";
import { policyRuleList, type PolicyValues, dayOf } from "../services/policy-rules";

/** Hàm tra số của chính sách đang hiệu lực, kèm mức mặc định khi chưa ban hành. */
async function activeRules(db: SupabaseClient): Promise<(key: string, fallback: number) => number> {
  const { data, error } = await db
    .from("business_policies")
    .select("policy_rules(rule_key, value)")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  const rules = (data?.policy_rules ?? []) as { rule_key: string; value: number | string }[];
  return (key, fallback) => {
    const found = Number(rules.find((r) => r.rule_key === key)?.value ?? NaN);
    return Number.isFinite(found) ? found : fallback;
  };
}

export const loadStaffRefundLimit = async (db: SupabaseClient) =>
  (await activeRules(db))("staffRefundLimit", DEFAULT_STAFF_REFUND_LIMIT);

export async function loadDepositPolicy(db: SupabaseClient): Promise<DepositPolicy> {
  const value = await activeRules(db);
  return {
    threshold: value("depositThreshold", DEFAULT_DEPOSIT_POLICY.threshold),
    pct: value("depositPct", DEFAULT_DEPOSIT_POLICY.pct),
    noShowPrepay: value("noShowPrepay", DEFAULT_DEPOSIT_POLICY.noShowPrepay),
  };
}

export interface PolicyVersionRecord {
  id: string;
  code: string;
  effectiveFrom: string;
  status: "active" | "retired";
  issuedBy: string;
  reason: string;
  ordersUsing: number;
  values: PolicyValues;
}

interface Row {
  id: string;
  code: string;
  status: "draft" | "active" | "retired";
  effective_from: string | null;
  reason: string | null;
  created_at: string;
  issuer: { username: string } | { username: string }[] | null;
  policy_rules: { rule_key: string; value: number | string }[];
}

/** Đọc mọi phiên bản đã ban hành (không lấy bản nháp), mới nhất trước. */
export async function listPoliciesFromDb(db: SupabaseClient): Promise<PolicyVersionRecord[]> {
  const { data, error } = await db
    .from("business_policies")
    .select("id, code, status, effective_from, reason, created_at, issuer:issued_by(username), policy_rules(rule_key, value)")
    .neq("status", "draft")
    .order("effective_from", { ascending: false });
  if (error) throw error;

  const rows = data as unknown as Row[];
  const counts = await Promise.all(
    rows.map(async (r) => {
      const { count, error: e } = await db.from("policy_applications").select("id", { count: "exact", head: true }).eq("policy_id", r.id);
      if (e) throw e;
      return count ?? 0;
    }),
  );

  return rows.map((r, i) => {
    const issuer = Array.isArray(r.issuer) ? r.issuer[0] : r.issuer;
    const values: PolicyValues = {};
    for (const rule of r.policy_rules) values[rule.rule_key] = Number(rule.value);
    return {
      id: r.id,
      code: r.code,
      status: r.status as "active" | "retired",
      effectiveFrom: dayOf(r.effective_from ?? r.created_at),
      issuedBy: issuer?.username ?? "Admin",
      reason: r.reason ?? "",
      ordersUsing: counts[i],
      values,
    };
  });
}

/**
 * Ban hành phiên bản mới: tạo bản nháp kèm rule, ngừng bản đang áp dụng rồi kích hoạt bản nháp.
 * Nếu bước kích hoạt lỗi thì bật lại bản cũ và xóa bản nháp, để luôn có đúng một bản đang áp dụng.
 */
export async function publishPolicyInDb(
  db: SupabaseClient,
  input: { values: PolicyValues; reason: string; accountId: string },
): Promise<void> {
  const { data: codes, error: codeErr } = await db.from("business_policies").select("code");
  if (codeErr) throw codeErr;
  const year = new Date().getFullYear();
  const next = Math.max(0, ...(codes as { code: string }[]).map((c) => Number(c.code.match(new RegExp(`^CS-${year}-(\\d+)$`))?.[1] ?? 0))) + 1;
  const code = `CS-${year}-${String(next).padStart(2, "0")}`;

  const { data: current, error: curErr } = await db.from("business_policies").select("id").eq("status", "active").maybeSingle();
  if (curErr) throw curErr;

  const { data: draft, error: draftErr } = await db
    .from("business_policies")
    .insert({ code, status: "draft", reason: input.reason, based_on_id: current?.id ?? null })
    .select("id")
    .single();
  if (draftErr) throw draftErr;
  const draftId = draft.id as string;

  const discard = async () => {
    await db.from("business_policies").delete().eq("id", draftId);
  };

  const { error: rulesErr } = await db.from("policy_rules").insert(
    policyRuleList.map((r) => ({
      policy_id: draftId,
      rule_key: r.key,
      value_type: r.valueType,
      value: input.values[r.key],
      unit: r.unit,
      description: r.description,
    })),
  );
  if (rulesErr) {
    await discard();
    throw rulesErr;
  }

  const now = new Date().toISOString();
  if (current) {
    const { error: retireErr } = await db.from("business_policies").update({ status: "retired", effective_to: now }).eq("id", current.id);
    if (retireErr) {
      await discard();
      throw retireErr;
    }
  }

  const { error: activateErr } = await db
    .from("business_policies")
    .update({ status: "active", effective_from: now, issued_by: input.accountId, issued_at: now })
    .eq("id", draftId);
  if (activateErr) {
    if (current) await db.from("business_policies").update({ status: "active", effective_to: null }).eq("id", current.id);
    await discard();
    throw activateErr;
  }
}
