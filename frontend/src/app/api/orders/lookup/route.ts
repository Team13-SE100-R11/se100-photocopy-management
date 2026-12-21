import { NextResponse } from "next/server";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { orderCode?: unknown; phone?: unknown } | null;
  const orderCode = typeof body?.orderCode === "string" ? body.orderCode.trim().toUpperCase() : "";
  const phone = typeof body?.phone === "string" ? normalizeVietnamesePhone(body.phone) : null;
  if (!/^DH-\d{6}-\d{3,}$/.test(orderCode) || !phone) return NextResponse.json({ error: "Invalid lookup" }, { status: 400 });
  if (!process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: customer } = await admin.from("customers").select("id, phone").eq("phone", phone).maybeSingle();
  if (!customer) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "cache-control": "no-store" } });
  const { data: order, error } = await admin
    .from("print_orders")
    .select("id, order_code, status, total_amount, due_at, created_at, updated_at, completed_at, delivered_at, abandoned_at")
    .eq("order_code", orderCode)
    .eq("customer_id", customer.id)
    .maybeSingle();
  if (error || !order) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "cache-control": "no-store" } });

  const steps: Record<string, number> = { pending: 0, quoted: 1, confirmed: 1, queued: 2, printing: 3, completed: 4, delivered: 5, cancelled: 0 };
  const step = steps[order.status] ?? 0;
  return NextResponse.json({
    code: order.order_code,
    ownerId: "guest",
    source: "remote",
    phone: customer.phone,
    title: `Đơn in ${order.order_code}`,
    step,
    eta: order.due_at ? new Date(order.due_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa có thời gian hẹn",
    receive: "Nhận tại quầy Chi nhánh Trung tâm",
    total: Number(order.total_amount),
    times: [new Date(order.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })],
    ...(order.completed_at ? { readyAt: order.completed_at } : step === 4 ? { readyAt: order.updated_at } : {}),
    ...(order.delivered_at ? { deliveredAt: order.delivered_at } : step === 5 ? { deliveredAt: order.updated_at } : {}),
    ...(order.abandoned_at ? { abandonedAt: order.abandoned_at } : {}),
  }, { headers: { "cache-control": "no-store" } });
}
