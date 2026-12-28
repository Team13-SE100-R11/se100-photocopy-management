import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { LOOKUP_LIMITED, lookupOrderLimited } from "@/modules/orders/repositories/lookup";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return json({ error: "Chưa cấu hình Supabase." }, 503);
  }

  const body = (await request.json().catch(() => null)) as {
    code?: unknown;
    phone?: unknown;
  } | null;

  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";

  if (!code || !normalizeVietnamesePhone(phone)) {
    return json({ error: "Vui lòng nhập mã đơn và số điện thoại hợp lệ." }, 400);
  }

  try {
    const order = await lookupOrderLimited(request, code, phone);
    if (order === "limited") return json({ error: LOOKUP_LIMITED }, 429);
    if (!order) {
      return json(
        { error: "Không tìm thấy đơn hàng khớp mã đơn và số điện thoại." },
        404,
      );
    }
    return json({ order });
  } catch (e) {
    console.error("[POST /api/orders/lookup]", e);
    return json({ error: "Không tra cứu được đơn hàng. Vui lòng thử lại." }, 500);
  }
}
