import type { DayStat } from "../dto/report";

export type GroupBy = "day" | "month";

export interface RevenueRow {
  /** yyyy-mm-dd hoặc yyyy-mm */
  key: string;
  label: string;
  counter: number;
  remote: number;
  cash: number;
  transfer: number;
  refund: number;
  /** Tiền thu được trừ tiền hoàn (QĐ12) */
  net: number;
}

export interface ReportData {
  rows: RevenueRow[];
  totals: Omit<RevenueRow, "key" | "label"> & { orders: number; average: number; averageOrders: number };
  hours: { hour: number; orders: number }[];
  printers: { id: string; name: string; pages: number; busyMinutes: number; incidents: number; usagePct: number }[];
  materials: { id: string; name: string; unit: string; used: number; damaged: number; damagedPct: number }[];
}

/** Mở cửa 07:00 – 19:00 */
export const OPEN_MINUTES = 12 * 60;

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const labelOf = (key: string) => key.split("-").reverse().join("/");

/** Tổng hợp số liệu theo ngày hoặc tháng. Hàm thuần: không đọc dữ liệu, không phụ thuộc giao diện. */
export function buildReport(days: DayStat[], groupBy: GroupBy): ReportData {
  const rows = new Map<string, RevenueRow>();
  const hours = new Map<number, number>(Array.from({ length: 12 }, (_, i) => [i + 7, 0]));
  const printers = new Map<string, ReportData["printers"][number]>();
  const materials = new Map<string, ReportData["materials"][number]>();

  for (const d of days) {
    const key = groupBy === "month" ? d.day.slice(0, 7) : d.day;
    const r = rows.get(key) ?? { key, label: labelOf(key), counter: 0, remote: 0, cash: 0, transfer: 0, refund: 0, net: 0 };
    r.counter += d.counter;
    r.remote += d.remote;
    r.cash += d.cash;
    r.transfer += d.transfer;
    r.refund += d.refund;
    r.net = r.cash + r.transfer - r.refund;
    rows.set(key, r);

    for (const [h, n] of Object.entries(d.hours)) hours.set(Number(h), (hours.get(Number(h)) ?? 0) + n);
    for (const p of d.printers) {
      const x = printers.get(p.id) ?? { ...p, pages: 0, busyMinutes: 0, incidents: 0, usagePct: 0 };
      x.pages += p.pages;
      x.busyMinutes += p.busyMinutes;
      x.incidents += p.incidents;
      x.usagePct = pct(x.busyMinutes, OPEN_MINUTES * days.length);
      printers.set(p.id, x);
    }
    for (const m of d.materials) {
      const x = materials.get(m.id) ?? { ...m, used: 0, damaged: 0, damagedPct: 0 };
      x.used += m.used;
      x.damaged += m.damaged;
      x.damagedPct = pct(x.damaged, x.used + x.damaged);
      materials.set(m.id, x);
    }
  }

  const list = [...rows.values()].sort((a, b) => a.key.localeCompare(b.key));
  const sum = (f: (r: RevenueRow) => number) => list.reduce((s, r) => s + f(r), 0);
  const totals = { counter: sum((r) => r.counter), remote: sum((r) => r.remote), cash: sum((r) => r.cash), transfer: sum((r) => r.transfer), refund: sum((r) => r.refund), net: sum((r) => r.net) };
  return {
    rows: list,
    totals: { ...totals, orders: totals.counter + totals.remote, average: list.length ? Math.round(totals.net / list.length) : 0, averageOrders: list.length ? Math.round(((totals.counter + totals.remote) / list.length) * 10) / 10 : 0 },
    hours: [...hours].map(([hour, orders]) => ({ hour, orders })).sort((a, b) => a.hour - b.hour),
    printers: [...printers.values()],
    materials: [...materials.values()],
  };
}
