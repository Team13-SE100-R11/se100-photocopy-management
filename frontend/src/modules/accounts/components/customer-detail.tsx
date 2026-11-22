import { AlertTriangle, Building2, Coins, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { AccountCustomer, CustomerOrderStatus } from "../dto";
import { MAX_REDEEM_PCT, POINT_VALUE_VND, pointsToVnd } from "../loyalty";

const statusMeta: Record<CustomerOrderStatus, { label: string; cls: string }> = {
  pending: { label: "Chờ duyệt", cls: "bg-red-100 text-red-700" },
  printing: { label: "Đang xử lý", cls: "bg-primary/10 text-primary" },
  done: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
};

export function CustomerDetail({ customer }: { customer: AccountCustomer | null }) {
  if (!customer) {
    return (
      <aside className="grid min-h-48 place-items-center rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground shadow-sm ring-1 ring-foreground/8">
        Chọn một khách hàng để xem hồ sơ và lịch sử đơn.
      </aside>
    );
  }
  const spent = customer.orders.reduce((s, o) => s + o.total, 0);

  return (
    <aside className="space-y-4 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8 xl:sticky xl:top-20">
      <header className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          {customer.taxCode ? <Building2 className="size-6" /> : <UserRound className="size-6" />}
        </span>
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-bold">{customer.name}</h2>
          {customer.contact && <p className="text-sm text-muted-foreground">{customer.contact}</p>}
        </div>
      </header>

      <ul className="space-y-1.5 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><Phone className="size-4 text-primary" />{customer.phone}</li>
        {customer.email && <li className="flex items-center gap-2"><Mail className="size-4 text-primary" />{customer.email}</li>}
        {customer.address && <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" />{customer.address}</li>}
        {customer.taxCode && (
          <li className="flex items-center gap-2"><Building2 className="size-4 text-primary" />MST: <b className="font-mono text-foreground">{customer.taxCode}</b></li>
        )}
      </ul>

      <div className="relative overflow-hidden rounded-xl bg-linear-to-br from-amber-400 to-orange-500 p-4 text-white shadow-md">
        <div aria-hidden className="pointer-events-none absolute -top-8 -right-6 size-28 rounded-full bg-white/20 blur-xl" />
        <p className="relative flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase opacity-90">
          <Coins className="size-4" />
          Điểm tích lũy
        </p>
        <p className="relative mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{customer.points.toLocaleString("vi-VN")} điểm</p>
        <p className="relative text-xs opacity-90">
          Tương đương {formatVnd(pointsToVnd(customer.points))} (1 điểm = {POINT_VALUE_VND}đ, dùng tối đa {MAX_REDEEM_PCT}% giá trị đơn)
        </p>
      </div>
      {customer.noShowCount >= 2 && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Đã bỏ đơn {customer.noShowCount} lần: các đơn đặt từ xa phải trả trước 100%.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-primary/5 p-3">
          <dt className="text-xs text-muted-foreground">Số đơn</dt>
          <dd className="mt-0.5 text-lg font-bold">{customer.orders.length}</dd>
        </div>
        <div className="rounded-lg bg-primary/5 p-3">
          <dt className="text-xs text-muted-foreground">Tổng chi tiêu</dt>
          <dd className="mt-0.5 text-lg font-bold">{formatVnd(spent)}</dd>
        </div>
      </dl>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Lịch sử đơn gần đây</h3>
        <ul className="space-y-2">
          {customer.orders.map((o) => (
            <li key={o.code} className="rounded-lg bg-primary/5 p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-primary">{o.code}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", statusMeta[o.status].cls)}>
                  {statusMeta[o.status].label}
                </span>
              </div>
              <p className="mt-0.5">{o.title}</p>
              <p className="mt-0.5 flex justify-between text-xs text-muted-foreground">
                <span>{o.date}</span>
                <b className="text-foreground">{formatVnd(o.total)}</b>
              </p>
            </li>
          ))}
          {customer.orders.length === 0 && <li className="text-sm text-muted-foreground">Chưa có đơn nào.</li>}
        </ul>
      </section>
    </aside>
  );
}
