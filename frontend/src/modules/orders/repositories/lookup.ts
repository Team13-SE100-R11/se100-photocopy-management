import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TrackedOrder } from "../services";
import { lookupOrderPublic } from "./supabase";

export const LOOKUP_LIMITED = "Bạn đã tra cứu sai quá nhiều lần. Vui lòng thử lại sau 15 phút.";

/** Tra cứu đơn không cần đăng nhập; mỗi địa chỉ mạng chỉ được sai 10 lần trong 15 phút. */
export async function lookupOrderLimited(request: Request, code: string, phone: string): Promise<TrackedOrder | null | "limited"> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const admin = createAdminClient();
  const { data: slot, error } = await admin.rpc("claim_order_lookup", {
    p_client_key: createHash("sha256").update(ip).digest("hex"),
  });
  if (error) throw error;
  if (slot === null) return "limited";
  const order = await lookupOrderPublic(code, phone);
  if (order) await admin.rpc("release_order_lookup", { p_id: slot });
  return order;
}
