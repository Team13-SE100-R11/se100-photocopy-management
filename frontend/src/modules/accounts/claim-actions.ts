"use server";

import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ClaimCause, ClaimResolution, ClaimStatus, QualityClaim } from "./services/claims-store";
import type { TrackedOrder } from "@/modules/orders/services/tracking-mock";

type DbClaim = {
  id: string;
  claim_code: string;
  order_id: string;
  customer_id: string;
  description: string;
  defect_qty: number;
  cause: "shop_error" | "customer_file_error" | "no_error" | null;
  resolution_type: "free_reprint" | "refund" | "paid_reprint" | "rejected" | null;
  resolution: string | null;
  reprint_order_id: string | null;
  is_overdue_submission: boolean;
  status: "open" | "assessing" | "pending_admin" | "decided" | "closed";
  created_at: string;
  decided_by: string | null;
};

type DbOrder = { id: string; order_code: string; delivered_at: string | null; total_amount: number | string };
type DbCustomer = { id: string; account_id: string | null; customer_name: string; phone: string };

const causeToDb: Record<ClaimCause, NonNullable<DbClaim["cause"]>> = {
  shop: "shop_error",
  customer: "customer_file_error",
  none: "no_error",
};
const causeFromDb: Record<NonNullable<DbClaim["cause"]>, ClaimCause> = {
  shop_error: "shop",
  customer_file_error: "customer",
  no_error: "none",
};
const resolutionToDb: Record<ClaimResolution, NonNullable<DbClaim["resolution_type"]>> = {
  reprintFree: "free_reprint",
  refund: "refund",
  reprintPaid: "paid_reprint",
  reject: "rejected",
};
const resolutionFromDb: Record<NonNullable<DbClaim["resolution_type"]>, ClaimResolution> = {
  free_reprint: "reprintFree",
  refund: "refund",
  paid_reprint: "reprintPaid",
  rejected: "reject",
};
const statusFromDb: Record<DbClaim["status"], ClaimStatus> = {
  open: "open",
  assessing: "open",
  pending_admin: "escalated",
  decided: "closed",
  closed: "closed",
};
const stamp = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

async function requireCustomer(accountId?: string) {
  const user = await getCurrentUser();
  if (!user || user.role !== "customer" || (accountId && user.id !== accountId)) throw new Error("Bạn chỉ được thao tác khiếu nại của tài khoản mình.");
  return user;
}

async function requireStaff() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "staff")) throw new Error("Bạn không có quyền xử lý khiếu nại.");
  return user;
}

async function mapClaims(db: ReturnType<typeof createAdminClient>, claims: DbClaim[]): Promise<QualityClaim[]> {
  if (!claims.length) return [];
  const orderIds = [...new Set(claims.map((claim) => claim.order_id))];
  const customerIds = [...new Set(claims.map((claim) => claim.customer_id))];
  const [{ data: orders, error: orderError }, { data: customers, error: customerError }] = await Promise.all([
    db.from("print_orders").select("id, order_code, delivered_at, total_amount").in("id", orderIds),
    db.from("customers").select("id, account_id, customer_name, phone").in("id", customerIds),
  ]);
  if (orderError || customerError) throw new Error("Không tải được thông tin đơn của khiếu nại.");
  const orderById = new Map(((orders ?? []) as DbOrder[]).map((order) => [order.id, order]));
  const customerById = new Map(((customers ?? []) as DbCustomer[]).map((customer) => [customer.id, customer]));
  return claims.flatMap((claim) => {
    const order = orderById.get(claim.order_id);
    const customer = customerById.get(claim.customer_id);
    if (!order || !customer) return [];
    const createdAt = claim.created_at;
    const cause = claim.cause ? causeFromDb[claim.cause] : undefined;
    const resolution = claim.resolution_type ? resolutionFromDb[claim.resolution_type] : undefined;
    return [{
      id: claim.claim_code,
      order: order.order_code,
      ownerId: customer.account_id ?? "",
      customer: customer.customer_name,
      phone: customer.phone,
      description: claim.description,
      defectQty: claim.defect_qty,
      cause,
      resolution,
      paidAmount: Number(order.total_amount),
      status: statusFromDb[claim.status],
      handler: claim.decided_by ? "Đang được xử lý" : "Chưa phân công",
      time: stamp(createdAt),
      createdAt,
      deliveredAt: order.delivered_at ?? "",
      isOverdue: claim.is_overdue_submission,
      ...(claim.reprint_order_id ? { reprintOrder: claim.reprint_order_id } : {}),
    } satisfies QualityClaim];
  });
}

export async function listOwnQualityClaims(accountId: string) {
  const user = await requireCustomer(accountId);
  const db = createAdminClient();
  const { data: customer, error: customerError } = await db.from("customers").select("id").eq("account_id", user.id).maybeSingle();
  if (customerError) throw new Error("Không tải được hồ sơ khách hàng.");
  if (!customer) return [] as QualityClaim[];
  const { data, error } = await db.from("quality_claims").select("*").eq("customer_id", customer.id).order("created_at", { ascending: false });
  if (error) throw new Error("Không tải được khiếu nại của bạn.");
  return mapClaims(db, (data ?? []) as DbClaim[]);
}

export async function listQualityClaimsForStaff() {
  await requireStaff();
  const db = createAdminClient();
  const { data, error } = await db.from("quality_claims").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error("Không tải được danh sách khiếu nại.");
  return mapClaims(db, (data ?? []) as DbClaim[]);
}

export async function listDeliveredOrdersForStaff(): Promise<TrackedOrder[]> {
  await requireStaff();
  const db = createAdminClient();
  const { data: orderData, error: orderError } = await db.from("print_orders")
    .select("id, order_code, status, total_amount, due_at, created_at, updated_at, completed_at, delivered_at, customer_id, channel")
    .eq("status", "delivered")
    .order("delivered_at", { ascending: false })
    .limit(200);
  if (orderError) throw new Error("Không tải được đơn đã giao.");
  const orders = (orderData ?? []) as Array<{
    id: string; order_code: string; status: string; total_amount: number | string; due_at: string | null;
    created_at: string; updated_at: string; completed_at: string | null; delivered_at: string | null;
    customer_id: string; channel: "online" | "counter";
  }>;
  if (!orders.length) return [];
  const { data: customerData, error: customerError } = await db.from("customers").select("id, account_id, customer_name, phone").in("id", [...new Set(orders.map((order) => order.customer_id))]);
  if (customerError) throw new Error("Không tải được khách hàng của đơn.");
  const customers = new Map(((customerData ?? []) as DbCustomer[]).map((customer) => [customer.id, customer]));
  return orders.flatMap((order) => {
    const customer = customers.get(order.customer_id);
    if (!customer) return [];
    return [{
      code: order.order_code,
      ownerId: customer.account_id ?? "guest",
      source: order.channel === "counter" ? "counter" as const : "remote" as const,
      phone: customer.phone,
      customer: customer.customer_name,
      title: `Đơn in ${order.order_code}`,
      step: 5,
      eta: order.due_at ?? "Chưa có thời gian hẹn",
      receive: "Nhận tại quầy",
      total: Number(order.total_amount),
      deliveredAt: order.delivered_at ?? undefined,
      readyAt: order.completed_at ?? undefined,
      times: [order.created_at, order.delivered_at].filter((value): value is string => Boolean(value)),
    }];
  });
}

export async function submitQualityClaim(input: { accountId: string; orderCode: string; description: string; defectQty: number }) {
  const user = await requireCustomer(input.accountId);
  const description = input.description.trim();
  if (description.length < 5 || !Number.isSafeInteger(input.defectQty) || input.defectQty < 1) throw new Error("Mô tả lỗi phải có ít nhất 5 ký tự và số lượng lỗi phải lớn hơn 0.");
  const db = createAdminClient();
  const [{ data: customer, error: customerError }, { data: order, error: orderError }] = await Promise.all([
    db.from("customers").select("id").eq("account_id", user.id).maybeSingle(),
    db.from("print_orders").select("id, customer_id, delivered_at").eq("order_code", input.orderCode.trim().toUpperCase()).maybeSingle(),
  ]);
  if (customerError || !customer) throw new Error("Không tìm thấy hồ sơ khách hàng.");
  if (orderError || !order || order.customer_id !== customer.id) throw new Error("Đơn hàng không thuộc tài khoản này.");
  if (!order.delivered_at) throw new Error("Chỉ tiếp nhận khiếu nại cho đơn đã giao.");
  const age = Date.now() - new Date(order.delivered_at).getTime();
  if (!Number.isFinite(age) || age < 0 || age > 48 * 60 * 60 * 1000) throw new Error("Đã quá thời hạn khiếu nại 48 giờ.");
  const claimCode = `KN-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const { data, error } = await db.from("quality_claims").insert({
    claim_code: claimCode,
    order_id: order.id,
    customer_id: customer.id,
    description,
    defect_qty: input.defectQty,
    response_due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    status: "open",
    is_overdue_submission: false,
  }).select("*").single();
  if (error || !data) throw new Error("Không lưu được khiếu nại.");
  return claimCode;
}

export async function createStaffQualityClaim(input: { orderCode: string; description: string; defectQty: number; cause: ClaimCause }) {
  const actor = await requireStaff();
  const description = input.description.trim();
  if (description.length < 5 || !Number.isSafeInteger(input.defectQty) || input.defectQty < 1) throw new Error("Mô tả lỗi phải có ít nhất 5 ký tự và số lượng lỗi phải lớn hơn 0.");
  const db = createAdminClient();
  const { data: order, error: orderError } = await db.from("print_orders").select("id, customer_id, delivered_at").eq("order_code", input.orderCode.trim().toUpperCase()).maybeSingle();
  if (orderError || !order) throw new Error("Không tìm thấy đơn hàng.");
  if (!order.delivered_at) throw new Error("Chỉ tiếp nhận khiếu nại cho đơn đã giao.");
  const age = Date.now() - new Date(order.delivered_at).getTime();
  const overdue = !Number.isFinite(age) || age < 0 || age > 48 * 60 * 60 * 1000;
  if (overdue && actor.role !== "admin") throw new Error("Đã quá hạn 48 giờ; chỉ Admin được tiếp nhận ngoại lệ.");
  const claimCode = `KN-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const { error } = await db.from("quality_claims").insert({
    claim_code: claimCode,
    order_id: order.id,
    customer_id: order.customer_id,
    description,
    defect_qty: input.defectQty,
    cause: causeToDb[input.cause],
    response_due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    status: "open",
    is_overdue_submission: overdue,
  });
  if (error) throw new Error("Không ghi được khiếu nại.");
  return claimCode;
}

export async function setQualityClaimCause(claimCode: string, cause: ClaimCause) {
  await requireStaff();
  const db = createAdminClient();
  const { error } = await db.from("quality_claims").update({ cause: causeToDb[cause], status: "assessing" }).eq("claim_code", claimCode).in("status", ["open", "assessing"]);
  if (error) throw new Error("Không cập nhật được nguyên nhân khiếu nại.");
}

export async function decideQualityClaim(input: {
  claimCode: string;
  cause: ClaimCause;
  resolution: ClaimResolution;
  refundAmount?: number;
  reprintOrderId?: string;
}) {
  const actor = await requireStaff();
  if (input.resolution === "refund") throw new Error("Hoàn tiền thật cần PaymentService và schema pricing #14; chưa ghi nhận quyết định để tránh lệch công nợ.");
  if ((input.resolution === "reprintFree" || input.resolution === "reprintPaid") && !input.reprintOrderId) {
    throw new Error("Tạo đơn in lại cần schema print_files/print_configs #13 và hàng đợi #15; khi chưa có, khiếu nại vẫn được giữ mở.");
  }
  const db = createAdminClient();
  const { data: claim, error: readError } = await db.from("quality_claims").select("id, customer_id, order_id, status").eq("claim_code", input.claimCode).maybeSingle();
  if (readError || !claim) throw new Error("Không tìm thấy khiếu nại.");
  const { error: customerError } = await db.from("customers").select("id").eq("id", claim.customer_id).maybeSingle();
  if (customerError) throw new Error("Không tải được khách hàng.");
  const patch = {
    cause: causeToDb[input.cause],
    resolution_type: resolutionToDb[input.resolution],
    resolution: input.resolution,
    status: "closed",
    decided_by: actor.id,
    decided_at: new Date().toISOString(),
    closed_at: new Date().toISOString(),
    ...(input.reprintOrderId ? { reprint_order_id: input.reprintOrderId } : {}),
  };
  const { data: updated, error } = await db.from("quality_claims").update(patch).eq("id", claim.id).in("status", ["open", "assessing", "pending_admin"]).select("id").maybeSingle();
  if (error || !updated) throw new Error("Khiếu nại đã được xử lý hoặc không thể cập nhật.");
  return { escalated: false };
}

export async function incidentDocuments(code: string) {
  await requireStaff();
  const db = createAdminClient();
  const { data: incident } = await db.from("print_incidents").select("id").eq("incident_code", code.trim().toUpperCase()).maybeSingle();
  if (!incident) return [];
  const { data, error } = await db.from("incident_impacts")
    .select("progress_id, completed_qty_at_interruption, print_progresses(progress_code, print_orders(order_code))")
    .eq("incident_id", incident.id).gt("completed_qty_at_interruption", 0);
  if (error) throw new Error("Không tải được các phiên in.");
  return (data ?? []).map((row) => {
    const p = row.print_progresses as unknown as { progress_code: string; print_orders: { order_code: string } };
    return { incident: String(incident.id), progress: String(row.progress_id), label: p.print_orders.order_code + " · " + p.progress_code, max: Number(row.completed_qty_at_interruption) };
  });
}

export async function reprintIncident(incident: string, progress: string, qty: number) {
  const actor = await requireStaff();
  if (!Number.isSafeInteger(qty) || qty < 1) throw new Error("Số bản không hợp lệ.");
  const { data, error } = await createAdminClient().rpc("reprint_incident", {
    p_incident: incident, p_progress: progress, p_qty: qty, p_actor: actor.id,
  });
  if (error || !data) throw new Error("Không tạo được đơn in lại.");
  return String(data);
}
