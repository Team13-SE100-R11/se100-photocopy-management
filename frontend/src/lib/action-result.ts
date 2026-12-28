import { unstable_rethrow } from "next/navigation";

/**
 * Kết quả của Server Action. Bản production của Next.js che nội dung mọi lỗi ném ra từ Server Action,
 * nên lỗi cho người dùng phải được trả về thay vì ném.
 */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/** Kiểu dữ liệu một Server Action trả về khi thành công */
export type DataOf<A extends (...args: never[]) => Promise<ActionResult<unknown>>> = Extract<Awaited<ReturnType<A>>, { ok: true }>["data"];

/** Lỗi có câu thông báo hiển thị được cho người dùng */
export class UserError extends Error {}

/** Mã lỗi mà hàm và trigger trong database dùng khi tự báo lỗi nghiệp vụ */
const SHOWN_CODES = new Set(["P0001", "42501", "40001", "23514"]);
const GENERIC = "Hệ thống gặp lỗi, vui lòng thử lại sau.";

/** Lấy câu báo lỗi tiếng Việt do hàm trong database trả về; lỗi kỹ thuật thì dùng câu mặc định. */
export function dbErrorMessage(error: unknown, fallback = GENERIC): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (message && code && SHOWN_CODES.has(code) && /[À-ỹ]/.test(message)) return message;
  if (code === "42501") return "Bạn không có quyền thực hiện thao tác này.";
  return fallback;
}

/** Bọc thân một Server Action: lỗi trở thành `{ ok: false, error }`, lệnh chuyển trang của Next.js vẫn chạy. */
export async function act<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(`[action] ${name}`, e);
    return { ok: false, error: dbErrorMessage(e) };
  }
}

/** Phía gọi: lấy dữ liệu, hoặc ném lỗi kèm đúng câu thông báo để `catch` sẵn có hiển thị. */
export async function unwrap<T>(result: Promise<ActionResult<T>>): Promise<T> {
  const r = await result;
  if (!r.ok) throw new UserError(r.error);
  return r.data;
}
