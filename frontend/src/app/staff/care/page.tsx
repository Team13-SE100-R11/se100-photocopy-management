import type { Metadata } from "next";
import { CareWorkspace } from "@/modules/accounts/components";

export const metadata: Metadata = {
  title: "Hỗ trợ khách hàng – Printora",
};

export default function StaffCarePage() {
  return <CareWorkspace role="staff" />;
}
