"use client";

import { useState } from "react";
import { createCustomerAccountAction, unlinkCustomerAccountAction, verifyCustomerPhoneAction } from "../customer-actions";
import type { AccountCustomer } from "../dto";

const button = "h-9 rounded-lg px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";
const input = "h-9 w-full rounded-lg bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Tài khoản đăng nhập của khách: cấp mới, xác minh số điện thoại hoặc gỡ tài khoản đăng ký nhầm số. */
export function CustomerAccount({ customer, onChange }: { customer: AccountCustomer; onChange: (account: AccountCustomer["account"]) => void }) {
  const [email, setEmail] = useState(customer.email);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<{ ok: boolean; error?: string }>, next: AccountCustomer["account"]) => {
    setBusy(true);
    setError(null);
    const res = await action().catch(() => ({ ok: false, error: "Lỗi kết nối. Vui lòng thử lại." }));
    setBusy(false);
    if (res.ok) onChange(next);
    else setError(res.error ?? "Không thực hiện được.");
  };

  return (
    <section className="space-y-2 rounded-lg bg-primary/5 p-3 text-sm">
      <h3 className="font-semibold">Tài khoản đăng nhập</h3>
      {customer.account === "verified" && <p className="text-muted-foreground">Đã có tài khoản.</p>}
      {customer.account === "unverified" && (
        <>
          <p className="text-amber-800">
            Khách tự đăng ký, số điện thoại chưa xác minh. Đơn tại quầy của số này bị chặn cho đến khi xác minh.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => run(() => verifyCustomerPhoneAction(customer.id), "verified")} className={`${button} bg-primary text-primary-foreground`}>
              Đúng chủ số, xác minh
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Gỡ và khóa tài khoản đang dùng số ${customer.phone}?`)) void run(() => unlinkCustomerAccountAction(customer.id), "none");
              }}
              className={`${button} text-red-700 ring-1 ring-red-200 hover:bg-red-50`}
            >
              Không phải chủ số, gỡ
            </button>
          </div>
        </>
      )}
      {customer.account === "none" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => createCustomerAccountAction(customer.id, email, password), "verified");
          }}
          className="space-y-2"
        >
          <p className="text-muted-foreground">Cấp tài khoản khi khách đang ở tiệm; đơn cũ của số này đi theo tài khoản.</p>
          <input type="email" required aria-label="Email đăng nhập" placeholder="Email của khách" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          <input type="password" required minLength={6} aria-label="Mật khẩu" placeholder="Khách tự nhập mật khẩu (từ 6 ký tự)" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          <button type="submit" disabled={busy} className={`${button} bg-primary text-primary-foreground`}>
            Tạo tài khoản
          </button>
        </form>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}
