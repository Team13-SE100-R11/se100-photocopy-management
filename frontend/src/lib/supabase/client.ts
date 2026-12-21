import { createBrowserClient } from "@supabase/ssr";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

/** Supabase client dùng trong Client Component, null khi môi trường chưa cấu hình. */
export function getSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;

  browserClient ??= createBrowserClient(url, key);
  return browserClient;
}

/** Dùng khi cấu hình Supabase là điều kiện bắt buộc của một thao tác. */
export function createClient() {
  const client = getSupabaseBrowserClient();
  if (!client) throw new Error("Chưa cấu hình kết nối Supabase.");
  return client;
}
