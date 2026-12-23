import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client dùng secret key, BỎ QUA Row Level Security. Chỉ dùng ở server cho việc khách vãng lai
 * cần mà RLS không cho đọc trực tiếp; không trả nguyên dữ liệu bảng ra trình duyệt.
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
