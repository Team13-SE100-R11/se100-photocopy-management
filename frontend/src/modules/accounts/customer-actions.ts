"use server";

import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AccountCustomer, NewCustomerInput } from "./dto";
import { toAccountCustomers, type DbCustomerOrderRow, type DbCustomerRow } from "./services/customer-mapper";
import { customerSearchFilter } from "./services/customer-search";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const CUSTOMER_FIELDS = "id, customer_name, phone, email, no_show_count, account_id, phone_verified";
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

/** Khách xác nhận tại tiệm đúng là chủ số: từ đó đơn tại quầy được gắn vào tài khoản. */
export async function verifyCustomerPhoneAction(customerId: string): Promise<Result<null>> {
  if (!(await isStaff())) return { ok: false, error: "Bạn không có quyền xác minh số điện thoại." };
  const { data, error } = await createAdminClient()
    .from("customers").update({ phone_verified: true }).eq("id", customerId).not("account_id", "is", null).select("id");
  if (error || !data?.length) return { ok: false, error: "Không xác minh được số điện thoại." };
  return { ok: true, data: null };
}

/** Tài khoản đăng ký bằng số của người khác: gỡ khỏi hồ sơ và khóa. */
export async function unlinkCustomerAccountAction(customerId: string): Promise<Result<null>> {
  const actor = await getCurrentUser();
  if (actor?.role !== "admin" && actor?.role !== "staff") return { ok: false, error: "Bạn không có quyền gỡ tài khoản." };
  const db = createAdminClient();
  const failed = { ok: false as const, error: "Không gỡ được tài khoản." };
  const { data: customer } = await db.from("customers").select("account_id, phone_verified").eq("id", customerId).maybeSingle();
  if (!customer?.account_id || customer.phone_verified) return failed;
  const { error } = await db.from("customers").update({ account_id: null, is_guest: true, phone_verified: true }).eq("id", customerId);
  if (error) return failed;
  // Đổi tên đăng nhập (đang là số điện thoại) để chủ số được cấp tài khoản mới
  const { error: lockError } = await db.from("accounts")
    .update({
      is_active: false,
      username: `unlinked-${customer.account_id}`,
      locked_at: new Date().toISOString(),
      locked_by: actor.id,
      lock_reason: "Đăng ký bằng số điện thoại của người khác",
    }).eq("id", customer.account_id);
  if (lockError) return { ok: false, error: "Đã gỡ tài khoản khỏi hồ sơ nhưng chưa khóa được. Hãy báo quản trị viên." };
  return { ok: true, data: null };
}

/** Khách đã có hồ sơ (đơn tại quầy, đơn vãng lai) được nhân viên cấp tài khoản đăng nhập. */
export async function createCustomerAccountAction(customerId: string, email: string, password: string): Promise<Result<null>> {
  if (!(await isStaff())) return { ok: false, error: "Bạn không có quyền tạo tài khoản." };
  const mail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { ok: false, error: "Email không hợp lệ." };
  if (password.length < 6) return { ok: false, error: "Mật khẩu tối thiểu 6 ký tự." };
  const db = createAdminClient();
  const failed = { ok: false as const, error: "Không tạo được tài khoản. Hãy kiểm tra email đã được dùng chưa." };
  const { data: customer } = await db.from("customers").select("phone, account_id").eq("id", customerId).eq("is_active", true).maybeSingle();
  if (!customer) return { ok: false, error: "Không tìm thấy hồ sơ khách hàng." };
  if (customer.account_id) return { ok: false, error: "Hồ sơ này đã có tài khoản." };
  const { data: employee, error: employeeError } = await db.from("employees").select("account_id").eq("phone", customer.phone).maybeSingle();
  if (employeeError) return failed;
  if (employee) return { ok: false, error: "Số điện thoại này đang dùng cho tài khoản nhân viên." };
  const { data: role } = await db.from("roles").select("id").eq("code", "customer").maybeSingle();
  if (!role) return failed;

  const { data: auth, error: authError } = await db.auth.admin.createUser({ email: mail, password, email_confirm: true });
  if (authError || !auth.user) return failed;
  const { data: account, error: accountError } = await db.from("accounts")
    .insert({ auth_user_id: auth.user.id, username: customer.phone, email: mail, role_id: role.id }).select("id").single();
  const { error: linkError } = account
    ? await db.rpc("claim_guest_customer", { p_phone: customer.phone, p_account_id: account.id })
    : { error: accountError };
  if (linkError) {
    if (account) await db.from("accounts").delete().eq("id", account.id);
    await db.auth.admin.deleteUser(auth.user.id);
    return failed;
  }
  return { ok: true, data: null };
}
