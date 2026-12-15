import { DEMO_TODAY } from "@/modules/pricing/services/price-config";
import { weeklyStats } from "../services/dashboard-mock";
import { periodRevenue } from "../services/shift-mock";

/** Số liệu một ngày, ứng với các view v_daily_revenue, v_daily_orders, v_printer_utilization, v_material_consumption (docs/data/reports.md) */
export interface DayStat {
  /** yyyy-mm-dd */
  day: string;
  counter: number;
  remote: number;
  cash: number;
  transfer: number;
  refund: number;
  printers: { id: string; name: string; pages: number; busyMinutes: number; incidents: number }[];
  materials: { id: string; name: string; unit: string; used: number; damaged: number }[];
  /** Số đơn theo giờ, khóa 7–18 (view v_hourly_orders) */
  hours: Record<number, number>;
}

/** Tầng DAO của báo cáo: thay bản dữ liệu mẫu bằng bản đọc view Supabase mà không đổi service và giao diện. */
export interface ReportRepository {
  /** Các ngày có số liệu trong khoảng [from, to], cũ trước mới sau */
  days(from: string, to: string): Promise<DayStat[]>;
  /** Khoảng ngày có dữ liệu */
  bounds(): { from: string; to: string };
}

// ---------- Dữ liệu mẫu: 01/03/2025 đến "hôm nay" của bản demo, khớp tổng tháng 5 và 7 ngày gần nhất ----------
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Số giả ngẫu nhiên cố định theo ngày, để mỗi lần mở báo cáo số liệu không đổi */
const rnd = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Chia tổng theo trọng số, phần dư dồn cho các mục có phần lẻ lớn nhất nên tổng luôn đúng */
function share(total: number, weights: number[], step = 1): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (total / step) * (w / sum));
  const out = raw.map(Math.floor);
  let left = Math.round(total / step) - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((v, k) => [v - Math.floor(v), k] as const).sort((a, b) => b[0] - a[0]).map((v) => v[1])) {
    if (left-- <= 0) break;
    out[i]++;
  }
  return out.map((v) => v * step);
}

const HOUR_WEIGHT = [5, 9, 12, 13, 8, 5, 7, 10, 12, 11, 7, 3];
const MAY = { counter: periodRevenue.counterOrders, remote: periodRevenue.remoteOrders, gross: periodRevenue.cash + periodRevenue.transfer, refund: periodRevenue.refunds };

function month(y: number, m: number, lastDay: number, target: typeof MAY, fixed: Record<string, { counter: number; remote: number; gross: number }>): DayStat[] {
  const dates = Array.from({ length: lastDay }, (_, i) => new Date(y, m - 1, i + 1));
  const free = dates.filter((d) => !fixed[iso(d)]);
  const sumFixed = Object.values(fixed).reduce((a, b) => ({ counter: a.counter + b.counter, remote: a.remote + b.remote, gross: a.gross + b.gross }), { counter: 0, remote: 0, gross: 0 });
  // Chủ nhật vắng hơn ngày thường
  const w = free.map((d) => (d.getDay() === 0 ? 0.6 : 1) * (0.8 + 0.4 * rnd(m * 100 + d.getDate())));
  const counter = share(target.counter - sumFixed.counter, w);
  const remote = share(target.remote - sumFixed.remote, w);
  const gross = share(target.gross - sumFixed.gross, w, 1000);
  const refundDays = [3, 8, 14, 19].map((d) => iso(new Date(y, m - 1, d)));
  const refunds = share(target.refund, [3, 2, 4, 3], 1000);
  const cashShare = periodRevenue.cash / (periodRevenue.cash + periodRevenue.transfer);

  return dates.map((d) => {
    const day = iso(d);
    const k = free.indexOf(d);
    const v = fixed[day] ?? { counter: counter[k], remote: remote[k], gross: gross[k] };
    const seed = m * 100 + d.getDate();
    const cash = Math.round((v.gross * cashShare) / 1000) * 1000;
    const bw = Math.round((v.gross * 0.62) / 300);
    const color = Math.round((v.gross * 0.2) / 2000);
    const [p1, p2, p4] = share(bw, [5, 3.5, 1.5]);
    const unit = (id: string, name: string, pages: number, perMinute: number, incident = 0) => ({ id, name, pages, busyMinutes: Math.round(pages / perMinute), incidents: incident });
    const sheets = Math.round((bw + color) * 0.64);
    return {
      day,
      counter: v.counter,
      remote: v.remote,
      cash,
      transfer: v.gross - cash,
      refund: refunds[refundDays.indexOf(day)] ?? 0,
      printers: [
        unit("konica", "MI-01 Photocopy đen trắng", p1, 4),
        unit("xerox", "MI-02 Photocopy đen trắng", p2, 4, rnd(seed + 7) > 0.9 || day === DEMO_TODAY ? 1 : 0),
        unit("ricoh", "MI-03 In laser màu", color, 0.8, rnd(seed + 11) > 0.95 ? 1 : 0),
        unit("hp", "MI-04 In đen trắng (dự phòng)", p4, 3),
      ],
      materials: [
        { id: "a4", name: "Giấy A4", unit: "tờ", used: Math.round(sheets * 0.92), damaged: Math.round(sheets * 0.008 * (0.5 + rnd(seed + 3))) },
        { id: "a3", name: "Giấy A3", unit: "tờ", used: Math.round(sheets * 0.08), damaged: rnd(seed + 5) > 0.7 ? 1 : 0 },
        { id: "bw", name: "Mực đen", unit: "trang", used: bw, damaged: 0 },
        { id: "color", name: "Mực màu", unit: "trang", used: color, damaged: 0 },
      ],
      hours: Object.fromEntries(share(v.counter + v.remote, HOUR_WEIGHT.map((x, i) => x * (0.7 + 0.6 * rnd(seed * 13 + i)))).map((n, i) => [i + 7, n])),
    };
  });
}

const year = Number(DEMO_TODAY.slice(0, 4));
const fixedWeek = Object.fromEntries(
  weeklyStats.map((d) => [`${year}-${d.label.slice(3)}-${d.label.slice(0, 2)}`, { counter: d.counter, remote: d.remote, gross: Math.round(d.revenueMillion * 1_000_000) }]),
);
const all: DayStat[] = [
  ...month(year, 3, 31, { counter: 382, remote: 168, gross: 15_900_000, refund: 180_000 }, {}),
  ...month(year, 4, 30, { counter: 401, remote: 199, gross: 17_300_000, refund: 210_000 }, {}),
  ...month(year, 5, Number(DEMO_TODAY.slice(8)), MAY, fixedWeek),
];

export const reportRepository: ReportRepository = {
  days: async (from, to) => all.filter((d) => d.day >= from && d.day <= to),
  bounds: () => ({ from: all[0].day, to: all[all.length - 1].day }),
};
