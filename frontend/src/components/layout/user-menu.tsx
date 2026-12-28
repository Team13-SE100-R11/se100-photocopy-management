"use client";

import { Home, LogOut, Repeat } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/login/actions";
import { clearDeviceOrders } from "@/modules/orders/services/tracking-store";

export interface MenuUser {
  name: string;
  email: string;
  roleText: string;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

const areas = [
  { role: "customer", label: "khách hàng", href: "/order" },
  { role: "staff", label: "nhân viên", href: "/staff" },
  { role: "admin", label: "quản trị viên", href: "/admin" },
] as const;

export function UserMenu({
  user,
  current,
  authEnabled,
  tone = "soft",
}: {
  user: MenuUser;
  /** Khu vực đang xem, để không hiện lại chính nó trong danh sách chuyển khu vực */
  current: "customer" | "staff" | "admin";
  authEnabled: boolean;
  tone?: "soft" | "solid";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={`Tài khoản: ${user.name}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className={
          "grid size-9 place-items-center rounded-full text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none " +
          (tone === "solid" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")
        }
      >
        {initials(user.name)}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-xl bg-popover p-2 shadow-lg ring-1 ring-foreground/10">
          <div className="px-3 py-2">
            <p className="text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {user.roleText}
            </span>
          </div>
          {authEnabled ? (
            <form action={logout} onSubmit={clearDeviceOrders} className="border-t border-border pt-1">
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <LogOut className="size-4" />
                Đăng xuất
              </button>
            </form>
          ) : (
            <nav aria-label="Chuyển khu vực" className="border-t border-border pt-1">
              <p className="px-3 py-1.5 text-xs text-muted-foreground">Chế độ xem thử, chưa cần đăng nhập</p>
              {areas
                .filter((a) => a.role !== current)
                .map((a) => (
                  <Link
                    key={a.role}
                    href={a.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Repeat className="size-4 text-muted-foreground" />
                    Chuyển sang {a.label}
                  </Link>
                ))}
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-primary/5"
              >
                <Home className="size-4 text-muted-foreground" />
                Trang chủ
              </Link>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
