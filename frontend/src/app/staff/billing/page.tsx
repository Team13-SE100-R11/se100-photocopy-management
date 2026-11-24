import type { Metadata } from "next";
import { BillingWorkspace } from "@/modules/pricing/components";

export const metadata: Metadata = {
  title: "Hoàn tiền & Hóa đơn – PrintFlow",
};

export default function StaffBillingPage() {
  return <BillingWorkspace role="staff" />;
}
