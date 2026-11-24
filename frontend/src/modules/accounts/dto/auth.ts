export type Role = "customer" | "staff" | "admin";

export const roleHome: Record<Role, string> = {
  customer: "/order",
  staff: "/staff",
  admin: "/admin",
};

export const roleLabel: Record<Role, string> = {
  customer: "Khách hàng",
  staff: "Nhân viên",
  admin: "Chủ tiệm",
};

/** Tài khoản đăng nhập (chỉ dùng phía server) */
export interface UserAccount {
  id: string;
  /** Tên đăng nhập; khách hàng dùng số điện thoại */
  username: string;
  email: string;
  password: string;
  name: string;
  role: Role;
  company?: string;
  phone?: string;
  address?: string;
  /** Điểm tích lũy hiện có */
  points?: number;
  /** Số lần đã bỏ đơn */
  noShowCount?: number;
}

/** Thông tin người dùng an toàn để đưa xuống giao diện (không có mật khẩu) */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  company?: string;
  phone?: string;
  address?: string;
  points: number;
  noShowCount: number;
}
