/**
 * Công tắc đăng nhập. Đặt AUTH_ENABLED=true/false để chọn rõ. Không đặt gì thì BẬT, trừ khi chạy
 * ở máy (npm run dev) mà chưa cấu hình Supabase: khi đó tự vào sẵn tài khoản mẫu, không đăng nhập tay.
 */
export const AUTH_ENABLED = process.env.AUTH_ENABLED
  ? process.env.AUTH_ENABLED !== "false"
  : !(process.env.NODE_ENV === "development" && !process.env.NEXT_PUBLIC_SUPABASE_URL);
