"use server";

import { actionDb } from "@/lib/action-auth";
import { dbErrorMessage, UserError } from "@/lib/action-result";
import { isLive } from "@/lib/mock-config";
import type { ActionResult } from "@/modules/reports/dto/report";
import type {
  BillingOrder,
  InvoiceListFilter,
  InvoiceRecord,
  RefundRecord,
  SettlementRow,
} from "./dto";
import { validatePolicyValues, type PolicyValues } from "./services/policy-rules";
import {
  listPoliciesFromDb,
  loadStaffRefundLimit,
  publishPolicyInDb,
  type PolicyVersionRecord,
} from "./repositories/policy-repository";
import {
  approveRefundInDb,
  createRefundRequestInDb,
  issueInvoiceInDb,
  listBillingOrdersFromDb,
  listInvoicesFromDb,
  listRefundsFromDb,
  listSettlementsFromDb,
  recordPaymentInDb,
  rejectRefundInDb,
  replaceInvoiceInDb,
  type PendingDepositRow,
} from "./repositories/supabase";
import { cancelPriceVersionInDb, createPriceVersionInDb, listPriceVersionsFromDb } from "./repositories/price-versions";
import { validateConfig, type PriceVersion } from "./services/price-config";
import type { PriceConfig } from "./services/price-engine";


async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("pricing")) throw new UserError("Phân hệ thanh toán chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const pgCode = (e as { code?: string } | null)?.code;
    if (pgCode === "23505") {
      return { ok: false, error: "Mã giao dịch này đã tồn tại trên hệ thống." };
    }
    console.error(`[pricing] ${name}`, e);
    return { ok: false, error: dbErrorMessage(e, "Không kết nối được dữ liệu thanh toán. Vui lòng thử lại.") };
  }
}

const dbFor = actionDb;

export async function listSettlementsAction(): Promise<
  ActionResult<{ settlements: SettlementRow[]; pendingDeposits: PendingDepositRow[] }>
> {
  return run("listSettlements", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    return listSettlementsFromDb(db);
  });
}

export async function recordPaymentAction(input: {
  orderId: string;
  kind: "deposit" | "balance" | "full";
  method: "cash" | "bank_transfer";
  amount: number;
  externalTxnId?: string | null;
  note?: string | null;
}): Promise<ActionResult> {
  return run("recordPayment", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    await recordPaymentInDb(db, { ...input, actorId: accountId });
    return null;
  });
}

export async function confirmDepositPaymentAction(input: {
  orderId: string;
  amount: number;
  externalTxnId: string;
}): Promise<ActionResult> {
  return run("confirmDepositPayment", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    await recordPaymentInDb(db, {
      orderId: input.orderId,
      kind: "deposit",
      method: "bank_transfer",
      amount: input.amount,
      externalTxnId: input.externalTxnId.trim(),
      note: "Xác nhận cọc online",
      actorId: accountId,
    });
    return null;
  });
}

export async function listBillingWorkspaceAction(): Promise<
  ActionResult<{
    orders: BillingOrder[];
    refunds: RefundRecord[];
    invoices: InvoiceRecord[];
    staffRefundLimit: number;
  }>
> {
  return run("listBillingWorkspace", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    const [orders, refunds, invoices, staffRefundLimit] = await Promise.all([
      listBillingOrdersFromDb(db),
      listRefundsFromDb(db),
      listInvoicesFromDb(db),
      loadStaffRefundLimit(db),
    ]);
    return { orders, refunds, invoices, staffRefundLimit };
  });
}

export async function listInvoicesAction(
  filter?: InvoiceListFilter,
): Promise<ActionResult<InvoiceRecord[]>> {
  return run("listInvoices", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    return listInvoicesFromDb(db, filter);
  });
}

export async function createRefundAction(input: {
  orderId: string;
  amount: number;
  reason: string;
}): Promise<ActionResult<RefundRecord>> {
  return run("createRefund", async () => {
    const { db } = await dbFor(["admin", "staff"], "payments.collect");
    return createRefundRequestInDb(db, input);
  });
}

export async function approveRefundAction(
  refundId: string,
  txnId: string,
): Promise<ActionResult> {
  return run("approveRefund", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    await approveRefundInDb(db, refundId, txnId, accountId);
    return null;
  });
}

export async function rejectRefundAction(
  refundId: string,
  reason: string,
): Promise<ActionResult> {
  return run("rejectRefund", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    await rejectRefundInDb(db, refundId, reason, accountId);
    return null;
  });
}

export async function issueInvoiceAction(input: {
  orderId: string;
  buyerName: string;
  taxCode?: string | null;
  note?: string | null;
}): Promise<ActionResult<InvoiceRecord>> {
  return run("issueInvoice", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    return issueInvoiceInDb(db, { ...input, actorId: accountId });
  });
}

export async function replaceInvoiceAction(
  invoiceId: string,
  reason: string,
): Promise<ActionResult> {
  return run("replaceInvoice", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "payments.collect");
    await replaceInvoiceInDb(db, invoiceId, reason, accountId);
    return null;
  });
}

export async function listPriceVersionsAction(): Promise<ActionResult<PriceVersion[]>> {
  return run("listPriceVersions", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    return listPriceVersionsFromDb(db);
  });
}

export async function createPriceVersionAction(input: { effectiveFrom: string; config: PriceConfig; replaceId?: string }): Promise<ActionResult<string>> {
  return run("createPriceVersion", async () => {
    const { db } = await dbFor(["admin"], "pricing.manage");
    const errors = validateConfig(input.config);
    if (errors.length) throw new UserError(errors.join(" "));
    return createPriceVersionInDb(db, input);
  });
}

export async function cancelPriceVersionAction(id: string): Promise<ActionResult> {
  return run("cancelPriceVersion", async () => {
    const { db } = await dbFor(["admin"], "pricing.manage");
    if (!(await cancelPriceVersionInDb(db, id))) throw new UserError("Phiên bản này đã áp dụng hoặc đã bị hủy trước đó.");
    return null;
  });
}

export async function listPoliciesAction(): Promise<ActionResult<PolicyVersionRecord[]>> {
  return run("listPolicies", async () => {
    const { db } = await dbFor(["admin"]);
    return listPoliciesFromDb(db);
  });
}

export async function publishPolicyAction(input: { values: PolicyValues; reason: string }): Promise<ActionResult> {
  return run("publishPolicy", async () => {
    const { db, accountId } = await dbFor(["admin"], "policies.manage");
    const reason = (input.reason ?? "").trim();
    if (reason.length < 5) throw new UserError("Cần ghi rõ lý do ban hành.");
    const errors = validatePolicyValues(input.values ?? {});
    if (errors.length) throw new UserError(errors[0]);
    await publishPolicyInDb(db, { values: input.values, reason, accountId });
    return null;
  });
}
