import type { Metadata } from "next";
import { AccountManager } from "@/modules/accounts/components";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { getCurrentUser } from "@/lib/auth";
import { getRolePermissionMatrix, listManagedEmployeeAccounts } from "@/modules/accounts/actions";

export const metadata: Metadata = {
  title: "Tài khoản & Phân quyền – PrintFlow",
};

export default async function AdminAccountsPage() {
  const [accounts, current, permissions] = AUTH_ENABLED
    ? await Promise.all([listManagedEmployeeAccounts(), getCurrentUser(), getRolePermissionMatrix()])
    : [[], null, {}];
  return <AccountManager initialAccounts={accounts} initialPermissionMatrix={permissions} currentUserId={current?.id} live={AUTH_ENABLED} />;
}
