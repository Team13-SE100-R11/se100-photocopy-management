"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { TrackedOrder } from "./tracking-mock";

type OrderRecord = {
  id: string;
  order_code: string;
  status: string;
  total_amount: number | string;
  due_at: string | null;
  completed_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
  updated_at: string;
};

const stepByStatus: Record<string, number> = {
  pending: 0,
  quoted: 1,
  confirmed: 1,
  queued: 2,
  printing: 3,
  completed: 4,
  delivered: 5,
  cancelled: 0,
};

function toTrackedOrder(row: OrderRecord, phone?: string): TrackedOrder {
  const step = stepByStatus[row.status] ?? 0;
  const completedAt = row.completed_at ?? (step === 4 ? row.updated_at : undefined);
  const deliveredAt = row.delivered_at ?? (step === 5 ? row.updated_at : undefined);
  const created = new Date(row.created_at);
  const updated = new Date(row.updated_at);
  const times = [created, ...(step > 0 ? [updated] : [])].map((date) => {
    const parts = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
    const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
    return `${value("day")}/${value("month")} ${value("hour")}:${value("minute")}`;
  });
  return {
    code: row.order_code,
    ownerId: "authenticated-customer",
    source: "remote",
    phone,
    title: `Đơn in ${row.order_code}`,
    step,
    eta: row.due_at ? new Date(row.due_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa có thời gian hẹn",
    receive: "Nhận tại quầy Chi nhánh Trung tâm",
    total: Number(row.total_amount),
    times,
    readyAt: completedAt ?? undefined,
    deliveredAt: deliveredAt ?? undefined,
  };
}

export async function fetchCustomerOrders(accountId: string, phone?: string): Promise<{ customerId: string; orders: TrackedOrder[] }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Chưa cấu hình kết nối Supabase.");
  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("id")
    .eq("account_id", accountId)
    .maybeSingle();
  if (customerError) throw new Error("Không tải được hồ sơ khách hàng.");
  if (!customer) return { customerId: "", orders: [] };
  const { data, error } = await supabase
    .from("print_orders")
    .select("id, order_code, status, total_amount, due_at, created_at, updated_at, completed_at, delivered_at")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Không tải được lịch sử đơn hàng.");
  const rows = (data ?? []) as unknown as OrderRecord[];
  return { customerId: customer.id, orders: rows.map((row) => toTrackedOrder(row, phone)) };
}

export function subscribeCustomerOrders(customerId: string, onChange: () => void) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !customerId) return () => undefined;
  const channel = supabase
    .channel(`customer-orders:${customerId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "print_orders", filter: `customer_id=eq.${customerId}` }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function lookupGuestOrder(orderCode: string, phone: string): Promise<TrackedOrder | null> {
  const response = await fetch("/api/orders/lookup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ orderCode, phone }),
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Không tra cứu được đơn lúc này. Vui lòng thử lại.");
  return await response.json() as TrackedOrder;
}

export { toTrackedOrder };
