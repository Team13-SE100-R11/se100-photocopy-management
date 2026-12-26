"use server";

import { isLive } from "@/lib/mock-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { deductSupplyForPrintAction } from "@/modules/inventory/actions";
import { buildPrintDeductionKey, pagesToReams } from "@/modules/inventory/services";
import type { IncidentReport } from "@/modules/production/dto";
import type { ActionResult } from "@/modules/reports/dto/report";
import type { EmployeeOption, MaintenanceDraft, MaintenanceItem } from "./dto/maintenance";
import type { ManagedPrinter, PrinterHistoryRow, PrinterInput } from "./dto/printer";
import { createMaintenanceInDb, finishMaintenanceInDb, listMaintenanceFromDb, startMaintenanceInDb, updateScheduledInDb } from "./repositories/maintenance";
import type { LiveQueue } from "./dto/queue";
import { advanceEntryInDb, getEntryDetail, listPrinterViews, loadQueueFromDb, recordOutputInDb, startEntryInDb } from "./repositories/queue";
import { changePrinterStatusInDb, listPrinterHistoryFromDb, listPrintersFromDb, savePrinterInDb } from "./repositories/supabase";
import { needsOf } from "./services/live-queue";
import { maintenanceTimeError, toVnLocal } from "./services/maintenance";
import type { ManualStatus } from "./services/printer-status";
import { suggestPrinters } from "./services/queue-rules";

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

/** Dữ liệu của màn hình hàng đợi: lệnh in, máy, sự cố và nhật ký điều phối */
export async function loadQueueAction(): Promise<ActionResult<LiveQueue & { me: string; isAdmin: boolean; people: string[] }>> {
  return run("loadQueue", async () => {
    const { db, role } = await dbFor(["admin", "staff"]);
    const [queue, printers, employees, account] = await Promise.all([
      loadQueueFromDb(db),
      listPrintersFromDb(db),
      db.from("employees").select("account_id, full_name").eq("is_active", true).order("full_name"),
      db.rpc("current_account_id"),
    ]);
    if (employees.error) throw employees.error;
    if (account.error) throw account.error;
    return {
      ...queue,
      printers,
      isAdmin: role === "admin",
      me: employees.data.find((e) => e.account_id === account.data)?.full_name ?? "Nhân viên",
      people: [...employees.data.map((e) => e.full_name as string), "Thợ sửa máy bên ngoài"],
    };
  });
}

export async function startEntryAction(entryId: string, printerId: string, reason?: string): Promise<ActionResult> {
  return run("startEntry", async () => {
    await startEntryInDb((await dbFor(["admin", "staff"])).db, entryId, printerId, reason);
    return null;
  });
}

export async function recordOutputAction(entryId: string, completed: number, wasted: number, progress?: { id: string; version: number }): Promise<ActionResult> {
  return run("recordOutput", async () => {
    if (!Number.isSafeInteger(completed) || !Number.isSafeInteger(wasted)) throw new UserError("Số bản không hợp lệ.");
    if (!progress) throw new UserError("Phiên in đã thay đổi. Hãy tải lại hàng đợi.");
    await recordOutputInDb((await dbFor(["admin", "staff"])).db, entryId, completed, wasted, progress);
    return null;
  });
}

/** In xong hoặc gia công xong một lệnh; khi in xong thì trừ giấy trong kho (#109) */
export async function advanceEntryAction(entryId: string): Promise<ActionResult<{ next: "finishing" | "done"; stockWarning?: string }>> {
  return run("advanceEntry", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    const before = await getEntryDetail(db, entryId);
    const next = await advanceEntryInDb(db, entryId);
    if (before.status !== "printing" || !before.document || !isLive("inventory")) return { next };
    const d = before.document;
    const supplyCode = d.size === "A3" ? "VT-A3-IK70" : "VT-A4-DA80";
    const warnings: string[] = [];
    for (const [step, copies, movementType] of [["finish", before.completed, "print_out"], ["waste", before.wasted, "waste_out"]] as const) {
      if (!copies) continue;
      const r = await deductSupplyForPrintAction({
        supplyCode,
        quantity: pagesToReams(d.pages * copies, d.sides),
        movementType,
        idempotencyKey: buildPrintDeductionKey(entryId, supplyCode, step),
        orderId: before.orderId,
        note: `Trừ giấy tự động cho đơn ${before.orderCode}`,
      });
      if (!r.ok) warnings.push(r.error);
    }
    return { next, stockWarning: warnings[0] };
  });
}

const incidentError = (e: unknown) => {
  const message = (e as { message?: string }).message ?? "";
  if (/already (marked as incident|has an unresolved)/.test(message)) return new UserError("Máy này đang có phiếu sự cố chưa đóng.");
  if (/already been resolved/.test(message)) return new UserError("Phiếu sự cố này đã được đóng.");
  return e;
};

/** Lập phiếu sự cố: máy dừng, các lệnh đang in về hàng đợi; failover thì chuyển ngay sang máy phù hợp đang rảnh */
export async function reportIncidentAction(v: IncidentReport): Promise<ActionResult<{ interrupted: number; moved: string[] }>> {
  return run("reportIncident", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    const { data: actor, error: actorError } = await db.rpc("current_account_id");
    if (actorError) throw actorError;
    const before = (await loadQueueFromDb(db)).entries.filter((e) => e.status === "printing" && e.printerId === v.printerId);
    const { error } = await createAdminClient().rpc("create_print_incident", {
      p_incident_code: v.ticketCode,
      p_printer_id: v.printerId,
      p_description: v.description ? `${v.type}: ${v.description}` : v.type,
      p_reported_by: actor,
      p_severity: "critical",
      p_handling_plan: `Giao ${v.technician} xử lý`,
    });
    if (error) throw incidentError(error);
    const moved: string[] = [];
    if (v.failover) {
      for (const e of before) {
        const target = suggestPrinters(needsOf(e), await listPrinterViews(db))[0];
        if (!target) continue;
        try {
          await startEntryInDb(db, e.id, target.id, `Máy lỗi: ${v.type}`);
          moved.push(`${e.orderCode} → ${target.code}`);
        } catch (err) {
          // Phiếu đã lập; lệnh chưa chuyển được vẫn nằm ở bảng Điều phối
          console.error("[printers] failover", err);
        }
      }
    }
    return { interrupted: before.length, moved };
  });
}

export async function resolveIncidentAction(incidentId: string, version: number, resolution: string): Promise<ActionResult> {
  return run("resolveIncident", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    const { data: actor, error: actorError } = await db.rpc("current_account_id");
    if (actorError) throw actorError;
    if (resolution.trim().length < 5) throw new UserError("Kết quả xử lý cần tối thiểu 5 ký tự.");
    const { error } = await createAdminClient().rpc("resolve_print_incident", {
      p_incident_id: incidentId,
      p_expected_version: version,
      p_actor_id: actor,
      p_handling_plan: null,
      p_resolution: resolution.trim(),
    });
    if (error) throw incidentError(error);
    return null;
  });
}
