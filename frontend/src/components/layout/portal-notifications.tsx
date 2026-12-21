"use client";

import { Bell, CheckCheck, ClipboardCheck, ListOrdered, PackageCheck, Printer, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { isLive } from "@/lib/mock-config";
import { markNotificationsRead, seedNotification, subscribeDelivery, getDeliveryState, getServerDeliveryState } from "@/modules/delivery/services";
import { normalizePhone, trackedOrders, trackingSteps } from "@/modules/orders/services";
import { fetchCustomerNotifications, markLiveNotificationsRead, subscribeCustomerNotifications } from "@/modules/delivery/services/live-notifications";
import type { DeliveryNotification } from "@/modules/delivery/services";

const stepIcon: LucideIcon[] = [ClipboardCheck, Wallet, ListOrdered, Printer, PackageCheck, CheckCheck];

/** Chuông thông báo nhận sự kiện trạng thái và nhắc nhận đơn từ kho giao nhận. */
export function PortalNotifications({ userId, phone }: { userId: string; phone?: string }) {
  const delivery = useSyncExternalStore(subscribeDelivery, getDeliveryState, getServerDeliveryState);
  const [open, setOpen] = useState(false);
  const live = isLive("delivery");
  const [liveNotices, setLiveNotices] = useState<DeliveryNotification[]>([]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!live) return;
    let closed = false;
    let subscribed = false;
    let unsubscribe: () => void = () => {};
    const refresh = async () => {
      try {
        const result = await fetchCustomerNotifications(userId);
        if (closed) return;
        setLiveNotices(result.notifications);
        if (!subscribed && result.customerId) {
          subscribed = true;
          unsubscribe = subscribeCustomerNotifications(result.customerId, () => { void refresh(); });
        }
      } catch {
        if (!closed) setLiveNotices([]);
      }
    };
    void refresh();
    return () => { closed = true; unsubscribe(); };
  }, [live, userId]);

  const notices = useMemo(
    () => (live ? liveNotices : delivery.notifications)
      .filter((notice) => notice.ownerId === userId || (phone && notice.phone && normalizePhone(notice.phone) === normalizePhone(phone)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12),
    [delivery.notifications, live, liveNotices, phone, userId],
  );
  const unread = notices.filter((notice) => !notice.readAt).length;

  useEffect(() => {
    if (live) return;
    for (const order of trackedOrders) {
      if (order.ownerId !== userId && !(phone && normalizePhone(order.phone ?? "") === normalizePhone(phone))) continue;
      seedNotification({
        eventKey: `seed:order:${order.code}:step:${order.step}`,
        ownerId: order.ownerId,
        phone: order.phone,
        orderCode: order.code,
        type: "order_status",
        title: `Đơn chuyển sang ${trackingSteps[order.step]}`,
        content: order.title,
        step: order.step,
      });
    }
  }, [live, phone, userId]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAllRead = () => {
    if (live) {
      const keys = notices.filter((notice) => !notice.readAt).map((notice) => notice.eventKey);
      void markLiveNotificationsRead(keys).then(() => {
        const now = new Date().toISOString();
        setLiveNotices((current) => current.map((notice) => keys.includes(notice.eventKey) ? { ...notice, readAt: now } : notice));
      });
      return;
    }
    const byOwner = new Map<string, string[]>();
    for (const notice of notices) {
      if (notice.readAt) continue;
      byOwner.set(notice.ownerId, [...(byOwner.get(notice.ownerId) ?? []), notice.eventKey]);
    }
    byOwner.forEach((eventKeys, ownerId) => markNotificationsRead(eventKeys, ownerId));
  };

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={unread ? `Thông báo (${unread} chưa đọc)` : "Thông báo"}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="relative grid size-9 place-items-center rounded-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-red-600 ring-2 ring-card" />}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl bg-popover p-2 shadow-lg ring-1 ring-foreground/10">
          <div className="flex items-center justify-between px-2 py-1.5">
            <h2 className="text-sm font-semibold">Thông báo</h2>
            <button
              type="button"
              disabled={unread === 0}
              onClick={markAllRead}
              className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>
          <ul>
            {notices.map((notice) => {
              const Icon = stepIcon[Math.min(notice.step ?? 0, stepIcon.length - 1)] ?? Bell;
              const isRead = Boolean(notice.readAt);
              return (
                <li key={notice.eventKey}>
                  <Link
                    href={notice.type === "claim_update" ? "/order/account" : notice.orderCode ? "/order/tracking" : "/order/support"}
                    onClick={() => {
                      if (live) {
                        void markLiveNotificationsRead([notice.eventKey]).then(() => {
                          setLiveNotices((current) => current.map((item) => item.eventKey === notice.eventKey ? { ...item, readAt: new Date().toISOString() } : item));
                        });
                      } else markNotificationsRead([notice.eventKey], notice.ownerId);
                      setOpen(false);
                    }}
                    className={cn("flex gap-3 rounded-lg px-2 py-2.5 hover:bg-primary/5", isRead && "opacity-60")}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className={cn("block", !isRead && "font-medium")}>{notice.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{notice.content}</span>
                      <time className="text-xs text-muted-foreground tabular-nums" dateTime={notice.createdAt}>
                        {new Date(notice.createdAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
                      </time>
                    </span>
                  </Link>
                </li>
              );
            })}
            {notices.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted-foreground">Chưa có thông báo nào.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
