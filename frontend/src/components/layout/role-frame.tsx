import type { ReactNode } from "react";
import { myPermissions } from "@/lib/action-auth";
import { requireRole } from "@/lib/auth";
import { countNewCareRequests } from "@/modules/accounts/services/care-count";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { CurrentUserProvider } from "@/lib/current-user";
import { roleLabel } from "@/modules/accounts/dto";
import { AdminSidebar } from "./admin-sidebar";
import { StaffBottomNav } from "./mobile-bottom-nav";
import { AdminTopbar } from "./admin-topbar";
import type { StaffRole } from "./nav-config";
import { PermissionGate } from "./permission-gate";

/** Khung giao diện cho nhân viên / quản trị viên. Kiểm tra quyền ở server rồi mới render. */
export async function RoleFrame({ role, children }: { role: StaffRole; children: ReactNode }) {
  const user = await requireRole(role);
  const [permissions, newCare] = await Promise.all([myPermissions(), countNewCareRequests()]);
  return (
    <div className="flex min-h-screen bg-transparent">
      <AdminSidebar role={role} permissions={permissions} newCare={newCare} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          role={role}
          userId={user.id}
          authEnabled={AUTH_ENABLED}
          user={{ name: user.name, email: user.email, roleText: roleLabel[user.role] }}
        />
        <main className="sheet m-2 mb-24 flex-1 space-y-5 rounded-[2rem] p-3 sm:mx-4 sm:p-5 lg:mb-3 lg:ml-0">
          <CurrentUserProvider name={user.name}>
            <PermissionGate role={role} permissions={permissions}>{children}</PermissionGate>
          </CurrentUserProvider>
        </main>
      </div>
      <StaffBottomNav role={role} permissions={permissions} newCare={newCare} />
    </div>
  );
}

export function FrameSkeleton() {
  return (
    <div className="flex min-h-screen bg-transparent" aria-busy="true">
      <div className="hidden w-64 shrink-0 border-r border-border bg-card lg:block" />
      <div className="flex-1">
        <div className="h-[61px] border-b border-border bg-card" />
      </div>
    </div>
  );
}
