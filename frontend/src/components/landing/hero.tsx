import { ArrowRight, Printer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const links = [
  { href: "/", label: "Trang chủ" },
  { href: "/order", label: "Đặt in" },
  { href: "/order/tracking", label: "Theo dõi đơn" },
  { href: "/order/pricing", label: "Bảng giá" },
  { href: "/order/support", label: "Hỗ trợ" },
];

const focus = "focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/** Khối đầu trang: ảnh nền, thanh điều hướng kính mờ, tiêu đề lệch trái và thẻ nổi góc phải */
export function Hero() {
  return (
    <section className="relative isolate flex min-h-[min(46rem,calc(100svh-1rem))] w-full flex-col overflow-hidden rounded-[1.5rem] bg-slate-800 md:rounded-[2.5rem]">
      <Image src="/landing/copier.jpg" alt="Nhân viên đặt tài liệu vào máy photocopy" fill preload sizes="100vw" className="-z-20 object-cover object-center" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-slate-900/15" />

      <header className="m-3 flex items-center justify-between gap-3 rounded-full bg-slate-900/40 p-2 ring-1 ring-white/20 backdrop-blur-xl sm:m-5">
        <Link href="/" className={`flex items-center gap-2 rounded-full pl-3 text-lg font-bold text-white ${focus}`}>
          <Printer className="size-5" />
          PrintFlow
        </Link>
        <nav aria-label="Điều hướng chính" className="hidden gap-1 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={l.href === "/" ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm font-medium ${focus} ${l.href === "/" ? "bg-white text-slate-900" : "text-white hover:bg-white/15"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <Link href="/login" className={`rounded-full bg-white px-5 py-2 text-sm font-semibold whitespace-nowrap text-slate-900 ${focus}`}>Đăng nhập</Link>
      </header>

      <div className="px-5 pt-10 text-white sm:px-10 md:pt-16">
        <p className="inline-flex rounded-full px-4 py-1.5 text-xs font-medium ring-1 ring-white/45">Đặt in online cho sinh viên và văn phòng</p>
        <h1 className="mt-5 text-4xl leading-[1.12] font-bold tracking-tight sm:text-6xl lg:text-7xl">
          In thật nhanh,
          <br />
          nhận thật gọn.
        </h1>
        <p className="mt-5 max-w-md text-sm text-white/90 sm:text-base">
          Tải tệp lên, chọn cách in, biết giá ngay. Tiệm in sẵn, bạn chỉ việc ghé quầy lấy đúng giờ hẹn.
        </p>
        <Link href="/order" className={`group mt-7 inline-flex h-13 items-center gap-4 rounded-full bg-white py-1.5 pr-1.5 pl-6 text-sm font-semibold text-slate-900 hover:shadow-xl ${focus}`}>
          Đặt in ngay
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:translate-x-0.5"><ArrowRight className="size-4" /></span>
        </Link>
      </div>

      <div className="mt-auto flex justify-end p-3 pt-10 sm:p-6">
        <div className="flex max-w-md items-center gap-4 rounded-3xl bg-white p-3 pr-5 text-slate-900 shadow-xl">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl">
            <Image src="/landing/print-output.jpg" alt="" fill sizes="96px" className="object-cover" />
          </div>
          <div>
            <p className="text-3xl font-bold tracking-tight text-primary">30 phút</p>
            <p className="mt-1 text-sm text-slate-600">Báo giá được giữ để bạn xem lại cấu hình. Không cần tài khoản.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
