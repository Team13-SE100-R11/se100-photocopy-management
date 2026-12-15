import type { Metadata } from "next";
import { MaintenanceWorkspace } from "@/modules/printers/components";

export const metadata: Metadata = {
  title: "Bảo trì & Phân công – PrintFlow",
};

export default function AdminMaintenancePage() {
  return <MaintenanceWorkspace />;
}
