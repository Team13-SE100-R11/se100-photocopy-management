import type { Metadata } from "next";
import { InventoryWorkspace } from "../../_workspaces/inventory-workspace";

export const metadata: Metadata = {
  title: "Kho vật tư & Thanh toán – Printora",
};

export default function InventoryPage() {
  return <InventoryWorkspace />;
}
