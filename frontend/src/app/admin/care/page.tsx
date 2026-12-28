import type { Metadata } from "next";
import { CareWorkspace } from "@/modules/accounts/components";

export const metadata: Metadata = {
  title: "Hỗ trợ khách hàng – Printora",
};

export default function AdminCarePage() {
  return <CareWorkspace role="admin" />;
}
