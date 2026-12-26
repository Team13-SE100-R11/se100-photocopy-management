"use server";

import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/modules/reports/dto/report";
import type { ManagedPrinter, PrinterHistoryRow, PrinterInput } from "./dto/printer";
import { changePrinterStatusInDb, listPrinterHistoryFromDb, listPrintersFromDb, savePrinterInDb } from "./repositories/supabase";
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
