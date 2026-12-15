import type { Metadata } from "next";
import { Suspense } from "react";
import { FrameSkeleton, RoleFrame } from "@/components/layout/role-frame";

export const metadata: Metadata = {
  title: "Nhân viên – PrintFlow",
};

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <Suspense fallback={<FrameSkeleton />}>
      <RoleFrame role="staff">{children}</RoleFrame>
    </Suspense>
  );
}
