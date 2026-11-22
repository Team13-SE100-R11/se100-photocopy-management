"use client";

import { ChevronDown, ListFilter, Plus } from "lucide-react";
import { useState } from "react";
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
  const rows = items.filter((i) => {
    const low = stockLevel(i) !== "ok";
    return filter === "all" || (filter === "low") === low;
  });

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Bảng tồn kho chi tiết (BM6)</h2>
          <p className="text-sm text-muted-foreground">
            Theo dõi xuất nhập tồn vật tư tiêu hao tại Chi nhánh Trung tâm
          </p>
        </div>
        <div className="relative">
          <ListFilter className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
          <select
            aria-label="Lọc theo trạng thái"
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
            className="h-10 appearance-none rounded-lg bg-primary/5 pr-9 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="low">Sắp hết</option>
            <option value="ok">Đủ</option>
          </select>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              <th className="rounded-l-lg px-4 py-3 text-left font-semibold">Mã vật tư</th>
              <th className="px-4 py-3 text-left font-semibold">Tên vật tư</th>
              <th className="px-4 py-3 text-left font-semibold">ĐVT</th>
              <th className="px-4 py-3 text-right font-semibold">Tồn đầu</th>
              <th className="px-4 py-3 text-right font-semibold">Nhập trong kỳ</th>
              <th className="px-4 py-3 text-right font-semibold">Xuất trong kỳ</th>
              <th className="px-4 py-3 text-right font-semibold">Tồn cuối</th>
              <th className="px-4 py-3 text-center font-semibold">Trạng thái</th>
              <th className="rounded-r-lg px-4 py-3 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => {
              const closing = closingStock(i);
              const low = stockLevel(i) !== "ok";
              return (
                <tr key={i.code} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-4 font-mono text-xs text-muted-foreground">{i.code}</td>
                  <td className="px-4 py-4 font-medium">{i.name}</td>
                  <td className="px-4 py-4 text-muted-foreground">{i.unit}</td>
                  <td className="px-4 py-4 text-right tabular-nums">{num(i.opening)}</td>
                  <td className="px-4 py-4 text-right text-emerald-700 tabular-nums">+{num(i.received)}</td>
                  <td className="px-4 py-4 text-right text-muted-foreground tabular-nums">-{num(i.issued)}</td>
                  <td className={cn("px-4 py-4 text-right font-bold tabular-nums", low && "text-red-700")}>
                    {num(closing)}
                    {i.levelPct !== undefined && low && (
                      <span className="block text-xs font-medium">({i.levelPct}%)</span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-center">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
                        low ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800",
                      )}
                    >
                      <span className="size-1.5 rounded-full bg-current" />
                      {low ? "Sắp hết" : "Đủ"}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => onReceive(i.code)}
                      aria-label={`Nhập kho ${i.name}`}
                      className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-3 py-2 text-xs font-medium whitespace-nowrap text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <Plus className="size-3" />
                      Nhập kho
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                  Không có vật tư nào ở trạng thái này.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
