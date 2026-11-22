"use client";

import { CheckCircle2, Lock, LockKeyhole, Scale } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useMemo, useState } from "react";
import { StockReconcile } from "@/modules/inventory/components";
import { buildReconcileRows, diffQty, initialStock } from "@/modules/inventory/services";
import { RevenueBreakdown, ShiftLedger } from "@/modules/reports/components";
import { closedShifts, periodRevenue } from "@/modules/reports/services";

/** Admin đối chiếu doanh thu, sổ chốt ca và kho; chỉ chốt kỳ khi mọi chênh lệch đã được xử lý. */
export function ReconcileWorkspace() {
  const rows = useMemo(() => buildReconcileRows(initialStock), []);
  const [shifts, setShifts] = useState(closedShifts);
  const [adjustments, setAdjustments] = useState<Record<string, string>>({});
  const [closed, setClosed] = useState(false);

  const pendingShifts = shifts.filter((s) => s.status === "pending").length;
  const pendingStock = rows.filter((r) => diffQty(r) !== 0 && !adjustments[r.code]).length;
  const blockers = pendingShifts + pendingStock;

  return (
    <>
      <PageHero
        icon={Scale}
        eyebrow="Vận hành chi nhánh • BM6 / BM11"
        title="Đối chiếu & Chốt kỳ báo cáo"
        description={`Kỳ ${periodRevenue.label} • Chi nhánh Trung tâm. Chỉ chốt kỳ khi mọi chênh lệch đã được xử lý.`}
        actions={
        <div className="flex flex-col items-end gap-1.5">
          <button
            type="button"
            disabled={closed || blockers > 0}
            onClick={() => setClosed(true)}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-6 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none"
          >
            {closed ? <Lock className="size-5" /> : <LockKeyhole className="size-5" />}
            {closed ? "Kỳ đã chốt" : "Chốt kỳ báo cáo"}
          </button>
          {!closed && blockers > 0 && (
            <p className="text-xs text-muted-foreground">Còn {blockers} mục chênh lệch cần xử lý trước khi chốt.</p>
          )}
        </div>
        }
      />

      {closed && (
        <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-5 shrink-0" />
          Đã chốt kỳ {periodRevenue.label} (#KY-2505). Số liệu được lưu lại và chỉ có thể điều chỉnh bằng bản điều chỉnh có lý do.
        </p>
      )}

      <RevenueBreakdown data={periodRevenue} />

      <ShiftLedger
        shifts={shifts}
        locked={closed}
        onResolve={(code, reason) =>
          setShifts((list) => list.map((s) => (s.code === code ? { ...s, status: "resolved", resolution: reason } : s)))
        }
      />

      <StockReconcile
        rows={rows}
        adjustments={adjustments}
        locked={closed}
        onAdjust={(code, reason) => setAdjustments((a) => ({ ...a, [code]: reason }))}
      />
    </>
  );
}
