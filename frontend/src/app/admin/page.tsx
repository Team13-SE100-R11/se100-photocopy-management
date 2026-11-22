import { CalendarDays, Clock, LayoutDashboard, Store } from "lucide-react";
import { CurrentDate } from "@/components/current-date";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import {
  ExportReportButton,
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
        eyebrow="BM11 • Báo cáo vận hành"
        title="Tổng quan vận hành"
        description="Doanh thu, đơn in, máy in và số tiền còn phải thu của Chi nhánh Trung tâm trong ngày."
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-sm shadow-sm ring-1 ring-foreground/8">
              <CalendarDays className="size-4 text-primary" />
              Hôm nay, <CurrentDate format="date" />
            </span>
            <ExportReportButton kpi={dashboardKpi} weekly={weeklyStats} />
          </>
        }
      >
        <HeroChip icon={Clock}>Ca làm việc 07:30 – 17:30</HeroChip>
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
