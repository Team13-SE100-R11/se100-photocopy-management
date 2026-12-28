"use client";

import { Lock } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyBlock } from "@/components/feedback/states";
import { isBlockedPath, type StaffRole } from "./nav-config";

/** Ẩn trang mà tài khoản chưa được cấp quyền. Server action và database vẫn tự kiểm tra quyền khi ghi. */
export function PermissionGate({ role, permissions, children }: { role: StaffRole; permissions: string[] | null; children: ReactNode }) {
  const pathname = usePathname();
  if (!isBlockedPath(role, pathname, permissions)) return children;
  return (
    <EmptyBlock icon={Lock} title="Bạn chưa được cấp quyền dùng mục này">
      Hãy liên hệ quản trị viên để được gán quyền ở mục Tài khoản & Phân quyền.
    </EmptyBlock>
  );
}
