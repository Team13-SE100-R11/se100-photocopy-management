"use client";

import { AlertTriangle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface Ask {
  title: string;
  /** Các dòng mô tả thay đổi và ảnh hưởng */
  lines: ReactNode[];
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

/**
 * Hộp xác nhận cho thao tác quan trọng (hoàn tiền, đổi giá, phân quyền, chốt ca):
 * ghi rõ thay đổi gì và ảnh hưởng ra sao trước khi thực hiện.
 */
export function useConfirm(): [ReactNode, (a: Ask) => void] {
  const [ask, setAsk] = useState<Ask | null>(null);
  // Đưa ra document.body để `fixed` phủ cả màn hình dù thẻ cha có hiệu ứng làm mờ nền
  const node = ask && createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setAsk(null)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && setAsk(null)}
        className="w-full max-w-md rounded-2xl bg-card p-5 shadow-2xl"
      >
        <h2 id="confirm-title" className="flex items-center gap-2 text-lg font-semibold">
          <AlertTriangle className={ask.danger ? "size-5 text-red-600" : "size-5 text-amber-600"} />
          {ask.title}
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
          {ask.lines.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={() => setAsk(null)} className="h-10 rounded-lg bg-muted px-4 text-sm font-semibold">Quay lại</button>
          <button
            type="button"
            onClick={() => { ask.onConfirm(); setAsk(null); }}
            className={ask.danger ? "h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white" : "h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"}
          >
            {ask.confirmLabel ?? "Xác nhận"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
  return [node, setAsk];
}
