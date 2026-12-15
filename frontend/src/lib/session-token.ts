import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "pf_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;

const ROLES = ["customer", "staff", "admin"] as const;
export type SessionRole = (typeof ROLES)[number];

export interface SessionPayload {
  uid: string;
  role: SessionRole;
  /** Thời điểm hết hạn, tính bằng giây UNIX */
  exp: number;
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Thiếu biến môi trường AUTH_SECRET (tối thiểu 16 ký tự).");
  }
  return "dev-only-secret-change-me-printflow";
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function signSession(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** Trả về payload nếu chữ ký đúng và chưa hết hạn, ngược lại null. */
export function verifySession(token: string): SessionPayload | null {
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (typeof p.uid !== "string" || !ROLES.includes(p.role)) return null;
    if (typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
    return p;
  } catch {
    return null;
  }
}
