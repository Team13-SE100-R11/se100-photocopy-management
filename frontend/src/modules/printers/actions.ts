"use server";

import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/modules/reports/dto/report";
import type { EmployeeOption, MaintenanceDraft, MaintenanceItem } from "./dto/maintenance";
import type { ManagedPrinter, PrinterHistoryRow, PrinterInput } from "./dto/printer";
import { createMaintenanceInDb, finishMaintenanceInDb, listMaintenanceFromDb, startMaintenanceInDb, updateScheduledInDb } from "./repositories/maintenance";
import { changePrinterStatusInDb, listPrinterHistoryFromDb, listPrintersFromDb, savePrinterInDb } from "./repositories/supabase";
import { maintenanceTimeError, toVnLocal } from "./services/maintenance";
import type { ManualStatus } from "./services/printer-status";

class UserError extends Error {}

async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("printers")) throw new UserError("Phân hệ máy in chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const { code, message } = e as { code?: string; message?: string };
    // P0001: lỗi nghiệp vụ do hàm trong database báo, viết sẵn cho người dùng
    if (code === "P0001" && message) return { ok: false, error: message };
    if (code === "40001") return { ok: false, error: "Dữ liệu vừa được người khác cập nhật, vui lòng thử lại." };
    if (code === "23505") return { ok: false, error: "Mã máy hoặc mã tài sản đã được dùng." };
    if (code === "23P01") return { ok: false, error: "Trùng với lịch bảo trì khác của máy này." };
    console.error(`[printers] ${name}`, e);
    return { ok: false, error: "Không kết nối được dữ liệu máy in. Vui lòng thử lại." };
  }
}

async function dbFor(roles: ("admin" | "staff")[]) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new UserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const { data: role, error } = await db.rpc("current_role_code");
  if (error) throw error;
  if (!roles.includes(role)) throw new UserError("Bạn không có quyền thực hiện thao tác này.");
  return { db, role: role as "admin" | "staff" };
}

export async function listPrintersAction(): Promise<ActionResult<ManagedPrinter[]>> {
  return run("listPrinters", async () => listPrintersFromDb((await dbFor(["admin", "staff"])).db));
}

export async function changePrinterStatusAction(id: string, to: ManualStatus, reason?: string): Promise<ActionResult> {
  return run("changePrinterStatus", async () => {
    await changePrinterStatusInDb((await dbFor(["admin", "staff"])).db, id, to, reason);
    return null;
  });
}

export async function savePrinterAction(input: PrinterInput, id?: string): Promise<ActionResult> {
  return run("savePrinter", async () => {
    const { db } = await dbFor(["admin"]);
    const clean = { ...input, code: input.code.trim().toUpperCase(), name: input.name.trim(), assetCode: input.assetCode.trim(), location: input.location.trim() };
    if (!clean.code || !clean.name) throw new UserError("Vui lòng nhập mã máy và tên máy.");
    await savePrinterInDb(db, clean, id);
    return null;
  });
}

export async function listPrinterHistoryAction(printerId: string): Promise<ActionResult<PrinterHistoryRow[]>> {
  return run("listPrinterHistory", async () => listPrinterHistoryFromDb((await dbFor(["admin", "staff"])).db, printerId));
}

export async function listMaintenanceAction(): Promise<ActionResult<{ items: MaintenanceItem[]; employees: EmployeeOption[] }>> {
  return run("listMaintenance", async () => listMaintenanceFromDb((await dbFor(["admin", "staff"])).db));
}

const checkTime = (startAt: string, endAt: string) => {
  const error = maintenanceTimeError(startAt, endAt, toVnLocal(new Date()));
  if (error) throw new UserError(error);
};

export async function createMaintenanceAction(draft: MaintenanceDraft): Promise<ActionResult> {
  return run("createMaintenance", async () => {
    const { db } = await dbFor(["admin"]);
    checkTime(draft.startAt, draft.endAt);
    const { data: accountId, error } = await db.rpc("current_account_id");
    if (error) throw error;
    await createMaintenanceInDb(db, draft, accountId);
    return null;
  });
}

export async function updateMaintenanceAction(id: string, patch: { startAt: string; endAt: string } | "cancel"): Promise<ActionResult> {
  return run("updateMaintenance", async () => {
    const { db } = await dbFor(["admin"]);
    if (patch !== "cancel") checkTime(patch.startAt, patch.endAt);
    if (!(await updateScheduledInDb(db, id, patch))) throw new UserError("Lịch này đã bắt đầu hoặc đã kết thúc.");
    return null;
  });
}

export async function startMaintenanceAction(id: string): Promise<ActionResult> {
  return run("startMaintenance", async () => {
    await startMaintenanceInDb((await dbFor(["admin"])).db, id);
    return null;
  });
}

export async function finishMaintenanceAction(id: string, result: string): Promise<ActionResult> {
  return run("finishMaintenance", async () => {
    await finishMaintenanceInDb((await dbFor(["admin"])).db, id, result);
    return null;
  });
}
