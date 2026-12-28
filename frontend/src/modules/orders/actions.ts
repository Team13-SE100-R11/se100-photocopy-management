"use server";

import { actionDb } from "@/lib/action-auth";
import { dbErrorMessage, UserError } from "@/lib/action-result";
import { isLive } from "@/lib/mock-config";
import type { ActionResult } from "@/modules/reports/dto/report";
import { getOrderByCodeFromDb, listOrdersFromDb, transitionOrderInDb, type TransitionOrderParams } from "./repositories/supabase";
import { confirmBlocker, type TrackedOrder } from "./services";


async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("orders")) throw new UserError("Phân hệ đơn hàng chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(`[orders] ${name}`, e);
    return { ok: false, error: dbErrorMessage(e, "Không kết nối được dữ liệu đơn hàng. Vui lòng thử lại.") };
  }
}

const dbFor = actionDb;

export async function listOrdersAction(limit = 100): Promise<ActionResult<TrackedOrder[]>> {
  return run("listOrders", async () => {
    const { db } = await dbFor(["admin", "staff"]);
    return listOrdersFromDb(db, { limit });
  });
}

export async function transitionOrderAction(
  input: Omit<TransitionOrderParams, "actorId" | "changeSource">,
): Promise<ActionResult<Awaited<ReturnType<typeof transitionOrderInDb>>>> {
  return run("transitionOrder", async () => {
    const { db, role, accountId } = await dbFor(["admin", "staff"]);
    if (input.action === "confirm") {
      const order = await getOrderByCodeFromDb(db, input.orderCode);
      if (!order) throw new UserError("Không tìm thấy đơn hàng.");
      const blocker = confirmBlocker(order);
      if (blocker) throw new UserError(`${blocker}.`);
    }
    return transitionOrderInDb(db, {
      ...input,
      actorId: accountId,
      changeSource: role,
    });
  });
}
