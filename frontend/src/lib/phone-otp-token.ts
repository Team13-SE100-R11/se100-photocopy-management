import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { normalizeVietnamesePhone } from "./phone";

const COOKIE = "pf_phone_verified";
const TTL_SECONDS = 10 * 60;

function signingSecret() {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET phải có ít nhất 32 ký tự để bảo vệ OTP.");
  return "dev-only-secret-change-me-printflow";
}

function sign(body: string) {
  return createHmac("sha256", signingSecret()).update(body).digest("base64url");
}

export function createPhoneOtpProof(phone: string) {
  const payload = Buffer.from(JSON.stringify({ phone, exp: Math.floor(Date.now() / 1000) + TTL_SECONDS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyPhoneOtpProof(token: string | undefined, phoneInput: string) {
  const phone = normalizeVietnamesePhone(phoneInput);
  if (!token || !phone) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;
  const expected = Buffer.from(sign(payload));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;
  try {
    const body = JSON.parse(Buffer.from(payload, "base64url").toString()) as { phone?: unknown; exp?: unknown };
    return body.phone === phone && typeof body.exp === "number" && body.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

export async function readPhoneOtpProof() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function savePhoneOtpProof(phone: string) {
  (await cookies()).set(COOKIE, createPhoneOtpProof(phone), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function clearPhoneOtpProof() {
  (await cookies()).delete(COOKIE);
}
