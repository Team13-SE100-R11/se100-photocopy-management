import "server-only";
import { UserError } from "./action-result";
import { AUTH_ENABLED } from "./auth-config";
import { createClient } from "./supabase/server";

const DENIED = "Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này.";

/** Mã quyền trong bảng permissions, Admin gán ở màn hình Tài khoản & Phân quyền */
export type PermissionCode =
  | "pricing.view"
  | "pricing.manage"
  | "orders.create"
  | "orders.confirm"
  | "payments.collect"
  | "payments.refund"
  | "production.manage"
  | "inventory.manage"
  | "reports.view"
  | "policies.manage"
  | "accounts.manage"
  | "roles.assign"
  | "care.manage"
  | "claims.assess"
  | "delivery.manage";

type Db = Awaited<ReturnType<typeof createClient>>;

async function assertPermission(db: Db, permission: PermissionCode) {
  const { data, error } = await db.rpc("has_permission", { p_code: permission });
  if (error) throw error;
  if (data !== true) throw new UserError(DENIED);
}

/** Người đang đăng nhập phải được gán quyền này. Khi tắt đăng nhập (xem thử giao diện) thì bỏ qua. */
export async function requirePermission(permission: PermissionCode): Promise<void> {
  if (AUTH_ENABLED) await assertPermission(await createClient(), permission);
}

/** Các quyền của người đang đăng nhập để ẩn menu; null khi tắt đăng nhập, nghĩa là không ẩn gì. */
export async function myPermissions(): Promise<string[] | null> {
  if (!AUTH_ENABLED) return null;
  const { data, error } = await (await createClient()).rpc("my_permissions");
  if (error) throw error;
  return data as string[];
}

/**
 * Client theo phiên Supabase của người gọi, sau khi kiểm tra vai trò và quyền trong database.
 * RLS và RPC vẫn là lớp chặn cuối; kiểm tra ở đây để báo lỗi rõ ràng.
 */
export async function actionDb(roles: ("admin" | "staff")[], permission?: PermissionCode) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new UserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const [role, account] = await Promise.all([db.rpc("current_role_code"), db.rpc("current_account_id")]);
  if (role.error) throw role.error;
  if (account.error) throw account.error;
  if (!roles.includes(role.data)) throw new UserError("Bạn không có quyền thực hiện thao tác này.");
  if (permission) await assertPermission(db, permission);
  return { db, role: role.data as "admin" | "staff", accountId: account.data as string };
}
