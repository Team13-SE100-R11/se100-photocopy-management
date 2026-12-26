import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderIntake } from "@/modules/orders/components";
import { getCurrentPrices } from "@/modules/pricing/repositories/price-versions";

export const metadata: Metadata = {
  title: "Tiếp nhận & Lập đơn – PrintFlow",
};

async function Intake() {
  return <OrderIntake prices={await getCurrentPrices()} />;
}

export default function OrderIntakePage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-card" aria-busy="true" />}>
      <Intake />
    </Suspense>
  );
}
