"use client";

import { Notice } from "@/components/ui-kit";
import { isLive } from "@/lib/mock-config";
import { closingStock, initialStock } from "@/modules/inventory/services";
import { closeShiftAction, shiftStateAction } from "../actions";
import { currentShift, shiftPayments } from "../services";
import { ShiftClosing } from "./shift-closing";
import { useActionData } from "./use-action-data";

const mockStock = initialStock.filter((i) => i.kind !== "supply").map((i) => ({ code: i.code, name: i.name, unit: i.unit, system: closingStock(i) }));
const load = () => shiftStateAction();

function LiveShift() {
  const { data, error } = useActionData(load);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải số liệu ca…</p>;
  return <ShiftClosing shift={data} payments={data.payments} stock={data.stock} onClose={(v) => closeShiftAction(data.openedAt, v)} />;
}

export function ShiftPage() {
  if (isLive("reports")) return <LiveShift />;
  return <ShiftClosing shift={currentShift} payments={shiftPayments} stock={mockStock} onClose={async () => ({ ok: true, data: currentShift.code })} />;
}
