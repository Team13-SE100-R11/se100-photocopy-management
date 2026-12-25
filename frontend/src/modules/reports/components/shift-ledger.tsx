"use client";

import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { ReasonForm } from "@/components/reason-form";
import { formatSignedVnd, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClosedShift } from "../dto";

const statusMeta = {
  matched: { label: "Khớp", cls: "bg-emerald-100 text-emerald-700" },
  resolved: { label: "Đã xử lý", cls: "bg-sky-100 text-sky-700" },
  pending: { label: "Cần xử lý", cls: "bg-amber-100 text-amber-800" },
} as const;

/** Sổ chốt ca: ca lệch tiền phải được Admin xác nhận kèm lý do trước khi chốt kỳ. */
export function ShiftLedger({
  shifts,
  locked,
  onResolve,
}: {
  shifts: ClosedShift[];
  locked: boolean;
  onResolve: (code: string, reason: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const pending = shifts.filter((s) => s.status === "pending").length;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ClipboardCheck className="size-5 text-primary" />
            Sổ chốt ca
          </h2>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", pending ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700")}>
          {pending ? <AlertTriangle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
          {pending ? `${pending} ca cần xử lý` : "Tất cả ca đã khớp hoặc xử lý"}
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              <th className="rounded-l-lg px-3 py-3 text-left font-semibold">Ca</th>
              <th className="px-3 py-3 text-left font-semibold">Nhân viên</th>
              <th className="px-3 py-3 text-right font-semibold">Phải có</th>
              <th className="px-3 py-3 text-right font-semibold">Đếm được</th>
              <th className="px-3 py-3 text-right font-semibold">Chênh lệch</th>
              <th className="px-3 py-3 text-right font-semibold">Chuyển khoản (đã trừ hoàn)</th>
              <th className="rounded-r-lg px-3 py-3 text-left font-semibold">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((s) => {
              const diff = s.countedCash - s.expectedCash;
              const meta = statusMeta[s.status];
              return (
                <tr key={s.code} className="border-b border-border/60 align-top transition-colors last:border-0 hover:bg-primary/5">
                  <td className="px-3 py-3">
                    <p className="font-mono text-xs font-medium">{s.code}</p>
                    <p className="text-xs text-muted-foreground">{s.date} • {s.window}</p>
                  </td>
                  <td className="px-3 py-3">{s.staff}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatVnd(s.expectedCash)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatVnd(s.countedCash)}</td>
                  <td className={cn("px-3 py-3 text-right font-bold tabular-nums", diff === 0 ? "text-emerald-700" : diff < 0 ? "text-red-600" : "text-amber-700")}>
                    {formatSignedVnd(diff)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatVnd(s.transferTotal)}</td>
                  <td className="px-3 py-3">
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", meta.cls)}>{meta.label}</span>
                    {s.note && <p className="mt-1.5 max-w-64 text-xs text-muted-foreground">NV: {s.note}</p>}
                    {s.resolution && (
                      <p className="mt-1 flex max-w-64 items-start gap-1 text-xs text-sky-800">
                        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                        Admin: {s.resolution}
                      </p>
                    )}
                    {s.status === "pending" && !locked && (
                      <div className="mt-2">
                        {open === s.code ? (
                          <ReasonForm
                            placeholder="Kết luận xử lý chênh lệch…"
                            confirmLabel="Xác nhận"
                            onConfirm={(reason) => {
                              onResolve(s.code, reason);
                              setOpen(null);
                            }}
                            onCancel={() => setOpen(null)}
                          />
                        ) : (
                          <button type="button" onClick={() => setOpen(s.code)} className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15">
                            Xử lý chênh lệch
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {shifts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Chưa có ca nào được chốt trong kỳ này.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
