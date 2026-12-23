"use client";

import { AlertTriangle, CalendarCog, CheckCircle2, ClipboardCheck, PlayCircle, Plus, Printer, UsersRound, Wrench } from "lucide-react";
import { useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Field, Notice, Panel, Pill, Table, Tabs, btnDanger, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import type { MaintenanceStatus } from "../dto/contracts";
import type { MaintenanceDraft, MaintenanceItem, MaintenanceKind } from "../dto/maintenance";
import { initialPrinters } from "../services";
import { addDays, fromVnLocal, kindLabels, maintenanceTimeError, mockEmployees, toVnLocal } from "../services/maintenance";
import { PrinterManager } from "./printer-manager";
import { maintenanceNow, useMaintenance } from "./use-maintenance";
import { PRINTERS_LIVE, usePrinters } from "./use-printers";

const MAX_PRINTERS_PER_OPERATOR = 2;
const shiftEmployees = mockEmployees.map((e) => e.name);

const statusMeta: Record<MaintenanceStatus, { label: string; tone: "amber" | "blue" | "green" | "gray" }> = {
  scheduled: { label: "Đã lên lịch", tone: "amber" },
  in_progress: { label: "Đang bảo trì", tone: "blue" },
  done: { label: "Hoàn tất", tone: "green" },
  cancelled: { label: "Đã hủy", tone: "gray" },
};

const fmt = (v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)} ${v.slice(11)}`;

type Assign = Record<string, Record<"morning" | "afternoon", string>>;
const shifts = [
  { id: "morning" as const, label: "Ca sáng", time: "07:00 – 13:00" },
  { id: "afternoon" as const, label: "Ca chiều", time: "13:00 – 19:00" },
];

/** Admin lập lịch bảo trì máy in và phân công nhân viên vận hành theo ca (4.6.5, 4.6.6). */
export function MaintenanceWorkspace() {
  const [tab, setTab] = useState<"schedule" | "assign" | "printers">("schedule");
  const store = usePrinters();
  const operable = store.printers.filter((p) => p.state !== "retired");
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);

  // --- lịch bảo trì ---
  const { items, employees, error: loadError, create, move, cancel, start, finish } = useMaintenance(store.reload);
  const printerName = (id: string) => store.printers.find((p) => p.id === id)?.name ?? "Máy đã gỡ";
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<MaintenanceDraft & { ack: boolean }>({ printerId: "", kind: "routine", startAt: "", endAt: "", repeatDays: 30, assigneeId: "", ack: false });
  const [conflict, setConflict] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [result, setResult] = useState("");
  const [moving, setMoving] = useState<{ id: string; startAt: string; endAt: string } | null>(null);

  /** Chạy một thao tác rồi báo kết quả; trả về true khi thành công */
  const run = async (fn: () => Promise<string | null>, done: string) => {
    setBusy(true);
    const err = await fn();
    setBusy(false);
    setMessage(err ? { text: err, tone: "error" } : { text: done, tone: "success" });
    return !err;
  };

  const openForm = () => {
    const day = addDays(maintenanceNow(), 1).slice(0, 10);
    setForm({ printerId: operable[0]?.id ?? "", kind: "routine", startAt: `${day}T08:00`, endAt: `${day}T10:00`, repeatDays: 30, assigneeId: employees[0]?.id ?? "", ack: false });
    setAdding((v) => !v);
  };

  const overlapsRunning = (printerId: string, startAt: string) => {
    // Máy đang in và lịch bắt đầu trong vòng 4 giờ tới: trùng với việc đang in
    const horizon = toVnLocal(new Date(new Date(fromVnLocal(maintenanceNow())).getTime() + 4 * 3_600_000));
    return store.printers.find((x) => x.id === printerId)?.state === "running" && startAt < horizon;
  };

  const submit = async () => {
    const timeError = maintenanceTimeError(form.startAt, form.endAt, maintenanceNow());
    setError(timeError);
    if (timeError) return;
    if (overlapsRunning(form.printerId, form.startAt) && !form.ack) {
      setConflict(`${printerName(form.printerId)} đang in và lịch bắt đầu trong 4 giờ tới. Hãy dời lịch hoặc xác nhận sẽ chuyển việc sang máy khác.`);
      return;
    }
    if (await run(() => create(form), `Đã lập lịch ${kindLabels[form.kind].toLowerCase()} cho ${printerName(form.printerId)}. Đến giờ, máy chuyển sang "Đang bảo trì" và không gán đơn mới.`)) {
      setAdding(false);
      setConflict(null);
    }
  };

  const startNow = (m: MaintenanceItem) => run(() => start(m.id), `${printerName(m.printerId)} chuyển sang "Đang bảo trì", ngừng nhận lệnh in mới.`);

  const finishNow = async (m: MaintenanceItem) => {
    if (await run(() => finish(m, result.trim()), `Đã ghi kết quả và chuyển ${printerName(m.printerId)} về "Sẵn sàng".${m.repeatDays ? ` Đã lên lịch kỳ kế tiếp sau ${m.repeatDays} ngày.` : ""}`)) {
      setFinishing(null);
      setResult("");
    }
  };

  const reschedule = async () => {
    if (!moving) return;
    const timeError = maintenanceTimeError(moving.startAt, moving.endAt, maintenanceNow());
    if (timeError) return setMessage({ text: timeError, tone: "error" });
    if (await run(() => move(moving.id, moving.startAt, moving.endAt), "Đã dời lịch bảo trì.")) setMoving(null);
  };

  // --- phân công ---
  const shiftPrinters = initialPrinters.filter((p) => p.state !== "retired");
  const [assign, setAssign] = useState<Assign>({
    konica: { morning: "Lê Văn Hùng", afternoon: "Ngô Thu Hà" },
    ricoh: { morning: "Lê Văn Hùng", afternoon: "Ngô Thu Hà" },
    hp: { morning: "", afternoon: "" },
    xerox: { morning: "Lê Văn Hùng", afternoon: "Ngô Thu Hà" },
  });
  const shiftPrinterName = (id: string) => initialPrinters.find((p) => p.id === id)?.name ?? id;
  const activeIds = initialPrinters.filter((p) => p.state === "idle" || p.state === "running").map((p) => p.id);

  const shiftWarnings = (shift: "morning" | "afternoon") => {
    const out: string[] = [];
    const uncovered = activeIds.filter((id) => !assign[id]?.[shift]);
    if (uncovered.length) out.push(`${uncovered.map(shiftPrinterName).join(", ")} chưa có người vận hành, hệ thống sẽ không điều phối đơn cho máy này.`);
    const load: Record<string, number> = {};
    shiftPrinters.forEach((p) => {
      const e = assign[p.id]?.[shift];
      if (e) load[e] = (load[e] ?? 0) + 1;
    });
    Object.entries(load).filter(([, n]) => n > MAX_PRINTERS_PER_OPERATOR).forEach(([e, n]) => out.push(`${e} đang vận hành ${n} máy, vượt khả năng ${MAX_PRINTERS_PER_OPERATOR} máy mỗi ca.`));
    return out;
  };

  const inProgressIds = new Set(items.filter((i) => i.status === "in_progress").map((i) => i.printerId));
  const upcoming = items.filter((i) => i.status === "scheduled").length;

  return (
    <>
      <PageHero
        icon={CalendarCog}
        eyebrow="Máy in và vật tư • Chỉ Admin"
        title={PRINTERS_LIVE ? "Máy in & Bảo trì" : "Bảo trì & Phân công vận hành"}
        description="Lịch bảo trì và phân công máy theo ca."
        actions={
          tab === "schedule" ? (
            <button type="button" onClick={openForm} className={btnPrimary}>
              <Plus className="size-4" />
              Lập lịch bảo trì
            </button>
          ) : undefined
        }
      />

      <Tabs
        label="Bảo trì và phân công"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "schedule", label: "Lịch bảo trì", icon: Wrench, badge: upcoming },
          // Phân công theo ca chưa nối database (UC 4.6.6), ẩn khi chạy dữ liệu thật để không lưu nhầm
          ...(PRINTERS_LIVE ? [] : [{ id: "assign" as const, label: "Phân công vận hành", icon: UsersRound }]),
          { id: "printers", label: "Máy in", icon: Printer },
        ]}
      />

      {(message || loadError) && <Notice tone={message?.tone ?? "error"}>{message?.text ?? loadError}</Notice>}

      {tab === "printers" ? (
        <PrinterManager store={store} />
      ) : tab === "schedule" ? (
        <>
          {adding && (
            <Panel icon={Plus} title="Lập lịch bảo trì">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Máy in" htmlFor="mt-printer">
                  <select id="mt-printer" value={form.printerId} onChange={(e) => setForm({ ...form, printerId: e.target.value, ack: false })} className={inputCls}>
                    {operable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
                <Field label="Loại bảo trì" htmlFor="mt-type">
                  <select id="mt-type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as MaintenanceKind })} className={inputCls}>
                    {Object.entries(kindLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Người phụ trách" htmlFor="mt-who">
                  <select id="mt-who" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })} className={inputCls}>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </Field>
                <Field label="Bắt đầu" htmlFor="mt-start"><input id="mt-start" type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value, ack: false })} className={inputCls} /></Field>
                <Field label="Kết thúc" htmlFor="mt-end"><input id="mt-end" type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} className={inputCls} /></Field>
                <Field label="Lặp lại sau (ngày)" htmlFor="mt-repeat" hint="Nhập 0 nếu chỉ làm một lần"><input id="mt-repeat" type="number" min={0} value={form.repeatDays} onChange={(e) => setForm({ ...form, repeatDays: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
              </div>
              {error && <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-medium text-red-700"><AlertTriangle className="size-4" />{error}</p>}
              {conflict && (
                <div role="alert" className="mt-3 rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200">
                  <p className="flex items-start gap-2 font-medium text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{conflict}</p>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-amber-900">
                    <input type="checkbox" checked={form.ack} onChange={(e) => setForm({ ...form, ack: e.target.checked })} className="size-4 accent-[var(--primary)]" />
                    Tôi sẽ chuyển việc đang in sang máy khác trước giờ bảo trì
                  </label>
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <button type="button" disabled={busy || !form.printerId} onClick={submit} className={btnPrimary}>Lưu lịch</button>
                <button type="button" onClick={() => { setAdding(false); setConflict(null); setError(null); }} className={btnSoft}>Hủy</button>
              </div>
            </Panel>
          )}

          <Panel title="Lịch bảo trì máy in" description="Đến giờ bắt đầu, máy chuyển sang Đang bảo trì và không được gán đơn mới.">
            <Table head={[{ label: "Máy in" }, { label: "Loại" }, { label: "Thời gian" }, { label: "Phụ trách" }, { label: "Trạng thái" }, { label: "Thao tác", right: true }]} min={860}>
              {[...items].sort((a, b) => b.startAt.localeCompare(a.startAt)).map((m) => {
                const meta = statusMeta[m.status];
                return (
                  <tr key={m.id} className={rowCls}>
                    <td className="px-3 py-3 font-medium">{printerName(m.printerId)}</td>
                    <td className="px-3 py-3">
                      {kindLabels[m.kind]}
                      {m.repeatDays > 0 && <span className="block text-xs text-muted-foreground">Lặp {m.repeatDays} ngày/lần</span>}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {moving?.id === m.id ? (
                        <div className="space-y-1">
                          <input aria-label="Bắt đầu mới" type="datetime-local" value={moving.startAt} onChange={(e) => setMoving({ ...moving, startAt: e.target.value })} className={cn(inputCls, "h-8 text-xs")} />
                          <input aria-label="Kết thúc mới" type="datetime-local" value={moving.endAt} onChange={(e) => setMoving({ ...moving, endAt: e.target.value })} className={cn(inputCls, "h-8 text-xs")} />
                        </div>
                      ) : (
                        <>{fmt(m.startAt)} → {fmt(m.endAt)}</>
                      )}
                    </td>
                    <td className="px-3 py-3">{m.assignee}</td>
                    <td className="px-3 py-3">
                      <Pill tone={meta.tone}>{meta.label}</Pill>
                      {m.result && <p className="mt-1 max-w-56 text-xs text-muted-foreground">{m.result}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {m.status === "scheduled" && moving?.id !== m.id && (
                          <>
                            <button type="button" disabled={busy} onClick={() => void startNow(m)} className={btnSoft}><PlayCircle className="size-3.5" />Bắt đầu</button>
                            <button type="button" onClick={() => setMoving({ id: m.id, startAt: m.startAt, endAt: m.endAt })} className={btnSoft}>Dời lịch</button>
                            <button type="button" disabled={busy} onClick={() => void run(() => cancel(m.id), "Đã hủy lịch bảo trì.")} className={btnDanger}>Hủy</button>
                          </>
                        )}
                        {moving?.id === m.id && (
                          <>
                            <button type="button" disabled={busy} onClick={() => void reschedule()} className={btnPrimary}>Lưu</button>
                            <button type="button" onClick={() => setMoving(null)} className={btnSoft}>Đóng</button>
                          </>
                        )}
                        {m.status === "in_progress" &&
                          (finishing === m.id ? (
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <input autoFocus aria-label="Kết quả bảo trì" value={result} onChange={(e) => setResult(e.target.value)} placeholder="Kết quả bảo trì" className={cn(inputCls, "h-9 w-52")} />
                              <button type="button" disabled={busy || result.trim().length < 5} onClick={() => void finishNow(m)} className={btnPrimary}><CheckCircle2 className="size-4" />Hoàn tất</button>
                            </div>
                          ) : (
                            <button type="button" onClick={() => setFinishing(m.id)} className={btnSoft}><ClipboardCheck className="size-3.5" />Ghi kết quả</button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Table>
            {inProgressIds.size > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">Đang bảo trì: {[...inProgressIds].map(printerName).join(", ")}.</p>
            )}
          </Panel>
        </>
      ) : (
        <Panel
          icon={UsersRound}
          title="Bảng phân công ngày 24/05/2025"
          description="Máy không có người trực trong ca sẽ không nhận đơn."
          actions={<button type="button" onClick={() => setMessage({ text: "Đã lưu bảng phân công vận hành.", tone: "success" })} className={btnPrimary}>Lưu bảng phân công</button>}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="rounded-l-lg px-3 py-3 text-left font-semibold">Máy in</th>
                  {shifts.map((s, i) => (
                    <th key={s.id} className={cn("px-3 py-3 text-left font-semibold", i === shifts.length - 1 && "rounded-r-lg")}>
                      {s.label} <span className="font-normal normal-case">({s.time})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shiftPrinters.map((p) => (
                  <tr key={p.id} className={rowCls}>
                    <td className="px-3 py-3">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{inProgressIds.has(p.id) ? "Đang bảo trì" : p.state === "error" ? "Đang gặp sự cố" : p.state === "maintenance" ? "Đang bảo trì" : p.state === "running" ? "Đang in" : "Sẵn sàng"}</p>
                    </td>
                    {shifts.map((s) => (
                      <td key={s.id} className="px-3 py-3">
                        <select
                          aria-label={`${p.name} – ${s.label}`}
                          value={assign[p.id]?.[s.id] ?? ""}
                          onChange={(e) => setAssign((a) => ({ ...a, [p.id]: { ...a[p.id], [s.id]: e.target.value } }))}
                          className={cn(inputCls, "h-9")}
                        >
                          <option value="">— Chưa phân công —</option>
                          {shiftEmployees.map((e) => <option key={e}>{e}</option>)}
                        </select>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {shifts.map((s) => {
              const w = shiftWarnings(s.id);
              return (
                <div key={s.id} className={cn("rounded-xl p-4 text-sm ring-1", w.length ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-900 ring-emerald-200")}>
                  <p className="flex items-center gap-2 font-semibold">
                    {w.length ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
                    {s.label}: {w.length ? "Thiếu nhân viên" : "Đủ người vận hành"}
                  </p>
                  {w.map((x) => <p key={x} className="mt-1 text-xs">{x}</p>)}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </>
  );
}
