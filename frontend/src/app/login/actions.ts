"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { clearSession, createSession } from "@/lib/session";
import { authenticate, registerCustomer } from "@/modules/accounts/services/auth-users";
import { staffAuthEmail } from "@/modules/accounts/services/staff-auth";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AUTH_ENABLED } from "@/lib/auth-config";

export interface LoginState {
  error?: string;
  login?: string;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const loginId = String(formData.get("login") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!loginId || !password) {
    return { error: "Vui lòng nhập đủ tài khoản và mật khẩu.", login: loginId };
  }
  if (AUTH_ENABLED) {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY) {
      return { error: "Hệ thống đăng nhập chưa được cấu hình. Vui lòng báo quản trị viên.", login: loginId };
    }
    const admin = createAdminClient();
    let authTarget: { email?: string; phone?: string } | null = null;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginId)) {
      authTarget = { email: loginId.toLowerCase() };
    } else {
      // Usernames may contain ten digits alongside letters.
      const normalizedPhone = /^\+?[\d ().-]+$/.test(loginId) ? normalizeVietnamesePhone(loginId) : null;
      let accountId: string | null = null;
      if (normalizedPhone) {
        const { data: customer } = await admin.from("customers").select("account_id").eq("phone", normalizedPhone).maybeSingle();
        if (customer?.account_id) accountId = customer.account_id;
        if (!accountId) {
          const { data: employee } = await admin.from("employees").select("account_id").eq("phone", normalizedPhone).maybeSingle();
          accountId = employee?.account_id ?? null;
        }
      }
      const accountQuery = accountId
        ? admin.from("accounts").select("auth_user_id, username").eq("id", accountId).maybeSingle()
        : admin.from("accounts").select("auth_user_id, username").eq("username", loginId.toLowerCase()).maybeSingle();
      const { data: account } = await accountQuery;
      if (account?.auth_user_id) {
        const { data: authRecord } = await admin.auth.admin.getUserById(account.auth_user_id);
        const authUser = authRecord.user;
        if (authUser?.email) authTarget = { email: authUser.email };
        else if (authUser?.phone && (account.username as string | null)) {
          // Nhân viên tạo từ bản cũ chỉ có số điện thoại, trong khi đăng nhập bằng số điện thoại đang tắt
          const email = staffAuthEmail(account.username);
          const { error } = await admin.auth.admin.updateUserById(account.auth_user_id, { email, email_confirm: true });
          authTarget = error ? { phone: authUser.phone } : { email };
        }
      }
      if (!authTarget && normalizedPhone) authTarget = { phone: `+84${normalizedPhone.slice(1)}` };
    }

    if (!authTarget) return { error: "Tài khoản hoặc mật khẩu không đúng.", login: loginId };
    const supabase = await createClient();
    const credentials = authTarget.email
      ? { email: authTarget.email, password }
      : { phone: authTarget.phone!, password };
    const { data: { user }, error } = await supabase.auth.signInWithPassword(credentials);
    if (error || !user) return { error: "Tài khoản hoặc mật khẩu không đúng.", login: loginId };
    const { data: account } = await admin.from("accounts").select("id, is_active, role_id").eq("auth_user_id", user.id).maybeSingle();
    if (!account?.is_active) {
      await supabase.auth.signOut();
      return { error: "Tài khoản đã bị khóa hoặc chưa được kích hoạt.", login: loginId };
    }
    const { data: role } = await admin.from("roles").select("code").eq("id", account.role_id).maybeSingle();
    if (!role || !["customer", "staff", "admin"].includes(role.code)) {
      await supabase.auth.signOut();
      return { error: "Vai trò tài khoản chưa được cấu hình.", login: loginId };
    }
    redirect(safeNext(next, role.code as "customer" | "staff" | "admin"));
  }

  const user = authenticate(loginId, password);
  if (!user) return { error: "Tài khoản hoặc mật khẩu không đúng.", login: loginId };
  await createSession(user);
  redirect(safeNext(next, user.role));
}

export interface RegisterState {
  error?: string;
  success?: string;
  values?: { name: string; phone: string; email: string };
}

export async function register(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const values = {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
  };
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  // Email bắt buộc để lấy lại mật khẩu khi quên
  if (!values.name || !values.phone || !values.email || !password) return { error: "Vui lòng nhập họ tên, số điện thoại, email và mật khẩu.", values };
  const normalizedPhone = normalizeVietnamesePhone(values.phone);
  if (!normalizedPhone) return { error: "Số điện thoại phải gồm 10 số hợp lệ của Việt Nam.", values };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return { error: "Email không hợp lệ.", values };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự.", values };
  if (password !== confirm) return { error: "Mật khẩu nhập lại không khớp.", values };

  if (AUTH_ENABLED) {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY) {
      return { error: "Hệ thống đăng ký chưa được cấu hình. Vui lòng báo quản trị viên.", values };
    }
    const admin = createAdminClient();
    // Số điện thoại không được xác minh, nên không cho nhận hồ sơ và đơn đã có của số đó.
    const { data: existing, error: phoneError } = await admin.from("customers")
      .select("id").eq("phone", normalizedPhone).maybeSingle();
    const { data: employee, error: employeeError } = await admin.from("employees")
      .select("account_id").eq("phone", normalizedPhone).maybeSingle();
    if (employeeError) return { error: "Không kiểm tra được số điện thoại. Vui lòng thử lại.", values };
    if (employee) return { error: "Số điện thoại này đang dùng cho tài khoản nhân viên. Vui lòng dùng số khác.", values };
    if (phoneError) return { error: "Không kiểm tra được số điện thoại. Vui lòng thử lại.", values };
    if (existing) return { error: "Số điện thoại này đã có hồ sơ tại tiệm. Vui lòng đăng nhập hoặc liên hệ tiệm để được hỗ trợ.", values };
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: values.email.toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback?next=/order`,
        data: { full_name: values.name.trim(), phone: normalizedPhone },
      },
    });
    // Supabase may mask an existing email with an empty identities list.
    // Never attach a guest profile to, or delete, such a user.
    if (authError || !authData.user || authData.user.identities?.length === 0) {
      return { error: "Không thể tạo tài khoản. Hãy kiểm tra email đã được dùng chưa rồi thử lại.", values };
    }
    const { error: profileError } = await admin.rpc("create_customer_account_profile", {
      p_auth_user_id: authData.user.id,
      p_username: normalizedPhone,
      p_email: values.email.toLowerCase(),
      p_customer_name: values.name.trim(),
      p_phone: normalizedPhone,
    });
    if (profileError) {
      if (authData.session) await supabase.auth.signOut({ scope: "local" });
      // An unconfirmed email can be submitted again. Do not remove a user
      // already linked by an earlier registration or a concurrent request.
      const { data: linked, error: lookupError } = await admin.from("accounts")
        .select("id").eq("auth_user_id", authData.user.id).maybeSingle();
      if (!lookupError && !linked) await admin.auth.admin.deleteUser(authData.user.id);
      return { error: "Không thể lưu hồ sơ khách hàng. Hãy kiểm tra số điện thoại rồi thử lại.", values };
    }
    if (!authData.session) {
      return { success: "Tài khoản đã được tạo. Hãy xác nhận email rồi đăng nhập để tiếp tục." };
    }
    redirect("/order");
  }

  const result = registerCustomer({ ...values, phone: normalizedPhone, password });
  if (!result.ok) return { error: result.error, values };
  await createSession(result.user);
  redirect("/order");
}

export async function logout() {
  await clearSession();
  redirect("/");
}
