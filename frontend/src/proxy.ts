import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ENABLED } from "@/lib/auth-config";

type Role = "customer" | "staff" | "admin";
const home: Record<Role, string> = { customer: "/order", staff: "/staff", admin: "/admin" };
const inArea = (pathname: string, area: string) => pathname === area || pathname.startsWith(`${area}/`);

function roleValue(value: unknown): Role | null {
  return value === "customer" || value === "staff" || value === "admin" ? value : null;
}

/** Proxy performs fast redirects; server components and every server action still check the account and role. */
export async function proxy(request: NextRequest) {
  if (!AUTH_ENABLED) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const protectedArea = inArea(pathname, "/admin") || inArea(pathname, "/staff") || inArea(pathname, "/order");
  const authPage = pathname === "/" || pathname === "/login" || pathname === "/register";

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    if (inArea(pathname, "/admin") || inArea(pathname, "/staff")) {
      const url = new URL("/login?configuration=required", request.url);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  let role: Role | null = null;
  if (user) {
    const { data: account } = await supabase
      .from("accounts")
      .select("id, role_id, is_active")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (account?.is_active) {
      const { data: roleRow } = await supabase.from("roles").select("code").eq("id", account.role_id).maybeSingle();
      role = roleValue(roleRow?.code);
    }
  }

  if (authPage && role) return NextResponse.redirect(new URL(home[role], request.url));
  if (protectedArea && inArea(pathname, "/order") && role && role !== "customer") {
    return NextResponse.redirect(new URL(home[role], request.url));
  }
  const required: Role | null = inArea(pathname, "/admin") ? "admin" : inArea(pathname, "/staff") ? "staff" : null;
  if (required && role !== required) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = { matcher: ["/", "/login", "/register", "/admin/:path*", "/staff/:path*", "/order/:path*"] };
