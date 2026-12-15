import type { Metadata } from "next";
import { AccountManager } from "@/modules/accounts/components";

export const metadata: Metadata = {
  title: "Tài khoản & Phân quyền – PrintFlow",
};

export default function AdminAccountsPage() {
  return <AccountManager />;
}
