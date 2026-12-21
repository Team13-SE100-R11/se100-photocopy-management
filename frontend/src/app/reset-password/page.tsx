"use client";

import { ArrowLeft, KeyRound, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AuthChangeEvent } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type RecoveryState = "checking" | "ready" | "invalid" | "complete" | "unconfigured";
const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
  && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

export default function ResetPasswordPage() {
  const [recovery, setRecovery] = useState<RecoveryState>(() => SUPABASE_CONFIGURED ? "checking" : "unconfigured");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
      if (event === "PASSWORD_RECOVERY") setRecovery("ready");
    });
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = new URLSearchParams(window.location.search).get("code");
    const hasRecoveryCallback = hashParams.get("type") === "recovery" || Boolean(code);
    void (async () => {
      if (code) {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        setRecovery(!exchangeError && data.session ? "ready" : "invalid");
        return;
      }
      const { data } = await supabase.auth.getSession();
      setRecovery(data.session && hasRecoveryCallback ? "ready" : "invalid");
    })();

    return () => subscription.unsubscribe();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 6) {
      setError("Mật khẩu cần có ít nhất 6 ký tự.");
      return;
    }
    if (password !== confirm) {
      setError("Mật khẩu nhập lại chưa khớp.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setRecovery("unconfigured");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("Chưa cập nhật được mật khẩu. Link có thể đã hết hạn, hãy yêu cầu link mới.");
        return;
      }
      await supabase.auth.signOut();
      setRecovery("complete");
    } catch {
      setError("Chưa cập nhật được mật khẩu. Vui lòng thử lại sau.");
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
        <h1 className="flex items-center gap-2 text-xl font-bold"><KeyRound className="size-5 text-primary" />Đặt mật khẩu mới</h1>

        {recovery === "checking" && <p className="mt-4 text-sm text-muted-foreground">Đang xác minh link đặt lại mật khẩu…</p>}
        {recovery === "ready" && (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Nhập mật khẩu mới cho tài khoản của bạn.</p>
            <label className="block text-sm font-medium" htmlFor="new-password">Mật khẩu mới
              <input id="new-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg bg-muted px-4 text-sm font-normal ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            <label className="block text-sm font-medium" htmlFor="confirm-password">Nhập lại mật khẩu
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={6} required value={confirm} onChange={(event) => setConfirm(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg bg-muted px-4 text-sm font-normal ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            <button type="submit" disabled={submitting || password.length < 6 || password !== confirm} className="h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {submitting ? "Đang cập nhật…" : "Lưu mật khẩu mới"}
            </button>
          </form>
        )}
        {recovery === "invalid" && (
          <div className="mt-4 space-y-3 text-sm">
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.</p>
            <Link href="/forgot-password" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Yêu cầu link mới</Link>
          </div>
        )}
        {recovery === "unconfigured" && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Chưa cấu hình kết nối Supabase cho chức năng đặt lại mật khẩu.</p>}
        {recovery === "complete" && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="rounded-lg bg-emerald-50 p-3 font-medium text-emerald-800">Mật khẩu đã được cập nhật.</p>
            <Link href="/login" className="inline-flex h-10 items-center gap-1 rounded-lg bg-primary px-4 font-semibold text-primary-foreground"><ArrowLeft className="size-4" />Đăng nhập</Link>
          </div>
        )}
        {recovery !== "complete" && <Link href="/login" className="mt-5 flex items-center justify-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" />Quay lại đăng nhập</Link>}
        <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">Nhân viên quên mật khẩu vui lòng báo Admin để được cấp lại.</p>
      </div>
    </main>
  );
}
