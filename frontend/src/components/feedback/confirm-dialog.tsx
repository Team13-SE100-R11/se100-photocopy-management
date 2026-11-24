"use client";

import type { ReactNode } from "react";
import { ResponsiveDialog } from "@/components/responsive/responsive-dialog";
import { btnDanger, btnPrimary, btnSoft } from "@/components/ui-kit";

/** Hộp thoại xác nhận cho thao tác khó hoàn tác (khóa tài khoản, hủy đơn, chốt kỳ...). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = "Xác nhận",
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSoft}>Hủy</button>
          <button type="button" onClick={() => { onConfirm(); onClose(); }} className={danger ? btnDanger : btnPrimary}>{confirmLabel}</button>
        </>
      }
    >
      <div className="text-sm text-muted-foreground">{children}</div>
    </ResponsiveDialog>
  );
}
