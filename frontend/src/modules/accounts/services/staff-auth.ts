/** Email nội bộ của tài khoản nhân viên trong Supabase Auth; không nhận được thư. */
export const staffAuthEmail = (username: string) => `${username.trim().toLowerCase()}@staff.printflow.local`;
