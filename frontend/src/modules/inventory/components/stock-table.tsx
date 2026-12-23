"use client";

import { ChevronDown, ListFilter, Package, Plus, Search } from "lucide-react";
import { useState } from "react";
import { EmptyBlock } from "@/components/feedback/states";
import { ResponsiveTable } from "@/components/responsive/responsive-table";
import { btnSoft } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import type { StockItem } from "../dto";
import { closingStock, stockLevel } from "../services";

type Filter = "all" | "low" | "ok";

const num = (n: number) => n.toLocaleString("vi-VN");

export function StockTable({
  items,
  onReceive,
}: {
  items: StockItem[];
  onReceive: (code: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const rows = items.filter((i) => {
    const low = stockLevel(i) !== "ok";
    const matchStatus = filter === "all" || (filter === "low") === low;
    const matchQuery = !q || i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const hasFilters = filter !== "all" || query.trim() !== "";

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Bảng tồn kho chi tiết</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              aria-label="Tìm mã hoặc tên vật tư"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã, tên vật tư..."
              className="h-10 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="relative w-full sm:w-auto">
            <ListFilter className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
            <select
              aria-label="Lọc theo trạng thái"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
              className="h-10 w-full appearance-none rounded-lg bg-primary/5 pr-9 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="low">Sắp hết</option>
              <option value="ok">Đủ</option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <ResponsiveTable
          rows={rows}
          rowKey={(i) => i.code}
          minWidth={820}
          empty={
            <EmptyBlock
              icon={Package}
              title="Không có vật tư phù hợp"
              action={
                hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter("all");
                      setQuery("");
                    }}
                    className={btnSoft}
                  >
                    Xem tất cả
                  </button>
                )
              }
            >
              Không có vật tư nào khớp bộ lọc hiện tại.
            </EmptyBlock>
          }
          columns={[
            {
              key: "code",
              header: "Mã vật tư",
              hideOnCard: true,
              cell: (i) => <span className="font-mono text-xs text-muted-foreground">{i.code}</span>,
            },
            {
              key: "name",
              header: "Tên vật tư",
              primary: true,
              cell: (i) => (
                <div>
                  <span className="font-medium">{i.name}</span>
                  <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground md:hidden">{i.code}</span>
                </div>
              ),
            },
            {
              key: "unit",
              header: "ĐVT",
              cell: (i) => <span className="text-muted-foreground">{i.unit}</span>,
            },
            {
              key: "opening",
              header: "Tồn đầu",
              right: true,
              cell: (i) => <span className="tabular-nums">{num(i.opening)}</span>,
            },
            {
              key: "received",
              header: "Nhập trong kỳ",
              right: true,
              cell: (i) => <span className="text-emerald-700 tabular-nums">+{num(i.received)}</span>,
            },
            {
              key: "issued",
              header: "Xuất trong kỳ",
              right: true,
              cell: (i) => <span className="text-muted-foreground tabular-nums">-{num(i.issued)}</span>,
            },
            {
              key: "closing",
              header: "Tồn cuối",
              right: true,
              cell: (i) => {
                const closing = closingStock(i);
                const low = stockLevel(i) !== "ok";
                return (
                  <span className={cn("font-bold tabular-nums", low && "text-red-700")}>
                    {num(closing)}
                    {i.levelPct !== undefined && low && (
                      <span className="block text-xs font-medium">({i.levelPct}%)</span>
                    )}
                  </span>
                );
              },
            },
            {
              key: "status",
              header: "Trạng thái",
              cell: (i) => {
                const low = stockLevel(i) !== "ok";
                return (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
                      low ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800",
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {low ? "Sắp hết" : "Đủ"}
                  </span>
                );
              },
            },
          ]}
          actions={(i) => (
            <button
              type="button"
              onClick={() => onReceive(i.code)}
              aria-label={`Nhập kho ${i.name}`}
              title="Nhập thêm vật tư này"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Plus className="size-3.5" />
              Nhập kho
            </button>
          )}
        />
      </div>
    </section>
  );
}
