"use client";

import { CircleHelp, PackageSearch, Printer, Tags, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const portalNavItems: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/order", label: "Đặt in nhanh", icon: Printer },
  { href: "/order/tracking", label: "Theo dõi đơn hàng", icon: PackageSearch },
  { href: "/order/pricing", label: "Bảng giá dịch vụ", icon: Tags },
  { href: "/order/support", label: "Hỗ trợ khách hàng", icon: CircleHelp },
  { href: "/order/account", label: "Hồ sơ", icon: UserRound },
];

export function PortalNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Điều hướng chính" className="order-last hidden w-full flex-wrap justify-center gap-1 rounded-3xl bg-tile p-1 md:flex xl:order-none xl:mx-auto xl:w-auto xl:flex-nowrap xl:rounded-full">
      {portalNavItems.map((n) => {
        const active = pathname === n.href;
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/80 hover:bg-card hover:text-primary hover:shadow-sm",
            )}
          >
            <n.icon className="size-4" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Nhãn ngắn cho thanh điều hướng dưới trên mobile */
export const portalBottomItems = portalNavItems.map((n) => ({
  ...n,
  label: { "/order": "Đặt in", "/order/tracking": "Theo dõi", "/order/pricing": "Bảng giá", "/order/support": "Hỗ trợ", "/order/account": "Hồ sơ" }[n.href] ?? n.label,
}));
