import { isLive } from "@/lib/mock-config";
import { reportDaysAction } from "../actions";
import type { ReportRepository } from "../dto/report";
import { mockReportRepository } from "./report-mock";

/** Ngày theo giờ Việt Nam, dạng yyyy-mm-dd */
const vnDay = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(Date.now() + offset * 86_400_000));

const supabaseReportRepository: ReportRepository = {
  // Bật dần khi có view v_daily_revenue (#14), v_printer_utilization (#16), v_material_consumption (#18)
  scope: { revenue: false, printers: false, materials: false },
  async days(from, to) {
    const r = await reportDaysAction(from, to);
    if (!r.ok) throw new Error(r.error);
    return r.data;
  },
  bounds: () => ({ from: vnDay(-365), to: vnDay() }),
};

export const reportRepository: ReportRepository = isLive("reports") ? supabaseReportRepository : mockReportRepository;
