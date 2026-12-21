"use server";

import { randomBytes } from "node:crypto";
import { requireRole } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export interface ManagedEmployeeAccount {
  id: string;
  fullName: string;
  phone: string;
  username: string;
  role: "Admin" | "Nhân viên";
  active: boolean;
  hasActivity: boolean;
}

const permissionCodes: Record<string, string> = {
  "Xem bảng giá": "pricing.view",
  "Thiết lập bảng giá": "pricing.manage",
  "Tạo đơn tại quầy": "orders.create",
  "Kiểm tra và xác nhận đơn": "orders.confirm",
  "Thu tiền và xuất hóa đơn": "payments.collect",
  "Duyệt hoàn tiền trên 50.000đ": "payments.refund",
  "Quản lý hàng đợi và máy in": "production.manage",
  "Quản lý kho vật tư": "inventory.manage",
  "Xem báo cáo và chốt kỳ": "reports.view",
  "Thiết lập chính sách": "policies.manage",
  "Quản lý tài khoản": "accounts.manage",
  "Phân quyền": "roles.assign",
};

export async function getRolePermissionMatrix(): Promise<Record<string, string[]>> {
  await requireRole("admin");
  if (!AUTH_ENABLED) return {};
  const admin = createAdminClient();
  const [{ data: roles, error: roleError }, { data: permissions, error: permissionError }] = await Promise.all([
    admin.from("roles").select("id, code"),
    admin.from("permissions").select("id, code"),
  ]);
  if (roleError || permissionError) throw new Error("Không tải được ma trận phân quyền.");
  const { data: grants, error } = await admin.from("role_permissions").select("role_id, permission_id");
  if (error) throw new Error("Không tải được quyền đã gán.");
  const labelByCode = new Map(Object.entries(permissionCodes).map(([label, code]) => [code, label]));
  const permissionById = new Map((permissions ?? []).map((permission) => [permission.id, permission.code]));
  const result: Record<string, string[]> = { Admin: [], "Nhân viên": [], "Khách hàng": [] };
  for (const grant of grants ?? []) {
    const roleCode = roles?.find((role) => role.id === grant.role_id)?.code;
    const permissionCode = permissionById.get(grant.permission_id);
    const label = permissionCode ? labelByCode.get(permissionCode) : undefined;
    const roleName = roleCode === "admin" ? "Admin" : roleCode === "staff" ? "Nhân viên" : roleCode === "customer" ? "Khách hàng" : null;
    if (roleName && label) result[roleName].push(label);
  }
  return result;
}

export async function saveRolePermissionMatrix(matrix: Record<string, string[]>) {
  const current = await requireRole("admin");
  if (!AUTH_ENABLED) return;
  const admin = createAdminClient();
  const [{ data: roles, error: roleError }, { data: permissions, error: permissionError }] = await Promise.all([
    admin.from("roles").select("id, code"),
    admin.from("permissions").select("id, code"),
  ]);
  if (roleError || permissionError) throw new Error("Không tải được dữ liệu vai trò và quyền.");
  const { data: currentGrants, error: grantError } = await admin.from("role_permissions").select("role_id, permission_id");
  if (grantError) throw new Error("Không tải được quyền hiện tại.");
  const roleCodeByName: Record<string, string> = { Admin: "admin", "Nhân viên": "staff", "Khách hàng": "customer" };
  const uiCodes = new Set(Object.values(permissionCodes));
  const permissionById = new Map((permissions ?? []).map((permission) => [permission.id, permission.code]));
  for (const roleName of Object.keys(roleCodeByName)) {
    const role = roles?.find((item) => item.code === roleCodeByName[roleName]);
    if (!role) throw new Error(`Không tìm thấy vai trò ${roleName}.`);
    const labels = new Set(matrix[roleName] ?? []);
    if (roleName === "Admin") labels.add("Phân quyền");
    const wantedCodes = new Set([...labels].map((label) => permissionCodes[label]).filter(Boolean));
    const roleGrants = (currentGrants ?? []).filter((grant) => grant.role_id === role.id);
    for (const grant of roleGrants) {
      const code = permissionById.get(grant.permission_id);
      if (code && !uiCodes.has(code)) wantedCodes.add(code);
    }
    const wantedIds = new Set((permissions ?? []).filter((permission) => wantedCodes.has(permission.code)).map((permission) => permission.id));
    if (wantedIds.size !== wantedCodes.size) throw new Error("Thiếu mã quyền trong migration. Hãy áp dụng migration tài khoản trước.");
    const removeIds = roleGrants.map((grant) => grant.permission_id).filter((permissionId) => !wantedIds.has(permissionId));
    const protectedAdminPermission = permissions?.find((permission) => permission.code === "roles.assign")?.id;
    const removableIds = roleName === "Admin" && protectedAdminPermission
      ? removeIds.filter((permissionId) => permissionId !== protectedAdminPermission)
      : removeIds;
    if (removableIds.length) {
      const { error: deleteError } = await admin.from("role_permissions").delete().eq("role_id", role.id).in("permission_id", removableIds);
      if (deleteError) throw new Error("Không thay được quyền hiện tại.");
    }
    const insertIds = [...wantedIds].filter((permissionId) => !roleGrants.some((grant) => grant.permission_id === permissionId));
    if (insertIds.length) {
      const { error: insertError } = await admin.from("role_permissions").insert(insertIds.map((permission_id) => ({
        role_id: role.id,
        permission_id,
        granted_by: current.id,
      })));
      if (insertError) throw new Error("Không lưu được quyền mới.");
    }
  }
}

export async function listManagedEmployeeAccounts(): Promise<ManagedEmployeeAccount[]> {
  await requireRole("admin");
  if (!AUTH_ENABLED) return [];
  const admin = createAdminClient();
  const [{ data: employees, error: employeeError }, { data: accounts, error: accountError }] = await Promise.all([
    admin.from("employees").select("id, account_id, full_name, phone, is_active").order("created_at", { ascending: true }),
    admin.from("accounts").select("id, username, role_id, is_active"),
  ]);
  if (employeeError || accountError) throw new Error("Không tải được danh sách tài khoản nhân viên.");
  const roleIds = [...new Set((accounts ?? []).map((account) => account.role_id))];
  const { data: roles } = await admin.from("roles").select("id, code").in("id", roleIds);
  const roleById = new Map((roles ?? []).map((role) => [role.id, role.code]));
  const accountById = new Map((accounts ?? []).map((account) => [account.id, account]));
  return (employees ?? []).flatMap((employee) => {
    const account = accountById.get(employee.account_id);
    const role = account ? roleById.get(account.role_id) : null;
    if (!account || (role !== "staff" && role !== "admin")) return [];
    return [{
      id: account.id,
      fullName: employee.full_name,
      phone: employee.phone,
      username: account.username,
      role: role === "admin" ? "Admin" as const : "Nhân viên" as const,
      active: account.is_active && employee.is_active,
      hasActivity: true,
    }];
  });
}

export async function createEmployeeAccount(input: {
  fullName: string;
  phone: string;
  username: string;
  password: string;
  role: "Admin" | "Nhân viên";
}): Promise<ManagedEmployeeAccount> {
  await requireRole("admin");
  if (!AUTH_ENABLED) throw new Error("Tạo nhân viên thật chỉ khả dụng khi bật Supabase Auth.");
  const name = input.fullName.trim();
  const username = input.username.trim().toLowerCase();
  const phone = normalizeVietnamesePhone(input.phone);
  if (name.length < 2 || username.length < 3 || !phone || input.password.length < 8) {
    throw new Error("Họ tên, tên đăng nhập, số điện thoại hoặc mật khẩu chưa hợp lệ.");
  }

  const admin = createAdminClient();
  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    phone: `+84${phone.slice(1)}`,
    phone_confirm: true,
    password: input.password,
    user_metadata: { full_name: name, phone },
  });
  if (authError || !authData.user) throw new Error("Không tạo được thông tin đăng nhập. Có thể số điện thoại đã tồn tại.");

  const employeeCode = `NV-${randomBytes(6).toString("hex").toUpperCase()}`;
  const { data: accountId, error: profileError } = await admin.rpc("create_employee_account_profile", {
    p_auth_user_id: authData.user.id,
    p_username: username,
    p_email: "",
    p_full_name: name,
    p_phone: phone,
    p_employee_code: employeeCode,
    p_position: input.role,
  });
  if (profileError || !accountId) {
    await admin.auth.admin.deleteUser(authData.user.id);
    throw new Error("Không lưu được hồ sơ nhân viên. Hãy kiểm tra tên đăng nhập và số điện thoại có bị trùng không.");
  }
  if (input.role === "Admin") {
    const { data: role } = await admin.from("roles").select("id").eq("code", "admin").single();
    if (!role) throw new Error("Không tìm thấy vai trò Admin.");
    const { error } = await admin.from("accounts").update({ role_id: role.id }).eq("id", accountId);
    if (error) throw new Error("Tài khoản được tạo nhưng không thể gán vai trò Admin.");
  }
  return { id: accountId, fullName: name, phone, username, role: input.role, active: true, hasActivity: false };
}

export async function setEmployeeAccountActive(accountId: string, active: boolean) {
  const current = await requireRole("admin");
  if (current.id === accountId && !active) throw new Error("Không thể tự khóa tài khoản đang đăng nhập.");
  if (!AUTH_ENABLED) throw new Error("Quản lý tài khoản thật chỉ khả dụng khi bật Supabase Auth.");
  const admin = createAdminClient();
  const patch = active
    ? { is_active: true, locked_at: null, locked_by: null, lock_reason: null }
    : { is_active: false, locked_at: new Date().toISOString(), locked_by: current.id, lock_reason: "Tài khoản bị khóa bởi Admin" };
  const { data, error } = await admin
    .from("accounts")
    .update(patch)
    .eq("id", accountId)
    .neq("id", current.id)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Không cập nhật được tài khoản này.");
  return { id: accountId, active };
}

export async function resetEmployeePassword(accountId: string): Promise<string> {
  const current = await requireRole("admin");
  if (current.id === accountId) throw new Error("Dùng chức năng đổi mật khẩu của tài khoản hiện tại.");
  if (!AUTH_ENABLED) throw new Error("Cấp lại mật khẩu thật chỉ khả dụng khi bật Supabase Auth.");
  const admin = createAdminClient();
  const { data: account } = await admin.from("accounts").select("auth_user_id").eq("id", accountId).maybeSingle();
  if (!account?.auth_user_id) throw new Error("Tài khoản không có thông tin đăng nhập.");
  const temporaryPassword = `Pf-${randomBytes(12).toString("base64url")}!`;
  const { error } = await admin.auth.admin.updateUserById(account.auth_user_id, { password: temporaryPassword });
  if (error) throw new Error("Không cấp lại được mật khẩu.");
  return temporaryPassword;
}
