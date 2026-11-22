"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { clearSession, createSession } from "@/lib/session";
import { authenticate } from "@/modules/accounts/services/auth-users";

export interface LoginState {
  error?: string;
  email?: string;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  if (!email || !password) {
    return { error: "Vui lòng nhập email và mật khẩu.", email };
  }
  const user = authenticate(email, password);
  if (!user) {
    return { error: "Email hoặc mật khẩu không đúng.", email };
  }
  await createSession(user);
  redirect(safeNext(next, user.role));
}

export async function logout() {
  await clearSession();
  redirect("/login");
}
