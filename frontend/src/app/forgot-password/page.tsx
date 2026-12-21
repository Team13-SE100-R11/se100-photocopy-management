"use client";

import { ArrowLeft, MailCheck, Printer } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Chưa cấu hình Supabase. Vui lòng báo nhóm quản trị hệ thống.");
      setSubmitting(false);
      return;
    }

    try {
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (requestError) {
        setError("Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau.");
        setSubmitting(false);
        return;
      }
      setSent(true);
    } catch {
      setError("Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-sm ring-1 ring-foreground/8">
        <Link href="/" className="mb-5 flex items-center justify-center gap-2 text-primary">
          <Printer className="size-7" />
          <span className="text-xl font-bold tracking-tight">PrintFlow</span>
        </Link>
        <h1 className="text-xl font-bold">Quên mật khẩu</h1>
        {sent ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 font-medium text-emerald-800">
              <MailCheck className="mt-0.5 size-4 shrink-0" />
              Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu trong vài phút.
            </p>
            <p className="text-muted-foreground">Không thấy email? Kiểm tra thư rác hoặc gọi tiệm 0909 000 000.</p>
          </div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={submit}>
            <p className="text-sm text-muted-foreground">Nhập email đã dùng khi đăng ký. PrintFlow sẽ gửi link đặt lại mật khẩu.</p>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="email@example.com"
                className="h-11 w-full rounded-lg bg-muted px-4 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            <button type="submit" disabled={!valid || submitting} className="h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {submitting ? "Đang gửi…" : "Gửi link đặt lại"}
            </button>
            <p className="text-xs text-muted-foreground">Nhân viên quên mật khẩu vui lòng báo Admin để được cấp lại.</p>
          </form>
        )}
        <Link href="/login" className="mt-5 flex items-center justify-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" /> Quay lại đăng nhập
        </Link>
      </div>
    </main>
  );
}
