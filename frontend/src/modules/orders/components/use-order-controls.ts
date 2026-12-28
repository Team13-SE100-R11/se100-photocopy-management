"use client";

import { useCallback, useEffect, useState } from "react";
import { isLive } from "@/lib/mock-config";
import { transitionOrderAction } from "../actions";
import type { TrackedOrder } from "../services";

export type OrderControl = "pause" | "resume" | "cancel" | "confirm";

const doneText: Record<OrderControl, (code: string) => string> = {
  pause: (c) => `Đã tạm dừng đơn ${c}.`,
  resume: (c) => `Đã tiếp tục đơn ${c}.`,
  confirm: (c) => `Đơn ${c} đã vào hàng đợi in.`,
  cancel: (c) => `Đã hủy đơn ${c}.`,
};

/** Đơn thật từ API và các thao tác xác nhận, tạm dừng, tiếp tục, hủy của nhân viên */
export function useOrderControls(onMessage: (text: string, ok: boolean) => void) {
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLive("orders")) return;
    try {
      const res = await fetch("/api/orders?limit=200&active=1");
      if (!res.ok) return;
      const body = (await res.json().catch(() => null)) as { orders?: TrackedOrder[] } | null;
      if (Array.isArray(body?.orders)) setOrders(body.orders);
    } catch {
      /* giữ danh sách cũ nếu không gọi được API */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  /** Trả về true khi thành công */
  const submit = async (code: string, action: OrderControl, reason?: string) => {
    const target = orders.find((o) => o.code === code);
    if (!target) return false;
    setBusy(true);
    try {
      const res = await transitionOrderAction({ orderCode: code, action, expectedVersion: target.version, reason: reason?.trim() || undefined });
      if (!res.ok) {
        onMessage(res.error, false);
        return false;
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.code === code
            ? {
                ...o,
                dbStatus: res.data.status as TrackedOrder["dbStatus"],
                version: res.data.version,
                isPaused: res.data.is_paused,
                pauseReason: res.data.pause_reason ?? undefined,
                cancelReason: res.data.cancel_reason ?? undefined,
              }
            : o,
        ),
      );
      const paid = action === "cancel" ? target.amountPaid ?? 0 : 0;
      onMessage(doneText[action](code) + (paid > 0 ? " Khoản tiền cần hoàn nằm ở mục Hoàn tiền & Hóa đơn, chờ duyệt." : ""), true);
      return true;
    } finally {
      setBusy(false);
    }
  };

  return { orders, busy, submit, reload };
}
