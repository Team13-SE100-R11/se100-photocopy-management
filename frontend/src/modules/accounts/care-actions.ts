"use server";

import { requirePermission } from "@/lib/action-auth";
import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeVietnamesePhone } from "@/lib/phone";
import type { CareChannel, CareInteraction, CareRequest, CareStatus } from "./services/care-store";
import { act, UserError } from "@/lib/action-result";

type DbCareRequest = {
  id: string;
  care_code: string;
  customer_id: string;
  order_id: string | null;
  order_code?: string | null;
  channel: "web" | "counter" | "phone" | "other";
  content: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  resolution: string | null;
  created_at: string;
  assigned_to: string | null;
};
type DbInteraction = { id: string; care_id: string; direction: "inbound" | "outbound" | "internal_note"; content: string; created_at: string };
type DbCustomer = { id: string; customer_name: string; phone: string };

const channelToDb: Record<CareChannel, DbCareRequest["channel"]> = { Web: "web", "Tại quầy": "counter", "Điện thoại": "phone" };
const channelFromDb: Record<DbCareRequest["channel"], CareChannel> = { web: "Web", counter: "Tại quầy", phone: "Điện thoại", other: "Web" };
const statusToDb: Record<CareStatus, DbCareRequest["status"]> = { new: "open", processing: "in_progress", closed: "closed" };
const statusFromDb: Record<DbCareRequest["status"], CareStatus> = { open: "new", in_progress: "processing", resolved: "closed", closed: "closed" };
const timeLabel = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
const careCode = () => "YC-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + randomBytes(3).toString("hex").toUpperCase();

function mapCareRequest(row: DbCareRequest, customer: DbCustomer | undefined, messages: DbInteraction[]): CareRequest {
  return {
    id: row.care_code,
    customer: customer?.customer_name ?? "Khách hàng",
    phone: customer?.phone ?? "",
    order: row.order_code ?? undefined,
    channel: channelFromDb[row.channel],
    content: row.content,
    status: statusFromDb[row.status],
    assignedTo: row.assigned_to ?? undefined,
    resolution: row.resolution ?? undefined,
    createdAt: timeLabel(row.created_at),
    interactions: messages.map((message): CareInteraction => ({
      id: message.id,
      time: timeLabel(message.created_at),
      actor: message.direction === "outbound" ? "Printora" : customer?.customer_name ?? "Khách hàng",
      direction: message.direction === "outbound" ? "out" : "in",
      content: message.content,
    })),
  };
}

async function loadMappedRequests(db: ReturnType<typeof createAdminClient>, query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new UserError("Không tải được yêu cầu hỗ trợ.");
  const requests = (data ?? []) as DbCareRequest[];
  const careIds = requests.map((item) => item.id);
  const customerIds = [...new Set(requests.map((item) => item.customer_id))];
  const orderIds = [...new Set(requests.map((item) => item.order_id).filter((id): id is string => Boolean(id)))];
  if (!careIds.length) return [] as CareRequest[];
  const [{ data: customers }, { data: messages, error: messageError }, { data: orders }] = await Promise.all([
    db.from("customers").select("id, customer_name, phone").in("id", customerIds),
    db.from("customer_care_interactions").select("id, care_id, direction, content, created_at").in("care_id", careIds).neq("direction", "internal_note").order("created_at", { ascending: true }),
    orderIds.length ? db.from("print_orders").select("id, order_code").in("id", orderIds) : Promise.resolve({ data: [] }),
  ]);
  if (messageError) throw new UserError("Không tải được lịch sử trao đổi.");
  const customerById = new Map(((customers ?? []) as DbCustomer[]).map((customer) => [customer.id, customer]));
  const orderCodeById = new Map(((orders ?? []) as Array<{ id: string; order_code: string }>).map((order) => [order.id, order.order_code]));
  const messagesByRequest = new Map<string, DbInteraction[]>();
  for (const message of (messages ?? []) as DbInteraction[]) messagesByRequest.set(message.care_id, [...(messagesByRequest.get(message.care_id) ?? []), message]);
  return requests.map((row) => mapCareRequest({ ...row, order_code: row.order_id ? orderCodeById.get(row.order_id) : undefined }, customerById.get(row.customer_id), messagesByRequest.get(row.id) ?? []));
}

async function currentStaff() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "staff")) throw new UserError("Bạn không có quyền xử lý yêu cầu hỗ trợ.");
  await requirePermission("care.manage");
  return user;
}

export async function listCareRequestsForStaff() {
  return act("listCareRequestsForStaff", async () => {
    await currentStaff();
    const admin = createAdminClient();
    return loadMappedRequests(admin, admin.from("customer_care_requests").select("id, care_code, customer_id, order_id, channel, content, status, resolution, created_at, assigned_to").order("created_at", { ascending: false }).limit(100));
  });
}

/** Hồ sơ của khách đang đăng nhập khi khách dùng chính số của mình; null thì xử lý như khách vãng lai. */
async function ownCustomerId(db: ReturnType<typeof createAdminClient>, phoneInput: string): Promise<string | null> {
  // Tắt đăng nhập thì người dùng là tài khoản mẫu, không có trong database
  const user = AUTH_ENABLED ? await getCurrentUser() : null;
  const phone = normalizeVietnamesePhone(phoneInput);
  if (user?.role !== "customer" || !phone) return null;
  const { data, error } = await db.from("customers").select("id").eq("account_id", user.id).eq("phone", phone).maybeSingle();
  if (error) throw new UserError("Không tải được hồ sơ khách hàng. Vui lòng thử lại.");
  return data?.id ?? null;
}

async function resolveCustomerAndOrder(db: ReturnType<typeof createAdminClient>, input: { name: string; phone: string; order?: string; customerId?: string | null }) {
  const phone = normalizeVietnamesePhone(input.phone);
  if (!phone || input.name.trim().length < 2) throw new UserError("Tên và số điện thoại chưa hợp lệ.");
  let customerId = input.customerId ?? null;
  if (!customerId) {
    const { data, error } = await db.rpc("upsert_guest_customer", {
      p_customer_name: input.name.trim(),
      p_phone: phone,
      p_email: null,
    });
    if (error || !data) throw new UserError("Không xác minh được hồ sơ khách hàng.");
    customerId = data as string;
  }
  let orderId: string | null = null;
  if (input.order?.trim()) {
    const { data: order } = await db.from("print_orders").select("id, customer_id").eq("order_code", input.order.trim().toUpperCase()).maybeSingle();
    if (!order || order.customer_id !== customerId) throw new UserError("Mã đơn không khớp với số điện thoại khách hàng.");
    orderId = order.id;
  }
  return { customerId, orderId, phone };
}

export async function createPublicCareRequest(input: { customer: string; phone: string; order?: string; content: string }) {
  return act("createPublicCareRequest", async () => {
    const name = input.customer.trim();
    const content = input.content.trim();
    if (name.length < 2 || content.length < 10) throw new UserError("Hãy nhập họ tên và nội dung hỗ trợ ít nhất 10 ký tự.");
    const db = createAdminClient();
    // upsert_guest_customer từ chối số chưa xác minh, nên khách đã đăng nhập dùng thẳng hồ sơ của mình
    const own = await ownCustomerId(db, input.phone);
    const { customerId, orderId, phone } = await resolveCustomerAndOrder(db, { name, phone: input.phone, order: input.order, customerId: own });
    const { data, error } = await db.from("customer_care_requests").insert({
      care_code: careCode(),
      customer_id: customerId,
      order_id: orderId,
      channel: "web",
      content,
      status: "open",
    }).select("id, care_code, customer_id, order_id, channel, content, status, resolution, created_at, assigned_to").single();
    if (error || !data) throw new UserError("Không lưu được yêu cầu hỗ trợ.");
    const { data: interaction, error: interactionError } = await db.from("customer_care_interactions").insert({ care_id: data.id, direction: "inbound", channel: "web", content }).select("id, care_id, direction, content, created_at").single();
    if (interactionError || !interaction) {
      await db.from("customer_care_requests").delete().eq("id", data.id);
      throw new UserError("Không lưu được nội dung ban đầu của yêu cầu.");
    }
    return mapCareRequest({ ...(data as DbCareRequest), order_code: input.order?.trim() || undefined }, { id: customerId, customer_name: name, phone }, [interaction as DbInteraction]);
  });
}

export async function listPublicCareRequests(input: { phone: string; ids: string[] }) {
  return act("listPublicCareRequests", async () => {
    if (!input.ids.length) return [] as CareRequest[];
    const phone = normalizeVietnamesePhone(input.phone);
    if (!phone) return [] as CareRequest[];
    const db = createAdminClient();
    const { data: customer } = await db.from("customers").select("id").eq("phone", phone).maybeSingle();
    if (!customer) return [] as CareRequest[];
    return loadMappedRequests(db, db.from("customer_care_requests").select("id, care_code, customer_id, order_id, channel, content, status, resolution, created_at, assigned_to").eq("customer_id", customer.id).in("care_code", input.ids).order("created_at", { ascending: false }));
  });
}

export async function listOwnCareRequests(accountId: string) {
  return act("listOwnCareRequests", async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "customer" || user.id !== accountId) throw new UserError("Bạn chỉ được xem yêu cầu hỗ trợ của tài khoản mình.");
    const supabase = await createClient();
    const { data: customer, error: customerError } = await supabase.from("customers").select("id, customer_name, phone").eq("account_id", user.id).maybeSingle();
    if (customerError || !customer) return [] as CareRequest[];
    const { data, error } = await supabase.from("customer_care_requests").select("id, care_code, customer_id, order_id, channel, content, status, resolution, created_at, assigned_to").eq("customer_id", customer.id).order("created_at", { ascending: false }).limit(50);
    if (error) throw new UserError("Không tải được yêu cầu hỗ trợ.");
    const requests = (data ?? []) as DbCareRequest[];
    const { data: interactions } = requests.length
      ? await supabase.from("customer_care_interactions").select("id, care_id, direction, content, created_at").in("care_id", requests.map((request) => request.id)).neq("direction", "internal_note").order("created_at", { ascending: true })
      : { data: [] };
    const byId = new Map<string, DbInteraction[]>();
    for (const interaction of (interactions ?? []) as DbInteraction[]) byId.set(interaction.care_id, [...(byId.get(interaction.care_id) ?? []), interaction]);
    const orderIds = [...new Set(requests.map((request) => request.order_id).filter((id): id is string => Boolean(id)))];
    const { data: orders } = orderIds.length ? await supabase.from("print_orders").select("id, order_code").in("id", orderIds) : { data: [] };
    const orderCodeById = new Map(((orders ?? []) as Array<{ id: string; order_code: string }>).map((order) => [order.id, order.order_code]));
    return requests.map((row) => mapCareRequest({ ...row, order_code: row.order_id ? orderCodeById.get(row.order_id) : undefined }, customer as DbCustomer, byId.get(row.id) ?? []));
  });
}

export async function createStaffCareRequest(input: { customer: string; phone: string; order?: string; channel: CareChannel; content: string }) {
  return act("createStaffCareRequest", async () => {
    const user = await currentStaff();
    if (input.content.trim().length < 5) throw new UserError("Nội dung yêu cầu phải có ít nhất 5 ký tự.");
    const db = createAdminClient();
    const { customerId, orderId, phone } = await resolveCustomerAndOrder(db, { name: input.customer, phone: input.phone, order: input.order });
    const { data, error } = await db.from("customer_care_requests").insert({
      care_code: careCode(),
      customer_id: customerId,
      order_id: orderId,
      channel: channelToDb[input.channel],
      content: input.content.trim(),
      status: "open",
      assigned_to: user.id,
      created_by: user.id,
    }).select("id, care_code, customer_id, order_id, channel, content, status, resolution, created_at, assigned_to").single();
    if (error || !data) throw new UserError("Không tạo được yêu cầu.");
    const { data: interaction, error: interactionError } = await db.from("customer_care_interactions").insert({ care_id: data.id, actor_id: user.id, direction: "inbound", channel: channelToDb[input.channel], content: input.content.trim() }).select("id, care_id, direction, content, created_at").single();
    if (interactionError || !interaction) {
      await db.from("customer_care_requests").delete().eq("id", data.id);
      throw new UserError("Không lưu được nội dung ban đầu của yêu cầu.");
    }
    return mapCareRequest({ ...(data as DbCareRequest), order_code: input.order?.trim() || undefined }, { id: customerId, customer_name: input.customer.trim(), phone }, [interaction as DbInteraction]);
  });
}

export async function updateStaffCareRequest(input: { careCode: string; status?: CareStatus; resolution?: string }) {
  return act("updateStaffCareRequest", async () => {
    const user = await currentStaff();
    const db = createAdminClient();
    const patch: Record<string, unknown> = {};
    if (input.status) patch.status = statusToDb[input.status];
    if (input.resolution !== undefined) {
      if (input.resolution.trim().length < 5) throw new UserError("Kết quả xử lý phải có ít nhất 5 ký tự.");
      patch.resolution = input.resolution.trim();
      patch.status = "closed";
      patch.closed_at = new Date().toISOString();
    }
    patch.assigned_to = user.id;
    const { data, error } = await db.from("customer_care_requests").update(patch).eq("care_code", input.careCode).select("id").maybeSingle();
    if (error || !data) throw new UserError("Không cập nhật được yêu cầu.");
  });
}

export async function replyToCareRequest(input: { careCode: string; content: string; direction?: "in" | "out" }) {
  return act("replyToCareRequest", async () => {
    const user = await currentStaff();
    const content = input.content.trim();
    if (content.length < 2) throw new UserError("Nội dung phản hồi quá ngắn.");
    const db = createAdminClient();
    const { data: care } = await db.from("customer_care_requests").select("id, customer_id, order_id, status").eq("care_code", input.careCode).maybeSingle();
    if (!care || care.status === "closed") throw new UserError("Không tìm thấy yêu cầu còn mở để phản hồi.");
    const direction = input.direction === "in" ? "inbound" : "outbound";
    const { data: interaction, error } = await db.from("customer_care_interactions").insert({
      care_id: care.id,
      actor_id: user.id,
      direction,
      channel: "web",
      content,
    }).select("id").single();
    if (error || !interaction) throw new UserError("Không lưu được phản hồi.");
  });
}
