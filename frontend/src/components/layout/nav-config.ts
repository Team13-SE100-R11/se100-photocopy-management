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
        { href: "/admin/orders", label: "Tiếp nhận & Lập đơn", icon: ClipboardList },
        { href: "/admin/printing", label: "Hàng đợi & Máy in", icon: Printer },
        { href: "/admin/customers", label: "Khách hàng", icon: Users },
        { href: "/admin/care", label: "Hỗ trợ khách hàng", icon: Headset },
      ],
    },
    {
      title: "Tài chính & kho",
      items: [
        { href: "/admin/reports", label: "Báo cáo", icon: ChartColumn },
        { href: "/admin/inventory", label: "Kho vật tư & Thanh toán", icon: Package },
        { href: "/admin/billing", label: "Hoàn tiền & Hóa đơn", icon: ReceiptText },
        { href: "/admin/reconcile", label: "Đối chiếu & Chốt kỳ", icon: Scale },
      ],
    },
    {
      title: "Quản trị",
      items: [
        { href: "/admin/pricing", label: "Bảng giá", icon: Tags },
        { href: "/admin/policy", label: "Chính sách kinh doanh", icon: ScrollText },
        { href: "/admin/compliance", label: "Bản quyền & Khiếu nại", icon: FileCheck2 },
        { href: "/admin/maintenance", label: "Bảo trì & Phân công", icon: CalendarCog },
        { href: "/admin/accounts", label: "Tài khoản & Phân quyền", icon: UserCog },
      ],
    },
  ],
  staff: [
    {
      title: "Vận hành",
      items: [
        { href: "/staff/orders", label: "Tiếp nhận & Lập đơn", icon: ClipboardList },
        { href: "/staff/printing", label: "Hàng đợi & Máy in", icon: Printer },
        { href: "/staff/customers", label: "Khách hàng", icon: Users },
        { href: "/staff/care", label: "Hỗ trợ khách hàng", icon: Headset },
      ],
    },
    {
      title: "Thu ngân",
      items: [
        { href: "/staff/payments", label: "Thanh toán & Giao nhận", icon: Wallet },
        { href: "/staff/billing", label: "Hoàn tiền & Hóa đơn", icon: ReceiptText },
        { href: "/staff/shift", label: "Chốt ca", icon: Coins },
      ],
    },
    {
      title: "Tra cứu",
      items: [
        { href: "/staff/pricing", label: "Bảng giá (chỉ xem)", icon: Tags },
        { href: "/staff/compliance", label: "Bản quyền & Khiếu nại", icon: FileCheck2 },
      ],
    },
  ],
};

export const navGroupsFor = (role: StaffRole) => navs[role];
export const navFor = (role: StaffRole) => navs[role].flatMap((g) => g.items);

export const roleTitle: Record<StaffRole, string> = {
  admin: "Quản trị viên",
  staff: "Nhân viên",
};
