import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCustomerOrGuest } from "@/lib/auth";
import { CustomerProfile } from "@/modules/accounts/components";
import { UserRound } from "lucide-react";

export const metadata: Metadata = {
  title: "Hồ sơ & lịch sử đơn – PrintFlow",
};

async function ProfileContent() {
  const user = await getCustomerOrGuest();
  if (!user) {
    return (
      <section className="rounded-2xl bg-card p-6 text-center shadow-sm ring-1 ring-foreground/8">
        <UserRound className="mx-auto size-8 text-primary" />
        <h1 className="mt-3 text-lg font-semibold">Đăng nhập để xem hồ sơ</h1>
        <p className="mt-1 text-sm text-muted-foreground">Khách vãng lai có thể tra cứu đơn bằng mã đơn và số điện thoại.</p>
        <Link href="/login?next=/order/account" className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
          Đăng nhập
        </Link>
      </section>
    );
  }
  return <CustomerProfile user={user} />;
}

export default function CustomerAccountPage() {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl bg-card" aria-busy="true" />}>
      <ProfileContent />
    </Suspense>
  );
}
