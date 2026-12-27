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
    <div className="portal flex min-h-screen flex-col pt-2 sm:pt-4">
      {/* Tấm sáng lớn chứa thanh điều hướng, ảnh đầu trang và nội dung */}
      <div className="sheet relative mx-2 flex-1 rounded-[2.25rem] p-2 shadow-2xl shadow-slate-900/10 sm:mx-auto sm:w-[calc(100%-2rem)] sm:max-w-[86rem] sm:p-4">
        <PortalHeader user={user} />
        <main className="mx-auto w-full space-y-5 pt-2 pb-6">{children}</main>
      </div>
      <div className="pb-20 md:pb-0"><PortalFooter /></div>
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
