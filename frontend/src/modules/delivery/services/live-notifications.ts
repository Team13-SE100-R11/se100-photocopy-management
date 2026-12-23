"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DeliveryNotification } from "./delivery-store";

type NotificationRow = {
  id: string;
  event_key: string;
  notification_type: DeliveryNotification["type"];
  title: string;
  content: string;
  created_at: string;
  read_at: string | null;
  order?: { order_code?: string } | { order_code?: string }[] | null;
};

function mapRow(row: NotificationRow, ownerId: string): DeliveryNotification {
  const order = Array.isArray(row.order) ? row.order[0] : row.order;
  return {
    id: row.id,
    eventKey: row.event_key,
    ownerId,
    orderCode: order?.order_code,
    type: row.notification_type,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    readAt: row.read_at ?? undefined,
  };
}

export async function fetchCustomerNotifications(accountId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: customer, error: customerError } = await supabase.from("customers").select("id").eq("account_id", accountId).maybeSingle();
  if (customerError) throw customerError;
  if (!customer) return { customerId: "", notifications: [] as DeliveryNotification[] };
  const { data, error } = await supabase.from("notifications")
    .select("id, event_key, notification_type, title, content, created_at, read_at, order:print_orders(order_code)")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return { customerId: customer.id, notifications: ((data ?? []) as unknown as NotificationRow[]).map((row) => mapRow(row, accountId)) };
}

export async function fetchAccountNotifications(accountId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.from("notifications")
    .select("id, event_key, notification_type, title, content, created_at, read_at, order:print_orders(order_code)")
    .eq("recipient_account_id", accountId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data ?? []) as unknown as NotificationRow[]).map((row) => mapRow(row, accountId));
}

export function subscribeCustomerNotifications(customerId: string, onChange: () => void) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !customerId) return () => {};
  const channel = supabase.channel(`customer-notices:${customerId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `customer_id=eq.${customerId}` }, onChange)
    .subscribe((status: string) => { if (status === "SUBSCRIBED") onChange(); });
  return () => { void supabase.removeChannel(channel); };
}

export function subscribeAccountNotifications(accountId: string, onChange: () => void) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !accountId) return () => {};
  const channel = supabase.channel(`account-notices:${accountId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `recipient_account_id=eq.${accountId}` }, onChange)
    .subscribe((status: string) => { if (status === "SUBSCRIBED") onChange(); });
  return () => { void supabase.removeChannel(channel); };
}

export async function markLiveNotificationsRead(eventKeys: string[]) {
  if (!eventKeys.length) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const now = new Date().toISOString();
  const { error } = await supabase.from("notifications").update({ is_read: true, read_at: now }).in("event_key", eventKeys).eq("is_read", false);
  if (error) throw error;
}
