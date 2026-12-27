"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminNotifications } from "./admin-notifications";
import { BrandMark } from "./admin-sidebar";
import type { StaffRole } from "./nav-config";
import { UserMenu, type MenuUser } from "./user-menu";

export function AdminTopbar({ role, user, userId, authEnabled }: { role: StaffRole; user: MenuUser; userId?: string; authEnabled: boolean }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  return (
    <>
      <header className="sticky top-2 z-30 mx-2 mt-2 flex items-center gap-3 rounded-full bg-card/85 px-4 py-2 shadow-lg ring-1 shadow-slate-900/5 ring-white backdrop-blur-xl sm:mx-4 sm:px-5 lg:top-3 lg:mt-3 lg:ml-0">
        <span className="lg:hidden"><BrandMark compact /></span>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            if (q) router.push(`/${role}/customers?q=${encodeURIComponent(q)}`);
          }}
          className="relative max-w-xl flex-1"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            aria-label="Tìm kiếm"
            placeholder="Tìm mã đơn, SĐT khách hàng, tên tài liệu..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 w-full rounded-full bg-muted pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>
        <div className="ml-auto flex items-center gap-3">
          <AdminNotifications role={role} userId={userId} />
          <UserMenu user={user} current={role} authEnabled={authEnabled} />
        </div>
      </header>

    </>
  );
}
