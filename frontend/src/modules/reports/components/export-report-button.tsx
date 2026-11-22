"use client";

import { Download } from "lucide-react";
import type { DailyStat, DashboardKpi } from "../dto";

const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

function buildCsv(kpi: DashboardKpi, weekly: DailyStat[]) {
  const rows: (string | number)[][] = [
    ["Báo cáo tổng quan vận hành (BM11)"],
    [],
    ["Chỉ số", "Giá trị"],
    ["Doanh thu hôm nay (đ)", kpi.revenueToday],
    ["Mục tiêu doanh thu ngày (đ)", kpi.revenueTarget],
    ["Đơn hoàn thành", `${kpi.ordersDone}/${kpi.ordersTotal}`],
    ["Đơn đang xử lý & gia công", kpi.ordersInProgress],
    ["Máy in hoạt động", `${kpi.printersActive}/${kpi.printersTotal}`],
    ["Còn phải thu (đ)", kpi.debtPending],
    [],
    ["Ngày", "Đơn tại quầy", "Đơn đặt từ xa", "Doanh thu (triệu đồng)"],
    ...weekly.map((d) => [d.label, d.counter, d.remote, d.revenueMillion]),
  ];
  // BOM để Excel đọc đúng tiếng Việt
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

export function ExportReportButton({ kpi, weekly }: { kpi: DashboardKpi; weekly: DailyStat[] }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([buildCsv(kpi, weekly)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "bao-cao-BM11.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <button
      type="button"
      onClick={download}
      className="inline-flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Download className="size-4" />
      Xuất báo cáo BM11
    </button>
  );
}
