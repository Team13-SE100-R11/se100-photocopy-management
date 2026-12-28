import "server-only";
import { isLive } from "@/lib/mock-config";
import { createAdminClient } from "@/lib/supabase/admin";

/** Số yêu cầu hỗ trợ chưa ai nhận, hiện ở menu. Gọi sau khi đã kiểm tra vai trò; null khi dùng dữ liệu mẫu. */
export async function countNewCareRequests(): Promise<number | null> {
  if (!isLive("accounts")) return null;
  const { count, error } = await createAdminClient()
    .from("customer_care_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");
  if (error) {
    console.error("[countNewCareRequests]", error);
    return 0;
  }
  return count ?? 0;
}
