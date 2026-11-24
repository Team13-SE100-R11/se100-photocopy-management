"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminNotifications } from "./admin-notifications";
import { BrandMark } from "./admin-sidebar";
import type { StaffRole } from "./nav-config";
import { UserMenu, type MenuUser } from "./user-menu";

export function AdminTopbar({ role, user, authEnabled }: { role: StaffRole; user: MenuUser; authEnabled: boolean }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-card/80 px-4 py-3 backdrop-blur-xl sm:px-6">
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
            className="h-10 w-full rounded-lg bg-muted pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>
        <div className="ml-auto flex items-center gap-3">
          <Button render={<Link href={`/${role}/orders`} />} nativeButton={false}>
            <Plus />
            <span className="hidden sm:inline">Tạo đơn in mới</span>
          </Button>
          <AdminNotifications role={role} />
          <UserMenu user={user} current={role} authEnabled={authEnabled} />
        </div>
      </header>

    </>
  );
}
