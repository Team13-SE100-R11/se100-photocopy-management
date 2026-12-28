"use client";

import { CheckCircle2, Search, UserPlus, Users } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { FilterSheet } from "@/components/responsive/filter-sheet";
import { ResponsiveTable } from "@/components/responsive/responsive-table";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { createCustomerAction, listCustomersAction } from "../customer-actions";
import type { AccountCustomer, NewCustomerInput } from "../dto";
import { initialCustomers } from "../services";
import { totalSpent } from "../services/customer-mapper";
import { CustomerDetail } from "./customer-detail";
import { CustomerFormDialog } from "./customer-form-dialog";

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export function CustomerDirectory({ initialQuery = "" }: { initialQuery?: string }) {
  const live = isLive("accounts");
  const [customers, setCustomers] = useState<AccountCustomer[]>(live ? [] : initialCustomers);
  const [selectedId, setSelectedId] = useState<string | null>(live ? null : initialCustomers[0].id);
  const [loading, setLoading] = useState(live);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [prepayOnly, setPrepayOnly] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    let active = true;
    listCustomersAction()
      .then((res) => {
        if (!active) return;
        if (!res.ok) return setError(res.error);
        setCustomers(res.data);
        setSelectedId(res.data[0]?.id ?? null);
      })
      .catch(() => active && setError("Không tải được danh sách khách hàng."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [live]);

  const q = normalize(query.trim().replace(/^#/, ""));
  const rows = customers.filter(
    (c) =>
      (!prepayOnly || c.noShowCount >= 2) &&
      (!q ||
        normalize(c.name).includes(q) ||
        c.phone.replace(/\s/g, "").includes(q.replace(/[\s#]/g, "")) ||
        (c.taxCode ?? "").includes(q) ||
        c.orders.some((o) => normalize(o.code).includes(q) || normalize(o.title).includes(q))),
  );
  // Khách đang chọn bị lọc mất thì chuyển sang kết quả đầu tiên
  const selected = rows.find((c) => c.id === selectedId) ?? rows[0] ?? null;

  const add = async (v: NewCustomerInput) => {
    setError(null);
    setMessage(null);
    if (live) {
      const res = await createCustomerAction(v).catch(() => ({ ok: false as const, error: "Không lưu được khách hàng." }));
      setDialog(false);
      if (!res.ok) return setError(res.error);
      setCustomers((cs) => [res.data, ...cs]);
      setSelectedId(res.data.id);
      setMessage(`Đã thêm khách hàng ${v.name}.`);
      return;
    }
    const id = `c${Date.now()}`;
    setCustomers((cs) => [
      { id, name: v.name, phone: v.phone, email: v.email, taxCode: v.taxCode.trim() || undefined, address: v.address || undefined, points: 0, noShowCount: 0, orders: [] },
      ...cs,
    ]);
    setSelectedId(id);
    setDialog(false);
    setMessage(`Đã thêm khách hàng ${v.name}.`);
  };

  return (
    <>
      <PageHero
        icon={Users}
        eyebrow="Quản lý khách hàng"
        title="Khách hàng"
        description="Hồ sơ và lịch sử đơn của khách."
        actions={
          <button
            type="button"
            onClick={() => setDialog(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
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

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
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
                placeholder="Tìm theo tên, số điện thoại hoặc mã đơn"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <FilterSheet activeCount={prepayOnly ? 1 : 0} onReset={() => setPrepayOnly(false)}>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={prepayOnly} onChange={(e) => setPrepayOnly(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                Phải trả trước 100% (bỏ đơn ≥ 2 lần)
              </label>
            </FilterSheet>
          </div>

          <div className="mt-4">
            <ResponsiveTable
              rows={rows}
              rowKey={(c) => c.id}
              minWidth={560}
              rowClassName={(c) => (c.id === selected?.id ? "bg-primary/5" : undefined)}
              empty={<p className="px-4 py-10 text-center text-muted-foreground">{loading ? "Đang tải danh sách khách hàng…" : "Không tìm thấy khách hàng phù hợp."}</p>}
              columns={[
                {
                  key: "name",
                  header: "Khách hàng",
                  primary: true,
                  cell: (c) => (
                    <button type="button" onClick={() => setSelectedId(c.id)} aria-pressed={c.id === selected?.id} className="text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                      <span className="block font-medium">{c.name}</span>
                      <span className="block text-xs font-normal text-muted-foreground">{c.phone}</span>
                    </button>
                  ),
                },
                { key: "orders", header: "Số đơn", right: true, cell: (c) => <span className="tabular-nums">{c.orders.length}</span> },
                { key: "spent", header: "Tổng chi tiêu", right: true, cell: (c) => <span className="whitespace-nowrap tabular-nums">{formatVnd(totalSpent(c.orders))}</span> },
                {
                  key: "noshow",
                  header: "Bỏ đơn",
                  right: true,
                  cell: (c) => <span className={cn("whitespace-nowrap tabular-nums", c.noShowCount >= 2 ? "font-semibold text-red-600" : "text-muted-foreground")}>{c.noShowCount} lần</span>,
                },
              ]}
            />
          </div>
        </section>

        <CustomerDetail
          customer={selected}
          orderQuery={query}
          onAccountChange={(id, account) => setCustomers((cs) => cs.map((c) => (c.id === id ? { ...c, account } : c)))}
        />
      </div>

      <CustomerFormDialog live={live} open={dialog} onClose={() => setDialog(false)} onSubmit={add} />
    </>
  );
}
