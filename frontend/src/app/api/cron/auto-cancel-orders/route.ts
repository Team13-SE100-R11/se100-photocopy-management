import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { autoCancelExpiredOrdersInDb } from "@/modules/orders/repositories/supabase";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

function isAuthorized(request: Request): "ok" | "missing_secret" | "unauthorized" {
  const secret = process.env.CRON_SECRET;
  if (!secret) return "missing_secret";
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return "unauthorized";
  const provided = auth.slice(7);
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return "unauthorized";
  return timingSafeEqual(a, b) ? "ok" : "unauthorized";
}

async function handle(request: Request) {
  const check = isAuthorized(request);
  if (check === "missing_secret") {
    return json({ error: "Chưa cấu hình CRON_SECRET." }, 503);
  }
  if (check === "unauthorized") {
    return json({ error: "Không có quyền chạy tác vụ tự động." }, 401);
  }
  if (!isLive("orders")) {
    return json({ ok: true, skipped: true, reason: "orders module is in mock mode" });
  }

  try {
    const orders = await autoCancelExpiredOrdersInDb();
    return json({ ok: true, cancelledCount: orders.length, orders });
  } catch (e) {
    console.error("[cron/auto-cancel-orders]", e);
    return json({ error: "Không thực thi được tác vụ tự hủy đơn." }, 500);
  }
}

export const POST = handle;
export const GET = handle;
