import "server-only";
import type { SessionUser, UserAccount } from "../dto";

// Tài khoản lưu trong bộ nhớ server, thay bằng Supabase Auth khi nối backend.
// Nhân viên và chủ tiệm dùng tài khoản được cấp sẵn; khách hàng tự đăng ký thêm được.
const accounts: UserAccount[] = [
  {
    id: "u-customer",
    username: "0912345678",
    email: "mai.tran@gmail.com",
    password: "Khach@123",
    name: "Trần Thị Mai",
    role: "customer",
    phone: "0912 345 678",
    company: "Sinh viên",
    points: 0,
    noShowCount: 0,
  },
  {
    id: "u-staff",
    username: "nhanvien01",
    email: "hung.le@tiemin.vn",
    password: "Nhanvien@123",
    name: "Lê Văn Hùng",
    role: "staff",
    phone: "0987 654 321",
    company: "Nhân viên quầy • Ca sáng 07:00–13:00",
  },
  {
    id: "u-admin",
    username: "chutiem",
    email: "quan.pham@tiemin.vn",
    password: "Chutiem@123",
    name: "Phạm Minh Quân",
    role: "admin",
    phone: "0909 111 222",
    company: "Chủ tiệm",
  },
];

/** Tài khoản có sẵn theo vai trò, để điền nhanh ở trang đăng nhập khi chạy dev */
export const presetAccounts = accounts.map((a) => ({ side: a.role === "customer" ? ("customer" as const) : ("shop" as const), role: a.role, login: a.username, password: a.password }));

const digits = (s: string) => s.replace(/\D/g, "");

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

/** Đăng nhập bằng tên đăng nhập, email hoặc số điện thoại. "shop" gồm nhân viên và chủ tiệm; quyền lấy theo tài khoản. */
export function authenticate(login: string, password: string, side: "customer" | "shop"): SessionUser | null {
  const key = login.trim().toLowerCase();
  const phone = digits(key);
  const a = accounts.find(
    (x) => (side === "customer" ? x.role === "customer" : x.role !== "customer") && (x.username === key || x.email === key || (phone.length >= 9 && digits(x.phone ?? "") === phone)),
  );
  return a && a.password === password ? toSessionUser(a) : null;
}

export type RegisterResult = { ok: true; user: SessionUser } | { ok: false; error: string };

/** Khách hàng tự đăng ký; số điện thoại là định danh, không được trùng. */
export function registerCustomer(input: { name: string; phone: string; email: string; password: string }): RegisterResult {
  const phone = digits(input.phone);
  if (accounts.some((a) => digits(a.phone ?? "") === phone)) {
    return { ok: false, error: "Số điện thoại này đã có tài khoản. Hãy đăng nhập." };
  }
  const email = input.email.trim().toLowerCase();
  if (email && accounts.some((a) => a.email === email)) {
    return { ok: false, error: "Email này đã được dùng." };
  }
  const account: UserAccount = {
    id: `u-${Date.now().toString(36)}`,
    username: phone,
    email,
    password: input.password,
    name: input.name.trim(),
    role: "customer",
    phone: `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`,
    points: 0,
    noShowCount: 0,
  };
  accounts.push(account);
  return { ok: true, user: toSessionUser(account) };
}
