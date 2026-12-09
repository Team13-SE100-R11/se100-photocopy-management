"use client";

import { AlertCircle, Eye, EyeOff, Loader2, LogIn, UserRound } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import { login, type LoginState } from "./actions";

const field =
  "h-11 w-full rounded-lg bg-muted px-4 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Một ô đăng nhập chung cho khách, nhân viên và Admin; quyền xác định theo tài khoản. */
export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [loginId, setLoginId] = useState(state.login ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />

        {state.error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {state.error}
          </p>
        )}

        <div>
          <label htmlFor="login" className="mb-1.5 block text-sm font-medium">Số điện thoại, email hoặc tên đăng nhập</label>
          <input
            id="login"
            name="login"
            autoComplete="username"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder="09xx xxx xxx hoặc email@example.com"
            className={field}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="password" className="text-sm font-medium">Mật khẩu</label>
            <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">Quên mật khẩu?</Link>
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={cn(field, "pr-11")}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-primary/10"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
          Đăng nhập
        </button>
      </form>

      <div className="space-y-3">
        <p className="text-center text-sm text-muted-foreground">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">Đăng ký</Link>
        </p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />hoặc<span className="h-px flex-1 bg-border" />
        </div>
        <Link
          href="/order"
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold ring-1 ring-border hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <UserRound className="size-4" />
          Đặt in không cần tài khoản
        </Link>
        <p className="text-center text-xs text-muted-foreground">Nhân viên dùng tài khoản do Admin cấp.</p>
      </div>
    </div>
  );
}
