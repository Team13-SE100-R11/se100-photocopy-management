"use server";

import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AccountCustomer, NewCustomerInput } from "./dto";
import { toAccountCustomers, type DbCustomerOrderRow, type DbCustomerRow } from "./services/customer-mapper";
import { customerSearchFilter } from "./services/customer-search";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const CUSTOMER_FIELDS = "id, customer_name, phone, email, no_show_count";
const PAGE = 1000;
const SEARCH_LIMIT = 20;

async function isStaff() {
  const user = await getCurrentUser();
  return user?.role === "admin" || user?.role === "staff";
}

/** Danh sách khách hàng kèm lịch sử đơn, cho trang Khách hàng của nhân viên và quản trị. */
export async function listCustomersAction(): Promise<Result<AccountCustomer[]>> {
  if (!(await isStaff())) return { ok: false, error: "Bạn không có quyền xem khách hàng." };
  const db = createAdminClient();
  const { data: customers, error } = await db.from("customers").select(CUSTOMER_FIELDS).eq("is_active", true).order("created_at", { ascending: false }).limit(PAGE);
  if (error) return { ok: false, error: "Không tải được danh sách khách hàng." };

  const orders: DbCustomerOrderRow[] = [];
  // Supabase trả tối đa 1000 dòng mỗi lần nên đọc theo trang
  for (let from = 0; ; from += PAGE) {
    const { data, error: orderError } = await db
      .from("print_orders")
      .select("customer_id, order_code, status, total_amount, created_at, print_files ( original_name )")
      .order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (orderError) return { ok: false, error: "Không tải được lịch sử đơn." };
    orders.push(...((data ?? []) as DbCustomerOrderRow[]));
    if ((data ?? []).length < PAGE) break;
  }
  return { ok: true, data: toAccountCustomers((customers ?? []) as DbCustomerRow[], orders) };
}

/** Tìm khách theo SĐT hoặc tên khi lập đơn tại quầy; không kèm lịch sử đơn. */
export async function searchCustomersAction(query: string): Promise<Result<AccountCustomer[]>> {
  if (!(await isStaff())) return { ok: false, error: "Bạn không có quyền xem khách hàng." };
  const filter = customerSearchFilter(String(query).slice(0, 100));
  let request = createAdminClient().from("customers").select(CUSTOMER_FIELDS).eq("is_active", true);
  if (filter) request = request.ilike(filter.column, filter.pattern);
  const { data, error } = await request.order("created_at", { ascending: false }).limit(SEARCH_LIMIT);
  if (error) return { ok: false, error: "Không tìm được khách hàng. Vui lòng thử lại." };
  return { ok: true, data: toAccountCustomers((data ?? []) as DbCustomerRow[], []) };
}

export async function createCustomerAction(input: NewCustomerInput): Promise<Result<AccountCustomer>> {
  if (!(await isStaff())) return { ok: false, error: "Bạn không có quyền thêm khách hàng." };
  const name = input.name.trim();
  const phone = normalizeVietnamesePhone(input.phone);
  if (!name) return { ok: false, error: "Cần nhập tên khách hàng." };
  if (!phone) return { ok: false, error: "Số điện thoại không hợp lệ." };
  const db = createAdminClient();
  const { data, error } = await db
    .from("customers")
    .insert({ customer_code: `KH-${randomBytes(4).toString("hex").toUpperCase()}`, customer_name: name, phone, email: input.email.trim() || null, is_guest: true })
    .select(CUSTOMER_FIELDS)
    .single();
  if (error) return { ok: false, error: error.code === "23505" ? "Số điện thoại này đã có hồ sơ." : "Không lưu được khách hàng." };
  return { ok: true, data: toAccountCustomers([data as DbCustomerRow], [])[0] };
}
