"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActionResult } from "@/modules/reports/dto/report";
import { createMaintenanceAction, finishMaintenanceAction, listMaintenanceAction, startMaintenanceAction, updateMaintenanceAction } from "../actions";
import type { EmployeeOption, MaintenanceDraft, MaintenanceItem } from "../dto/maintenance";
import { MAINTENANCE_DEMO_NOW, addDays, initialMaintenance, mockEmployees, toVnLocal } from "../services/maintenance";
import { PRINTERS_LIVE, offline } from "./use-printers";

export const maintenanceNow = () => (PRINTERS_LIVE ? toVnLocal(new Date()) : MAINTENANCE_DEMO_NOW);

/** Lịch bảo trì. Thao tác trả về lỗi dạng chữ, null là thành công. onChanged: tải lại máy in vì trạng thái máy đổi theo. */
export function useMaintenance(onChanged: () => void) {
  const [items, setItems] = useState<MaintenanceItem[]>(PRINTERS_LIVE ? [] : initialMaintenance);
  const [employees, setEmployees] = useState<EmployeeOption[]>(PRINTERS_LIVE ? [] : mockEmployees);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!PRINTERS_LIVE) return;
    const r = await listMaintenanceAction().catch(() => offline);
    setError(r.ok ? null : r.error);
    if (r.ok) {
      setItems(r.data.items);
      setEmployees(r.data.employees);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const change = async (onServer: () => Promise<ActionResult>, onMock: (is: MaintenanceItem[]) => MaintenanceItem[]) => {
    if (!PRINTERS_LIVE) {
      setItems(onMock);
      return null;
    }
    const r = await onServer().catch(() => offline);
    if (!r.ok) return r.error;
    await reload();
    onChanged();
    return null;
  };
  const patch = (id: string, p: Partial<MaintenanceItem>) => (is: MaintenanceItem[]) => is.map((x) => (x.id === id ? { ...x, ...p } : x));

  return {
    items,
    employees,
    error,
    create: (d: MaintenanceDraft) =>
      change(
        () => createMaintenanceAction(d),
        (is) => [...is, { ...d, id: `m${Date.now()}`, assignee: employees.find((e) => e.id === d.assigneeId)?.name ?? "Chưa phân công", status: "scheduled" }],
      ),
    move: (id: string, startAt: string, endAt: string) => change(() => updateMaintenanceAction(id, { startAt, endAt }), patch(id, { startAt, endAt })),
    cancel: (id: string) => change(() => updateMaintenanceAction(id, "cancel"), patch(id, { status: "cancelled" })),
    start: (id: string) => change(() => startMaintenanceAction(id), patch(id, { status: "in_progress" })),
    finish: (m: MaintenanceItem, result: string) =>
      change(
        () => finishMaintenanceAction(m.id, result),
        (is) => [
          ...patch(m.id, { status: "done", result })(is),
          ...(m.repeatDays > 0
            ? [{ ...m, id: `m${Date.now()}`, startAt: addDays(m.startAt, m.repeatDays), endAt: addDays(m.endAt, m.repeatDays), status: "scheduled" as const, result: undefined }]
            : []),
        ],
      ),
  };
}
