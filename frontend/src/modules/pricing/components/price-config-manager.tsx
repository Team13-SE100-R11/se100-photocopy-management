"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { AlertTriangle, CalendarClock, Calculator, Lock, Plus, Save, Tags, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Notice, Panel, Pill, btnDanger, btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  FINISH_IDS,
  PAPER_IDS,
  SIZE_IDS,
  finishLabels,
  paperLabels,
  sizeLabels,
  printPrice,
  validateConfig,
  type FinishKey,
  type PaperKey,
  type PriceConfig,
  type PriceVersion,
  type SizeKey,
} from "../services/price-config";
import { pricingToday, usePriceVersions } from "./use-price-versions";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fmtDate = (iso: string) => iso.split("-").reverse().join("/");
const tomorrow = () => {
  const d = new Date(`${pricingToday()}T00:00:00`);
  d.setDate(d.getDate() + 1);
  // Định dạng theo giờ địa phương; toISOString đổi sang UTC sẽ lùi một ngày ở múi giờ Việt Nam
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function Num({ value, onChange, disabled, label, step = 1, className }: { value: number; onChange: (n: number) => void; disabled?: boolean; label: string; step?: number; className?: string }) {
  return (
    <input
      type="number"
      aria-label={label}
      min={0}
      step={step}
      disabled={disabled}
      value={Number.isNaN(value) ? "" : value}
      onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
      className={cn(inputCls, "h-9 text-right tabular-nums", className)}
    />
  );
}

const statusMeta = {
  active: { label: "Đang áp dụng", tone: "green" as const },
  scheduled: { label: "Chờ hiệu lực", tone: "amber" as const },
  retired: { label: "Đã ngừng", tone: "gray" as const },
};

/** Admin tạo phiên bản bảng giá mới; nhân viên chỉ xem (readOnly). Đơn đã chốt giữ giá của phiên bản cũ. */
export function PriceConfigManager({ readOnly = false }: { readOnly?: boolean }) {
  const { versions, loading, error: loadError, create, cancel } = usePriceVersions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<PriceConfig | null>(null);
  const [date, setDate] = useState(tomorrow());
  const [errors, setErrors] = useState<string[]>([]);
  const [conflict, setConflict] = useState<PriceVersion | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [trial, setTrial] = useState({ size: "A4" as SizeKey, paper: "ford80" as PaperKey, color: "color" as "color" | "bw", pages: 32, copies: 10 });

  const sorted = useMemo(() => [...versions].sort((a, b) => b.versionNo - a.versionNo), [versions]);
  const selected = versions.find((v) => v.id === selectedId) ?? versions.find((v) => v.status === "active") ?? sorted[0];
  const editing = draft !== null;
  const locked = !editing;

  const set = (fn: (c: PriceConfig) => void) =>
    setDraft((d) => {
      if (!d) return d;
      const next = clone(d);
      fn(next);
      return next;
    });

  const start = () => {
    const active = versions.find((v) => v.status === "active") ?? sorted[0];
    setDraft(clone(active.config));
    setDate(tomorrow());
    setErrors([]);
    setConflict(null);
    setMessage(null);
  };

  const commit = async (replaceId?: string) => {
    setSaving(true);
    const r = await create(date, draft!, replaceId);
    setSaving(false);
    if (!r.ok) {
      setErrors([r.error]);
      setConflict(null);
      return;
    }
    setSelectedId(r.data);
    setDraft(null);
    setConflict(null);
    setMessage({ text: `Đã lưu bảng giá mới, áp dụng từ ${fmtDate(date)}. Đơn đã xác nhận trước ngày này vẫn giữ giá cũ.` });
  };

  const [confirmNode, ask] = useConfirm();
  const [tab, setTab] = useState<"base" | "qty" | "trial">("base");
  const save = () => {
    const list = validateConfig(draft!);
    if (!date || date <= pricingToday()) list.push("Ngày hiệu lực phải sau ngày hôm nay.");
    setErrors(list);
    if (list.length) return;
    const clash = versions.find((v) => v.effectiveFrom === date && v.status !== "retired");
    if (clash) {
      setConflict(clash);
      return;
    }
    ask({
      title: "Lưu bảng giá mới?",
      lines: [
        <>Tạo phiên bản mới, áp dụng từ <b>{fmtDate(date)}</b>.</>,
        "Đơn đã xác nhận trước ngày này vẫn giữ giá cũ.",
        "Nhân viên thấy giá mới ở quầy và khách thấy trên web từ ngày hiệu lực.",
      ],
      confirmLabel: "Lưu bảng giá",
      onConfirm: () => void commit(),
    });
  };

  const removeScheduled = async (id: string) => {
    const err = await cancel(id);
    setSelectedId(null);
    setMessage({ text: err ?? "Đã hủy phiên bản chờ hiệu lực.", error: err !== null });
  };

  if (!selected) {
    return (
      <Notice tone={loading ? undefined : "error"}>
        {loading ? "Đang tải bảng giá…" : (loadError ?? "Chưa có bảng giá nào. Hãy nạp bảng giá khởi tạo trước.")}
      </Notice>
    );
  }
  const cfg = draft ?? selected.config;
  const result = printPrice(cfg, trial);

  return (
    <>
      {confirmNode}
      <PageHero
        icon={Tags}
        eyebrow={readOnly ? "Bảng giá • Chỉ xem" : "Bảng giá • Chỉ Admin được thiết lập"}
        title="Bảng giá dịch vụ in ấn"
        description="Đơn giá theo khổ giấy, loại giấy, màu, gia công, phí gấp và hệ số theo số lượng. Mỗi lần thay đổi tạo một phiên bản mới có ngày hiệu lực."
        actions={
          !readOnly && !editing ? (
            <button type="button" onClick={start} className={btnPrimary}>
              <Plus className="size-4" />
              Tạo phiên bản mới
            </button>
          ) : undefined
        }
      />

      {message && <Notice tone={message.error ? "error" : undefined}>{message.text}</Notice>}

      <div className="grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <h2 className="px-1 text-sm font-semibold">Các phiên bản</h2>
          {sorted.map((v) => {
            const m = statusMeta[v.status];
            const on = !editing && v.id === selected.id;
            return (
              <div key={v.id} className={cn("rounded-2xl bg-card p-4 shadow-sm ring-1 transition-all", on ? "ring-2 ring-primary" : "ring-foreground/8")}>
                <button type="button" disabled={editing} onClick={() => setSelectedId(v.id)} className="w-full text-left disabled:cursor-not-allowed">
                  <span className="flex items-center justify-between gap-2">
                    <b>Phiên bản {v.versionNo}</b>
                    <Pill tone={m.tone}>{m.label}</Pill>
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="size-3.5" />
                    Hiệu lực từ {fmtDate(v.effectiveFrom)}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{v.ordersUsing} đơn đã chốt • {v.createdBy}</span>
                </button>
                {!readOnly && v.status === "scheduled" && v.ordersUsing === 0 && (
                  <button type="button" onClick={() => void removeScheduled(v.id)} className={cn(btnDanger, "mt-2")}>
                    <Trash2 className="size-3.5" />
                    Hủy phiên bản
                  </button>
                )}
              </div>
            );
          })}
          {editing && (
            <div className="rounded-2xl bg-primary/5 p-4 text-sm ring-2 ring-primary/40">
              <b>Phiên bản mới (nháp)</b>
            </div>
          )}
        </aside>

        <div className="space-y-5">
          {locked && selected.status !== "scheduled" && (
            <p className="flex items-center gap-2 rounded-xl bg-muted/70 px-4 py-3 text-sm text-muted-foreground">
              <Lock className="size-4 shrink-0" />
              Phiên bản {selected.versionNo} {readOnly ? "chỉ xem" : "đã áp dụng cho đơn nên không sửa hoặc xóa được"}. Đơn đã xác nhận vẫn giữ giá theo phiên bản của nó.
            </p>
          )}

          {editing && (
            <Panel icon={CalendarClock} title="Ngày hiệu lực" description="Bảng giá mới chỉ áp dụng cho báo giá lập từ ngày này trở đi.">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="eff" className="mb-1.5 block text-sm font-medium">Áp dụng từ ngày</label>
                  <input id="eff" type="date" min={tomorrow()} value={date} onChange={(e) => setDate(e.target.value)} className={cn(inputCls, "w-48")} />
                </div>
              </div>
            </Panel>
          )}

          {/* Chia bảng giá thành tab để không phải cuộn qua mọi mục */}
          <div role="tablist" aria-label="Nhóm cấu hình giá" className="flex gap-1 overflow-x-auto rounded-xl bg-primary/5 p-1">
            {([["base", "Đơn giá & gia công"], ["qty", "Số lượng & phụ phí"], ["trial", "Tính thử"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={cn("h-9 flex-1 rounded-lg px-3 text-sm font-medium whitespace-nowrap", tab === id ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
          </div>
          {tab === "base" && (<>
          <Panel title="Đơn giá theo khổ giấy (giấy thường 70gsm, in 1 mặt)" description="Giá một trang. Loại giấy khác nhân thêm hệ số bên dưới.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead>
                  <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                    <th className="rounded-l-lg px-3 py-2.5 text-left font-semibold">Khổ giấy</th>
                    <th className="px-3 py-2.5 text-right font-semibold">In màu (đ)</th>
                    <th className="rounded-r-lg px-3 py-2.5 text-right font-semibold">In trắng đen (đ)</th>
                  </tr>
                </thead>
                <tbody>
                  {SIZE_IDS.map((s) => (
                    <tr key={s} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="px-3 py-2 text-left font-medium">{sizeLabels[s]}</th>
                      <td className="px-3 py-2"><Num label={`Giá màu ${sizeLabels[s]}`} value={cfg.base[s].color} disabled={locked} onChange={(n) => set((c) => { c.base[s].color = n; })} /></td>
                      <td className="px-3 py-2"><Num label={`Giá trắng đen ${sizeLabels[s]}`} value={cfg.base[s].bw} disabled={locked} onChange={(n) => set((c) => { c.base[s].bw = n; })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Panel title="Hệ số loại giấy">
              <ul className="space-y-2">
                {PAPER_IDS.map((p) => (
                  <li key={p} className="flex items-center justify-between gap-3 text-sm">
                    <span>{paperLabels[p]}</span>
                    <Num className="w-28" step={0.05} label={`Hệ số ${paperLabels[p]}`} value={cfg.paperFactor[p]} disabled={locked} onChange={(n) => set((c) => { c.paperFactor[p] = n; })} />
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Gia công sau in (đ)">
              <ul className="space-y-2">
                {FINISH_IDS.map((f: FinishKey) => (
                  <li key={f} className="flex items-center justify-between gap-3 text-sm">
                    <span>{finishLabels[f]}</span>
                    <Num className="w-28" label={`Giá ${finishLabels[f]}`} value={cfg.finishing[f]} disabled={locked} onChange={(n) => set((c) => { c.finishing[f] = n; })} />
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          </>)}
          {tab === "qty" && (<>
          <Panel title="Hệ số theo số lượng" description="Tổng số trang in của tệp (số trang × số bản). Các bậc không được chồng nhau.">
            <ul className="space-y-2">
              {cfg.qtyTiers.map((t, i) => (
                <li key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2 text-sm">
                  <Num label={`Bậc ${i + 1} từ`} value={t.min} disabled={locked} onChange={(n) => set((c) => { c.qtyTiers[i].min = n; })} />
                  <input
                    type="number"
                    aria-label={`Bậc ${i + 1} đến`}
                    min={0}
                    disabled={locked}
                    placeholder="Không giới hạn"
                    value={t.max ?? ""}
                    onChange={(e) => set((c) => { c.qtyTiers[i].max = e.target.value === "" ? null : Number(e.target.value); })}
                    className={cn(inputCls, "h-9 text-right")}
                  />
                  <Num label={`Bậc ${i + 1} hệ số`} step={0.01} value={t.factor} disabled={locked} onChange={(n) => set((c) => { c.qtyTiers[i].factor = n; })} />
                  {!locked && cfg.qtyTiers.length > 1 ? (
                    <button type="button" aria-label={`Xóa bậc ${i + 1}`} onClick={() => set((c) => { c.qtyTiers.splice(i, 1); })} className="grid size-9 place-items-center rounded-lg text-red-600 hover:bg-red-100">
                      <X className="size-4" />
                    </button>
                  ) : (
                    <span className="size-9" />
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-1 grid grid-cols-[1fr_1fr_1fr_auto] gap-2 text-[11px] text-muted-foreground"><span className="text-right">Từ</span><span className="text-right">Đến</span><span className="text-right">Hệ số</span><span className="w-9" /></p>
            {!locked && (
              <button type="button" onClick={() => set((c) => { const last = c.qtyTiers[c.qtyTiers.length - 1]; if (last.max === null) last.max = last.min + 999; c.qtyTiers.push({ min: (last.max ?? 0) + 1, max: null, factor: 0.85 }); })} className={cn(btnSoft, "mt-3")}>
                <Plus className="size-4" />
                Thêm bậc
              </button>
            )}
          </Panel>

          <Panel title="Phụ phí và quy tắc tính">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm font-medium">Phụ phí đơn gấp (%)<Num className="mt-1.5" label="Phụ phí đơn gấp" value={cfg.urgentFeePct} disabled={locked} onChange={(n) => set((c) => { c.urgentFeePct = n; })} /></label>
              <label className="text-sm font-medium">Phí chỉnh tệp (đ/tệp)<Num className="mt-1.5" label="Phí chỉnh tệp" value={cfg.fileEditFee} disabled={locked} onChange={(n) => set((c) => { c.fileEditFee = n; })} /></label>
              <label className="text-sm font-medium">Làm tròn tới (đ)<Num className="mt-1.5" label="Đơn vị làm tròn" value={cfg.roundingUnit} disabled={locked} onChange={(n) => set((c) => { c.roundingUnit = n; })} /></label>
              <label className="text-sm font-medium">Giữ báo giá (phút)<Num className="mt-1.5" label="Thời gian giữ báo giá" value={cfg.quoteHoldMinutes} disabled={locked} onChange={(n) => set((c) => { c.quoteHoldMinutes = n; })} /></label>
            </div>
          </Panel>

          </>)}
          {tab === "trial" && (<>
          <Panel icon={Calculator} title="Tính thử" description="Kiểm tra giá của một cấu hình ngay trên bảng giá đang xem.">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <select aria-label="Khổ giấy" value={trial.size} onChange={(e) => setTrial((t) => ({ ...t, size: e.target.value as SizeKey }))} className={inputCls}>
                {SIZE_IDS.map((s) => <option key={s} value={s}>{sizeLabels[s]}</option>)}
              </select>
              <select aria-label="Loại giấy" value={trial.paper} onChange={(e) => setTrial((t) => ({ ...t, paper: e.target.value as PaperKey }))} className={inputCls}>
                {PAPER_IDS.map((p) => <option key={p} value={p}>{paperLabels[p]}</option>)}
              </select>
              <select aria-label="Màu" value={trial.color} onChange={(e) => setTrial((t) => ({ ...t, color: e.target.value as "color" | "bw" }))} className={inputCls}>
                <option value="color">In màu</option>
                <option value="bw">Trắng đen</option>
              </select>
              <input type="number" min={1} aria-label="Số trang" value={trial.pages} onChange={(e) => setTrial((t) => ({ ...t, pages: Math.max(1, Number(e.target.value) || 1) }))} className={inputCls} />
              <input type="number" min={1} aria-label="Số bản" value={trial.copies} onChange={(e) => setTrial((t) => ({ ...t, copies: Math.max(1, Number(e.target.value) || 1) }))} className={inputCls} />
            </div>
            <p className="mt-3 text-sm">
              {result.qty.toLocaleString("vi-VN")} trang in × <b>{formatVnd(result.unit)}</b>/trang (hệ số số lượng ×{result.factor}) = <b className="text-primary">{formatVnd(result.total)}</b>
            </p>
          </Panel>

          </>)}

          {editing && (
            <div className="space-y-3">
              {errors.length > 0 && (
                <ul role="alert" className="space-y-1 rounded-xl bg-red-50 p-4 text-sm font-medium text-red-800 ring-1 ring-red-200">
                  {errors.map((e) => (
                    <li key={e} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{e}</li>
                  ))}
                </ul>
              )}
              {conflict && (
                <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200">
                  <p className="flex items-start gap-2 font-medium text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" />Ngày {fmtDate(date)} trùng với phiên bản {conflict.versionNo} ({statusMeta[conflict.status].label}). Bạn có muốn thay thế không?</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {conflict.ordersUsing === 0 && conflict.status === "scheduled" ? (
                      <button type="button" disabled={saving} onClick={() => void commit(conflict.id)} className={btnPrimary}>Thay thế phiên bản {conflict.versionNo}</button>
                    ) : (
                      <span className="text-xs text-amber-900">Phiên bản này đang áp dụng hoặc đã có đơn nên không thể thay thế. Hãy chọn ngày khác.</span>
                    )}
                    <button type="button" onClick={() => setConflict(null)} className={btnSoft}>Đổi ngày khác</button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={saving} onClick={save} className={btnPrimary}><Save className="size-4" />{saving ? "Đang lưu…" : "Lưu phiên bản mới"}</button>
                <button type="button" onClick={() => { setDraft(null); setErrors([]); setConflict(null); }} className={btnSoft}>Hủy</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
