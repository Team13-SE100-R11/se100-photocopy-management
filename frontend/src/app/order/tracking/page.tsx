import type { Metadata } from "next";
import { Suspense } from "react";
import { getCustomerOrGuest } from "@/lib/auth";
import { OrderTracking } from "@/modules/orders/components/portal/order-tracking";

export const metadata: Metadata = {
  title: "Theo dõi đơn hàng – PrintFlow",
};

async function Tracking() {
  const user = await getCustomerOrGuest();
  return <OrderTracking key={user?.id ?? "guest"} userId={user?.id} defaultPhone={user?.phone} />;
}

export default function TrackingPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-48 max-w-3xl animate-pulse rounded-xl bg-card" aria-busy="true" />}>
      <Tracking />
    </Suspense>
  );
}
