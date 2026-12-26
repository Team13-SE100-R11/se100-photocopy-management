"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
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


type Inbox = {
  owner: string;
  recipient: string;
  notifications: DeliveryNotification[];
  unread: number;
};

export function useLiveNotifications(accountId: string | undefined, customer: boolean) {
  const [inbox, setInbox] = useState<Inbox>();
  const [failed, setFailed] = useState(false);
  const reload = useRef<(() => void) | null>(null);
  const field = customer ? "customer_id" : "recipient_account_id";
  const current = inbox?.owner === accountId ? inbox : undefined;

  useEffect(() => {
    if (!accountId) return;
    let closed = false;
    let subscribed = false;
    let generation = 0;
    let unsubscribe = () => {};
    const refresh = async () => {
      const request = ++generation;
      try {
        const db = createClient();
        let recipient = accountId;
        if (customer) {
          const profile = await db.from("customers").select("id").eq("account_id", accountId).single();
          if (profile.error || !profile.data) throw new Error("Không tải được hồ sơ.");
          recipient = profile.data.id;
        }
        if (closed || request !== generation) return;
        if (!subscribed) {
          // Staff can reach Realtime before the first authenticated database query.
          await db.realtime.setAuth();
          if (closed || request !== generation) return;
          const channel = db.channel(`notifications:${field}:${recipient}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `${field}=eq.${recipient}` }, refresh)
            .subscribe((status: string) => { if (status === "SUBSCRIBED") void refresh(); });
          subscribed = true;
          unsubscribe = () => { void db.removeChannel(channel); };
        }
        const [page, count] = await Promise.all([
          db.from("notifications")
            .select("id, event_key, notification_type, title, content, created_at, read_at, order:print_orders(order_code)")
            .eq(field, recipient).order("created_at", { ascending: false }).limit(50),
          db.from("notifications").select("id", { count: "exact", head: true }).eq(field, recipient).eq("is_read", false),
        ]);
        if (page.error || count.error) throw new Error("Không tải được thông báo.");
        if (closed || request !== generation) return;
        const rows = (page.data ?? []) as unknown as NotificationRow[];
        setInbox({ owner: accountId, recipient, notifications: rows.map(row => mapRow(row, accountId)), unread: count.count ?? 0 });
        setFailed(false);
      } catch {
        if (!closed && request === generation) setFailed(true);
      }
    };
    reload.current = refresh;
    void refresh();
    window.addEventListener("online", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      closed = true;
      reload.current = null;
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
      unsubscribe();
    };
  }, [accountId, customer, field]);

  const markRead = async (eventKey?: string) => {
    if (!current) return;
    try {
      let query = createClient().from("notifications").update({ is_read: true })
        .eq(field, current.recipient).eq("is_read", false);
      if (eventKey) query = query.eq("event_key", eventKey);
      const { error } = await query;
      if (error) throw error;
      reload.current?.();
    } catch {
      setFailed(true);
    }
  };
  return { notifications: current?.notifications ?? [], unread: current?.unread ?? 0, markRead, failed };
}
