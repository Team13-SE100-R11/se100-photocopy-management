import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { PortalBottomNav } from "@/components/layout/mobile-bottom-nav";
import { portalBottomItems } from "@/components/layout/portal-nav";
import { PortalFooter, PortalHeader } from "@/components/layout/portal-chrome";
import { getCustomerOrGuest } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Đặt in trực tuyến – PrintFlow",
  description: "Đặt in trực tuyến và nhận báo giá tức thì.",
};

/** Khu vực /order mở cho cả khách vãng lai; nhân viên và quản trị viên được chuyển về khu vực của họ. */
async function CustomerFrame({ children }: { children: ReactNode }) {
  const user = await getCustomerOrGuest();
  return (
    <div className="flex min-h-screen flex-col bg-transparent">
      <PortalHeader user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-5 pb-24 sm:px-6 md:pb-5">{children}</main>
      <PortalFooter />
      <PortalBottomNav items={portalBottomItems} />
    </div>
  );
}

export default function OrderLayout({ children }: LayoutProps<"/order">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-transparent" aria-busy="true" />}>
      <CustomerFrame>{children}</CustomerFrame>
    </Suspense>
  );
}
