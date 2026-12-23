"use client";

import { AlertTriangle, CheckCircle2, Scale, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { ReasonForm } from "@/components/reason-form";
import { formatPct, formatSignedVnd, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { diffQty, diffValue, wasteRate, type ReconcileRow } from "../services";

const num = (n: number) => n.toLocaleString("vi-VN");
const sign = (n: number) => (n === 0 ? "0" : `${n > 0 ? "+" : "−"}${num(Math.abs(n))}`);

/**
 * Đối chiếu kho cuối kỳ: tồn lý thuyết = đầu kỳ + nhập − dùng − hao phí đã ghi nhận.
 * Phần lệch so với số đếm thực tế là chênh lệch chưa giải thích, chỉ xử lý bằng điều chỉnh có lý do.
 */
export function StockReconcile({
  rows,
  adjustments,
  locked,
  onAdjust,
}: {
  rows: ReconcileRow[];
  /** Lý do Admin đã duyệt điều chỉnh, theo mã vật tư */
  adjustments: Record<string, string>;
  locked: boolean;
  onAdjust: (code: string, reason: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const diffs = rows.filter((r) => diffQty(r) !== 0);
  const unresolved = diffs.filter((r) => !adjustments[r.code]);
  const shortage = rows.reduce((s, r) => s + Math.min(0, diffValue(r)), 0);
  const wasteTotal = rows.reduce((s, r) => s + r.waste * r.unitCost, 0);

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Scale className="size-5 text-primary" />
            Đối chiếu kho vật tư
          </h2>
          <p className="text-sm text-muted-foreground">
            Tồn lý thuyết = đầu kỳ + nhập − dùng cho bản đạt − hao phí đã ghi nhận. Phần còn lệch so với số đếm là thất thoát chưa giải thích.
          </p>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", unresolved.length ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700")}>
          {unresolved.length ? <AlertTriangle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
          {unresolved.length ? `${unresolved.length} vật tư lệch chưa xử lý` : "Kho đã khớp hoặc đã điều chỉnh"}
        </span>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-xl bg-red-50 p-3">
          <dt className="text-xs text-muted-foreground">Thất thoát chưa giải thích</dt>
          <dd className="font-bold text-red-700">{formatVnd(Math.abs(shortage))}</dd>
        </div>
        <div className="rounded-xl bg-amber-50 p-3">
          <dt className="text-xs text-muted-foreground">Hao phí hợp lệ đã ghi nhận</dt>
          <dd className="font-bold text-amber-800">{formatVnd(wasteTotal)}</dd>
        </div>
        <div className="rounded-xl bg-primary/5 p-3">
          <dt className="text-xs text-muted-foreground">Vật tư có chênh lệch</dt>
          <dd className="font-bold">{diffs.length}/{rows.length} mã</dd>
        </div>
      </dl>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              <th className="rounded-l-lg px-3 py-3 text-left font-semibold">Vật tư</th>
              <th className="px-3 py-3 text-right font-semibold">Đầu kỳ</th>
              <th className="px-3 py-3 text-right font-semibold">Nhập</th>
              <th className="px-3 py-3 text-right font-semibold">Dùng</th>
              <th className="px-3 py-3 text-right font-semibold">Hao phí</th>
              <th className="px-3 py-3 text-right font-semibold">Tồn lý thuyết</th>
              <th className="px-3 py-3 text-right font-semibold">Đếm thực tế</th>
              <th className="px-3 py-3 text-right font-semibold">Chênh lệch</th>
              <th className="rounded-r-lg px-3 py-3 text-left font-semibold">Xử lý</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const dq = diffQty(r);
              const reason = adjustments[r.code];
              return (
                <tr key={r.code} className="border-b border-border/60 align-top transition-colors last:border-0 hover:bg-primary/5">
                  <td className="px-3 py-3">
                    <p className="font-medium">{r.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{r.code} • {r.unit}</p>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{num(r.opening)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{num(r.received)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{num(r.used)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {num(r.waste)}
                    <span className="block text-[11px] text-muted-foreground">{formatPct(wasteRate(r))}</span>
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">
                    {num(r.theoretical)}
                    {!!r.adjusted && <span className="block text-[11px] font-normal text-muted-foreground">Điều chỉnh {sign(r.adjusted)}</span>}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{r.counted === null ? "—" : num(r.counted)}</td>
                  <td className={cn("px-3 py-3 text-right font-bold tabular-nums", r.counted === null ? "text-muted-foreground" : dq === 0 ? "text-emerald-700" : dq < 0 ? "text-red-600" : "text-amber-700")}>
                    {r.counted === null ? "Chưa đếm" : dq === 0 ? "Khớp" : sign(dq)}
                    {dq !== 0 && <span className="block text-[11px] font-medium">{formatSignedVnd(diffValue(r))}</span>}
                  </td>
                  <td className="px-3 py-3">
                    {r.counted === null ? null : dq === 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="size-4" />Không cần</span>
                    ) : reason ? (
                      <p className="flex max-w-60 items-start gap-1 text-xs text-sky-800">
                        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                        Đã điều chỉnh: {reason}
                      </p>
                    ) : locked ? (
                      <span className="text-xs text-muted-foreground">Kỳ đã chốt</span>
                    ) : open === r.code ? (
                      <ReasonForm
                        placeholder="Lý do điều chỉnh tồn kho…"
                        confirmLabel="Duyệt"
                        onConfirm={(text) => {
                          onAdjust(r.code, text);
                          setOpen(null);
                        }}
                        onCancel={() => setOpen(null)}
                      />
                    ) : (
                      <button type="button" onClick={() => setOpen(r.code)} className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15">
                        Duyệt điều chỉnh
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
