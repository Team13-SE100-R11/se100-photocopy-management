import { Plus } from "lucide-react";
import type { StockItem } from "../dto";
import { stockLevel } from "../services";

const R = 62;
const C = 2 * Math.PI * R;

export function StockOverview({
  items,
  updatedAt,
  onReceive,
}: {
  items: StockItem[];
  updatedAt: Date | null;
  onReceive: () => void;
}) {
  const total = items.length;
  const low = items.filter((i) => stockLevel(i) !== "ok").length;
  const ok = total - low;
  const safePct = total ? Math.round((ok / total) * 100) : 0;
  const okLen = total ? (ok / total) * C : 0;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Tổng quan định mức
          </p>
          <h2 className="mt-1 text-lg leading-tight font-semibold">
            Tình trạng {total} nhóm vật tư chính
          </h2>
        </div>
        <button
          type="button"
          onClick={onReceive}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Plus className="size-4" />
          Nhập kho
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-6">
        <div className="relative size-36 shrink-0">
          <svg viewBox="0 0 150 150" className="size-full -rotate-90" role="img" aria-label={`${ok} trên ${total} nhóm vật tư đủ định mức`}>
            <circle cx="75" cy="75" r={R} fill="none" strokeWidth="14" className="stroke-red-600" />
            <circle
              cx="75"
              cy="75"
              r={R}
              fill="none"
              strokeWidth="14"
              strokeDasharray={`${okLen} ${C}`}
              className="stroke-emerald-700"
            />
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <span className="text-3xl font-bold">{safePct}%</span>
            <span className="text-xs text-muted-foreground">An toàn</span>
          </div>
        </div>
        <dl className="min-w-44 flex-1 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-emerald-700" />
              Đủ định mức
            </dt>
            <dd className="font-semibold">{ok} mặt hàng</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-red-600" />
              Sắp hết / Cần nhập
            </dt>
            <dd className="font-semibold text-red-700">{low} mặt hàng</dd>
          </div>
          {updatedAt && (
            <p className="pt-2 text-muted-foreground">
              Kỳ kiểm kê: Tháng {String(updatedAt.getMonth() + 1).padStart(2, "0")}/{updatedAt.getFullYear()}
            </p>
          )}
        </dl>
      </div>
    </section>
  );
}
