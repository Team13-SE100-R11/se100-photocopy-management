import type { Metadata } from "next";
import { InventoryWorkspace } from "../../_workspaces/inventory-workspace";

export const metadata: Metadata = {
  title: "Thanh toán & Giao nhận – PrintFlow",
};

export default function StaffPaymentsPage() {
  return <InventoryWorkspace view="payments" role="staff" />;
}
