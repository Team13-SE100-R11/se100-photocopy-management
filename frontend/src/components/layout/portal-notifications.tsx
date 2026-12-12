"use client";

import { Bell, CheckCheck, ClipboardCheck, ListOrdered, PackageCheck, Printer, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { orderRepository } from "@/modules/orders/repositories";
import { trackingSteps } from "@/modules/orders/services";

const stepIcon: LucideIcon[] = [ClipboardCheck, Wallet, ListOrdered, Printer, PackageCheck, CheckCheck];

/** Thông báo cho khách mỗi khi đơn đổi trạng thái (4.9.3), hiển thị trên web và trong danh sách này. */
export function PortalNotifications({ userId }: { userId: string }) {
  const notices = orderRepository
    .listTracked()
    .filter((o) => o.ownerId === userId && o.times?.length)
    .map((o) => ({ id: o.code, code: o.code, step: o.step, time: o.times![o.times!.length - 1], title: o.title }))
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, 6);
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const unread = notices.filter((n) => !read.includes(n.id)).length;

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
            <h2 className="text-sm font-semibold">Thông báo đơn hàng</h2>
            <button
              type="button"
              disabled={unread === 0}
              onClick={() => setRead(notices.map((n) => n.id))}
              className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>
          <ul>
            {notices.map((n) => {
              const Icon = stepIcon[n.step];
              const isRead = read.includes(n.id);
              return (
                <li key={n.id}>
                  <Link
                    href="/order/tracking"
                    onClick={() => {
                      setRead((r) => (r.includes(n.id) ? r : [...r, n.id]));
                      setOpen(false);
                    }}
                    className={cn("flex gap-3 rounded-lg px-2 py-2.5 hover:bg-primary/5", isRead && "opacity-60")}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className={cn("block", !isRead && "font-medium")}>
                        Đơn {n.code} chuyển sang &quot;{trackingSteps[n.step]}&quot;
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{n.title}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{n.time}</span>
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
