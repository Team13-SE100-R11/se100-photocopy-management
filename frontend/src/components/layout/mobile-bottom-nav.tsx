"use client";

import { Ellipsis, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { AdminNav, BrandMark, type NavData } from "./admin-sidebar";
import { navFor, type StaffRole } from "./nav-config";

const barCls =
  "fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.18)] backdrop-blur-xl";

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: LucideIcon; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-primary/12")}>
        <Icon className="size-5" />
      </span>
      <span className="w-full truncate text-center">{label}</span>
    </Link>
  );
}

// Các mục dùng nhiều nhất của từng vai trò, còn lại nằm trong "Thêm"
const primary: Record<StaffRole, { href: string; label: string }[]> = {
  admin: [
    { href: "/admin", label: "Tổng quan" },
    { href: "/admin/orders", label: "Lập đơn" },
    { href: "/admin/printing", label: "Hàng đợi" },
    { href: "/admin/inventory", label: "Kho & thu" },
  ],
  staff: [
    { href: "/staff/orders", label: "Lập đơn" },
    { href: "/staff/printing", label: "Hàng đợi" },
    { href: "/staff/payments", label: "Thanh toán" },
    { href: "/staff/shift", label: "Chốt ca" },
  ],
};

const isActive = (pathname: string, href: string) => (href.split("/").length === 2 ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

/** Thanh điều hướng dưới cho nhân viên/quản trị viên trên mobile (dưới mốc lg); mục còn lại mở trong tờ "Thêm". */
export function StaffBottomNav(nav: NavData) {
  const { role, permissions } = nav;
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const all = navFor(role, permissions);
  const tabs = primary[role].flatMap((p) => {
    const item = all.find((n) => n.href === p.href);
    return item ? [{ ...p, icon: item.icon }] : [];
  });
  const moreActive = !tabs.some((t) => isActive(pathname, t.href));

  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [more]);

  return (
    <>
      <nav aria-label="Điều hướng nhanh" className={cn(barCls, "lg:hidden")}>
        <div className="mx-auto flex max-w-lg">
          {tabs.map((t) => (
            <Tab key={t.href} {...t} active={isActive(pathname, t.href)} />
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={more}
            onClick={() => setMore(true)}
            className={cn("flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium", moreActive ? "text-primary" : "text-muted-foreground")}
          >
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", moreActive && "bg-primary/12")}>
              <Ellipsis className="size-5" />
            </span>
            Thêm
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Đóng menu" onClick={() => setMore(false)} className="absolute inset-0 bg-black/40" />
          <div role="dialog" aria-label="Tất cả chức năng" className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-card p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl animate-in slide-in-from-bottom">
            <div className="mb-4 flex items-center justify-between">
              <BrandMark />
              <button type="button" aria-label="Đóng" onClick={() => setMore(false)} className="grid size-9 place-items-center rounded-lg hover:bg-muted">
                <X className="size-5" />
              </button>
            </div>
            <AdminNav {...nav} onNavigate={() => setMore(false)} />
          </div>
        </div>
      )}
    </>
  );
}

/** Thanh điều hướng dưới cho cổng khách hàng trên mobile (dưới mốc md). */
export function PortalBottomNav({ items }: { items: { href: string; label: string; icon: LucideIcon }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Điều hướng nhanh" className={cn(barCls, "md:hidden")}>
      <div className="mx-auto flex max-w-lg">
        {items.map((n) => (
          <Tab key={n.href} href={n.href} label={n.label} icon={n.icon} active={pathname === n.href} />
        ))}
      </div>
    </nav>
  );
}
