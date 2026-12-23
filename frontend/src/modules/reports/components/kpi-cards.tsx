import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Printer,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { formatPct, formatVnd } from "@/lib/format";
import type { DashboardKpi } from "../dto";

function KpiCard({
  title,
  icon,
  iconClass,
  value,
  suffix,
  badge,
  progress,
  barClass,
  footer,
  footerClass,
  href,
}: {
  /** Bấm vào thẻ thì mở trang chi tiết tương ứng */
  href: string;
  title: string;
  icon: ReactNode;
  iconClass: string;
  value: string;
  suffix?: string;
  badge?: ReactNode;
  progress?: number;
  barClass: string;
  footer: string;
  footerClass?: string;
}) {
  return (
    <Link href={href} className="group relative block overflow-hidden rounded-2xl bg-card p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none shadow-sm ring-1 ring-foreground/8 transition-all hover:shadow-xl">
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          {title}
        </p>
        <span
          className={cn(
            "grid size-10 place-items-center rounded-xl shadow-sm transition-transform [&>svg]:size-5",
            iconClass,
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-2xl font-extrabold tracking-tight">{value}</span>
        {suffix && (
          <span className="text-base text-muted-foreground">{suffix}</span>
        )}
        {badge}
      </div>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full transition-[width] duration-1000", barClass)}
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      )}
      <p className={cn("mt-3 text-sm text-muted-foreground", footerClass)}>
        {footer}
      </p>
    </Link>
  );
}

export function KpiCards({ kpi }: { kpi: DashboardKpi }) {
  const pct = (a: number, b: number) => (b > 0 ? Math.max(0, (a / b) * 100) : 0);
  const donePct = pct(kpi.ordersDone, kpi.ordersTotal);
  const growth = kpi.revenueGrowthPct;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        href="/admin/reports"
        title="Doanh thu hôm nay"
        icon={<Banknote />}
        iconClass="bg-primary/10 text-primary"
        value={formatVnd(kpi.revenueToday)}
        badge={
          growth !== null && (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", growth >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-50 text-red-600")}>
              {growth >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
              {growth >= 0 ? "+" : "−"}{formatPct(Math.abs(growth))}
            </span>
          )
        }
        progress={pct(kpi.revenueToday, kpi.revenueTarget)}
        barClass="bg-primary"
        footer={`${kpi.revenueTargetLabel ?? "Mục tiêu ngày"}: ${formatVnd(kpi.revenueTarget)}`}
      />
      <KpiCard
        href="/admin/printing"
        title="Đơn in hoàn thành"
        icon={<CheckCircle2 />}
        iconClass="bg-sky-100 text-sky-600"
        value={String(kpi.ordersDone)}
        suffix={`/${kpi.ordersTotal} đơn`}
        badge={
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {formatPct(donePct)}
          </span>
        }
        progress={donePct}
        barClass="bg-sky-600"
        footer={`${kpi.ordersInProgress} đơn đang xử lý & gia công`}
      />
      <KpiCard
        href="/admin/maintenance"
        title="Máy in hoạt động"
        icon={<Printer />}
        iconClass="bg-red-100 text-red-600"
        value={String(kpi.printersActive)}
        suffix={`/${kpi.printersTotal} máy`}
        badge={
          kpi.printerAlerts > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">
              <AlertTriangle className="size-3" />
              {kpi.printerAlerts} cảnh báo
            </span>
          )
        }
        progress={pct(kpi.printersActive, kpi.printersTotal)}
        barClass="bg-emerald-700"
        footer={kpi.printerAlertText || "Không có máy gặp sự cố"}
        footerClass={kpi.printerAlerts > 0 ? "text-red-600" : undefined}
      />
      <KpiCard
        href="/admin/billing"
        title="Còn phải thu"
        icon={<Wallet />}
        iconClass="bg-primary/10 text-primary"
        value={formatVnd(kpi.debtPending)}
        badge={
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            {kpi.debtCustomers} khách
          </span>
        }
        barClass="bg-primary"
        footer={`${kpi.debtOverdueOrders} đơn thanh toán một phần, chưa nhận hàng`}
      />
    </div>
  );
}
