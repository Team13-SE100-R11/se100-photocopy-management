import type { Metadata } from "next";
import { BillingWorkspace } from "@/modules/pricing/components";

export const metadata: Metadata = {
  title: "Hoàn tiền & Hóa đơn – PrintFlow",
};

export default function AdminBillingPage() {
  return <BillingWorkspace role="admin" />;
}
