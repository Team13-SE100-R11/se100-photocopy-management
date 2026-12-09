"use client";

import { Printer, ShieldCheck, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getServerRequests, getWebRequests, subscribeRequests } from "@/modules/accounts/services/care-store";
import { careSeed } from "@/modules/accounts/components/care-workspace";
import { cn } from "@/lib/utils";
import { navGroupsFor, roleTitle, type StaffRole } from "./nav-config";

export function AdminNav({ role, onNavigate }: { role: StaffRole; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Số yêu cầu hỗ trợ mới, hiện cạnh mục Hỗ trợ khách hàng
  const web = useSyncExternalStore(subscribeRequests, getWebRequests, getServerRequests);
  const newCare = [...web, ...careSeed].filter((r) => r.status === "new").length;
  return (
    <nav aria-label="Điều hướng" className="space-y-4">
      {navGroupsFor(role).map((group) => (
        <div key={group.title}>
          <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group.title}</p>
          <div className="space-y-1">
            {group.items.map(({ href, label, icon: Icon }) => {
              // Mục gốc của khu vực (vd "/admin") chỉ sáng khi đúng trang đó
              const isRoot = href.split("/").length === 2;
              const active = isRoot ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    active
                      ? "bg-linear-to-r from-primary to-violet-600 text-primary-foreground shadow-md shadow-primary/30"
                      : "text-foreground/80 hover:translate-x-0.5 hover:bg-primary/10 hover:text-primary",
                  )}
                >
                  <Icon className="size-5 transition-transform group-hover:scale-110" />
                  <span className="flex-1">{label}</span>
                  {href.endsWith("/care") && newCare > 0 && (
                    <span aria-label={`${newCare} yêu cầu mới`} className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold", active ? "bg-primary-foreground text-primary" : "bg-red-600 text-white")}>
                      {newCare}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-md shadow-primary/30">
        <Printer className="size-5" />
      </span>
      <span className={cn("bg-linear-to-r from-primary to-violet-500 bg-clip-text text-xl font-extrabold tracking-tight text-transparent", compact && "sr-only")}>PrintFlow</span>
    </div>
  );
}

export function AdminSidebar({ role }: { role: StaffRole }) {
  const RoleIcon = role === "admin" ? ShieldCheck : UserRound;
  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-4 self-start overflow-y-auto border-r border-border bg-card/80 p-5 backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-screen">
      <BrandMark />
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <Store className="size-3.5" />
          Chi nhánh Trung tâm
        </span>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <RoleIcon className="size-3.5" />
          {roleTitle[role]}
        </span>
      </div>
      <div className="mt-2">
        <AdminNav role={role} />
      </div>
    </aside>
  );
}
