import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { SessionUser, UserAccount } from "../dto";

// TÀI KHOẢN DEMO – chỉ để chạy thử giao diện. Khi nối Supabase Auth thì xóa file này
// và thay `authenticate` / `findUserById` bằng truy vấn thật (mật khẩu phải được băm).
const accounts: UserAccount[] = [
  {
    id: "u-customer",
    email: "khach@printflow.vn",
    password: "Khach@123",
    name: "Nguyễn Văn An",
    role: "customer",
    company: "Công ty Kiến Trúc Á Châu",
    phone: "0908 123 456",
    address: "Số 142 Võ Văn Tần, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh",
    points: 1_250,
    noShowCount: 0,
  },
  {
    id: "u-staff",
    email: "nhanvien@printflow.vn",
    password: "Staff@123",
    name: "Nguyễn Minh Tuấn",
    role: "staff",
  },
  {
    id: "u-admin",
    email: "admin@printflow.vn",
    password: "Admin@123",
    name: "Trần Quản Trị",
    role: "admin",
  },
];

export const demoAccounts = accounts.map((a) => ({
  role: a.role,
  email: a.email,
  password: a.password,
}));

const digest = (s: string) => createHash("sha256").update(s).digest();

export function toSessionUser(a: UserAccount): SessionUser {
  return {
    id: a.id,
    name: a.name,
    email: a.email,
    role: a.role,
    company: a.company,
    phone: a.phone,
    address: a.address,
    points: a.points ?? 0,
    noShowCount: a.noShowCount ?? 0,
  };
}

export function findUserById(id: string): SessionUser | null {
  const a = accounts.find((x) => x.id === id);
  return a ? toSessionUser(a) : null;
}

/** So khớp thời gian không đổi, và vẫn so sánh khi email không tồn tại để không lộ email nào có thật */
export function authenticate(email: string, password: string): SessionUser | null {
  const account = accounts.find((a) => a.email === email.trim().toLowerCase());
  const ok = timingSafeEqual(digest(password), digest(account?.password ?? "\u0000"));
  return account && ok ? toSessionUser(account) : null;
}
