import type { Metadata } from "next";
import { ReportWorkspace } from "@/modules/reports/components/report-workspace";

export const metadata: Metadata = {
  title: "Báo cáo – Printora",
};

export default function AdminReportsPage() {
  return <ReportWorkspace />;
}
