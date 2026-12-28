import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countFilePages } from "./page-count";

/** Dung lượng và số trang thật của tệp đã tải lên. `pages` là null khi không tự đếm được; trả null khi không có tệp. */
export async function inspectStoredFile(
  admin: SupabaseClient,
  path: string,
  name: string,
): Promise<{ sizeBytes: number; pages: number | null } | null> {
  const { data, error } = await admin.storage.from("print-files").download(path);
  if (error || !data) return null;
  // Đếm theo đuôi của tệp đã lưu, không theo tên khách khai
  const stored = path.split("/").pop() ?? name;
  const { pages } = await countFilePages(new File([data], stored));
  return { sizeBytes: data.size, pages };
}
