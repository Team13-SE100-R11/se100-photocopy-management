import { Coins, LogIn, MapPin, Printer, ShieldCheck, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { CurrentDate } from "@/components/current-date";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { roleLabel, type SessionUser } from "@/modules/accounts/dto";
import { BrandMark } from "./admin-sidebar";
import { PortalNav } from "./portal-nav";
import { PortalNotifications } from "./portal-notifications";
import { UserMenu } from "./user-menu";

export function PortalHeader({ user }: { user: SessionUser | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/80 shadow-sm shadow-primary/5 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <BrandMark />
        <p className="hidden items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm 2xl:flex">
          <Store className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">Nhận in tại:</span>
          <b className="font-medium">Chi nhánh Trung tâm</b>
        </p>
        <PortalNav />
        <div className="ml-auto flex items-center gap-3">
          {user ? (
            <>
              <PortalNotifications userId={user.id} />
              <div className="flex items-center gap-2.5">
                <div className="hidden text-right text-xs leading-tight sm:block">
                  <p className="font-semibold">{user.name}</p>
                  {user.company && <p className="text-muted-foreground">{user.company}</p>}
                </div>
                <UserMenu
                  tone="solid"
                  current="customer"
                  authEnabled={AUTH_ENABLED}
                  user={{ name: user.name, email: user.email, roleText: roleLabel[user.role] }}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-muted-foreground sm:block">Đặt in với tư cách khách vãng lai</span>
              <Link
                href="/login?next=/order"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-linear-to-r from-primary to-violet-600 px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30"
              >
                <LogIn className="size-4" />
                Đăng nhập
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

const cols: { title: string; icon: LucideIcon; items: string[] }[] = [
  { title: "Dịch vụ in", icon: Printer, items: ["In tài liệu, giáo trình, báo cáo", "Photocopy trắng đen và màu", "Đóng gáy, ép plastic"] },
  { title: "Chi nhánh", icon: MapPin, items: ["120 Đường số 1, TP. Hồ Chí Minh", "Mở cửa 07:00 – 19:00", "Điện thoại: 0909 000 000"] },
  { title: "Chính sách khách hàng", icon: ShieldCheck, items: ["Đơn trên 200.000đ đặt cọc 50%", "In lại miễn phí nếu lỗi do cửa hàng", "Giữ thành phẩm 7 ngày, khiếu nại trong 48 giờ"] },
];

export function PortalFooter() {
  return (
    <footer className="mt-10 border-t border-border bg-linear-to-b from-card to-primary/5">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[1.2fr_repeat(3,1fr)]">
        <div>
          <BrandMark />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Đặt in online, nhận tại quầy.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h3 className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary"><c.icon className="size-4" /></span>{c.title}</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {c.items.map((i) => (
                <li key={i} className="transition-colors hover:text-primary">{i}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>© <CurrentDate format="year" /> PrintFlow. Đã đăng ký bản quyền.</span>
          <Link href="/login?as=shop" className="hover:text-primary hover:underline">Dành cho nhân viên tiệm</Link>
        </div>
      </div>
    </footer>
  );
}
