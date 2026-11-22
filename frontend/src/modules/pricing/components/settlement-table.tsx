import { Banknote, PackageCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { HandoverStatus } from "@/modules/delivery/dto";
import type { SettlementRow } from "../dto";

const handoverMeta: Record<HandoverStatus, { label: string; cls: string }> = {
  pending: { label: "Chờ khách nhận", cls: "bg-amber-100 text-amber-800" },
  done: { label: "Đã nhận đủ", cls: "bg-emerald-100 text-emerald-800" },
};

export function SettlementTable({
  rows,
  onCollect,
  onHandover,
}: {
  rows: SettlementRow[];
  onCollect: (code: string) => void;
  onHandover: (code: string) => void;
}) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Thanh toán & Giao nhận (BM8, BM9)</h2>
      <p className="text-sm text-muted-foreground">
        Ghi nhận thu tiền và bàn giao sản phẩm cho các đơn đã in xong
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              <th className="rounded-l-lg px-4 py-3 text-left font-semibold">Mã đơn</th>
              <th className="px-4 py-3 text-left font-semibold">Khách hàng</th>
              <th className="px-4 py-3 text-right font-semibold">Tổng tiền</th>
              <th className="px-4 py-3 text-right font-semibold">Còn phải thu</th>
              <th className="px-4 py-3 text-left font-semibold">Hình thức nhận</th>
              <th className="px-4 py-3 text-left font-semibold">Bàn giao</th>
              <th className="rounded-r-lg px-4 py-3 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const due = r.total - r.paid;
              const h = handoverMeta[r.handover];
              return (
                <tr key={r.code} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-4 font-semibold whitespace-nowrap text-primary">{r.code}</td>
                  <td className="px-4 py-4">{r.customer}</td>
                  <td className="px-4 py-4 text-right font-medium whitespace-nowrap">{formatVnd(r.total)}</td>
                  <td className={cn("px-4 py-4 text-right font-medium whitespace-nowrap", due > 0 ? "text-red-600" : "text-emerald-700")}>
                    {due > 0 ? formatVnd(due) : "Đã thanh toán"}
                  </td>
                  <td className="px-4 py-4">
                    <span className="block">Nhận tại quầy</span>
                    {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
                  </td>
                  <td className="px-4 py-4">
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", h.cls)}>
                      {h.label}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-2">
                      {due > 0 && (
                        <button
                          type="button"
                          onClick={() => onCollect(r.code)}
                          className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-3 py-2 text-xs font-medium whitespace-nowrap text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <Banknote className="size-3.5" />
                          Thu tiền
                        </button>
                      )}
                      {r.handover !== "done" && (
                        <button
                          type="button"
                          disabled={due > 0}
                          title={due > 0 ? "Cần thu đủ tiền trước khi bàn giao" : undefined}
                          onClick={() => onHandover(r.code)}
                          className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-xs font-medium whitespace-nowrap text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <PackageCheck className="size-3.5" />
                          Xác nhận đã nhận đủ
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
