"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useActionState, useState } from "react";
import { register, type RegisterState } from "../login/actions";

const field =
  "h-11 w-full rounded-lg bg-muted px-4 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function RegisterForm() {
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [otpPending, setOtpPending] = useState(false);
  const [otpMessage, setOtpMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const v = state.values;

  const requestOtp = async () => {
    setOtpPending(true);
    setOtpMessage(null);
    setVerified(false);
    try {
      const response = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "send", phone }),
      });
      const result = await response.json() as { error?: string; demoCode?: string };
      if (!response.ok) throw new Error(result.error ?? "Không gửi được mã OTP.");
      setOtpMessage({ text: result.demoCode ? `Mã OTP dùng thử: ${result.demoCode}` : "Mã OTP đã được gửi đến số điện thoại." });
    } catch (error) {
      setOtpMessage({ text: error instanceof Error ? error.message : "Không gửi được mã OTP.", error: true });
    } finally {
      setOtpPending(false);
    }
  };

  const verifyOtp = async () => {
    setOtpPending(true);
    setOtpMessage(null);
    try {
      const response = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "verify", phone, code }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Mã OTP chưa được xác minh.");
      setVerified(true);
      setOtpMessage({ text: "Đã xác minh số điện thoại. Mã có hiệu lực trong 10 phút." });
    } catch (error) {
      setVerified(false);
      setOtpMessage({ text: error instanceof Error ? error.message : "Mã OTP chưa được xác minh.", error: true });
    } finally {
      setOtpPending(false);
    }
  };

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </p>
      )}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{state.success}</p>}
      <div>
        <label htmlFor="name" className="mb-1.5 block text-sm font-medium">Họ tên</label>
        <input id="name" name="name" autoComplete="name" defaultValue={v?.name} className={field} />
      </div>
      <div>
        <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">Số điện thoại</label>
        <div className="flex gap-2">
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxx" value={phone} onChange={(event) => { setPhone(event.target.value); setVerified(false); setOtpMessage(null); }} className={field} />
          <button type="button" disabled={otpPending || phone.replace(/\D/g, "").length < 9} onClick={() => void requestOtp()} className="shrink-0 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary disabled:opacity-50">{otpPending ? "Đang gửi…" : "Gửi OTP"}</button>
        </div>
        <div className="mt-2 flex gap-2">
          <input aria-label="Mã OTP số điện thoại" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="Nhập mã 6 số" className={`${field} max-w-40`} />
          <button type="button" disabled={otpPending || code.length !== 6 || !phone} onClick={() => void verifyOtp()} className="rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary disabled:opacity-50">Xác minh</button>
        </div>
        {otpMessage && <p role={otpMessage.error ? "alert" : "status"} className={`mt-1 text-xs ${otpMessage.error ? "text-red-700" : "text-emerald-800"}`}>{otpMessage.text}</p>}
        <p className="mt-1 text-xs text-muted-foreground">Dùng để đăng nhập. Đơn đã đặt bằng số này trước đây sẽ được gắn vào tài khoản sau khi xác minh.</p>
      </div>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={v?.email} className={field} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
        <input id="password" name="password" type="password" autoComplete="new-password" className={field} />
      </div>
      <div>
        <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium">Nhập lại mật khẩu</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" className={field} />
      </div>
      <button
        type="submit"
        disabled={pending || !verified}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" />}
        Đăng ký
      </button>
    </form>
  );
}
