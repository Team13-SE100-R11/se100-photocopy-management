"use server";

import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/modules/reports/dto/report";
import { getOrderByCodeFromDb, listOrdersFromDb, transitionOrderInDb, type TransitionOrderParams } from "./repositories/supabase";
import { confirmBlocker, type TrackedOrder } from "./services";

class UserError extends Error {}

async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    if (!isLive("orders")) throw new UserError("Phân hệ đơn hàng chưa bật kết nối Supabase.");
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const msg = e instanceof Error ? e.message : "";
    const code = (e as { code?: string } | null)?.code;
    if (code === "40001") {
      return { ok: false, error: "Đơn hàng đã được cập nhật bởi người khác, vui lòng tải lại." };
    }
    if (msg) console.error(`[orders] ${name}`, e);
    return { ok: false, error: "Không kết nối được dữ liệu đơn hàng. Vui lòng thử lại." };
  }
}

async function dbFor(roles: ("admin" | "staff")[]) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new UserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const { data: role, error } = await db.rpc("current_role_code");
  if (error) throw error;
  if (!roles.includes(role)) throw new UserError("Bạn không có quyền thực hiện thao tác này.");
  const { data: accountId, error: accError } = await db.rpc("current_account_id");
  if (accError) throw accError;
  return { db, role: role as "admin" | "staff", accountId: accountId as string };
}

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
