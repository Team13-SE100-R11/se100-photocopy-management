"use client";

import { CheckCircle2, Lock, LockKeyhole, Scale } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useMemo, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { Notice } from "@/components/ui-kit";
import { isLive } from "@/lib/mock-config";
import { StockReconcile } from "@/modules/inventory/components";
import { buildReconcileRows, diffQty, initialStock, type ReconcileRow } from "@/modules/inventory/services";
import { adjustStockAction, closePeriodAction, reconcileAction, resolveShiftAction } from "@/modules/reports/actions";
import { RevenueBreakdown, ShiftLedger } from "@/modules/reports/components";
import { useActionData } from "@/modules/reports/components/use-action-data";
import type { ClosedShift, PeriodRevenue } from "@/modules/reports/dto";
import type { ActionResult } from "@/modules/reports/dto/report";
import { closedShifts, periodRevenue } from "@/modules/reports/services";

interface ViewProps {
  revenue: PeriodRevenue;
  shifts: ClosedShift[];
  rows: ReconcileRow[];
  adjustments: Record<string, string>;
  /** Thông báo khi kỳ đã chốt, null là chưa chốt */
  closedNote: string | null;
  /** Kỳ chưa kết thúc thì chưa chốt được */
  ended: boolean;
  busy?: boolean;
  onClosePeriod: () => void;
  onResolve: (code: string, reason: string) => void;
  onAdjust: (code: string, reason: string) => void;
}

function ReconcileView({ revenue, shifts, rows, adjustments, closedNote, ended, busy = false, onClosePeriod, onResolve, onAdjust }: ViewProps) {
  const closed = closedNote !== null;
  const pendingShifts = shifts.filter((s) => s.status === "pending").length;
  const pendingStock = rows.filter((r) => diffQty(r) !== 0 && !adjustments[r.code]).length;
  const blockers = pendingShifts + pendingStock;

  return (
    <>
      <PageHero
        icon={Scale}
        eyebrow="Vận hành chi nhánh"
        title="Đối chiếu & Chốt kỳ báo cáo"
        description={`Kỳ ${revenue.label} • Chi nhánh Trung tâm. Chỉ chốt kỳ khi mọi chênh lệch đã được xử lý.`}
        actions={
        <div className="flex flex-col items-end gap-1.5">
          <button
            type="button"
            disabled={closed || busy || !ended || blockers > 0}
            onClick={onClosePeriod}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg disabled:opacity-50 disabled:shadow-none"
          >
            {closed ? <Lock className="size-5" /> : <LockKeyhole className="size-5" />}
            {closed ? "Kỳ đã chốt" : "Chốt kỳ báo cáo"}
          </button>
          {!closed && !ended && <p className="text-xs text-muted-foreground">Chốt được khi hết tháng.</p>}
          {!closed && blockers > 0 && (
            <p className="text-xs text-muted-foreground">Còn {blockers} mục chênh lệch cần xử lý trước khi chốt.</p>
          )}
        </div>
        }
      />

      {closed && (
        <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-5 shrink-0" />
          {closedNote}
        </p>
      )}

      <RevenueBreakdown data={revenue} />

      <ShiftLedger
        shifts={shifts}
        locked={closed || busy}
        onResolve={onResolve}
      />

      <StockReconcile
        rows={rows}
        adjustments={adjustments}
        locked={closed || busy}
        onAdjust={onAdjust}
      />
    </>
  );
}

function MockReconcile() {
  const rows = useMemo(() => buildReconcileRows(initialStock), []);
  const [shifts, setShifts] = useState(closedShifts);
  const [adjustments, setAdjustments] = useState<Record<string, string>>({});
  const [closed, setClosed] = useState(false);
  return (
    <ReconcileView
      revenue={periodRevenue}
      shifts={shifts}
      rows={rows}
      adjustments={adjustments}
      closedNote={closed ? `Đã chốt kỳ ${periodRevenue.label}. Số liệu của kỳ đã được khóa.` : null}
      ended
      onClosePeriod={() => setClosed(true)}
      onResolve={(code, reason) => setShifts((list) => list.map((s) => (s.code === code ? { ...s, status: "resolved", resolution: reason } : s)))}
      onAdjust={(code, reason) => setAdjustments((a) => ({ ...a, [code]: reason }))}
    />
  );
}

/** Kỳ đã qua không đếm bù được nên chỉ báo cho Admin biết, không chặn chốt kỳ */
const uncountedNote = (rows: ReconcileRow[]) => {
  const names = rows.filter((r) => r.counted === null).map((r) => r.name);
  return names.length ? [`${names.length} vật tư chưa kiểm đếm trong kỳ: ${names.join(", ")}.`] : [];
};

/** Tháng hiện tại theo giờ Việt Nam, dạng yyyy-mm */
const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);

function LiveReconcile() {
  const [month, setMonth] = useState(thisMonth);
  const load = useMemo(() => () => reconcileAction(month), [month]);
  const { data, error, reload } = useActionData(load);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirmNode, ask] = useConfirm();

  const act = async (fn: () => Promise<ActionResult>) => {
    setBusy(true);
    setFailed(null);
    const r = await fn().catch(() => ({ ok: false as const, error: "Không kết nối được máy chủ. Vui lòng thử lại." }));
    if (!r.ok) setFailed(r.error);
    setBusy(false);
    reload();
  };

  return (
    <>
      {confirmNode}
      <label className="flex items-center gap-2 text-sm font-medium">
        Kỳ báo cáo
        <input
          type="month"
          value={month}
          max={thisMonth()}
          onChange={(e) => {
            if (!e.target.value) return;
            setFailed(null);
            setMonth(e.target.value);
          }}
          className="h-10 rounded-lg bg-card px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {(failed ?? error) && <Notice tone="error">{failed ?? error}</Notice>}
      {!data && !error && <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải số liệu kỳ…</p>}
      {data && (
        <ReconcileView
          revenue={{ label: data.label.toLowerCase(), ...data.revenue }}
          shifts={data.shifts}
          rows={data.stock}
          adjustments={Object.fromEntries(data.stock.flatMap((r) => (r.reason ? [[r.code, r.reason]] : [])))}
          closedNote={data.closedAt ? `Đã chốt kỳ ${data.label.toLowerCase()} lúc ${data.closedAt}. Doanh thu của kỳ đã được khóa.` : null}
          ended={data.ended}
          busy={busy}
          onClosePeriod={() =>
            ask({
              title: `Chốt kỳ ${data.label.toLowerCase()}?`,
              lines: ["Doanh thu của kỳ được lưu lại và không tính lại nữa.", "Không mở lại được kỳ đã chốt.", ...uncountedNote(data.stock)],
              confirmLabel: "Chốt kỳ",
              onConfirm: () => void act(() => closePeriodAction(month)),
            })
          }
          onResolve={(code, reason) => void act(() => resolveShiftAction(code, reason))}
          onAdjust={(code, reason) => {
            const closing = data.stock.find((r) => r.code === code)?.closingCode;
            if (closing) void act(() => adjustStockAction(closing, code, reason));
          }}
        />
      )}
    </>
  );
}

/** Admin đối chiếu doanh thu, sổ chốt ca và kho; chỉ chốt kỳ khi mọi chênh lệch đã được xử lý. */
export function ReconcileWorkspace() {
  return isLive("reports") ? <LiveReconcile /> : <MockReconcile />;
}
