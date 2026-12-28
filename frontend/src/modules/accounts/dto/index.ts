export * from "./auth";

export type CustomerOrderStatus = "pending" | "printing" | "done" | "cancelled";

export interface CustomerOrder {
  code: string;
  title: string;
  /** dd/MM/yyyy */
  date: string;
  total: number;
  status: CustomerOrderStatus;
}

export interface AccountCustomer {
  id: string;
  name: string;
  contact?: string;
  phone: string;
  email: string;
  taxCode?: string;
  address?: string;
  /** Điểm tích lũy hiện có (đổi thành giảm giá khi thanh toán) */
  points: number;
  /** Số lần khách đã bỏ đơn; từ 2 lần trở lên phải trả trước 100% (QĐ thanh toán) */
  noShowCount: number;
  /** Tài khoản đăng nhập của hồ sơ; chỉ có ở dữ liệu thật */
  account?: "none" | "unverified" | "verified";
  orders: CustomerOrder[];
}

export interface NewCustomerInput {
  name: string;
  phone: string;
  email: string;
  taxCode: string;
  address?: string;
}

export type * from "./contracts";
