import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !supplied) return false;
  const expectedBytes = Buffer.from(secret);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

/** Scheduled reminder and outbox worker entry point; call hourly with Authorization: Bearer <CRON_SECRET>. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "Supabase service credentials are not configured." }, { status: 503 });
  }

  try {
    const db = createAdminClient();
    const { data: reminders, error: reminderError } = await db.rpc("run_pickup_reminders", {
      p_now: new Date().toISOString(),
      p_limit: 100,
    });
    if (reminderError) throw reminderError;
    const { data: processed, error: outboxError } = await db.rpc("process_notification_outbox", { p_limit: 100 });
    if (outboxError) throw outboxError;
    return NextResponse.json({ reminders: reminders?.[0] ?? { reminders_created: 0, orders_marked_overdue: 0 }, notificationsProcessed: processed ?? 0 });
  } catch {
    return NextResponse.json({ error: "Scheduled delivery processing failed." }, { status: 500 });
  }
}
