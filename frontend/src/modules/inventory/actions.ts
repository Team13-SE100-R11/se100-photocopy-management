"use server";

import { actionDb } from "@/lib/action-auth";
import { dbErrorMessage, UserError } from "@/lib/action-result";
import { isLive } from "@/lib/mock-config";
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
  listPaperSupplies,
  listSuppliers,
  listSupplies,
  setSupplyActive,
  upsertSupplier,
  upsertSupply,
} from "./repositories/supabase";
import { buildPrintDeductionKey, paperQuantity, pickPaper } from "./services";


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
    console.error(`[inventory] ${name}`, e);
    return { ok: false, error: dbErrorMessage(e, "Không kết nối được dữ liệu kho. Vui lòng thử lại.") };
  }
}

const dbFor = actionDb;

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
    const { db } = await dbFor(["admin", "staff"], "inventory.manage");
    return upsertSupply(db, input);
  });
}

export async function setSupplyActiveAction(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  return run("setSupplyActive", async () => {
    const { db } = await dbFor(["admin", "staff"], "inventory.manage");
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
    const { db } = await dbFor(["admin", "staff"], "inventory.manage");
    return upsertSupplier(db, input);
  });
}

export async function createStockReceiptAction(
  receipt: ReceiptInput,
  supplierId: string,
  supplyIdByCode: Record<string, string>,
): Promise<ActionResult<StockReceiptSummary>> {
  return run("createStockReceipt", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "inventory.manage");
    if (!supplierId) throw new UserError("Vui lòng chọn nhà cung cấp hợp lệ.");
    return confirmStockReceipt(db, receipt, supplierId, supplyIdByCode, accountId);
  });
}

/** Trừ giấy cho một lệnh in: chọn giấy theo khổ và định lượng, quy đổi theo đơn vị tồn kho */
export async function deductPaperForPrintAction(input: {
  jobId: string;
  step: "finish" | "waste";
  size: string;
  gsm: number | null;
  pages: number;
  sides: 1 | 2;
  orderId?: string | null;
  note?: string | null;
}): Promise<ActionResult<{ supplyCode: string; quantity: number; qtyAfter: number }>> {
  return run("deductPaperForPrint", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "production.manage");
    const paper = pickPaper(await listPaperSupplies(db), input.size, input.gsm);
    if (!paper) {
      throw new UserError(`Kho chưa có giấy ${input.size}${input.gsm ? ` ${input.gsm}gsm` : ""}, cần trừ kho thủ công.`);
    }
    const quantity = paperQuantity(input.pages, input.sides, paper);
    const mv = await deductSupplyForPrint(db, {
      supplyId: paper.id,
      quantity,
      movementType: input.step === "waste" ? "waste_out" : "print_out",
      idempotencyKey: buildPrintDeductionKey(input.jobId, "paper", input.step),
      orderId: input.orderId,
      actorId: accountId,
      note: input.note,
    });
    return { supplyCode: paper.code, quantity, qtyAfter: Number(mv.qty_after) };
  });
}

export async function acknowledgeStockAlertAction(alertId: string): Promise<ActionResult> {
  return run("acknowledgeStockAlert", async () => {
    const { db, accountId } = await dbFor(["admin", "staff"], "inventory.manage");
    await acknowledgeStockAlert(db, alertId, accountId);
    return null;
  });
}
