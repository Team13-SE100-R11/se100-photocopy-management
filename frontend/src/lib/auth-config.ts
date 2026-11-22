/**
 * Công tắc đăng nhập. Mặc định TẮT vì chưa có backend: mọi trang vào thẳng được, build ra tĩnh,
 * và dùng tài khoản xem thử cố định cho từng khu vực.
 * Bật bằng biến môi trường AUTH_ENABLED=true khi đã nối backend / Supabase Auth.
 */
export const AUTH_ENABLED = process.env.AUTH_ENABLED === "true";
