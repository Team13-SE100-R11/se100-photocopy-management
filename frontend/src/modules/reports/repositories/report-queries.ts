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

/** Ghép hai view thành số liệu từng ngày; ngày không có đơn vẫn có mặt với số 0 để trung bình và biểu đồ đúng */
export function toDayStats(daily: DailyRow[], hourly: HourlyRow[], from: string, to: string): DayStat[] {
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
  return [...days.values()];
}

/** Số đơn theo ngày và theo giờ từ v_daily_orders, v_hourly_orders (đã bỏ đơn hủy, tính theo giờ Việt Nam) */
export async function queryDays(db: SupabaseClient, from: string, to: string): Promise<DayStat[]> {
  const [daily, hourly] = await Promise.all([
    readAll<DailyRow>((a, b) =>
      db.from("v_daily_orders").select("day, channel, order_count").gte("day", from).lte("day", to).order("day").order("channel").range(a, b),
    ),
    readAll<HourlyRow>((a, b) =>
      db.from("v_hourly_orders").select("day, hour, order_count").gte("day", from).lte("day", to).order("day").order("hour").range(a, b),
    ),
  ]);
  return toDayStats(daily, hourly, from, to);
}
