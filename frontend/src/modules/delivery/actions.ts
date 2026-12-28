"use server";

import { requirePermission } from "@/lib/action-auth";
import { isLive } from "@/lib/mock-config";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PickupContactLog } from "./services/delivery-store";
import { act, dbErrorMessage, UserError, type ActionResult } from "@/lib/action-result";

type DbOrder = {
  id: string;
  order_code: string;
  status: string;
  total_amount: number | string;
  due_at: string | null;
  completed_at: string | null;
  delivered_at: string | null;
  abandoned_at: string | null;
  created_at: string;
  updated_at: string;
  customer_id: string;
  channel: "online" | "counter";
};
type DbCustomer = { id: string; account_id: string | null; customer_name: string; phone: string; no_show_count: number };
type DbContact = {
  id: string;
  order_id: string;
  action_type: string;
  attempt_no: number;
  contact_result: string | null;
  rescheduled_pickup_at: string | null;
  note: string | null;
  acted_by: string | null;
  created_at: string;
};

async function requireDeliveryStaff(adminOnly = false) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "staff" && user.role !== "admin") || (adminOnly && user.role !== "admin")) {
    throw new UserError(adminOnly ? "Chỉ Admin được xác nhận đơn bỏ." : "Bạn không có quyền thao tác giao nhận.");
  }
  await requirePermission("delivery.manage");
  return user;
}

const stepByStatus: Record<string, number> = { pending: 0, quoted: 1, confirmed: 1, queued: 2, printing: 3, completed: 4, delivered: 5, cancelled: 0 };
const toResult: Record<string, PickupContactLog["result"]> = {
  reached: "reached", no_answer: "no_answer", rescheduled: "rescheduled", confirmed_pickup: "confirmed_pickup", abandoned: "no_answer",
};

export async function listPickupFollowupsForStaff() {
  return act("listPickupFollowupsForStaff", async () => {
    await requireDeliveryStaff();
    const db = createAdminClient();
    const { data: orderData, error: orderError } = await db.from("print_orders")
      .select("id, order_code, status, total_amount, due_at, completed_at, delivered_at, abandoned_at, created_at, updated_at, customer_id, channel")
      .eq("status", "completed")
      .is("abandoned_at", null)
      .is("delivered_at", null)
      .order("completed_at", { ascending: true })
      .limit(300);
    if (orderError) throw new UserError("Không tải được đơn chờ nhận.");
    const orders = (orderData ?? []) as DbOrder[];
    const orderIds = orders.map((order) => order.id);
    if (!orderIds.length) return { orders: [], contacts: [] as PickupContactLog[] };
    const customerIds = [...new Set(orders.map((order) => order.customer_id))];
    const [{ data: customerData, error: customerError }, { data: contactData, error: contactError }] = await Promise.all([
      db.from("customers").select("id, account_id, customer_name, phone, no_show_count").in("id", customerIds),
      db.from("delivery_contact_logs").select("id, order_id, action_type, attempt_no, contact_result, rescheduled_pickup_at, note, acted_by, created_at").eq("action_type", "staff_contact").in("order_id", orderIds).order("created_at", { ascending: false }).limit(500),
    ]);
    if (customerError || contactError) throw new UserError("Không tải được khách hàng hoặc lịch sử liên hệ.");
    const customers = new Map(((customerData ?? []) as DbCustomer[]).map((customer) => [customer.id, customer]));
    const codeByOrderId = new Map(orders.map((order) => [order.id, order.order_code]));
    const mappedOrders = orders.flatMap((order) => {
      const customer = customers.get(order.customer_id);
      if (!customer) return [];
      const dates = [order.created_at, order.completed_at].filter((date): date is string => Boolean(date));
      return [{
        code: order.order_code,
        ownerId: customer.account_id ?? "guest",
        source: order.channel === "counter" ? "counter" as const : "remote" as const,
        phone: customer.phone,
        title: `Đơn in ${order.order_code}`,
        step: stepByStatus[order.status] ?? 0,
        eta: order.due_at ?? "Chưa có thời gian hẹn",
        receive: "Nhận tại quầy",
        total: Number(order.total_amount),
        readyAt: order.completed_at ?? undefined,
        dueAt: order.due_at ?? undefined,
        deliveredAt: order.delivered_at ?? undefined,
        abandonedAt: order.abandoned_at ?? undefined,
        customer: customer.customer_name,
        noShowCount: customer.no_show_count,
        times: dates,
      }];
    });
    const contacts = ((contactData ?? []) as DbContact[]).map((contact): PickupContactLog => ({
      id: contact.id,
      orderCode: codeByOrderId.get(contact.order_id) ?? "",
      attempt: contact.attempt_no,
      result: toResult[contact.contact_result ?? "no_answer"] ?? "no_answer",
      note: contact.note ?? "",
      rescheduledAt: contact.rescheduled_pickup_at ?? undefined,
      actedBy: contact.acted_by ?? "Tác vụ hệ thống",
      createdAt: contact.created_at,
    }));
    return { orders: mappedOrders, contacts };
  });
}

export async function recordPickupContactForOrder(input: {
  orderCode: string;
  result: PickupContactLog["result"];
  note: string;
  rescheduledAt?: string;
  idempotencyKey: string;
}) {
  return act("recordPickupContactForOrder", async () => {
    const actor = await requireDeliveryStaff();
    const db = createAdminClient();
    const { data: order, error: orderError } = await db.from("print_orders").select("id, customer_id, status").eq("order_code", input.orderCode).maybeSingle();
    if (orderError || !order || order.status !== "completed") throw new UserError("Đơn không còn ở trạng thái chờ nhận.");
    if (input.result === "rescheduled" && (!input.rescheduledAt || new Date(input.rescheduledAt).getTime() <= Date.now())) throw new UserError("Thời gian hẹn lại phải ở tương lai.");
    const { error } = await db.rpc("record_pickup_contact", {
      p_order_id: order.id,
      p_actor_id: actor.id,
      p_contact_result: input.result,
      p_note: input.note.trim() || "Đã liên hệ khách nhắc nhận đơn.",
      p_rescheduled_at: input.result === "rescheduled" ? input.rescheduledAt : null,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw new UserError("Không lưu được lần liên hệ.");
  });
}

export async function confirmAbandonedOrderForAdmin(input: { orderCode: string; reason: string }) {
  return act("confirmAbandonedOrderForAdmin", async () => {
    const actor = await requireDeliveryStaff(true);
    const reason = input.reason.trim();
    if (reason.length < 5) throw new UserError("Lý do xác nhận bỏ đơn phải có ít nhất 5 ký tự.");
    const db = createAdminClient();
    const { data: order, error: readError } = await db.from("print_orders").select("id").eq("order_code", input.orderCode).maybeSingle();
    if (readError || !order) throw new UserError("Không tìm thấy đơn hàng.");
    const { data, error } = await db.rpc("confirm_abandoned_order", { p_order_id: order.id, p_actor_id: actor.id, p_reason: reason });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không xác nhận được đơn bỏ."));
    return data;
  });
}

export type CounterSummary = {
  due: number;
  items: { id: string; label: string; remaining: number }[];
};

async function counterStaff() {
  if (!isLive("pricing") || !isLive("delivery")) throw new UserError("Chưa bật giao nhận và thanh toán.");
  return requireDeliveryStaff();
}

export async function loadCounterSummary(orderId: string): Promise<ActionResult<CounterSummary | null>> {
  return act("loadCounterSummary", async () => {
    await counterStaff();
    const { data, error } = await createAdminClient().rpc("counter_delivery_summary", { p_order: orderId });
    if (error) throw new UserError("Không tải được phiếu giao.");
    return data;
  });
}

export async function submitCounterDelivery(input: {
  orderId: string;
  request: string;
  receiver: string;
  phone: string;
  expected: CounterSummary;
  quantities: Record<string, number>;
  cash: number;
}) {
  return act("submitCounterDelivery", async () => {
    const actor = await counterStaff();
    const items = Object.entries(input.quantities).filter(([, count]) => count > 0);
    const { data, error } = await createAdminClient().rpc("counter_delivery", {
      p_order: input.orderId,
      p_actor: actor.id,
      p_request: input.request,
      p_receiver: input.receiver.trim(),
      p_phone: input.phone.trim(),
      p_configs: items.map(([id]) => id),
      p_quantities: items.map(([, count]) => count),
      p_expected: input.expected,
      p_cash: input.cash,
    });
    if (error) {
      if (error.message.includes("Invalid receiver phone")) return { error: "Số điện thoại người nhận không hợp lệ." };
      return { error: "Không ghi được phiếu. Hãy tải lại để kiểm tra số tiền và số bản còn lại." };
    }
    return { receipt: data as string };
  });
}
