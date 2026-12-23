/**
 * Công tắc dữ liệu giả (#160).
 *
 * NEXT_PUBLIC_USE_MOCK mặc định BẬT (chỉ tắt khi đặt đúng "false"), vì backend chưa sẵn sàng.
 * Giá trị được nhúng lúc build nên dùng được cả ở server lẫn client component.
 */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

const LIVE_MODULES = (process.env.NEXT_PUBLIC_LIVE_MODULES ?? "").split(",").map((m) => m.trim()).filter(Boolean);

/**
 * Phân hệ này đọc Supabase hay dữ liệu giả. Cho phép nối từng phân hệ một:
 * NEXT_PUBLIC_LIVE_MODULES=reports thì chỉ phân hệ reports chạy dữ liệu thật, phần còn lại vẫn dùng mock.
 */
export const isLive = (module: string) => !USE_MOCK || LIVE_MODULES.includes(module);

/** Báo lỗi rõ ràng khi tắt dữ liệu giả mà chưa có hàm gọi backend thật. */
export function notConnected(name: string): never {
  throw new Error(`${name}: chưa nối backend. Đặt NEXT_PUBLIC_USE_MOCK=true hoặc cài đặt hàm thật trong repositories/.`);
}

/**
 * Chọn nguồn dữ liệu cho một hàm của repository.
 * - Bật mock: gọi `mock`.
 * - Tắt mock: gọi `real` (nếu chưa có thì báo lỗi `notConnected`).
 *
 * Dùng trong `modules/<phân hệ>/repositories/`, giao diện chỉ gọi repository nên khi nối backend
 * không phải sửa component.
 */
export function pick<T>(name: string, mock: () => T, real?: () => T): T {
  if (USE_MOCK) return mock();
  return real ? real() : notConnected(name);
}
