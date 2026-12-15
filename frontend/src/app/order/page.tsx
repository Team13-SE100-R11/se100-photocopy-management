import { Suspense } from "react";
import { getCustomerOrGuest } from "@/lib/auth";
import { PortalOrder } from "@/modules/orders/components/portal";

async function OrderForm() {
  const user = await getCustomerOrGuest();
  return (
    <PortalOrder
      customer={
        user && {
        id: user.id,
        name: user.name,
        company: user.company,
        phone: user.phone,
        points: user.points,
        noShowCount: user.noShowCount,
      }
      }
    />
  );
}

export default function PortalOrderPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-card" aria-busy="true" />}>
      <OrderForm />
    </Suspense>
  );
}
