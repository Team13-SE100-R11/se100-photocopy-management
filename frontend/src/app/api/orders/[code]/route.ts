import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getOrderByCodeFromDb,
  lookupOrderPublic,
  transitionOrderInDb,
} from "@/modules/orders/repositories/supabase";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

const ALLOWED_ACTIONS = new Set([
  "update_config",
  "pause",
  "resume",
  "cancel",
  "confirm",
  "report_deposit",
  "confirm_deposit",
  "advance_status",
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  const { code } = await context.params;
  const db = await createClient();
  const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));

  if (auth?.user) {
    try {
      const order = await getOrderByCodeFromDb(db, code);
      if (!order) return json({ error: "Không tìm thấy đơn hàng." }, 404);
      return json({ order });
    } catch (e) {
      console.error("[GET /api/orders/[code]]", e);
      return json({ error: "Không tải được đơn hàng." }, 500);
    }
  }

  const phone = new URL(request.url).searchParams.get("phone") ?? "";
  if (!normalizeVietnamesePhone(phone)) {
    return json({ error: "Vui lòng đăng nhập hoặc cung cấp số điện thoại đặt đơn." }, 401);
  }

  try {
    const order = await lookupOrderPublic(code, phone);
    if (!order) return json({ error: "Không tìm thấy đơn hàng khớp thông tin." }, 404);
    return json({ order });
  } catch (e) {
    console.error("[GET /api/orders/[code] guest]", e);
    return json({ error: "Không tra cứu được đơn hàng." }, 500);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return json({ error: "Chưa cấu hình Supabase." }, 503);
  }

  const { code } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    expectedVersion?: unknown;
    reason?: unknown;
    phone?: unknown;
    patch?: unknown;
  } | null;

  const action = typeof body?.action === "string" ? body.action : "";
  if (!ALLOWED_ACTIONS.has(action)) {
    return json({ error: "Thao tác không hợp lệ." }, 400);
  }
  const expectedVersion =
    typeof body?.expectedVersion === "number" ? Math.trunc(body.expectedVersion) : null;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : null;
  const patch =
    body?.patch && typeof body.patch === "object"
      ? (body.patch as Record<string, unknown>)
      : null;

  const db = await createClient();
  const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));

  try {
    if (auth?.user) {
      const [rRes, aRes] = await Promise.all([
        db.rpc("current_role_code"),
        db.rpc("current_account_id"),
      ]);
      const role = rRes.data as "admin" | "staff" | "customer" | null;
      const accountId = aRes.data as string | null;
      if (!role || !accountId) return json({ error: "Tài khoản không hợp lệ." }, 403);

      const order = await transitionOrderInDb(db, {
        orderCode: code,
        action: action as Parameters<typeof transitionOrderInDb>[1]["action"],
        expectedVersion,
        reason,
        actorId: accountId,
        changeSource: role,
        patch,
      });
      return json({ order });
    }

    // Khách vãng lai chỉ được báo đã chuyển cọc hoặc hủy đơn khi chưa vào in (khớp mã + SĐT)
    const phone = typeof body?.phone === "string" ? body.phone : "";
    if (!phone || (action !== "report_deposit" && action !== "cancel")) {
      return json({ error: "Cần đăng nhập hoặc xác thực số điện thoại đặt đơn." }, 401);
    }
    const matched = await lookupOrderPublic(code, phone);
    if (!matched) {
      return json({ error: "Không tìm thấy đơn hàng khớp mã đơn và số điện thoại." }, 404);
    }

    const admin = createAdminClient();
    const order = await transitionOrderInDb(admin, {
      orderCode: code,
      action: action as "report_deposit" | "cancel",
      expectedVersion,
      reason,
      actorId: null,
      changeSource: "customer",
      patch: null,
    });
    return json({ order });
  } catch (e) {
    const pgCode = (e as { code?: string } | null)?.code;
    const msg = e instanceof Error ? e.message : "Không cập nhật được đơn hàng.";
    if (pgCode === "40001") {
      return json({ error: msg }, 409);
    }
    console.error("[PATCH /api/orders/[code]]", e);
    return json({ error: msg }, 400);
  }
}
