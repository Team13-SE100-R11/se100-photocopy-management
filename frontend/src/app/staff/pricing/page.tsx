import type { Metadata } from "next";
import { PriceConfigManager } from "@/modules/pricing/components";

export const metadata: Metadata = {
  title: "Bảng giá (chỉ xem) – PrintFlow",
};

export default function StaffPricingPage() {
  return <PriceConfigManager readOnly />;
}
