import type { SupabaseClient } from "@supabase/supabase-js";
import type { DayStat } from "../dto/report";

interface DailyRow {
  day: string;
  channel: "online" | "counter";
  order_count: number;
}
interface HourlyRow {
  day: string;
  hour: number;
  order_count: number;
}

interface RevenueRow {
  day: string;
  cash_amount: number;
  transfer_amount: number;
  refund_amount: number;
}
interface PrinterRow {
  day: string;
  printer_id: string;
  printer_name: string;
  printed_pages: number;
  busy_minutes: number;
  incident_count: number;
}
interface MaterialRow {
  day: string;
  supply_id: string;
  supply_name: string;
  unit: string;
  qty_used: number;
  qty_damaged: number;
}

export interface ReportRows {
  daily: DailyRow[];
  hourly: HourlyRow[];
  revenue: RevenueRow[];
  printers: PrinterRow[];
  materials: MaterialRow[];
}

export const unitLabel: Record<string, string> = { ream: "ram", sheet: "tờ", cartridge: "hộp mực", box: "hộp", roll: "cuộn", piece: "cái" };

/** PostgREST trả tối đa 1000 dòng mỗi lần; khoảng ngày dài thì view theo giờ vượt mức này */
const PAGE = 1000;

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    const rows = data as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Ghép các view thành số liệu từng ngày; ngày không có đơn vẫn có mặt với số 0 để trung bình và biểu đồ đúng */
export function toDayStats({ daily, hourly, revenue, printers, materials }: ReportRows, from: string, to: string): DayStat[] {
  const days = new Map<string, DayStat>();
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.set(day, { day, counter: 0, remote: 0, cash: 0, transfer: 0, refund: 0, printers: [], materials: [], hours: {} });
  }
  for (const r of daily) {
    const d = days.get(r.day);
    if (d) d[r.channel === "online" ? "remote" : "counter"] += r.order_count;
  }
  for (const r of hourly) {
    const d = days.get(r.day);
    if (d) d.hours[r.hour] = (d.hours[r.hour] ?? 0) + r.order_count;
  }
  // numeric của Postgres có thể về dạng chuỗi nên đổi sang số trước khi cộng
  for (const r of revenue) {
    const d = days.get(r.day);
    if (d) Object.assign(d, { cash: Number(r.cash_amount), transfer: Number(r.transfer_amount), refund: Number(r.refund_amount) });
  }
  for (const r of printers) {
    days.get(r.day)?.printers.push({ id: r.printer_id, name: r.printer_name, pages: r.printed_pages, busyMinutes: r.busy_minutes, incidents: r.incident_count });
  }
  for (const r of materials) {
    days.get(r.day)?.materials.push({ id: r.supply_id, name: r.supply_name, unit: unitLabel[r.unit] ?? r.unit, used: Number(r.qty_used), damaged: Number(r.qty_damaged) });
  }
  return [...days.values()];
}

/** Số liệu từ các view báo cáo: đã bỏ đơn hủy, tính theo giờ Việt Nam */
export async function queryDays(db: SupabaseClient, from: string, to: string): Promise<DayStat[]> {
  const read = <T>(view: string, columns: string, ...orderBy: string[]) =>
    readAll<T>((a, b) => {
      let q = db.from(view).select(columns).gte("day", from).lte("day", to).order("day");
      // Sắp xếp theo khóa duy nhất để phân trang không lặp hay sót dòng
      for (const c of orderBy) q = q.order(c);
      return q.range(a, b);
    });
  const [daily, hourly, revenue, printers, materials] = await Promise.all([
    read<DailyRow>("v_daily_orders", "day, channel, order_count", "channel"),
    read<HourlyRow>("v_hourly_orders", "day, hour, order_count", "hour"),
    read<RevenueRow>("v_daily_revenue", "day, cash_amount, transfer_amount, refund_amount"),
    read<PrinterRow>("v_printer_utilization", "day, printer_id, printer_name, printed_pages, busy_minutes, incident_count", "printer_id"),
    read<MaterialRow>("v_material_consumption", "day, supply_id, supply_name, unit, qty_used, qty_damaged", "supply_id"),
  ]);
  return toDayStats({ daily, hourly, revenue, printers, materials }, from, to);
}
