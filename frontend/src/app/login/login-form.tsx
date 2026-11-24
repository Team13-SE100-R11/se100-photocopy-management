"use client";

import { AlertCircle, Eye, EyeOff, Loader2, LogIn, UserRound } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import { roleLabel, type Role } from "@/modules/accounts/dto";

export type Side = "customer" | "shop";
import { login, type LoginState } from "./actions";

export interface PresetAccount {
  side: Side;
  role: Role;
  login: string;
  password: string;
}

const field =
  "h-11 w-full rounded-lg bg-muted px-4 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

const SIDES: { id: Side; label: string }[] = [
  { id: "customer", label: "Khách hàng" },
  { id: "shop", label: "Nhân viên tiệm" },
];

const loginLabel: Record<Side, { label: string; placeholder: string }> = {
  customer: { label: "Số điện thoại hoặc email", placeholder: "09xx xxx xxx" },
  shop: { label: "Tên đăng nhập", placeholder: "Tên đăng nhập được cấp" },
};

export function LoginForm({ next, initialSide, presets }: { next: string; initialSide: Side; presets: PresetAccount[] }) {
  const [role, setRole] = useState<Side>(initialSide);
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [loginId, setLoginId] = useState(state.login ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const sidePresets = presets.filter((p) => p.side === role);
  const meta = loginLabel[role];

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Vai trò" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {SIDES.map(({ id: r, label }) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={role === r}
            onClick={() => {
              setRole(r);
              setLoginId("");
              setPassword("");
            }}
            className={cn(
              "h-9 rounded-md text-sm font-medium transition-colors",
              role === r ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="side" value={role} />

        {state.error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {state.error}
          </p>
        )}

        <div>
          <label htmlFor="login" className="mb-1.5 block text-sm font-medium">{meta.label}</label>
          <input
            id="login"
            name="login"
            autoComplete="username"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder={meta.placeholder}
            className={field}
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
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

      {role === "customer" ? (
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
            Tiếp tục với tư cách khách
          </Link>
          <p className="text-center text-xs text-muted-foreground">Khách không cần đăng ký, nhưng không lưu lịch sử đơn và thông tin cho lần sau.</p>
        </div>
      ) : (
        <p className="text-center text-xs text-muted-foreground">Tài khoản do chủ tiệm cấp. Quên mật khẩu, vui lòng liên hệ chủ tiệm.</p>
      )}

      {sidePresets.map((preset) => (
        <button
          key={preset.login}
          type="button"
          onClick={() => {
            setLoginId(preset.login);
            setPassword(preset.password);
          }}
          className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:bg-muted"
        >
          {roleLabel[preset.role]}: <b className="text-foreground">{preset.login}</b> / {preset.password}
        </button>
      ))}
    </div>
  );
}
