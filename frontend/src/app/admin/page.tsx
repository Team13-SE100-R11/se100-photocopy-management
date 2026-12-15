import { CalendarDays, Clock, LayoutDashboard, Store } from "lucide-react";
import Link from "next/link";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import {
  KpiCards,
  PrinterMonitor,
  RecentOrders,
  RevenueChart,
} from "@/modules/reports/components";
import {
  dashboardKpi,
  printers,
  recentOrders,
  weeklyStats,
} from "@/modules/reports/services";

export default function AdminDashboardPage() {
  return (
    <>
      <PageHero
        icon={LayoutDashboard}
        eyebrow="Báo cáo vận hành"
        title="Tổng quan vận hành"
        description="Doanh thu, đơn in, máy in và số tiền còn phải thu của Chi nhánh Trung tâm trong ngày."
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-sm shadow-sm ring-1 ring-foreground/8">
              <CalendarDays className="size-4 text-primary" />
              Hôm nay, 24/05/2025
            </span>
            <Link href="/admin/reports" className="inline-flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm shadow-sm hover:bg-muted">Xem báo cáo</Link>
          </>
        }
      >
        <HeroChip icon={Clock}>Ca làm việc 07:00 – 19:00</HeroChip>
        <HeroChip tone="success">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
          </span>
          Hệ thống trực tuyến
        </HeroChip>
        <HeroChip icon={Store}>Chi nhánh Trung tâm</HeroChip>
      </PageHero>

      <KpiCards kpi={dashboardKpi} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RevenueChart data={weeklyStats} />
        <PrinterMonitor printers={printers} />
      </div>

      <RecentOrders orders={recentOrders} />
    </>
  );
}
