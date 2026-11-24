import type { Metadata } from "next";
import { ComplianceWorkspace } from "@/modules/production/components";

export const metadata: Metadata = {
  title: "Bản quyền & Khiếu nại – PrintFlow",
};

export default function StaffCompliancePage() {
  return <ComplianceWorkspace role="staff" />;
}
