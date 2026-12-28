import "server-only";
import { redirect } from "next/navigation";
import { roleHome, type Role, type SessionUser } from "@/modules/accounts/dto";
import { findUserById } from "@/modules/accounts/services/auth-users";
import { AUTH_ENABLED } from "./auth-config";
import { readSession } from "./session";
import { createClient } from "./supabase/server";

const PREVIEW_IDS: Record<Role, string> = { customer: "u-customer", staff: "u-staff", admin: "u-admin" };

/** Khi tắt đăng nhập: dùng tài khoản xem thử cố định của khu vực, không đọc cookie nên trang vẫn build tĩnh được. */
function previewUser(role: Role): SessionUser {
  return findUserById(PREVIEW_IDS[role])!;
}

/** Bản local: khách vừa đăng ký thì dùng chính tài khoản đó, chưa thì dùng tài khoản mẫu. */
async function localUser(): Promise<SessionUser> {
  const session = await readSession();
  const user = session ? findUserById(session.uid) : null;
  return user && user.role === session?.role ? user : previewUser("customer");
}

/** Người dùng hiện tại, hoặc null nếu chưa đăng nhập / phiên không hợp lệ. Chỉ gọi bên trong <Suspense>. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  return AUTH_ENABLED ? getSupabaseCurrentUser() : localUser();
}

async function getSupabaseCurrentUser(): Promise<SessionUser | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const { data: account, error: accountError } = await supabase
    .from("accounts")
    .select("id, email, is_active, role_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (accountError || !account || !account.is_active) {
    if (account && !account.is_active) await supabase.auth.signOut();
    return null;
  }

  const { data: role } = await supabase.from("roles").select("code").eq("id", account.role_id).maybeSingle();
  if (!role || !["customer", "staff", "admin"].includes(role.code)) return null;
  const userRole = role.code as Role;
  const meta = user.user_metadata ?? {};
  let profile: Record<string, unknown> | null = null;
  if (userRole === "customer") {
    const { data } = await supabase
      .from("customers")
      .select("customer_name, phone, email, no_show_count")
      .eq("account_id", account.id)
      .maybeSingle();
    profile = data as Record<string, unknown> | null;
  } else {
    const { data } = await supabase
      .from("employees")
      .select("full_name, phone, position, is_active")
      .eq("account_id", account.id)
      .maybeSingle();
    profile = data as Record<string, unknown> | null;
    if (profile?.is_active === false) {
      await supabase.auth.signOut();
      return null;
    }
  }

  return {
    id: account.id,
    name: String(profile?.customer_name ?? profile?.full_name ?? meta.full_name ?? user.email ?? "Người dùng"),
    email: String(account.email ?? user.email ?? ""),
    role: userRole,
    phone: typeof profile?.phone === "string" ? profile.phone : (typeof meta.phone === "string" ? meta.phone : undefined),
    company: typeof profile?.position === "string" ? profile.position : undefined,
    points: 0,
    noShowCount: Number(profile?.no_show_count ?? 0),
  };
}

/** Bắt buộc đã đăng nhập đúng vai trò; ngược lại chuyển hướng. Đây là lớp kiểm tra thật, proxy chỉ là lớp ngoài. */
export async function requireRole(role: Role): Promise<SessionUser> {
  if (!AUTH_ENABLED) return role === "customer" ? localUser() : previewUser(role);
  const user = await getCurrentUser();
  if (!user) {
    // Có cookie nhưng tài khoản không còn khớp (bị xóa / đổi quyền): xin proxy xóa cookie để tránh vòng chuyển hướng
    redirect((await readSession()) ? "/login?reset=1" : "/login");
  }
  if (user.role !== role) redirect(roleHome[user.role]);
  return user;
}

/**
 * Khu vực đặt in cho phép khách vãng lai: trả về tài khoản khách hàng nếu đã đăng nhập, null nếu chưa.
 * Nhân viên/quản trị viên vào nhầm khu vực này thì chuyển về khu vực của họ.
 */
export async function getCustomerOrGuest(): Promise<SessionUser | null> {
  if (!AUTH_ENABLED) return localUser();
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role !== "customer") redirect(roleHome[user.role]);
  return user;
}

/** Chỉ cho phép chuyển hướng về đường dẫn nội bộ thuộc khu vực của vai trò. */
export function safeNext(next: string | null | undefined, role: Role): string {
  const home = roleHome[role];
  if (!next || !next.startsWith("/") || next.startsWith("//")) return home;
  // Từ chối dấu gạch ngược, mã hóa phần trăm và đoạn ".." (có thể thoát khỏi khu vực của vai trò sau khi trình duyệt chuẩn hóa)
  if (next.includes("\\") || next.includes("%") || next.split(/[/?#]/).includes("..")) return home;
  return next === home || next.startsWith(`${home}/`) ? next : home;
}
