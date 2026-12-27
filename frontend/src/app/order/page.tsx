import { Suspense } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Eyebrow, SectionTitle } from "@/components/layout/section";
import { getCustomerOrGuest } from "@/lib/auth";
import { getCurrentPrices } from "@/modules/pricing/repositories/price-versions";
import { PortalOrder } from "@/modules/orders/components/portal";

async function OrderForm() {
  const [user, prices] = await Promise.all([getCustomerOrGuest(), getCurrentPrices()]);
  return (
    <PortalOrder
      prices={prices}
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
        eyebrow="Đặt in online, nhận tại quầy"
        title="Tải tệp lên, in ngay."
        card={{ value: "30 phút", text: "Báo giá được giữ để bạn kiểm tra lại cấu hình." }}
      />
      <div className="flex flex-wrap items-start justify-between gap-4 px-2 pt-6 pb-2">
        <Eyebrow>Đặt in</Eyebrow>
        <SectionTitle lead="Bốn bước đơn giản," rest="biết giá trước khi đặt" className="max-w-md md:text-right" />
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <OrderForm />
      </Suspense>
    </>
  );
}
