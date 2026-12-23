"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { OrderSource, OrderStatus, PaymentState, RecentOrder } from "../dto";

const statusMeta: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: "Chờ duyệt", cls: "bg-red-100 text-red-700" },
  queued: { label: "Chờ in", cls: "bg-amber-100 text-amber-800" },
  printing: { label: "Đang in", cls: "bg-primary/10 text-primary" },
  finishing: { label: "Gia công", cls: "bg-sky-100 text-sky-700" },
  done: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-700" },
};

const paymentCls: Record<PaymentState, string> = {
  unpaid: "text-red-600",
  partial: "text-foreground",
  paid: "text-emerald-700",
};

const sourceLabel: Record<OrderSource, string> = {
  remote: "Online",
  counter: "Tại quầy",
};

const tabs: { key: "all" | OrderStatus; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Chờ duyệt" },
  { key: "queued", label: "Chờ in" },
  { key: "printing", label: "Đang in" },
  { key: "finishing", label: "Gia công" },
  { key: "done", label: "Hoàn thành" },
];

export function RecentOrders({ orders }: { orders: RecentOrder[] }) {
  const [tab, setTab] = useState<"all" | OrderStatus>("all");
  // Chỉ hiện tab của trạng thái đang có đơn
  const shown = tabs.filter((t) => t.key === "all" || orders.some((o) => o.status === t.key));
  const rows = tab === "all" ? orders : orders.filter((o) => o.status === tab);

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Đơn gần đây
          </h2>
        </div>
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {shown.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                tab === t.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="bg-primary/5 text-left text-xs tracking-wider text-muted-foreground uppercase">
              <th className="rounded-l-lg px-4 py-3 font-semibold">Mã đơn</th>
              <th className="px-4 py-3 font-semibold">Khách hàng</th>
              <th className="px-4 py-3 font-semibold">Nguồn</th>
              <th className="px-4 py-3 font-semibold">Tài liệu</th>
              <th className="px-4 py-3 font-semibold">Trạng thái</th>
              <th className="px-4 py-3 font-semibold">Thanh toán</th>
              <th className="rounded-r-lg px-4 py-3 text-right font-semibold">
                Tổng tiền
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.code} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-4 font-semibold whitespace-nowrap text-primary">
                  {o.code}
                </td>
                <td className="px-4 py-4">{o.customer}</td>
                <td className="px-4 py-4">
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-primary">
                    {sourceLabel[o.source]}
                  </span>
                </td>
                <td className="px-4 py-4">{o.document}</td>
                <td className="px-4 py-4">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
                      statusMeta[o.status].cls,
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {statusMeta[o.status].label}
                  </span>
                </td>
                <td className={cn("px-4 py-4", paymentCls[o.payment])}>
                  {o.paymentLabel}
                </td>
                <td className="px-4 py-4 text-right font-semibold whitespace-nowrap">
                  {formatVnd(o.total)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  Chưa có đơn nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
