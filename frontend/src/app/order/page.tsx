import { Suspense } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { SectionTitle } from "@/components/layout/section";
import { getCustomerOrGuest } from "@/lib/auth";
import { getCurrentDepositPolicy, getCurrentPrices } from "@/modules/pricing/repositories/price-versions";
import { assistantEnabled } from "@/modules/formatting/services/access";
import { PortalOrder } from "@/modules/orders/components/portal";

async function OrderForm() {
  const [user, prices, policy] = await Promise.all([getCustomerOrGuest(), getCurrentPrices(), getCurrentDepositPolicy()]);
  return (
    <PortalOrder
      prices={prices}
      policy={policy}
      assistant={assistantEnabled()}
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
    <>
      <PageHero
        title="Tải tệp lên, in ngay."
        card={{ value: "30 phút", text: "Báo giá được giữ để bạn kiểm tra lại cấu hình." }}
      />
      <SectionTitle lead="Bốn bước đơn giản," rest="biết giá trước khi đặt" className="px-2 pt-4 pb-2" />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <OrderForm />
      </Suspense>
    </>
  );
}
