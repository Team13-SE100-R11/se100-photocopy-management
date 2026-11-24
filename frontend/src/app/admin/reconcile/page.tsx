import type { Metadata } from "next";
import { ReconcileWorkspace } from "../../_workspaces/reconcile-workspace";

export const metadata: Metadata = {
  title: "Đối chiếu & Chốt kỳ – PrintFlow",
};

export default function AdminReconcilePage() {
  return <ReconcileWorkspace />;
}
