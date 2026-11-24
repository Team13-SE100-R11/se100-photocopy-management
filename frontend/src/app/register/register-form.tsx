"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useActionState } from "react";
import { register, type RegisterState } from "../login/actions";

const field =
  "h-11 w-full rounded-lg bg-muted px-4 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function RegisterForm() {
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  const v = state.values;

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="name" className="mb-1.5 block text-sm font-medium">Họ tên</label>
        <input id="name" name="name" autoComplete="name" defaultValue={v?.name} className={field} />
      </div>
      <div>
        <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">Số điện thoại</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxx" defaultValue={v?.phone} className={field} />
        <p className="mt-1 text-xs text-muted-foreground">Dùng để đăng nhập. Đơn đã đặt bằng số này trước đây sẽ được gắn vào tài khoản.</p>
      </div>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email (không bắt buộc)</label>
        <input id="email" name="email" type="email" autoComplete="email" defaultValue={v?.email} className={field} />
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
        disabled={pending}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" />}
        Đăng ký
      </button>
    </form>
  );
}
