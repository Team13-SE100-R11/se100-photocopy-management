import { AlertTriangle, Building2, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { AccountCustomer, CustomerOrderStatus } from "../dto";
import { totalSpent } from "../services/customer-mapper";
import { CustomerAccount } from "./customer-account";

const statusMeta: Record<CustomerOrderStatus, { label: string; cls: string }> = {
  pending: { label: "Chờ duyệt", cls: "bg-red-100 text-red-700" },
  printing: { label: "Đang xử lý", cls: "bg-primary/10 text-primary" },
  done: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-muted text-muted-foreground" },
};

export function CustomerDetail({ customer, orderQuery = "", onAccountChange }: { customer: AccountCustomer | null; orderQuery?: string; onAccountChange: (id: string, account: AccountCustomer["account"]) => void }) {
  if (!customer) {
    return (
      <aside className="grid min-h-48 place-items-center rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground shadow-sm ring-1 ring-foreground/8">
        Chọn một khách hàng để xem hồ sơ và lịch sử đơn.
      </aside>
    );
  }
  const spent = totalSpent(customer.orders);
  // Tìm theo mã đơn: đưa đúng đơn đó lên đầu và tô viền
  const code = orderQuery.trim().replace(/^#/, "").toUpperCase();
  const isMatch = (o: { code: string }) => /^DH-/.test(code) && o.code.includes(code);
  const orders = [...customer.orders.filter(isMatch), ...customer.orders.filter((o) => !isMatch(o))];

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

      {customer.account && <CustomerAccount key={customer.id} customer={customer} onChange={(account) => onAccountChange(customer.id, account)} />}

      {customer.noShowCount >= 2 && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Đã bỏ đơn {customer.noShowCount} lần: các đơn online phải trả trước 100%.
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
          {orders.map((o) => (
            <li key={o.code} className={cn("rounded-lg bg-primary/5 p-3 text-sm", isMatch(o) && "ring-2 ring-primary")}>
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
