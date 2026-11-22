import type { Metadata } from "next";
import { QueueWorkspace } from "../../_workspaces/queue-workspace";

export const metadata: Metadata = {
  title: "Hàng đợi & Máy in – PrintFlow",
};

export default function StaffPrintingPage() {
  return <QueueWorkspace />;
}
