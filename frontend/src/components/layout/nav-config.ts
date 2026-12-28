import {
  ClipboardList,
  Coins,
  CalendarCog,
  ChartColumn,
  FileCheck2,
  Headset,
  LayoutDashboard,
  Package,
  Printer,
  ReceiptText,
  Scale,
  ScrollText,
  Tags,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type StaffRole = "admin" | "staff";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Mã quyền cần có để thấy và mở trang; bỏ trống là ai trong khu vực cũng mở được */
  permission?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

// Chỉ import trong Client Component (chứa component icon, không truyền qua ranh giới server → client).
const navs: Record<StaffRole, NavGroup[]> = {
  admin: [
    {
      title: "Vận hành",
      items: [
        { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
        { href: "/admin/orders", label: "Tiếp nhận & Lập đơn", icon: ClipboardList, permission: "orders.create" },
        { href: "/admin/printing", label: "Hàng đợi & Máy in", icon: Printer, permission: "production.manage" },
        { href: "/admin/customers", label: "Khách hàng", icon: Users },
        { href: "/admin/care", label: "Hỗ trợ khách hàng", icon: Headset },
      ],
    },
    {
      title: "Tài chính & kho",
      items: [
        { href: "/admin/reports", label: "Báo cáo", icon: ChartColumn, permission: "reports.view" },
        { href: "/admin/inventory", label: "Kho vật tư & Thanh toán", icon: Package, permission: "inventory.manage" },
        { href: "/admin/billing", label: "Hoàn tiền & Hóa đơn", icon: ReceiptText, permission: "payments.collect" },
        { href: "/admin/reconcile", label: "Đối chiếu & Chốt kỳ", icon: Scale, permission: "reports.view" },
      ],
    },
    {
      title: "Quản trị",
      items: [
        { href: "/admin/pricing", label: "Bảng giá", icon: Tags, permission: "pricing.view" },
        { href: "/admin/policy", label: "Chính sách kinh doanh", icon: ScrollText, permission: "policies.manage" },
        { href: "/admin/compliance", label: "Bản quyền & Khiếu nại", icon: FileCheck2 },
        { href: "/admin/maintenance", label: "Bảo trì & Phân công", icon: CalendarCog, permission: "production.manage" },
        { href: "/admin/accounts", label: "Tài khoản & Phân quyền", icon: UserCog, permission: "accounts.manage" },
      ],
    },
  ],
  staff: [
    {
      title: "Vận hành",
      items: [
        { href: "/staff/orders", label: "Tiếp nhận & Lập đơn", icon: ClipboardList, permission: "orders.create" },
        { href: "/staff/printing", label: "Hàng đợi & Máy in", icon: Printer, permission: "production.manage" },
        { href: "/staff/customers", label: "Khách hàng", icon: Users },
        { href: "/staff/care", label: "Hỗ trợ khách hàng", icon: Headset },
      ],
    },
    {
      title: "Thu ngân",
      items: [
        { href: "/staff/payments", label: "Thanh toán & Giao nhận", icon: Wallet, permission: "payments.collect" },
        { href: "/staff/billing", label: "Hoàn tiền & Hóa đơn", icon: ReceiptText, permission: "payments.collect" },
        { href: "/staff/shift", label: "Chốt ca", icon: Coins },
      ],
    },
    {
      title: "Tra cứu",
      items: [
        { href: "/staff/pricing", label: "Bảng giá (chỉ xem)", icon: Tags, permission: "pricing.view" },
        { href: "/staff/compliance", label: "Bản quyền & Khiếu nại", icon: FileCheck2 },
      ],
    },
  ],
};

/** permissions = null: tắt đăng nhập nên hiện hết */
const allowed = (item: NavItem, permissions: string[] | null) => !permissions || !item.permission || permissions.includes(item.permission);

export const navGroupsFor = (role: StaffRole, permissions: string[] | null) =>
  navs[role].map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, permissions)) })).filter((g) => g.items.length > 0);
export const navFor = (role: StaffRole, permissions: string[] | null) => navGroupsFor(role, permissions).flatMap((g) => g.items);

/** Trang đang mở có bị khóa theo quyền của tài khoản không */
export function isBlockedPath(role: StaffRole, pathname: string, permissions: string[] | null): boolean {
  const item = navs[role].flatMap((g) => g.items).find((i) => i.permission && (pathname === i.href || pathname.startsWith(`${i.href}/`)));
  return !!item && !allowed(item, permissions);
}

export const roleTitle: Record<StaffRole, string> = {
  admin: "Quản trị viên",
  staff: "Nhân viên",
};
