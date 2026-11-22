import type { Metadata } from "next";
import { Suspense } from "react";
import { FrameSkeleton, RoleFrame } from "@/components/layout/role-frame";

export const metadata: Metadata = {
  title: "Quản trị – PrintFlow",
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<FrameSkeleton />}>
      <RoleFrame role="admin">{children}</RoleFrame>
    </Suspense>
  );
}
