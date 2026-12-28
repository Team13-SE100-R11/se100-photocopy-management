import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

/**
 * Supabase client dùng phía server (Server Component, Route Handler, Server Action).
 * Repository (DAO) của các phân hệ gọi hàm này; không gọi trực tiếp từ GUI.
 */
export async function createClient() {
  // Client đọc đồng hồ để kiểm tra phiên, nên chỉ tạo khi có yêu cầu thật, không tạo lúc prerender
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Gọi từ Server Component thì không ghi được cookie; proxy (#147) sẽ làm mới phiên.
          }
        },
      },
    },
  );
}
