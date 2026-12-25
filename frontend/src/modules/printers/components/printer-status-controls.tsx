"use client";

import { useState } from "react";
import { btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import type { PrinterUnit } from "../dto";
import { canConfirmChange, manualTargets, startChange, targetLabels, type ManualStatus, type StatusChange } from "../services/printer-status";

/** Nút đổi trạng thái của một máy; mọi thay đổi trừ dùng lại máy đều phải có lý do. Mỗi máy giữ ô lý do riêng. */
export function PrinterStatusControls({ printer, isAdmin, disabled, onChange }: { printer: PrinterUnit; isAdmin: boolean; disabled?: boolean; onChange: (to: ManualStatus, reason?: string) => Promise<boolean> }) {
  const [change, setChange] = useState<StatusChange | null>(null);
  const targets = manualTargets(printer.state, isAdmin);
  if (change && targets.includes(change.to))
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <input autoFocus aria-label="Lý do" value={change.reason} onChange={(e) => setChange({ ...change, reason: e.target.value })} placeholder={`Lý do ${targetLabels[change.to].toLowerCase()}`} className={cn(inputCls, "h-9 w-52")} />
        <button type="button" disabled={disabled || !canConfirmChange(change)} onClick={async () => { if (await onChange(change.to, change.reason.trim())) setChange(null); }} className={btnPrimary}>Xác nhận</button>
        <button type="button" onClick={() => setChange(null)} className={btnSoft}>Đóng</button>
      </div>
    );
  return targets.map((t) => (
    <button key={t} type="button" disabled={disabled} onClick={() => (t === "ready" ? void onChange(t) : setChange(startChange(t)))} className={btnSoft}>
      {targetLabels[t]}
    </button>
  ));
}
