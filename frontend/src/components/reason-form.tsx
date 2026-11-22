"use client";

import { Check } from "lucide-react";
import { useState } from "react";

/** Form nhập lý do gọn trong dòng bảng; lý do là bắt buộc để duyệt điều chỉnh (QĐ11). */
export function ReasonForm({
  placeholder,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  placeholder: string;
  confirmLabel: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const ok = reason.trim().length >= 5;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        autoFocus
        aria-label="Lý do"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={placeholder}
        className="h-9 min-w-56 flex-1 rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <button
        type="button"
        disabled={!ok}
        onClick={() => onConfirm(reason.trim())}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-linear-to-r from-primary to-violet-600 px-3 text-sm font-semibold text-primary-foreground shadow-sm disabled:opacity-50"
      >
        <Check className="size-4" />
        {confirmLabel}
      </button>
      <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted">
        Hủy
      </button>
    </div>
  );
}
