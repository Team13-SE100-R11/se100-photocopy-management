"use client";

import { useState } from "react";
import { btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import type { PrinterUnit } from "../dto";
import { manualTargets, targetLabels, type ManualStatus } from "../services/printer-status";

/** Nút đổi trạng thái máy bằng tay; mọi thay đổi trừ dùng lại máy đều phải có lý do */
export function PrinterStatusControls({ printer, isAdmin, disabled, onChange }: { printer: PrinterUnit; isAdmin: boolean; disabled?: boolean; onChange: (to: ManualStatus, reason?: string) => Promise<boolean> }) {
  const [to, setTo] = useState<ManualStatus | null>(null);
  const [reason, setReason] = useState("");
  const targets = manualTargets(printer.state, isAdmin);
  const close = () => {
    setTo(null);
    setReason("");
  };
  if (to && targets.includes(to))
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <input autoFocus aria-label="Lý do" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={`Lý do ${targetLabels[to].toLowerCase()}`} className={cn(inputCls, "h-9 w-52")} />
        <button type="button" disabled={disabled || reason.trim().length < 3} onClick={async () => { if (await onChange(to, reason.trim())) close(); }} className={btnPrimary}>Xác nhận</button>
        <button type="button" onClick={close} className={btnSoft}>Đóng</button>
      </div>
    );
  return targets.map((t) => (
    <button key={t} type="button" disabled={disabled} onClick={() => (t === "ready" ? void onChange(t) : setTo(t))} className={btnSoft}>
      {targetLabels[t]}
    </button>
  ));
}
