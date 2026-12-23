"use client";

import { BarChart3, Clock, FileSpreadsheet, FileText, Package, Printer, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { EmptyState, Notice, Panel, Table, Tabs, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DayStat } from "../dto/report";
import { reportRepository } from "../repositories/report-repository";
import { exportExcel, exportPdf, reportSheets } from "../services/report-export";
import { buildReport, type GroupBy } from "../services/report-service";

type Tab = "revenue" | "hours" | "printers" | "materials";

const { from: MIN, to: MAX } = reportRepository.bounds();
const scope = reportRepository.scope;
const vn = (d: string) => d.split("-").reverse().join("/");
const num = (n: number) => n.toLocaleString("vi-VN");

/** Lùi n ngày so với ngày cuối có số liệu */
const back = (n: number) => {
  const d = new Date(`${MAX}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  const v = d.toISOString().slice(0, 10);
  return v < MIN ? MIN : v;
};
const presets: { label: string; from: string; to: string; group: GroupBy }[] = [
  { label: "7 ngày", from: back(6), to: MAX, group: "day" },
  { label: "Tháng này", from: `${MAX.slice(0, 7)}-01`, to: MAX, group: "day" },
  { label: "Theo tháng", from: MIN, to: MAX, group: "month" },
];

/** Biểu đồ cột một chỉ số; nhãn trục thưa dần khi có nhiều cột */
function Bars({ data, format, label }: { data: { label: string; value: number }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const every = Math.ceil(data.length / 8);
  return (
    <div role="img" aria-label={label} className="flex h-52 items-end gap-1">
      {data.map((d, i) => (
        <div key={d.label} title={`${d.label}: ${format(d.value)}`} className="flex h-full min-w-0 flex-1 flex-col justify-end">
          <div className={cn("mx-auto w-full max-w-10 rounded-t", d.value === max ? "bg-brand-accent" : "bg-primary")} style={{ height: `${(Math.max(0, d.value) / max) * 100}%` }} />
          <span className="mt-1.5 h-4 text-center text-[11px] whitespace-nowrap text-muted-foreground">{i % every === 0 ? d.label.slice(0, 7).replace(/\/\d{0,1}$/, "") : ""}</span>
        </div>
      ))}
    </div>
  );
}

export function ReportWorkspace() {
  const [range, setRange] = useState({ from: presets[1].from, to: presets[1].to });
  const [group, setGroup] = useState<GroupBy>("day");
  const [tab, setTab] = useState<Tab>("revenue");
  const [days, setDays] = useState<DayStat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invalid = !range.from || !range.to || range.from > range.to;

  useEffect(() => {
    if (invalid) return;
    let live = true;
    reportRepository
      .days(range.from, range.to)
      .then((d) => {
        if (!live) return;
        setDays(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!live) return;
        // Bỏ số liệu cũ để không hiện nhầm số của khoảng ngày khác
        setDays([]);
        setError(e instanceof Error ? e.message : "Không tải được số liệu. Vui lòng thử lại.");
      });
    return () => {
      live = false;
    };
  }, [range.from, range.to, invalid]);

  const r = useMemo(() => buildReport(days ?? [], group), [days, group]);
  const empty = days !== null && r.totals.orders === 0 && !r.totals.cash && !r.totals.transfer && !r.totals.refund && !r.printers.length && !r.materials.length;
  const peak = r.hours.reduce((a, b) => (b.orders > a.orders ? b : a), r.hours[0]);
  const title = `Báo cáo từ ${vn(range.from)} đến ${vn(range.to)}`;
  const sheets = () => reportSheets(r, group === "month" ? "Tháng" : "Ngày", scope);
  const disabled = invalid || empty || !days;

  return (
    <>
      <PageHero
        title="Báo cáo"
        actions={
          <>
            <button type="button" disabled={disabled} className={btnPrimary}
              onClick={() => exportExcel(sheets(), `bao-cao-${range.from}-${range.to}.xlsx`).catch(() => setError("Không tạo được tệp Excel. Vui lòng thử lại."))}>
              <FileSpreadsheet className="size-4" />Xuất Excel
            </button>
            <button type="button" disabled={disabled} className={cn(btnSoft, "h-10")}
              onClick={() => { if (!exportPdf(sheets(), title)) setError("Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại."); }}>
              <FileText className="size-4" />Xuất PDF
            </button>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8">
        <div className="flex gap-2">
          {presets.map((p) => {
            const on = p.from === range.from && p.to === range.to && p.group === group;
            return (
              <button key={p.label} type="button" aria-pressed={on} onClick={() => { setRange({ from: p.from, to: p.to }); setGroup(p.group); }}
                className={cn("h-10 rounded-lg px-3 text-sm font-medium", on ? "bg-primary text-primary-foreground" : "bg-primary/5 hover:bg-primary/10")}>
                {p.label}
              </button>
            );
          })}
        </div>
        <label className="text-sm font-medium">Từ ngày<input type="date" min={MIN} max={MAX} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={cn(inputCls, "mt-1 block w-40")} /></label>
        <label className="text-sm font-medium">Đến ngày<input type="date" min={MIN} max={MAX} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={cn(inputCls, "mt-1 block w-40")} /></label>
        <label className="text-sm font-medium">Xem theo
          <select value={group} onChange={(e) => setGroup(e.target.value as GroupBy)} className={cn(inputCls, "mt-1 block w-28")}>
            <option value="day">Ngày</option>
            <option value="month">Tháng</option>
          </select>
        </label>
        {invalid && <p role="alert" className="text-sm font-medium text-red-700">Ngày bắt đầu phải trước ngày kết thúc.</p>}
      </div>

      <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          ...(scope.revenue
            ? [
                ["Doanh thu thuần", formatVnd(r.totals.net)],
                [group === "month" ? "Trung bình/tháng" : "Trung bình/ngày", formatVnd(r.totals.average)],
              ]
            : [[group === "month" ? "Số đơn trung bình/tháng" : "Số đơn trung bình/ngày", num(r.totals.averageOrders)]]),
          ["Số đơn", num(r.totals.orders)],
          ["Đơn online", r.totals.orders ? `${Math.round((r.totals.remote / r.totals.orders) * 100)}%` : "0%"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <Tabs<Tab> label="Loại báo cáo" value={tab} onChange={setTab} tabs={[
        { id: "revenue" as const, label: scope.revenue ? "Doanh thu & đơn" : "Số đơn", icon: Wallet },
        { id: "hours" as const, label: "Giờ cao điểm", icon: Clock },
        ...(scope.printers ? [{ id: "printers" as const, label: "Công suất máy", icon: Printer }] : []),
        ...(scope.materials ? [{ id: "materials" as const, label: "Vật tư tiêu hao", icon: Package }] : []),
      ]} />

      {empty || invalid ? (
        <EmptyState icon={BarChart3}>Không có số liệu trong khoảng ngày này.</EmptyState>
      ) : tab === "revenue" ? (
        <Panel title={scope.revenue ? "Doanh thu thuần" : "Số đơn"}>
          {scope.revenue ? (
          <Bars label="Doanh thu thuần theo thời gian" data={r.rows.map((x) => ({ label: x.label, value: x.net }))} format={formatVnd} />
          ) : (
            <Bars label="Số đơn theo thời gian" data={r.rows.map((x) => ({ label: x.label, value: x.counter + x.remote }))} format={(n) => `${num(n)} đơn`} />
          )}
          <div className="mt-5">
            <Table key={`${range.from}${range.to}${group}`} min={760} head={[{ label: group === "month" ? "Tháng" : "Ngày" }, { label: "Tại quầy", right: true }, { label: "Online", right: true }, ...(scope.revenue ? ["Tiền mặt", "Chuyển khoản", "Hoàn tiền", "Doanh thu thuần"] : ["Tổng"]).map((label) => ({ label, right: true }))]}>
              {[...r.rows].reverse().map((x) => (
                <tr key={x.key} className={rowCls}>
                  <td className="px-3 py-2.5 font-medium">{x.label}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{num(x.counter)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{num(x.remote)}</td>
                  {scope.revenue ? (
                    <>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatVnd(x.cash)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatVnd(x.transfer)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{x.refund ? `−${formatVnd(x.refund)}` : "0đ"}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatVnd(x.net)}</td>
                    </>
                  ) : (
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{num(x.counter + x.remote)}</td>
                  )}
                </tr>
              ))}
            </Table>
          </div>
        </Panel>
      ) : tab === "hours" ? (
        <Panel title={`Đông nhất lúc ${peak.hour}:00 – ${peak.hour + 1}:00`}>
          <Bars label="Số đơn theo khung giờ" data={r.hours.map((h) => ({ label: `${h.hour}h`, value: h.orders }))} format={(n) => `${num(n)} đơn`} />
        </Panel>
      ) : tab === "printers" ? (
        <Panel title="Công suất máy">
          <Table min={600} head={[{ label: "Máy" }, { label: "Số trang", right: true }, { label: "Giờ chạy", right: true }, { label: "Công suất", right: true }, { label: "Sự cố", right: true }]}>
            {r.printers.map((p) => (
              <tr key={p.id} className={rowCls}>
                <td className="px-3 py-3 font-medium">{p.name}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(p.pages)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(Math.round(p.busyMinutes / 6) / 10)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums" title="Giờ chạy so với giờ mở cửa">{num(p.usagePct)}%</td>
                <td className="px-3 py-3 text-right tabular-nums">{p.incidents}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      ) : (
        <Panel title="Vật tư tiêu hao">
          <Table min={560} head={[{ label: "Vật tư" }, { label: "Đã dùng", right: true }, { label: "Hỏng", right: true }, { label: "Tỷ lệ hỏng", right: true }]}>
            {r.materials.map((m) => (
              <tr key={m.id} className={rowCls}>
                <td className="px-3 py-3 font-medium">{m.name}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(m.used)} {m.unit}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(m.damaged)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(m.damagedPct)}%</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </>
  );
}
