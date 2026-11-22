import { Banknote, Landmark, Store, Undo2, Wallet } from "lucide-react";
import { formatPct, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PeriodRevenue } from "../dto";

function Bar({ label, value, total, tone, sub }: { label: string; value: number; total: number; tone: string; sub?: string }) {
  const pct = total ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-semibold tabular-nums">
          {formatVnd(value)} <span className="text-xs font-medium text-muted-foreground">({formatPct(pct)})</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full transition-[width] duration-700", tone)} style={{ width: `${pct}%` }} />
      </div>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Doanh thu ghi nhận theo giao dịch thanh toán hợp lệ (QĐ10), tách theo kênh và hình thức thu. */
export function RevenueBreakdown({ data }: { data: PeriodRevenue }) {
  const gross = data.counterRevenue + data.remoteRevenue;
  const net = gross - data.refunds;
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Wallet className="size-5 text-primary" />
            Doanh thu kỳ {data.label}
          </h2>
          <p className="text-sm text-muted-foreground">Chỉ tính giao dịch thanh toán thành công, đã trừ hoàn tiền, không tính trùng.</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Doanh thu thuần</p>
          <p className="bg-linear-to-r from-primary to-violet-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">{formatVnd(net)}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Theo kênh</h3>
          <Bar label="Tại quầy" value={data.counterRevenue} total={gross} tone="bg-linear-to-r from-violet-500 to-fuchsia-500" sub={`${data.counterOrders} đơn • trung bình ${formatVnd(Math.round(data.counterRevenue / data.counterOrders))}/đơn`} />
          <Bar label="Đặt từ xa" value={data.remoteRevenue} total={gross} tone="bg-linear-to-r from-sky-500 to-blue-600" sub={`${data.remoteOrders} đơn • trung bình ${formatVnd(Math.round(data.remoteRevenue / data.remoteOrders))}/đơn`} />
        </div>
        <div className="space-y-4">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Theo hình thức thu</h3>
          <Bar label="Tiền mặt" value={data.cash} total={gross} tone="bg-linear-to-r from-emerald-500 to-teal-500" />
          <Bar label="Chuyển khoản" value={data.transfer} total={gross} tone="bg-linear-to-r from-amber-400 to-orange-500" />
        </div>
      </div>

      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-3">
          <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><Store className="size-4" /></span>
          <div><dt className="text-xs text-muted-foreground">Tổng thu</dt><dd className="font-bold">{formatVnd(gross)}</dd></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-red-50 p-3">
          <span className="grid size-9 place-items-center rounded-lg bg-red-100 text-red-600"><Undo2 className="size-4" /></span>
          <div><dt className="text-xs text-muted-foreground">Hoàn tiền</dt><dd className="font-bold text-red-700">−{formatVnd(data.refunds)}</dd></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3">
          <span className="grid size-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700"><Banknote className="size-4" /></span>
          <div><dt className="text-xs text-muted-foreground">Thuần</dt><dd className="font-bold text-emerald-800">{formatVnd(net)}</dd></div>
        </div>
      </dl>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Landmark className="size-3.5" />
        Tiền mặt + chuyển khoản = {formatVnd(data.cash + data.transfer)}{data.cash + data.transfer === gross ? ", khớp với tổng theo kênh." : ", chưa khớp với tổng theo kênh."}
      </p>
    </section>
  );
}
