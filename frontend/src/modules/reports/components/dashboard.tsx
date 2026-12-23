"use client";

import { CalendarDays, Clock, LayoutDashboard, Store } from "lucide-react";
import Link from "next/link";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { Notice } from "@/components/ui-kit";
import { isLive } from "@/lib/mock-config";
import { dashboardAction } from "../actions";
import type { DashboardData } from "../dto";
import type { ActionResult } from "../dto/report";
import { dashboardKpi, printers, recentOrders, weeklyStats } from "../services";
import { KpiCards } from "./kpi-cards";
import { PrinterMonitor } from "./printer-monitor";
import { RecentOrders } from "./recent-orders";
import { RevenueChart } from "./revenue-chart";
import { useActionData } from "./use-action-data";

const mock: DashboardData = { today: "24/05/2025", kpi: dashboardKpi, days: weeklyStats, printers, recent: recentOrders };
const load: () => Promise<ActionResult<DashboardData>> = isLive("reports") ? () => dashboardAction() : async () => ({ ok: true, data: mock });

export function Dashboard() {
  const live = useActionData(load);
  const data = isLive("reports") ? live.data : mock;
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
              Hôm nay{data && `, ${data.today}`}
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

      {live.error && <Notice tone="error">{live.error}</Notice>}
      {!data && !live.error && <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải số liệu…</p>}
      {data && (
        <>
          <KpiCards kpi={data.kpi} />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <RevenueChart data={data.days} />
            <PrinterMonitor printers={data.printers} />
          </div>
          <RecentOrders orders={data.recent} />
        </>
      )}
    </>
  );
}
