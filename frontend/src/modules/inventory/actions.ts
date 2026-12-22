"use server";

import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/modules/reports/dto/report";
import type {
  ReceiptInput,
  StockAlertRecord,
  StockItem,
  StockReceiptSummary,
  SupplierRecord,
  SupplierUpsertInput,
  SupplyUpsertInput,
} from "./dto";
import {
  acknowledgeStockAlert,
  confirmStockReceipt,
  deductSupplyForPrint,
  listActiveStockAlerts,
  listSuppliers,
  listSupplies,
  setSupplyActive,
  upsertSupplier,
  upsertSupply,
} from "./repositories/supabase";

class UserError extends Error {}

async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("inventory")) throw new UserError("Phân hệ kho vật tư chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const pgCode = (e as { code?: string } | null)?.code;
    if (pgCode === "23505") {
      return { ok: false, error: "Mã vật tư / nhà cung cấp / phiếu nhập đã tồn tại." };
    }
    const msg = e instanceof Error ? e.message : "";
    console.error(`[inventory] ${name}`, e);
    return { ok: false, error: msg || "Không kết nối được dữ liệu kho. Vui lòng thử lại." };
  }
}

async function dbFor(roles: ("admin" | "staff")[]) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new UserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const { data: role, error } = await db.rpc("current_role_code");
  if (error) throw error;
  if (!roles.includes(role)) throw new UserError("Bạn không có quyền thực hiện thao tác này.");
  const { data: accountId, error: accErr } = await db.rpc("current_account_id");
  if (accErr) throw accErr;
  return { db, role: role as "admin" | "staff", accountId: accountId as string };
}

export async function listInventoryStateAction(): Promise<
  ActionResult<{
    supplies: StockItem[];
    suppliers: SupplierRecord[];
    alerts: StockAlertRecord[];
  }>
> {
  return run("listInventoryState", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    const [supplies, suppliers, alerts] = await Promise.all([
      listSupplies(db),
      listSuppliers(db),
      listActiveStockAlerts(db),
    ]);
    return { supplies, suppliers, alerts };
  });
}

export async function upsertSupplyAction(
  input: SupplyUpsertInput,
): Promise<ActionResult<{ id: string }>> {
  return run("upsertSupply", async () => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new UserError("Cần nhập mã và tên vật tư.");
    }
    const { db } = await dbFor(["admin", "staff"]);
    return upsertSupply(db, input);
  });
}

export async function setSupplyActiveAction(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  return run("setSupplyActive", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    await setSupplyActive(db, id, active);
    return null;
  });
}

export async function upsertSupplierAction(
  input: SupplierUpsertInput,
): Promise<ActionResult<SupplierRecord>> {
  return run("upsertSupplier", async () => {
    if (!input.code.trim() || !input.name.trim() || !input.phone.trim()) {
      throw new UserError("Cần nhập mã, tên và số điện thoại nhà cung cấp.");
    }
    const { db } = await dbFor(["admin", "staff"]);
    return upsertSupplier(db, input);
  });
}

export async function createStockReceiptAction(
  receipt: ReceiptInput,
  supplierId: string,
  supplyIdByCode: Record<string, string>,
): Promise<ActionResult<StockReceiptSummary>> {
  return run("createStockReceipt", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"]);
    if (!supplierId) throw new UserError("Vui lòng chọn nhà cung cấp hợp lệ.");
    return confirmStockReceipt(db, receipt, supplierId, supplyIdByCode, accountId);
  });
}

export async function deductSupplyForPrintAction(input: {
  supplyCode?: string;
  supplyId?: string;
  quantity: number;
  movementType?: "print_out" | "waste_out" | "incident_out";
  idempotencyKey: string;
  orderId?: string | null;
  progressId?: string | null;
  incidentId?: string | null;
  note?: string | null;
}): Promise<ActionResult<{ movement_code: string; qty_after: number }>> {
  return run("deductSupplyForPrint", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"]);
    let supplyId = input.supplyId ?? "";
    if (!supplyId && input.supplyCode) {
      const { data } = await db
        .from("supplies")
        .select("id")
        .eq("supply_code", input.supplyCode)
        .maybeSingle();
      supplyId = data?.id ?? "";
    }
    if (!supplyId) {
      throw new UserError(`Chưa có mã vật tư tương ứng trong kho để trừ tự động.`);
    }
    const mv = await deductSupplyForPrint(db, {
      supplyId,
      quantity: input.quantity,
      movementType: input.movementType ?? "print_out",
      idempotencyKey: input.idempotencyKey,
      orderId: input.orderId,
      progressId: input.progressId,
      incidentId: input.incidentId,
      actorId: accountId,
      note: input.note,
    });
    return { movement_code: mv.movement_code, qty_after: Number(mv.qty_after) };
  });
}

export async function acknowledgeStockAlertAction(alertId: string): Promise<ActionResult> {
  return run("acknowledgeStockAlert", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"]);
    await acknowledgeStockAlert(db, alertId, accountId);
    return null;
  });
}
