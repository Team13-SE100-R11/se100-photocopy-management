"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { clearSession, createSession } from "@/lib/session";
import { authenticate, registerCustomer } from "@/modules/accounts/services/auth-users";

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
  const user = authenticate(loginId, password);
  if (!user) {
    return { error: "Tài khoản hoặc mật khẩu không đúng.", login: loginId };
  }
  await createSession(user);
  redirect(safeNext(next, user.role));
}

export interface RegisterState {
  error?: string;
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
  if (!/^0\d{9}$/.test(values.phone.replace(/\s/g, ""))) return { error: "Số điện thoại phải gồm 10 số, bắt đầu bằng 0.", values };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return { error: "Email không hợp lệ.", values };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự.", values };
  if (password !== confirm) return { error: "Mật khẩu nhập lại không khớp.", values };

  const result = registerCustomer({ ...values, password });
  if (!result.ok) return { error: result.error, values };
  await createSession(result.user);
  redirect("/order");
}

export async function logout() {
  await clearSession();
  redirect("/");
}
