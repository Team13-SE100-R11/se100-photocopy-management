import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSession,
  verifySession,
  type SessionPayload,
} from "./session-token";
import { AUTH_ENABLED } from "./auth-config";
import { createClient } from "./supabase/server";

export async function createSession(user: { id: string; role: SessionPayload["role"] }) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  (await cookies()).set(SESSION_COOKIE, signSession({ uid: user.id, role: user.role, exp }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSession() {
  if (AUTH_ENABLED && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Kiểm tra hạn phiên dùng giờ hiện tại nên phải chạy ở thời điểm request, không được prerender
  await connection();
  return token ? verifySession(token) : null;
}
