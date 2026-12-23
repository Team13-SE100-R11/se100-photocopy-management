import { CheckCircle2 } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { confirmBlocker, needsConfirm, type TrackedOrder } from "../services";
import { OrderItems } from "./order-items";

/** Đơn online chờ kiểm tra tệp; xác nhận xong mới vào hàng đợi in. */
export function PendingOrders({ orders, busy, onConfirm }: { orders: TrackedOrder[]; busy: boolean; onConfirm: (code: string) => void }) {
  const waiting = orders.filter(needsConfirm);
  if (!waiting.length) return null;
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Đơn chờ xác nhận ({waiting.length})</h2>
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {waiting.map((o) => {
          const blocker = confirmBlocker(o);
          return (
            <li key={o.code} className="flex flex-col gap-3 rounded-xl p-4 ring-1 ring-border">
              <div className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-primary">{o.code}</p>
                  <p className="text-muted-foreground">{o.customer} • {o.phone}</p>
                  <p className="text-muted-foreground">Hẹn lấy: {o.eta}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{formatVnd(o.total ?? 0)}</p>
              </div>
              <OrderItems items={o.items ?? []} />
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-amber-800">{blocker}</span>
                <button
                  type="button"
                  disabled={busy || !!blocker}
                  onClick={() => onConfirm(o.code)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                >
                  <CheckCircle2 className="size-4" />
                  Xác nhận đơn
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
