import { ArrowUpRight, CircleHelp, Home, LogIn, PackageSearch, Printer, Tags, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const rail: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Trang chủ", icon: Home },
  { href: "/order", label: "Đặt in", icon: Printer },
  { href: "/order/tracking", label: "Theo dõi đơn", icon: PackageSearch },
  { href: "/order/pricing", label: "Bảng giá", icon: Tags },
  { href: "/order/support", label: "Hỗ trợ", icon: CircleHelp },
  { href: "/login", label: "Đăng nhập", icon: LogIn },
];

const facts = [
  { label: "Mở cửa", value: "07:00 – 19:00" },
  { label: "Tệp nhận in", value: "PDF, Word, ảnh" },
  { label: "Đặt cọc", value: "Đơn trên 200k" },
];

const pill = "inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold whitespace-nowrap sm:px-6 text-slate-900 shadow-sm hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Khối đầu trang: khung bo tròn lớn, ảnh nền và các thẻ nổi */
export function Hero() {
  return (
    <section className="relative isolate flex min-h-[calc(100svh-1rem)] w-full flex-col overflow-hidden rounded-[1.5rem] bg-slate-800 shadow-xl md:rounded-[2.5rem]">
      <Image src="/landing/copier.jpg" alt="Nhân viên đặt tài liệu vào máy photocopy" fill preload sizes="100vw" className="-z-20 object-cover object-center" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-900/75 via-slate-900/35 to-slate-900/10" />

      <header className="flex items-center justify-between gap-2 p-3 sm:p-4 md:p-6">
        <Link href="/order" className={pill}>Đặt in <ArrowUpRight className="hidden size-4 text-brand-accent sm:block" /></Link>
        <dl className="hidden gap-8 rounded-full bg-white/90 px-8 py-2 shadow-sm backdrop-blur-xl lg:flex">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-[10px] text-slate-500">{f.label}</dt>
              <dd className="text-sm font-semibold text-slate-900">{f.value}</dd>
            </div>
          ))}
        </dl>
        {/* Màn hình nhỏ không có thanh lối tắt bên trái nên cần nút đăng nhập ở đây */}
        <Link href="/login" className={`${pill} ml-auto lg:hidden`}>Đăng nhập</Link>
        <Link href="/order/tracking" className={pill}>Theo dõi <ArrowUpRight className="hidden size-4 text-brand-accent sm:block" /></Link>
      </header>

      <nav aria-label="Lối tắt" className="absolute top-1/2 left-6 hidden -translate-y-1/2 flex-col gap-2 rounded-full bg-white/70 p-2 shadow-lg backdrop-blur-xl lg:flex">
        {rail.map((r) => (
          <Link key={r.href} href={r.href} aria-label={r.label} title={r.label}
            className="grid size-11 place-items-center rounded-full bg-white/70 text-slate-800 hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <r.icon className="size-5" />
          </Link>
        ))}
      </nav>

      <div className="px-5 pt-8 text-center text-white md:pt-10">
        <h1 className="text-5xl leading-[1.05] font-extrabold tracking-tight drop-shadow-lg sm:text-7xl lg:text-8xl">
          In thật nhanh,
          <br />
          nhận thật gọn
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-sm text-white/90 drop-shadow sm:text-base">
          Tải tệp lên, chọn cách in, biết giá ngay. Tiệm in sẵn, bạn chỉ việc ghé quầy lấy đúng giờ hẹn.
        </p>
      </div>

      <div className="mt-auto flex flex-col gap-4 p-4 pt-10 md:flex-row md:items-end md:justify-between md:p-6 lg:pl-24">
        <div className="max-w-sm rounded-[2rem] bg-white p-6 text-slate-900 shadow-xl">
          <h2 className="text-lg font-bold">Xem giá trước khi đặt</h2>
          <p className="mt-2 text-sm text-slate-600">Không cần tài khoản. Báo giá được giữ trong 30 phút để bạn kiểm tra lại cấu hình.</p>
          <div className="mt-4 flex items-end justify-between gap-4">
            <p className="text-4xl leading-none font-extrabold">30<span className="ml-1 text-base font-semibold text-slate-500">phút giữ giá</span></p>
            <Link href="/order" aria-label="Đặt in ngay" className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground hover:scale-105">
              <ArrowUpRight className="size-5" />
            </Link>
          </div>
        </div>

        <div className="max-w-xs rounded-[2rem] bg-white/75 p-5 text-slate-900 shadow-xl ring-1 ring-white/60 backdrop-blur-2xl">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-bold">Đóng cuốn, ép plastic</h2>
            <Link href="/order/pricing" aria-label="Xem bảng giá" className="grid size-10 shrink-0 place-items-center rounded-full bg-white shadow hover:scale-105">
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
          <p className="mt-2 text-sm text-slate-700">Gáy lò xo, gáy keo cho giáo trình và báo cáo. Ép plastic cho bìa và thẻ.</p>
        </div>
      </div>
    </section>
  );
}
