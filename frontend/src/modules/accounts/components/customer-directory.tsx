"use client";

import { CheckCircle2, Search, UserPlus, Users } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import { Coins } from "lucide-react";
import type { AccountCustomer, NewCustomerInput } from "../dto";
import { initialCustomers } from "../services";
import { CustomerDetail } from "./customer-detail";
import { CustomerFormDialog } from "./customer-form-dialog";

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export function CustomerDirectory({ initialQuery = "" }: { initialQuery?: string }) {
  const [customers, setCustomers] = useState<AccountCustomer[]>(initialCustomers);
  const [selectedId, setSelectedId] = useState<string | null>(initialCustomers[0].id);
  const [query, setQuery] = useState(initialQuery);
  const [prepayOnly, setPrepayOnly] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const q = normalize(query.trim());
  const rows = customers.filter(
    (c) =>
      (!prepayOnly || c.noShowCount >= 2) &&
      (!q ||
        normalize(c.name).includes(q) ||
        c.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")) ||
        (c.taxCode ?? "").includes(q) ||
        c.orders.some((o) => normalize(o.code).includes(q) || normalize(o.title).includes(q))),
  );
  const selected = customers.find((c) => c.id === selectedId) ?? null;

  const add = (v: NewCustomerInput) => {
    const id = `c${Date.now()}`;
    setCustomers((cs) => [
      { id, name: v.name, phone: v.phone, email: v.email, taxCode: v.taxCode.trim() || undefined, points: 0, noShowCount: 0, orders: [] },
      ...cs,
    ]);
    setSelectedId(id);
    setDialog(false);
    setMessage(`Đã thêm khách hàng ${v.name} (dữ liệu mẫu, chưa ghi vào hệ thống).`);
  };

  return (
    <>
      <PageHero
        icon={Users}
        eyebrow="Quản lý khách hàng • BM7"
        title="Khách hàng"
        description="Tra cứu hồ sơ, hạng thành viên và lịch sử giao dịch của khách hàng."
        actions={
          <button
            type="button"
            onClick={() => setDialog(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <UserPlus className="size-4" />
            Khách mới
          </button>
        }
      />

      {message && (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="size-5" />
          {message}
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                aria-label="Tìm khách hàng"
                placeholder="Tìm theo tên, SĐT, mã số thuế, mã đơn hoặc tên tài liệu..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={prepayOnly} onChange={(e) => setPrepayOnly(e.target.checked)} className="size-4 accent-[var(--primary)]" />
              Phải trả trước 100% (bỏ đơn ≥ 2 lần)
            </label>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="rounded-l-lg px-4 py-3 text-left font-semibold">Khách hàng</th>
                  <th className="px-4 py-3 text-right font-semibold">Điểm tích lũy</th>
                  <th className="px-4 py-3 text-right font-semibold">Số đơn</th>
                  <th className="px-4 py-3 text-right font-semibold">Tổng chi tiêu</th>
                  <th className="rounded-r-lg px-4 py-3 text-right font-semibold">Bỏ đơn</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const on = c.id === selectedId;
                  return (
                    <tr key={c.id} className={cn("border-b border-border/60 last:border-0", on && "bg-primary/5")}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedId(c.id)}
                          aria-pressed={on}
                          className="text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <span className="block font-medium">{c.name}</span>
                          <span className="block text-xs text-muted-foreground">{c.phone}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-amber-800">
                          <Coins className="size-3.5" />
                          {c.points.toLocaleString("vi-VN")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{c.orders.length}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                        {formatVnd(c.orders.reduce((s, o) => s + o.total, 0))}
                      </td>
                      <td className={cn("px-4 py-3 text-right whitespace-nowrap tabular-nums", c.noShowCount >= 2 ? "font-semibold text-red-600" : "text-muted-foreground")}>
                        {c.noShowCount} lần
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Không tìm thấy khách hàng phù hợp.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <CustomerDetail customer={selected} />
      </div>

      <CustomerFormDialog open={dialog} onClose={() => setDialog(false)} onSubmit={add} />
    </>
  );
}
