"use client";

import { AlertCircle, Eye, EyeOff, LogIn, Loader2 } from "lucide-react";
import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import { roleLabel, type Role } from "@/modules/accounts/dto";
import { login, type LoginState } from "./actions";

export interface DemoAccount {
  role: Role;
  email: string;
  password: string;
}

const field =
  "h-11 w-full rounded-xl bg-muted px-4 ring-1 ring-border text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function LoginForm({ next, demo }: { next: string; demo: DemoAccount[] }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [email, setEmail] = useState(state.email ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />

      {state.error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </p>
      )}

      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ten@congty.vn"
          className={field}
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
          Mật khẩu
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={cn(field, "pr-11")}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            aria-pressed={show}
            className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-primary/10"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>

      {demo.length > 0 && (
        <section className="rounded-lg border border-dashed border-border p-3">
          <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Tài khoản demo (chỉ môi trường phát triển)
          </h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {demo.map((d) => (
              <li key={d.role}>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.password);
                  }}
                  className="w-full rounded-lg bg-primary/5 px-3 py-2 text-left text-xs hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="block text-sm font-medium">{roleLabel[d.role]}</span>
                  <span className="block truncate text-muted-foreground">{d.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
