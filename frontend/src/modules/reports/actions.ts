"use server";

import { isLive } from "@/lib/mock-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DashboardData, ShiftClosingInput, ShiftState } from "./dto";
import type { ActionResult, DayStat } from "./dto/report";
import { materialRepository } from "./repositories/material-repository";
import { operationsRepository, type ReconcileState } from "./repositories/operations-repository";
import { queryDays } from "./repositories/report-queries";
import { reviewRepository, type ReviewInput } from "./repositories/review-repository";
import { resultLabel, sourceLabel, type CopyrightReview } from "./services/copyright-review";
import { matchMaterial, validateMaterial, type MaterialMatch, type NewMaterial, type RestrictedMaterial } from "./services/copyright";

/** Lỗi có nội dung hiện được cho người dùng; lỗi khác chỉ ghi log ở server */
class UserError extends Error {}

/** Mã lỗi do hàm trong database chủ động báo, nội dung đã viết cho người dùng */
const EXPECTED = ["23514", "42501", "P0002"];
/** Thao tác gọi thẳng hàm database có kiểm tra nghiệp vụ */
const raised = new Set(["closeShift", "resolveShift", "adjustStock", "closePeriod"]);

async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("reports")) throw new UserError("Phân hệ báo cáo chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const { code, message } = (e ?? {}) as { code?: string; message?: string };
    if (code && EXPECTED.includes(code) && raised.has(name)) return { ok: false, error: `${message}.` };
    console.error(`[reports] ${name}`, e);
    return { ok: false, error: "Không kết nối được dữ liệu. Vui lòng thử lại." };
  }
}

/**
 * Client theo phiên Supabase của người gọi, sau khi kiểm tra vai trò trong database.
 * RLS vẫn là lớp chặn cuối; kiểm tra ở đây để báo lỗi rõ thay vì trả danh sách rỗng.
 */
async function dbFor(roles: ("admin" | "staff")[]) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new UserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const { data: role, error } = await db.rpc("current_role_code");
  if (error) throw error;
  if (!roles.includes(role)) throw new UserError("Bạn không có quyền thực hiện thao tác này.");
  return db;
}

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export async function listMaterialsAction(): Promise<ActionResult<RestrictedMaterial[]>> {
  return run("listMaterials", async () => materialRepository.list(await dbFor(["admin", "staff"])));
}

export async function createMaterialAction(input: NewMaterial): Promise<ActionResult> {
  return run("createMaterial", async () => {
    const db = await dbFor(["admin"]);
    const invalid = validateMaterial(input);
    if (invalid) throw new UserError(invalid);
    const { data: accountId, error } = await db.rpc("current_account_id");
    if (error) throw error;
    await materialRepository.create(db, input, accountId);
    return null;
  });
}

export async function setMaterialActiveAction(id: string, active: boolean): Promise<ActionResult> {
  return run("setMaterialActive", async () => {
    if (!UUID.test(id)) throw new UserError("Tài liệu không hợp lệ.");
    await materialRepository.setActive(await dbFor(["admin"]), id, active === true);
    return null;
  });
}

export async function removeMaterialAction(id: string): Promise<ActionResult> {
  return run("removeMaterial", async () => {
    if (!UUID.test(id)) throw new UserError("Tài liệu không hợp lệ.");
    await materialRepository.remove(await dbFor(["admin"]), id);
    return null;
  });
}

/**
 * So tên tệp với danh mục hạn chế cho trang đặt in. Khách vãng lai gọi được nên chỉ trả tên tài liệu
 * và mức hạn chế của tệp trùng, không trả danh mục hay từ khóa.
 */
export async function matchMaterialsAction(names: string[]): Promise<ActionResult<(MaterialMatch | null)[]>> {
  return run("matchMaterials", async () => {
    if (!Array.isArray(names) || names.length > 10 || names.some((n) => typeof n !== "string" || n.length > 300)) {
      throw new UserError("Danh sách tệp không hợp lệ.");
    }
    const list = await materialRepository.list(createAdminClient());
    return names.map((n) => {
      const m = matchMaterial(n, list);
      return m && { title: m.title, restriction: m.restriction };
    });
  });
}

export async function listReviewsAction(): Promise<ActionResult<CopyrightReview[]>> {
  return run("listReviews", async () => reviewRepository.list(await dbFor(["admin", "staff"])));
}

export async function decideReviewAction(v: ReviewInput): Promise<ActionResult> {
  return run("decideReview", async () => {
    const pages = v.totalPages;
    if (!UUID.test(v.id) || v.result === ("pending" as string) || !(v.result in resultLabel) || !(v.source in sourceLabel)) throw new UserError("Dữ liệu duyệt không hợp lệ.");
    if (pages !== null && (!Number.isInteger(pages) || pages < 1 || pages > 100_000)) throw new UserError("Tổng số trang không hợp lệ.");
    if (v.license.length > 100 || v.note.length > 500) throw new UserError("Giấy phép hoặc ghi chú quá dài.");
    const { error } = await reviewRepository.decide(await dbFor(["admin", "staff"]), v);
    if (error && EXPECTED.includes(error.code)) throw new UserError(`${error.message}.`);
    if (error) throw error;
    return null;
  });
}

export async function reportDaysAction(from: string, to: string): Promise<ActionResult<DayStat[]>> {
  return run("reportDays", async () => {
    if (!isDay(from) || !isDay(to) || from > to) throw new UserError("Khoảng ngày không hợp lệ.");
    if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000) throw new UserError("Chỉ xem được tối đa 1 năm mỗi lần.");
    return queryDays(await dbFor(["admin"]), from, to);
  });
}

export async function dashboardAction(): Promise<ActionResult<DashboardData>> {
  return run("dashboard", async () => operationsRepository.dashboard(await dbFor(["admin"])));
}

export async function shiftStateAction(): Promise<ActionResult<ShiftState>> {
  return run("shiftState", async () => operationsRepository.shift(await dbFor(["admin", "staff"])));
}

const isMoney = (v: unknown) => typeof v === "number" && Number.isInteger(v) && Math.abs(v) < 1e12;

export async function closeShiftAction(openedAt: string, v: ShiftClosingInput): Promise<ActionResult<string>> {
  return run("closeShift", async () => {
    if (typeof openedAt !== "string" || Number.isNaN(Date.parse(openedAt)) || !isMoney(v.openingFloat) || !isMoney(v.expectedCash) || !Array.isArray(v.stock) || v.stock.length > 200) {
      throw new UserError("Dữ liệu chốt ca không hợp lệ.");
    }
    if (v.cashNote.length > 500 || v.stockNote.length > 500) throw new UserError("Lý do quá dài.");
    return operationsRepository.closeShift(await dbFor(["admin", "staff"]), openedAt, v);
  });
}

const isMonth = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);

export async function reconcileAction(month: string): Promise<ActionResult<ReconcileState>> {
  return run("reconcile", async () => {
    if (!isMonth(month)) throw new UserError("Kỳ báo cáo không hợp lệ.");
    return operationsRepository.reconcile(await dbFor(["admin"]), month);
  });
}

export async function resolveShiftAction(code: string, reason: string): Promise<ActionResult> {
  return run("resolveShift", async () => {
    await operationsRepository.resolveShift(await dbFor(["admin"]), code, reason.slice(0, 500));
    return null;
  });
}

export async function adjustStockAction(closingCode: string, supplyCode: string, reason: string): Promise<ActionResult> {
  return run("adjustStock", async () => {
    await operationsRepository.adjustStock(await dbFor(["admin"]), closingCode, supplyCode, reason.slice(0, 500));
    return null;
  });
}

export async function closePeriodAction(month: string): Promise<ActionResult> {
  return run("closePeriod", async () => {
    if (!isMonth(month)) throw new UserError("Kỳ báo cáo không hợp lệ.");
    await operationsRepository.closePeriod(await dbFor(["admin"]), month);
    return null;
  });
}
