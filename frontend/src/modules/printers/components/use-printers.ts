"use client";

import { useCallback, useEffect, useState } from "react";
import { isLive } from "@/lib/mock-config";
import type { ActionResult } from "@/modules/reports/dto/report";
import { changePrinterStatusAction, listPrintersAction, savePrinterAction } from "../actions";
import type { ManagedPrinter, PrinterInput } from "../dto/printer";
import { initialPrinters } from "../services";
import { stateLabels, stateOfStatus, type ManualStatus } from "../services/printer-status";

export const PRINTERS_LIVE = isLive("printers");
export const offline = { ok: false as const, error: "Không kết nối được dữ liệu máy in. Vui lòng thử lại." };

const mockPrinters: ManagedPrinter[] = initialPrinters.map((p) => ({ ...p, code: p.name.split(" ")[0], type: p.color ? "color_laser" : "photocopier", location: "Quầy 1" }));

/** Danh sách máy in cho trang quản lý. Thao tác trả về lỗi dạng chữ, null là thành công. */
export function usePrinters() {
  const [printers, setPrinters] = useState<ManagedPrinter[]>(PRINTERS_LIVE ? [] : mockPrinters);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!PRINTERS_LIVE) return;
    const r = await listPrintersAction().catch(() => offline);
    setError(r.ok ? null : r.error);
    if (r.ok) setPrinters(r.data);
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const change = async (onServer: () => Promise<ActionResult>, onMock: (ps: ManagedPrinter[]) => ManagedPrinter[]) => {
    if (!PRINTERS_LIVE) {
      setPrinters(onMock);
      return null;
    }
    const r = await onServer().catch(() => offline);
    if (!r.ok) return r.error;
    await reload();
    return null;
  };

  return {
    printers,
    error,
    reload,
    setStatus: (id: string, to: ManualStatus, reason?: string) => {
      const state = stateOfStatus[to];
      return change(() => changePrinterStatusAction(id, to, reason), (ps) => ps.map((p) => (p.id === id ? { ...p, state, note: reason || stateLabels[state] } : p)));
    },
    save: (input: PrinterInput, id?: string) =>
      change(
        () => savePrinterAction(input, id),
        (ps) => (id ? ps.map((p) => (p.id === id ? { ...p, ...input } : p)) : [...ps, { ...input, id: `p${Date.now()}`, state: "idle", note: stateLabels.idle }]),
      ),
  };
}
