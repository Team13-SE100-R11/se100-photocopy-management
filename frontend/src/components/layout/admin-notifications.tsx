"use client";

import { AlertTriangle, Bell, Boxes, ClipboardList, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { StaffRole } from "./nav-config";
import { isLive } from "@/lib/mock-config";
import { fetchAccountNotifications, markLiveNotificationsRead, subscribeAccountNotifications } from "@/modules/delivery/services/live-notifications";
import type { DeliveryNotification } from "@/modules/delivery/services";

interface Notice {
  id: string;
  icon: LucideIcon;
  text: string;
  time: string;
  href: string;
  tone: string;
}

// Thông báo mẫu, khớp với dữ liệu mẫu của các trang – thay bằng nguồn thật khi nối Supabase.
const noticesFor = (role: StaffRole): Notice[] => {
  const base = `/${role}`;
  const common: Notice[] = [
    { id: "printer", icon: AlertTriangle, text: "MI-02 Photocopy đen trắng: Kẹt giấy khay 2, NV. Hùng đang xử lý", time: "09:30", href: `${base}/printing`, tone: "bg-red-100 text-red-700" },
    { id: "web", icon: ClipboardList, text: "Đơn online DH-250524-012 đang chờ kiểm tra", time: "09:12", href: `${base}/orders`, tone: "bg-primary/10 text-primary" },
    { id: "pay", icon: Wallet, text: "Đơn DH-250524-581 chưa thanh toán (485.000đ)", time: "08:55", href: role === "admin" ? "/admin/inventory" : "/staff/payments", tone: "bg-amber-100 text-amber-800" },
  ];
  // Kho vật tư chỉ dành cho quản trị viên
  return role === "admin"
    ? [{ id: "stock", icon: Boxes, text: "Giấy A4 Double A 80gsm chỉ còn 4 ram – cần nhập gấp", time: "09:42", href: "/admin/inventory", tone: "bg-red-100 text-red-700" }, ...common]
    : common;
};

export function AdminNotifications({ role, userId }: { role: StaffRole; userId?: string }) {
  const mockNotices = noticesFor(role);
  const [liveNotices, setLiveNotices] = useState<DeliveryNotification[]>([]);
  const live = isLive("delivery") && Boolean(userId);
  useEffect(() => {
    if (!live || !userId) return;
    let closed = false;
    let subscribed = false;
    let unsubscribe: () => void = () => {};
    const refresh = async () => {
      try {
        const notices = await fetchAccountNotifications(userId);
        if (closed) return;
        setLiveNotices(notices);
        if (!subscribed) {
          subscribed = true;
          unsubscribe = subscribeAccountNotifications(userId, () => { void refresh(); });
        }
      } catch {
        if (!closed) setLiveNotices([]);
      }
    };
    void refresh();
    return () => { closed = true; unsubscribe(); };
  }, [live, userId]);
  const notices: Notice[] = live
    ? liveNotices.map((notice) => ({
        id: notice.eventKey,
        icon: notice.type === "incident_delay" ? AlertTriangle : notice.type === "care_reply" ? ClipboardList : Wallet,
        text: `${notice.title}: ${notice.content}`,
        time: new Date(notice.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        href: notice.orderCode ? `/${role}/orders` : `/${role}/care`,
        tone: notice.type === "incident_delay" ? "bg-red-100 text-red-700" : "bg-primary/10 text-primary",
      }))
    : mockNotices;
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const unread = live ? liveNotices.filter((notice) => !notice.readAt).length : notices.filter((n) => !read.includes(n.id)).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={unread ? `Thông báo (${unread} chưa đọc)` : "Thông báo"}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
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
              onClick={() => {
                if (live) {
                  const keys = liveNotices.filter((notice) => !notice.readAt).map((notice) => notice.eventKey);
                  void markLiveNotificationsRead(keys).then(() => setLiveNotices((current) => current.map((notice) => ({ ...notice, readAt: notice.readAt ?? new Date().toISOString() }))));
                } else setRead(notices.map((n) => n.id));
              }}
              className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>
          <ul>
            {notices.map((n) => {
              const isRead = live ? Boolean(liveNotices.find((notice) => notice.eventKey === n.id)?.readAt) : read.includes(n.id);
              return (
                <li key={n.id}>
                  <Link
                    href={n.href}
                    onClick={() => {
                      if (live) {
                        void markLiveNotificationsRead([n.id]).then(() => setLiveNotices((current) => current.map((notice) => notice.eventKey === n.id ? { ...notice, readAt: new Date().toISOString() } : notice)));
                      } else setRead((r) => (r.includes(n.id) ? r : [...r, n.id]));
                      setOpen(false);
                    }}
                    className={cn("flex gap-3 rounded-lg px-2 py-2.5 hover:bg-primary/5", isRead && "opacity-60")}
                  >
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", n.tone)}>
                      <n.icon className="size-4" />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className={cn("block", !isRead && "font-medium")}>{n.text}</span>
                      <span className="text-xs text-muted-foreground">Hôm nay, {n.time}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
