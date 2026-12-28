import { formatVietnamesePhone } from "@/lib/phone";
import type { AccountCustomer, CustomerOrder, CustomerOrderStatus } from "../dto";

export interface DbCustomerRow {
  id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  no_show_count: number;
  account_id?: string | null;
  phone_verified?: boolean;
}

export interface DbCustomerOrderRow {
  customer_id: string;
  order_code: string;
  status: string;
  total_amount: number | string;
  created_at: string;
  print_files: { original_name: string }[] | null;
}

const statusFromDb: Record<string, CustomerOrderStatus> = {
  pending: "pending",
  quoted: "pending",
  confirmed: "printing",
  queued: "printing",
  printing: "printing",
  completed: "done",
  delivered: "done",
  cancelled: "cancelled",
};

const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

function toOrder(row: DbCustomerOrderRow): CustomerOrder {
  const names = (row.print_files ?? []).map((f) => f.original_name.replace(/\.[^.]+$/, ""));
  return {
    code: row.order_code,
    title: names.join(", ") || `Đơn in ${row.order_code}`,
    date: dateFmt.format(new Date(row.created_at)),
    total: Number(row.total_amount),
    status: statusFromDb[row.status] ?? "pending",
  };
}

/** Ghép khách hàng với đơn của họ; `orders` đã sắp mới nhất trước. */
export function toAccountCustomers(customers: DbCustomerRow[], orders: DbCustomerOrderRow[]): AccountCustomer[] {
  const byCustomer = new Map<string, CustomerOrder[]>();
  for (const row of orders) byCustomer.set(row.customer_id, [...(byCustomer.get(row.customer_id) ?? []), toOrder(row)]);
  return customers.map((c) => ({
    id: c.id,
    name: c.customer_name,
    phone: formatVietnamesePhone(c.phone),
    email: c.email ?? "",
    points: 0,
    noShowCount: c.no_show_count,
    ...(c.account_id !== undefined && { account: !c.account_id ? "none" : c.phone_verified ? "verified" : "unverified" }),
    orders: byCustomer.get(c.id) ?? [],
  }));
}

/** Tổng chi tiêu không tính đơn đã hủy */
export const totalSpent = (orders: CustomerOrder[]) => orders.reduce((s, o) => s + (o.status === "cancelled" ? 0 : o.total), 0);
