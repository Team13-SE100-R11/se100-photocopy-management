import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { SESSION_COOKIE, verifySession, type SessionRole } from "@/lib/session-token";

const home: Record<SessionRole, string> = {
  customer: "/order",
  staff: "/staff",
  admin: "/admin",
};

const inArea = (pathname: string, area: string) => pathname === area || pathname.startsWith(`${area}/`);

function requiredRole(pathname: string): SessionRole | null {
  if (inArea(pathname, "/admin")) return "admin";
  if (inArea(pathname, "/staff")) return "staff";
  return null;
}

// Lớp chặn ngoài cùng cho đỡ tải trang. Quyền thật vẫn được kiểm tra lại ở layout (lib/auth.ts).
export function proxy(request: NextRequest) {
  // Đăng nhập đang tắt (chưa có backend): không chặn trang nào
  if (!AUTH_ENABLED) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? verifySession(token) : null;

  // Layout báo phiên không còn hợp lệ (tài khoản bị xóa / đổi quyền): xóa cookie rồi cho vào trang đăng nhập
  if (pathname === "/login" && request.nextUrl.searchParams.has("reset")) {
    const response = NextResponse.next();
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  // Đã đăng nhập thì không cần trang chọn vai trò, đăng nhập, đăng ký
  if (pathname === "/" || pathname === "/login" || pathname === "/register") {
    if (session) return NextResponse.redirect(new URL(home[session.role], request.url));
    return NextResponse.next();
  }

  // Khu vực đặt in cho phép khách vãng lai (chưa đăng nhập); nhân viên/quản trị viên thì về khu vực của họ
  if (inArea(pathname, "/order") && session && session.role !== "customer") {
    return NextResponse.redirect(new URL(home[session.role], request.url));
  }

  const required = requiredRole(pathname);
  if (required) {
    if (!session) {
      const url = new URL("/login", request.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
    if (session.role !== required) {
      return NextResponse.redirect(new URL(home[session.role], request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/register", "/admin/:path*", "/staff/:path*", "/order/:path*"],
};
