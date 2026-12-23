import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmployeeOption, MaintenanceDraft, MaintenanceItem } from "../dto/maintenance";
import { fromVnLocal, toVnLocal } from "../services/maintenance";

export async function listMaintenanceFromDb(db: SupabaseClient): Promise<{ items: MaintenanceItem[]; employees: EmployeeOption[] }> {
  const [items, employees] = await Promise.all([
    db
      .from("maintenance_schedules")
      .select("id, printer_id, kind, starts_at, ends_at, repeat_days, assignee_id, status, result")
      .order("starts_at", { ascending: false })
      .limit(100),
    db.from("employees").select("id, full_name").eq("is_active", true).order("full_name"),
  ]);
  if (items.error) throw items.error;
  if (employees.error) throw employees.error;
  const names = new Map(employees.data.map((e) => [e.id as string, e.full_name as string]));
  return {
    employees: employees.data.map((e) => ({ id: e.id, name: e.full_name })),
    items: items.data.map((m) => ({
      id: m.id,
      printerId: m.printer_id,
      kind: m.kind,
      startAt: toVnLocal(m.starts_at),
      endAt: toVnLocal(m.ends_at),
      repeatDays: m.repeat_days,
      assigneeId: m.assignee_id ?? "",
      assignee: names.get(m.assignee_id) ?? "Chưa phân công",
      status: m.status,
      result: m.result ?? undefined,
    })),
  };
}

export async function createMaintenanceInDb(db: SupabaseClient, d: MaintenanceDraft, createdBy: string) {
  const { error } = await db.from("maintenance_schedules").insert({
    printer_id: d.printerId,
    kind: d.kind,
    starts_at: fromVnLocal(d.startAt),
    ends_at: fromVnLocal(d.endAt),
    repeat_days: d.repeatDays,
    assignee_id: d.assigneeId || null,
    created_by: createdBy,
  });
  if (error) throw error;
}

/** Dời hoặc hủy lịch còn đang chờ; trả về false nếu lịch đã bắt đầu, xong hoặc bị hủy */
export async function updateScheduledInDb(db: SupabaseClient, id: string, patch: { startAt: string; endAt: string } | "cancel"): Promise<boolean> {
  const row = patch === "cancel" ? { status: "cancelled" } : { starts_at: fromVnLocal(patch.startAt), ends_at: fromVnLocal(patch.endAt) };
  const { data, error } = await db.from("maintenance_schedules").update(row).eq("id", id).eq("status", "scheduled").select("id");
  if (error) throw error;
  return data.length > 0;
}

export async function startMaintenanceInDb(db: SupabaseClient, id: string) {
  const { error } = await db.rpc("start_maintenance", { p_id: id });
  if (error) throw error;
}

export async function finishMaintenanceInDb(db: SupabaseClient, id: string, result: string) {
  const { error } = await db.rpc("finish_maintenance", { p_id: id, p_result: result });
  if (error) throw error;
}
