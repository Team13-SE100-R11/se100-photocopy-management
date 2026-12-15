import "server-only";
import { redirect } from "next/navigation";
import { roleHome, type Role, type SessionUser } from "@/modules/accounts/dto";
import { findUserById } from "@/modules/accounts/services/auth-users";
import { AUTH_ENABLED } from "./auth-config";
import { readSession } from "./session";

const PREVIEW_IDS: Record<Role, string> = { customer: "u-customer", staff: "u-staff", admin: "u-admin" };

/** Khi tắt đăng nhập: dùng tài khoản xem thử cố định của khu vực, không đọc cookie nên trang vẫn build tĩnh được. */
function previewUser(role: Role): SessionUser {
  return findUserById(PREVIEW_IDS[role])!;
}

/** Người dùng hiện tại, hoặc null nếu chưa đăng nhập / phiên không hợp lệ. Chỉ gọi bên trong <Suspense>. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await readSession();
  if (!session) return null;
  const user = findUserById(session.uid);
  // Vai trò trong cookie phải khớp tài khoản hiện tại (tránh dùng lại phiên cũ sau khi đổi quyền)
  return user && user.role === session.role ? user : null;
}

/** Bắt buộc đã đăng nhập đúng vai trò; ngược lại chuyển hướng. Đây là lớp kiểm tra thật, proxy chỉ là lớp ngoài. */
export async function requireRole(role: Role): Promise<SessionUser> {
  if (!AUTH_ENABLED) return previewUser(role);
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
  if (!AUTH_ENABLED) return previewUser("customer");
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
