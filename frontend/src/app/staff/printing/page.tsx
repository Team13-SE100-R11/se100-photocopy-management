import type { Metadata } from "next";
import { QueueWorkspace } from "../../_workspaces/queue-workspace";

export const metadata: Metadata = {
  title: "Hàng đợi & Máy in – Printora",
};

export default function StaffPrintingPage() {
  return <QueueWorkspace />;
}
