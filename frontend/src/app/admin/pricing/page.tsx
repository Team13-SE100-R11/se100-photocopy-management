import type { Metadata } from "next";
import { PriceConfigManager } from "@/modules/pricing/components";

export const metadata: Metadata = {
  title: "Bảng giá – Printora",
};

export default function AdminPricingPage() {
  return <PriceConfigManager />;
}
