import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BillingOrder,
  InvoiceListFilter,
  InvoiceRecord,
  RefundRecord,
  SettlementRow,
} from "../dto";
import {
  BILLING_ORDER_LIMIT,
  mapDbInvoiceToRecord,
  mapDbRefundToRecord,
  type DbInvoiceRow,
  type DbRefundRow,
} from "../services";

export interface PendingDepositRow {
  orderId: string;
  code: string;
  customer: string;
  phone: string;
  deposit: number;
  depositState: "unpaid" | "reported";
  depositAt?: string;
}

interface OrderJoinRow {
  id: string;
  order_code: string;
  channel: "online" | "counter";
  status: string;
  abandoned_at?: string | null;
  total_amount: number | string;
  deposit_required: number | string;
  deposit_state: "none" | "unpaid" | "reported" | "confirmed";
  deposit_reported_at: string | null;
  customers?: { customer_name?: string; phone?: string } | null;
  payments?: { amount: number | string; status: string }[] | null;
  refund_requests?: { amount: number | string; status: string }[] | null;
}

const confirmedPaid = (o: { payments?: { amount: number | string; status: string }[] | null }) =>
  (o.payments ?? []).filter((p) => p.status === "confirmed").reduce((s, p) => s + Number(p.amount ?? 0), 0);

export async function listSettlementsFromDb(db: SupabaseClient): Promise<{
  settlements: SettlementRow[];
  pendingDeposits: PendingDepositRow[];
}> {
  const { data, error } = await db
    .from("print_orders")
    .select(
      "id, order_code, channel, status, abandoned_at, total_amount, deposit_required, deposit_state, deposit_reported_at, customers ( customer_name, phone ), payments ( amount, status )",
    )
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;

  const rows = (data ?? []) as unknown as OrderJoinRow[];
  const settlements: SettlementRow[] = rows.map((o) => {
    const paid = confirmedPaid(o);
    return {
      id: o.id,
      code: o.order_code,
      customer: o.customers?.customer_name ?? "Khách hàng",
      total: Number(o.total_amount ?? 0),
      paid,
      channel: "pickup",
      readyForPickup: o.status === "completed" && !o.abandoned_at,
      handover: o.status === "delivered" ? "done" : "pending",
      detail: {
        contact: o.customers?.phone ?? "",
        items: [],
      },
    };
  });

  const pendingDeposits: PendingDepositRow[] = rows
    .filter((o) => Number(o.deposit_required ?? 0) > confirmedPaid(o) && (o.deposit_state === "unpaid" || o.deposit_state === "reported"))
    .map((o) => ({
      orderId: o.id,
      code: o.order_code,
      customer: o.customers?.customer_name ?? "Khách hàng",
      phone: o.customers?.phone ?? "",
      // Đã thu một phần thì chỉ xác nhận phần cọc còn thiếu
      deposit: Math.max(0, Number(o.deposit_required ?? 0) - confirmedPaid(o)),
      depositState: o.deposit_state as "unpaid" | "reported",
      depositAt: o.deposit_reported_at ? new Date(o.deposit_reported_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : undefined,
    }));

  return { settlements, pendingDeposits };
}

export async function recordPaymentInDb(
  db: SupabaseClient,
  input: {
    orderId: string;
    kind: "deposit" | "balance" | "full";
    method: "cash" | "bank_transfer";
    amount: number;
    externalTxnId?: string | null;
    note?: string | null;
    actorId: string;
  },
) {
  const { data, error } = await db.rpc("record_order_payment", {
    p_order_id: input.orderId,
    p_kind: input.kind,
    p_method: input.method,
    p_amount: input.amount,
    p_external_txn_id: input.externalTxnId ?? null,
    p_note: input.note ?? null,
    p_actor_id: input.actorId,
  });
  if (error) throw error;
  return data;
}

export async function listBillingOrdersFromDb(db: SupabaseClient): Promise<BillingOrder[]> {
  const { data, error } = await db
    .from("print_orders")
    .select(
      "id, order_code, status, total_amount, customers ( customer_name, phone ), payments ( amount, status ), refund_requests ( amount, status )",
    )
    .order("created_at", { ascending: false })
    .limit(BILLING_ORDER_LIMIT);
  if (error) throw error;

  return ((data ?? []) as unknown as OrderJoinRow[]).map((o) => {
    const refunds = (o.refund_requests ?? []).filter((r) => r.status !== "rejected").reduce((s, r) => s + Number(r.amount), 0);
    const paid = confirmedPaid(o);
    const total = Number(o.total_amount ?? 0);
    return {
      id: o.id,
      code: o.order_code,
      customer: o.customers?.customer_name ?? "Khách hàng",
      phone: o.customers?.phone ?? undefined,
      total,
      paid,
      refundable: Math.max(0, paid - refunds),
      cancelled: o.status === "cancelled",
      unitPrice: total > 0 ? Math.round(total / 100) : 1000,
      pages: 100,
    };
    // Đơn đã hủy chỉ còn cần thấy khi vẫn còn tiền chưa hoàn
  }).filter((o) => !o.cancelled || o.refundable > 0);
}

const REFUND_SELECT =
  "id, refund_code, order_id, amount, reason, status, refund_txn_id, decision_note, created_at, print_orders ( order_code, customers ( customer_name ) )";

export async function listRefundsFromDb(db: SupabaseClient): Promise<RefundRecord[]> {
  const { data, error } = await db
    .from("refund_requests")
    .select(REFUND_SELECT)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return ((data ?? []) as unknown as DbRefundRow[]).map(mapDbRefundToRecord);
}

export async function createRefundRequestInDb(
  db: SupabaseClient,
  input: { orderId: string; amount: number; reason: string },
): Promise<RefundRecord> {
  const { data: created, error: createError } = await db.rpc("create_refund_request", {
    p_order_id: input.orderId,
    p_amount: Math.round(input.amount),
    p_reason: input.reason.trim(),
  });
  if (createError) throw createError;
  const { data, error } = await db.from("refund_requests").select(REFUND_SELECT).eq("id", created.id).single();
  if (error) throw error;
  return mapDbRefundToRecord(data as unknown as DbRefundRow);
}

export async function approveRefundInDb(
  db: SupabaseClient,
  refundId: string,
  txnId: string,
  actorId: string,
) {
  const { data, error } = await db.rpc("approve_refund_request", {
    p_refund_id: refundId,
    p_refund_txn_id: txnId.trim(),
    p_actor_id: actorId,
  });
  if (error) throw error;
  return data;
}

export async function rejectRefundInDb(
  db: SupabaseClient,
  refundId: string,
  reason: string,
  actorId: string,
) {
  const { data, error } = await db.rpc("reject_refund_request", {
    p_refund_id: refundId,
    p_reason: reason.trim(),
    p_actor_id: actorId,
  });
  if (error) throw error;
  return data;
}

export async function listInvoicesFromDb(
  db: SupabaseClient,
  filter?: InvoiceListFilter,
): Promise<InvoiceRecord[]> {
  let query = db
    .from("invoices")
    .select(
      "id, invoice_code, order_id, status, buyer_name, tax_code, total_amount, issued_at, note, print_orders ( order_code )",
    )
    .order("issued_at", { ascending: false })
    .limit(200);

  if (filter?.status && filter.status !== "all") {
    const dbStatus =
      filter.status === "adjustment"
        ? "adjusted"
        : filter.status === "cancelled"
          ? "voided"
          : "issued";
    query = query.eq("status", dbStatus);
  }

  const q = filter?.query?.trim();
  if (q) {
    const safe = q.replace(/[%_,()]/g, "");
    if (safe) {
      query = query.or(
        `invoice_code.ilike.%${safe}%,buyer_name.ilike.%${safe}%,tax_code.ilike.%${safe}%,note.ilike.%${safe}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  const rows = ((data ?? []) as unknown as DbInvoiceRow[]).map(mapDbInvoiceToRecord);
  // Lọc bổ sung theo order_code nếu từ khóa tìm kiếm theo mã đơn
  if (q) {
    const lower = q.toLowerCase();
    return rows.filter((r) =>
      [r.no, r.order, r.buyer, r.taxCode ?? "", r.note ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(lower),
    );
  }
  return rows;
}

export async function issueInvoiceInDb(
  db: SupabaseClient,
  input: {
    orderId: string;
    buyerName: string;
    taxCode?: string | null;
    note?: string | null;
    actorId: string;
  },
): Promise<InvoiceRecord> {
  const { data, error } = await db.rpc("issue_order_invoice", {
    p_order_id: input.orderId,
    p_buyer_name: input.buyerName,
    p_tax_code: input.taxCode ?? null,
    p_note: input.note ?? null,
    p_actor_id: input.actorId,
  });
  if (error) throw error;
  return mapDbInvoiceToRecord(data as unknown as DbInvoiceRow);
}

export async function replaceInvoiceInDb(
  db: SupabaseClient,
  invoiceId: string,
  reason: string,
  actorId: string,
) {
  const { data, error } = await db.rpc("replace_order_invoice", {
    p_invoice_id: invoiceId,
    p_reason: reason.trim(),
    p_actor_id: actorId,
  });
  if (error) throw error;
  return data;
}
