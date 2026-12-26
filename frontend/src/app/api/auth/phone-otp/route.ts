import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { savePhoneOtpProof } from "@/lib/phone-otp-token";
import { USE_MOCK } from "@/lib/mock-config";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { createAdminClient } from "@/lib/supabase/admin";

const purpose = "register";
// A live registration consumes a database verification, even with mock orders.
const mockRegistration = USE_MOCK && !AUTH_ENABLED;
const otpHash = (phone: string, code: string) => createHash("sha256").update(`${phone}:${purpose}:${code}`).digest("hex");
const response = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const input = await request.json().catch(() => null) as { action?: unknown; phone?: unknown; code?: unknown } | null;
  const action = input?.action;
  const phone = typeof input?.phone === "string" ? normalizeVietnamesePhone(input.phone) : null;
  if (!phone || (action !== "send" && action !== "verify")) return response({ error: "Số điện thoại hoặc thao tác chưa hợp lệ." }, 400);

  if (action === "send") {
    if (mockRegistration) {
      if (process.env.NODE_ENV === "production") return response({ error: "Không thể dùng OTP giả trong production." }, 503);
      return response({ sent: true, demoCode: "123456" });
    }
    const providerUrl = process.env.PHONE_OTP_PROVIDER_URL;
    const providerToken = process.env.PHONE_OTP_PROVIDER_TOKEN;
    if (!providerUrl || !providerToken) return response({ error: "Chưa cấu hình dịch vụ gửi SMS OTP." }, 503);
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return response({ error: "Chưa cấu hình lưu xác minh OTP." }, 503);

    const admin = createAdminClient();
    const since = new Date(Date.now() - 15 * 60_000).toISOString();
    const { data: recent, error: recentError } = await admin.from("phone_otp_verifications").select("id").eq("phone", phone).eq("purpose", purpose).gte("created_at", since);
    if (recentError) return response({ error: "Không tạo được mã xác minh. Vui lòng thử lại." }, 503);
    if ((recent ?? []).length >= 3) return response({ error: "Bạn đã yêu cầu nhiều mã. Hãy thử lại sau 15 phút." }, 429);

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    const { data: saved, error: saveError } = await admin.from("phone_otp_verifications").insert({
      phone,
      otp_hash: otpHash(phone, code),
      purpose,
      expires_at: expiresAt,
    }).select("id").single();
    if (saveError || !saved) return response({ error: "Không lưu được mã xác minh." }, 503);

    try {
      const sent = await fetch(providerUrl, {
        method: "POST",
        headers: { authorization: `Bearer ${providerToken}`, "content-type": "application/json" },
        body: JSON.stringify({ phone: `+84${phone.slice(1)}`, code, purpose, expiresInMinutes: 10 }),
        cache: "no-store",
      });
      if (!sent.ok) throw new Error("SMS provider rejected the request");
    } catch {
      await admin.from("phone_otp_verifications").delete().eq("id", saved.id);
      return response({ error: "Dịch vụ SMS chưa gửi được mã. Vui lòng thử lại sau." }, 502);
    }
    return response({ sent: true });
  }

  const code = typeof input?.code === "string" ? input.code.trim() : "";
  if (!/^\d{6}$/.test(code)) return response({ error: "Mã xác minh gồm 6 chữ số." }, 400);
  if (mockRegistration) {
    if (process.env.NODE_ENV === "production") return response({ error: "Không thể dùng OTP giả trong production." }, 503);
    if (code !== "123456") return response({ error: "Mã xác minh không đúng hoặc đã hết hạn." }, 400);
    await savePhoneOtpProof(phone);
    return response({ verified: true });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return response({ error: "Chưa cấu hình xác minh OTP." }, 503);
  const admin = createAdminClient();
  const { data: verified, error } = await admin.rpc("verify_phone_otp", { p_phone: phone, p_otp_hash: otpHash(phone, code), p_purpose: purpose });
  if (error) return response({ error: "Không xác minh được mã. Hãy gửi mã mới rồi thử lại." }, 503);
  if (verified !== true) return response({ error: "Mã xác minh không đúng hoặc đã hết hạn." }, 400);
  await savePhoneOtpProof(phone);
  return response({ verified: true });
}
