"use client";

import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  FileText,
  IdCard,
  ListChecks,
  Paperclip,
  Plus,
  ScanBarcode,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCurrentUserName } from "@/lib/current-user";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { ReceiptInput, StockItem, StockSettings } from "../dto";
import { stockRepository } from "../repositories";
import { closingStock, levelFor } from "../services";

interface Line {
  key: string;
  code: string;
  quantity: number;
  unitCost: number;
}

const field =
  "h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const lbl = "mb-1.5 block text-sm font-medium";
const num = (n: number) => n.toLocaleString("vi-VN");

function ReceiptForm({
  items,
  suppliers: suppliersProp,
  initialCodes,
  receiptCode,
  onClose,
  onSubmit,
}: {
  items: StockItem[];
  suppliers?: string[];
  initialCodes: string[];
  receiptCode: string;
  onClose: () => void;
  onSubmit: (v: ReceiptInput) => void;
}) {
  const defaultSuppliers = useMemo(() => stockRepository.listSuppliers(), []);
  const suppliers = suppliersProp?.length ? suppliersProp : defaultSuppliers;
  const byCode = (code: string) => items.find((i) => i.code === code)!;
  const actor = useCurrentUserName();
  const [openedAt] = useState(() => new Date());
  const [lines, setLines] = useState<Line[]>(() =>
    initialCodes.map((code, n) => {
      const it = items.find((i) => i.code === code)!;
      // Gợi ý số lượng để đưa tồn về khoảng nửa định mức tối đa
      const need = it.maxLevel / 2 - closingStock(it);
      return {
        key: `${code}-${n}`,
        code,
        quantity: Math.max(1, Math.ceil(need / it.receiveUnit.factor)),
        unitCost: it.unitCost,
      };
    }),
  );
  const [selected, setSelected] = useState(initialCodes[0] ?? "");
  const [overrides, setOverrides] = useState<Record<string, StockSettings>>({});
  const [supplier, setSupplier] = useState<string>(suppliers[0] ?? "");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(() => openedAt.toISOString().slice(0, 10));
  const [attachments, setAttachments] = useState<{ name: string; sizeMb: number }[]>([]);
  const [scan, setScan] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const scanRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLSelectElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const settingsOf = (it: StockItem): StockSettings =>
    overrides[it.code] ?? { minLevel: it.minLevel, maxLevel: it.maxLevel, alertEnabled: it.alertEnabled };
  const setSettings = (it: StockItem, p: Partial<StockSettings>) =>
    setOverrides((o) => ({ ...o, [it.code]: { ...settingsOf(it), ...p } }));

  const unused = items.filter((i) => !lines.some((l) => l.code === i.code));
  const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
  const totalAmount = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
  const sel = selected ? items.find((i) => i.code === selected) ?? null : null;
  const selSettings = sel ? settingsOf(sel) : null;

  const addItem = (code: string, quantity = 1) => {
    const it = byCode(code);
    setLines((ls) => [...ls, { key: `${code}-${Date.now()}`, code, quantity, unitCost: it.unitCost }]);
    setSelected(code);
    setAdding(false);
  };

  const removeLine = (key: string, code: string) => {
    setLines((ls) => {
      const next = ls.filter((x) => x.key !== key);
      if (selected === code && !next.some((x) => x.code === code)) {
        setSelected(next[0]?.code ?? "");
      }
      return next;
    });
  };

  const updateLine = (key: string, patch: Partial<Pick<Line, "quantity" | "unitCost">>) => {
    setLines((ls) => ls.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  };

  const handleScan = () => {
    const q = scan.trim().toLowerCase();
    if (!q) return;
    const it = items.find((i) => i.code.toLowerCase() === q);
    if (!it) {
      setScanError(`Không tìm thấy mã "${scan.trim()}".`);
      return;
    }
    setScanError(null);
    setScan("");
    if (lines.some((l) => l.code === it.code)) {
      setLines((ls) => ls.map((l) => (l.code === it.code ? { ...l, quantity: l.quantity + 1 } : l)));
      setSelected(it.code);
    } else addItem(it.code);
  };

  const invalidSettings = items.some((it) => {
    const s = overrides[it.code];
    return s && s.minLevel > s.maxLevel;
  });
  const canSubmit =
    lines.length > 0 && lines.every((l) => l.quantity >= 1 && l.unitCost >= 0) && invoiceNo.trim() !== "" && !invalidSettings;

  const openAdd = () => {
    setAdding(true);
    setTimeout(() => addRef.current?.focus(), 0);
  };

  const time = openedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

  return (
    <form
      className="flex h-full max-h-[inherit] flex-col"
      onKeyDown={(e) => {
        if (e.key === "F2") {
          e.preventDefault();
          scanRef.current?.focus();
        } else if (e.key === "F4") {
          e.preventDefault();
          openAdd();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSubmit) return;
        onSubmit({
          receiptCode,
          supplier,
          invoiceNo: invoiceNo.trim(),
          invoiceDate,
          lines: lines.map((l) => ({ code: l.code, quantity: l.quantity, unitCost: l.unitCost })),
          settings: overrides,
          attachments: attachments.map((a) => a.name),
        });
      }}
    >
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-primary/5 px-4 py-3 backdrop-blur md:items-start md:gap-4 md:p-5">
        <button
          type="button"
          aria-label="Quay lại"
          onClick={onClose}
          className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-primary/10 md:hidden"
        >
          <ArrowLeft className="size-5" />
        </button>
        <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground md:grid">
          <Boxes className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="receive-title" className="text-lg font-bold md:text-xl">
            Lập phiếu nhập kho vật tư
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:text-sm">
            <span className="font-semibold text-primary">{receiptCode}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5 sm:size-4" />Hôm nay, {time}</span>
            <span className="inline-flex items-center gap-1.5"><IdCard className="size-3.5 sm:size-4" />{actor}</span>
          </p>
        </div>
        <button
          type="button"
          aria-label="Đóng"
          onClick={onClose}
          className="hidden size-10 shrink-0 place-items-center rounded-lg hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:grid"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5">
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label htmlFor="rc-sup" className={lbl}>Nhà cung cấp</label>
                <select id="rc-sup" value={supplier} onChange={(e) => setSupplier(e.target.value)} className={field}>
                  {suppliers.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rc-inv" className={lbl}>Số hóa đơn VAT <span className="text-red-600">*</span></label>
                <input id="rc-inv" required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="VD: 0001234" className={field} />
              </div>
              <div>
                <label htmlFor="rc-date" className={lbl}>Ngày hóa đơn</label>
                <input id="rc-date" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={field} />
              </div>
            </section>

            <section>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
                  <ListChecks className="size-5 shrink-0 text-primary" />
                  Danh sách vật tư thực nhập ({String(lines.length).padStart(2, "0")} hạng mục)
                </h3>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {num(totalQty)} kiện nhập
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 basis-52">
                  <ScanBarcode className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={scanRef}
                    aria-label="Quét barcode hoặc nhập mã vật tư"
                    placeholder="Scan Barcode / QR (F2)..."
                    value={scan}
                    onChange={(e) => { setScan(e.target.value); setScanError(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleScan(); } }}
                    className={cn(field, "pl-9")}
                  />
                </div>
                {adding ? (
                  <select ref={addRef} aria-label="Chọn vật tư để thêm" defaultValue=""
                    onChange={(e) => e.target.value && addItem(e.target.value)}
                    onBlur={() => setAdding(false)}
                    className={cn(field, "w-full sm:w-64")}>
                    <option value="" disabled>Chọn vật tư…</option>
                    {unused.map((i) => <option key={i.code} value={i.code}>{i.name}</option>)}
                  </select>
                ) : (
                  <button type="button" onClick={openAdd} disabled={unused.length === 0}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 sm:w-auto">
                    <Plus className="size-4" />
                    Thêm vật tư (F4)
                  </button>
                )}
              </div>
              {scanError && <p role="alert" className="mt-1.5 text-sm font-medium text-red-600">{scanError}</p>}

              {/* Bảng nhập nhanh cho màn hình md trở lên */}
              <div className="mt-3 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] text-sm">
                  <thead>
                    <tr className="bg-primary/5 text-xs text-muted-foreground">
                      <th className="rounded-l-lg px-3 py-3 text-left font-semibold">Mã & Tên vật tư</th>
                      <th className="px-3 py-3 text-left font-semibold">ĐVT</th>
                      <th className="px-3 py-3 text-right font-semibold">SL Nhập</th>
                      <th className="px-3 py-3 text-right font-semibold">Đơn giá (VNĐ)</th>
                      <th className="px-3 py-3 text-right font-semibold">Thành tiền (VNĐ)</th>
                      <th className="px-3 py-3 text-left font-semibold">Tồn trước → nhập</th>
                      <th className="rounded-r-lg px-3 py-3"><span className="sr-only">Xóa</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => {
                      const it = byCode(l.code);
                      const before = closingStock(it);
                      const after = before + l.quantity * it.receiveUnit.factor;
                      const s = settingsOf(it);
                      const ok = levelFor(after, s.minLevel, true) === "ok";
                      return (
                        <tr key={l.key} onClick={() => setSelected(l.code)}
                          className={cn("cursor-pointer border-b border-border/60 last:border-0", l.code === selected && "bg-primary/5")}>
                          <td className="px-3 py-3">
                            <p className="font-medium">{it.name}</p>
                            <p className="text-xs text-muted-foreground">
                              <span className="font-mono text-primary">{it.code}</span>
                              {it.spec && <> • {it.spec}</>}
                            </p>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">{it.receiveUnit.label}</td>
                          <td className="px-3 py-3 text-right">
                            <input type="number" min={1} aria-label={`Số lượng nhập ${it.name}`} value={l.quantity}
                              onChange={(e) => updateLine(l.key, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                              className="h-9 w-20 rounded-md bg-primary/10 px-2 text-right text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                          </td>
                          <td className="px-3 py-3 text-right">
                            <input inputMode="numeric" aria-label={`Đơn giá ${it.name}`} value={num(l.unitCost)}
                              onChange={(e) => updateLine(l.key, { unitCost: Number(e.target.value.replace(/\D/g, "")) || 0 })}
                              className="h-9 w-28 rounded-md bg-transparent px-2 text-right font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold whitespace-nowrap text-primary">
                            {num(l.quantity * l.unitCost)}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", before <= s.minLevel ? "bg-red-100 text-red-700" : "bg-muted")}>{num(before)}</span>
                              <ArrowRight className="size-3.5 text-muted-foreground" />
                              <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700")}>{num(after)}</span>
                            </span>
                            <span className={cn("block text-[11px]", ok ? "text-emerald-700" : "text-red-600")}>
                              {ok ? "Đạt an toàn" : "Vẫn dưới định mức"} ({it.unit.toLowerCase()})
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button type="button" aria-label={`Bỏ ${it.name} khỏi phiếu`}
                              onClick={(e) => { e.stopPropagation(); removeLine(l.key, l.code); }}
                              className="grid size-9 place-items-center rounded-md text-red-600 hover:bg-red-100">
                              <Trash2 className="size-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {lines.length === 0 && (
                      <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Chưa có vật tư nào. Quét mã hoặc bấm “Thêm vật tư”.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Danh sách thẻ nhập liệu cho mobile dưới md (dùng chung state lines với bảng PC) */}
              <ul className="mt-3 space-y-3 md:hidden">
                {lines.map((l) => {
                  const it = byCode(l.code);
                  const before = closingStock(it);
                  const after = before + l.quantity * it.receiveUnit.factor;
                  const s = settingsOf(it);
                  const ok = levelFor(after, s.minLevel, true) === "ok";
                  const active = l.code === selected;
                  return (
                    <li
                      key={l.key}
                      onClick={() => setSelected(l.code)}
                      className={cn(
                        "rounded-xl bg-card p-3.5 shadow-sm ring-1 transition-colors",
                        active ? "bg-primary/5 ring-2 ring-primary" : "ring-foreground/10",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{it.name}</p>
                          <p className="text-xs text-muted-foreground">
                            <span className="font-mono text-primary">{it.code}</span> • {it.receiveUnit.label}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Bỏ ${it.name} khỏi phiếu`}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeLine(l.key, l.code);
                          }}
                          className="grid size-9 shrink-0 place-items-center rounded-md text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label className="block text-xs text-muted-foreground">
                          SL Nhập ({it.receiveUnit.label})
                          <input
                            type="number"
                            min={1}
                            aria-label={`SL nhập ${it.name} (mobile)`}
                            value={l.quantity}
                            onChange={(e) =>
                              updateLine(l.key, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
                            }
                            className="mt-1 h-10 w-full rounded-lg bg-primary/10 px-2.5 text-right text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </label>
                        <label className="block text-xs text-muted-foreground">
                          Đơn giá (VNĐ)
                          <input
                            inputMode="numeric"
                            aria-label={`Đơn giá ${it.name} (mobile)`}
                            value={num(l.unitCost)}
                            onChange={(e) =>
                              updateLine(l.key, { unitCost: Number(e.target.value.replace(/\D/g, "")) || 0 })
                            }
                            className="mt-1 h-10 w-full rounded-lg bg-muted px-2.5 text-right font-mono text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </label>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted-foreground">Tồn:</span>
                          <span className={cn("rounded px-1.5 py-0.5 font-semibold", before <= s.minLevel ? "bg-red-100 text-red-700" : "bg-muted")}>{num(before)}</span>
                          <ArrowRight className="size-3 text-muted-foreground" />
                          <span className={cn("rounded px-1.5 py-0.5 font-semibold", ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700")}>{num(after)}</span>
                          <span className={ok ? "text-emerald-700" : "text-red-600"}>({it.unit.toLowerCase()})</span>
                        </div>
                        <span className="font-mono text-sm font-bold text-primary">
                          {formatVnd(l.quantity * l.unitCost)}
                        </span>
                      </div>
                    </li>
                  );
                })}
                {lines.length === 0 && (
                  <li className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    Chưa có vật tư nào. Quét mã hoặc bấm “Thêm vật tư”.
                  </li>
                )}
              </ul>

              <p className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-primary/5 px-4 py-3 text-sm">
                <span className="font-medium">Tổng giá trị phiếu nhập (chưa VAT)</span>
                <b className="font-mono text-lg text-primary">{formatVnd(totalAmount)}</b>
              </p>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <h3 className="font-semibold">Thiết lập định mức tồn kho</h3>
              {sel && selSettings ? (
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-muted-foreground">{sel.name}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="st-min" className="mb-1 block text-xs text-muted-foreground">Tối thiểu (Min)</label>
                      <input id="st-min" type="number" min={0} value={selSettings.minLevel}
                        onChange={(e) => setSettings(sel, { minLevel: Math.max(0, Number(e.target.value) || 0) })} className={field} />
                    </div>
                    <div>
                      <label htmlFor="st-max" className="mb-1 block text-xs text-muted-foreground">Tối đa (Max)</label>
                      <input id="st-max" type="number" min={0} value={selSettings.maxLevel}
                        onChange={(e) => setSettings(sel, { maxLevel: Math.max(0, Number(e.target.value) || 0) })} className={field} />
                    </div>
                  </div>
                  {selSettings.minLevel > selSettings.maxLevel && (
                    <p role="alert" className="text-xs font-medium text-red-600">Mức tối thiểu không được lớn hơn mức tối đa.</p>
                  )}
                  <p className="rounded-lg bg-primary/5 p-3 text-xs text-muted-foreground">
                    Tiêu thụ kỳ này: <b className="text-foreground">{num(sel.issued)} {sel.unit.toLowerCase()}</b> (≈ {(sel.issued / 4.3).toFixed(1)} {sel.unit.toLowerCase()}/tuần).
                  </p>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span id="alert-label">Báo động khi tồn kho ≤ mức tối thiểu</span>
                    <button type="button" role="switch" aria-checked={selSettings.alertEnabled} aria-labelledby="alert-label"
                      onClick={() => setSettings(sel, { alertEnabled: !selSettings.alertEnabled })}
                      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", selSettings.alertEnabled ? "bg-primary" : "bg-muted-foreground/40")}>
                      <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform", selSettings.alertEnabled && "translate-x-5")} />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">Chọn một dòng vật tư để chỉnh định mức.</p>
              )}
            </section>

            <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold"><Paperclip className="size-4 text-primary" />Đính kèm chứng từ gốc</h3>
                <span className="text-xs font-medium text-emerald-700">{attachments.length} file đã lưu</span>
              </div>
              <ul className="mt-3 space-y-2">
                {attachments.map((a) => (
                  <li key={a.name} className="flex items-center gap-3 rounded-lg bg-primary/5 p-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-red-100 text-red-600"><FileText className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{a.name}</span>
                      <span className="block font-mono text-[11px] text-muted-foreground">{a.sizeMb} MB</span>
                    </span>
                    <button type="button" aria-label={`Gỡ ${a.name}`} onClick={() => setAttachments((as) => as.filter((x) => x.name !== a.name))}
                      className="grid size-9 place-items-center rounded-md hover:bg-primary/10"><X className="size-4" /></button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => fileRef.current?.click()}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary/10 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <UploadCloud className="size-4" />
                Tải lên hình ảnh biên bản giao nhận
              </button>
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf" className="sr-only" aria-label="Chọn chứng từ đính kèm"
                onChange={(e) => {
                  const added = Array.from(e.target.files ?? []).map((f) => ({ name: f.name, sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10 }));
                  setAttachments((as) => [...as, ...added.filter((n) => !as.some((x) => x.name === n.name))]);
                  e.target.value = "";
                }} />
            </section>
          </aside>
        </div>
      </div>

      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-4">
        {!canSubmit && (
          <p className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            {lines.length === 0 ? "Thêm ít nhất một vật tư." : invoiceNo.trim() === "" ? "Cần nhập số hóa đơn VAT." : "Kiểm tra lại số lượng và định mức."}
          </p>
        )}
        <button type="button" onClick={onClose} className="h-11 rounded-lg bg-muted px-5 text-sm font-medium hover:bg-muted/70">Hủy</button>
        <button type="submit" disabled={!canSubmit}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
          <CheckCircle2 className="size-4" />
          Xác nhận nhập kho
        </button>
      </footer>
    </form>
  );
}

/** Nội dung chỉ mount khi hộp thoại mở: form luôn mới, giờ lập phiếu là giờ mở */
export function ReceiveDialog({
  open,
  items,
  suppliers,
  initialCodes,
  receiptCode,
  onClose,
  onSubmit,
}: {
  open: boolean;
  items: StockItem[];
  suppliers?: string[];
  initialCodes: string[];
  receiptCode: string;
  onClose: () => void;
  onSubmit: (v: ReceiptInput) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="receive-title"
      className={cn(
        "m-0 h-dvh max-h-none w-screen max-w-none rounded-none bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50",
        "md:m-auto md:h-auto md:max-h-[calc(100dvh-2rem)] md:w-[min(72rem,calc(100vw-2rem))] md:rounded-2xl",
      )}
    >
      {open && (
        <ReceiptForm items={items} suppliers={suppliers} initialCodes={initialCodes} receiptCode={receiptCode} onClose={onClose} onSubmit={onSubmit} />
      )}
    </dialog>
  );
}
