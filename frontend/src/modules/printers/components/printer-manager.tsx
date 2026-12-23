"use client";

import { History, Pencil, Plus, Printer } from "lucide-react";
import { useState } from "react";
import { Field, Notice, Panel, Pill, Table, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { listPrinterHistoryAction } from "../actions";
import type { PrinterState } from "../dto";
import type { ManagedPrinter, PrinterHistoryRow, PrinterInput, PrinterType } from "../dto/printer";
import { manualTargets, stateLabels, targetLabels, type ManualStatus } from "../services/printer-status";
import { PRINTERS_LIVE, offline, type usePrinters } from "./use-printers";

const typeLabels: Record<PrinterType, string> = {
  photocopier: "Photocopy",
  mono_laser: "Laser đen trắng",
  color_laser: "Laser màu",
  inkjet: "In phun",
  large_format: "Khổ lớn",
};

const tone: Record<PrinterState, "green" | "blue" | "amber" | "red" | "gray"> = {
  idle: "green",
  running: "blue",
  paused: "amber",
  error: "red",
  maintenance: "blue",
  retired: "gray",
};

const empty: PrinterInput = { code: "", name: "", type: "photocopier", assetCode: "", location: "", color: false, a3: false };
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Admin thêm, sửa máy in, đổi trạng thái và xem nhật ký (#89) */
export function PrinterManager({ store }: { store: ReturnType<typeof usePrinters> }) {
  const { printers, error, setStatus, save } = store;
  const [editing, setEditing] = useState<{ id?: string; input: PrinterInput } | null>(null);
  const [changing, setChanging] = useState<{ printer: ManagedPrinter; to: ManualStatus } | null>(null);
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<{ printer: ManagedPrinter; rows: PrinterHistoryRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  const run = async (fn: () => Promise<string | null>, done: string) => {
    setBusy(true);
    const err = await fn();
    setBusy(false);
    setMessage(err ? { text: err, tone: "error" } : { text: done, tone: "success" });
    return !err;
  };

  const apply = async (printer: ManagedPrinter, to: ManualStatus, why?: string) => {
    if (await run(() => setStatus(printer.id, to, why), `Đã đổi trạng thái ${printer.name}.`)) {
      setChanging(null);
      setReason("");
      setHistory(null);
    }
  };

  const showHistory = async (printer: ManagedPrinter) => {
    if (history?.printer.id === printer.id) return setHistory(null);
    const r = await listPrinterHistoryAction(printer.id).catch(() => offline);
    if (r.ok) setHistory({ printer, rows: r.data });
    else setMessage({ text: r.error, tone: "error" });
  };

  const edit = (p: ManagedPrinter) =>
    setEditing({
      id: p.id,
      input: { code: p.code, name: PRINTERS_LIVE ? p.name.slice(p.code.length + 1) : p.name, type: p.type, assetCode: p.assetCode, location: p.location, color: !!p.color, a3: !!p.a3 },
    });
  const set = (patch: Partial<PrinterInput>) => setEditing((e) => e && { ...e, input: { ...e.input, ...patch } });

  return (
    <>
      {(message || error) && <Notice tone={message?.tone ?? "error"}>{message?.text ?? error}</Notice>}

      {editing && (
        <Panel icon={editing.id ? Pencil : Plus} title={editing.id ? "Sửa thông tin máy in" : "Thêm máy in"}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Mã máy" htmlFor="pr-code"><input id="pr-code" value={editing.input.code} onChange={(e) => set({ code: e.target.value })} className={inputCls} /></Field>
            <Field label="Tên máy" htmlFor="pr-name"><input id="pr-name" value={editing.input.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} /></Field>
            <Field label="Loại máy" htmlFor="pr-type">
              <select id="pr-type" value={editing.input.type} onChange={(e) => set({ type: e.target.value as PrinterType })} className={inputCls}>
                {Object.entries(typeLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </Field>
            <Field label="Mã tài sản" htmlFor="pr-asset"><input id="pr-asset" value={editing.input.assetCode} onChange={(e) => set({ assetCode: e.target.value })} className={inputCls} /></Field>
            <Field label="Vị trí" htmlFor="pr-loc"><input id="pr-loc" value={editing.input.location} onChange={(e) => set({ location: e.target.value })} className={inputCls} /></Field>
            <div className="flex items-end gap-5 pb-2 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={editing.input.color} onChange={(e) => set({ color: e.target.checked })} className="size-4 accent-[var(--primary)]" />In màu</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={editing.input.a3} onChange={(e) => set({ a3: e.target.checked })} className="size-4 accent-[var(--primary)]" />Khổ A3</label>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy || !editing.input.code.trim() || !editing.input.name.trim()}
              onClick={async () => { if (await run(() => save(editing.input, editing.id), editing.id ? "Đã lưu thông tin máy in." : "Đã thêm máy in.")) setEditing(null); }}
              className={btnPrimary}
            >
              Lưu
            </button>
            <button type="button" onClick={() => setEditing(null)} className={btnSoft}>Hủy</button>
          </div>
        </Panel>
      )}

      <Panel
        icon={Printer}
        title="Danh sách máy in"
        description="Chỉ máy Sẵn sàng mới được gợi ý nhận lệnh in."
        actions={!editing && <button type="button" onClick={() => setEditing({ input: empty })} className={btnPrimary}><Plus className="size-4" />Thêm máy in</button>}
      >
        <Table head={[{ label: "Máy in" }, { label: "Loại" }, { label: "Khả năng" }, { label: "Trạng thái" }, { label: "Thao tác", right: true }]} min={860}>
          {printers.map((p) => (
            <tr key={p.id} className={rowCls}>
              <td className="px-3 py-3">
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">{[p.assetCode, p.location].filter(Boolean).join(" • ")}</p>
              </td>
              <td className="px-3 py-3">{typeLabels[p.type]}</td>
              <td className="px-3 py-3">{[p.color ? "Màu" : "Đen trắng", p.a3 ? "A3" : "A4"].join(" • ")}</td>
              <td className="px-3 py-3">
                <Pill tone={tone[p.state]}>{stateLabels[p.state]}</Pill>
                {p.state === "running" && p.currentJobCode && <p className="mt-1 text-xs text-muted-foreground">{p.currentJobCode}</p>}
                {p.state === "error" && <p className="mt-1 text-xs text-muted-foreground">{p.note}</p>}
              </td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap justify-end gap-2">
                  {manualTargets(p.state, true).map((to) => (
                    <button key={to} type="button" disabled={busy} onClick={() => (to === "ready" ? void apply(p, to) : setChanging({ printer: p, to }))} className={btnSoft}>
                      {targetLabels[to]}
                    </button>
                  ))}
                  <button type="button" aria-label={`Sửa ${p.name}`} onClick={() => edit(p)} className={btnSoft}><Pencil className="size-3.5" /></button>
                  {PRINTERS_LIVE && <button type="button" aria-label={`Nhật ký ${p.name}`} aria-expanded={history?.printer.id === p.id} onClick={() => void showHistory(p)} className={btnSoft}><History className="size-3.5" /></button>}
                </div>
                {changing?.printer.id === p.id && (
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    <input autoFocus aria-label="Lý do" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={`Lý do ${targetLabels[changing.to].toLowerCase()}`} className={cn(inputCls, "h-9 w-52")} />
                    <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void apply(p, changing.to, reason.trim())} className={btnPrimary}>Xác nhận</button>
                    <button type="button" onClick={() => { setChanging(null); setReason(""); }} className={btnSoft}>Đóng</button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      {history && (
        <Panel icon={History} title={`Nhật ký trạng thái: ${history.printer.name}`}>
          {history.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có lần đổi trạng thái nào.</p>
          ) : (
            <Table head={[{ label: "Thời điểm" }, { label: "Thay đổi" }, { label: "Lý do" }, { label: "Người thực hiện" }]} min={600}>
              {history.rows.map((h) => (
                <tr key={h.id} className={rowCls}>
                  <td className="px-3 py-2.5 tabular-nums">{fmt(h.at)}</td>
                  <td className="px-3 py-2.5">{h.from} → {h.to}</td>
                  <td className="px-3 py-2.5">{h.reason}</td>
                  <td className="px-3 py-2.5">{h.by}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      )}
    </>
  );
}
