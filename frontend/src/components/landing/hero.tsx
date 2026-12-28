import { BrandLogo } from "@/components/brand-logo";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { BadgeSticker, FileSticker, InkSticker, PrinterSticker } from "@/components/layout/stickers";

const links = [
  { href: "#services", label: "Dịch vụ" },
  { href: "#steps", label: "Cách đặt" },
  { href: "#prices", label: "Bảng giá" },
  { href: "/order/tracking", label: "Theo dõi đơn" },
  { href: "/order/support", label: "Hỗ trợ" },
];
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Thanh điều hướng của trang giới thiệu */
export function LandingHeader() {
  return (
      <header className="flex items-center justify-between gap-3 rounded-full bg-card/90 py-2 pr-2 pl-5 shadow-lg ring-1 shadow-slate-900/5 ring-foreground/8 backdrop-blur-xl">
        <Link href="/" className={`flex items-center gap-2 rounded-full text-2xl font-extrabold tracking-tight text-primary ${focus}`}>
          <BrandLogo />
        </Link>
        <nav aria-label="Điều hướng chính" className="hidden gap-1 rounded-full bg-tile p-1 text-sm font-medium lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={`rounded-full px-4 py-2 hover:bg-card hover:text-primary hover:shadow-sm ${focus}`}>{l.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Link href={AUTH_ENABLED ? "/login" : "/register"} className={`rounded text-primary ${focus}`}>{AUTH_ENABLED ? "Đăng nhập" : "Đăng ký"}</Link>
          <Link href="/order" className={`hidden rounded-full border-2 border-primary px-5 py-2 text-primary hover:bg-primary hover:text-primary-foreground sm:block ${focus}`}>Đặt in</Link>
        </div>
      </header>
  );
}

/** Đầu trang giới thiệu: tiêu đề cỡ lớn có sticker và câu giới thiệu */
export function Hero() {
  return (
      <section className="flex flex-col items-center py-14 text-center sm:py-20">
        <div className="relative w-fit">
          <h1 className="font-extrabold tracking-[-0.055em] text-primary">
            <span className="block text-[clamp(1.75rem,5.5vw,4.25rem)] leading-tight">Tiệm in của bạn, đặt online,</span>{" "}
            <span className="block text-[clamp(2.5rem,11vw,9rem)] leading-[1.1] whitespace-nowrap">nhận đúng hẹn</span>
          </h1>
          <PrinterSticker className="absolute -top-14 left-0 w-14 -rotate-12 sm:-top-6 sm:-left-12 sm:w-28" />
          <InkSticker className="absolute -top-14 right-0 w-9 rotate-6 sm:-top-8 sm:right-[8%] sm:w-16" />
          <FileSticker className="absolute right-0 -bottom-14 w-10 rotate-12 sm:-right-12 sm:-bottom-12 sm:w-20" />
          <BadgeSticker top="BÁO GIÁ GIỮ" main="30 PHÚT" className="absolute -bottom-16 left-[8%] w-20 -rotate-6 sm:-bottom-20 sm:left-[4%] sm:w-32" />
        </div>
        <div className="mt-20 flex flex-wrap items-center justify-center gap-4">
          <Link href="/order" className={`rounded-full bg-primary px-8 py-3.5 text-sm font-bold text-primary-foreground hover:shadow-xl ${focus}`}>Đặt in ngay</Link>
          <Link href="#steps" className={`flex items-center gap-2 rounded-full border-2 border-primary px-6 py-3 text-sm font-bold text-primary hover:bg-primary hover:text-primary-foreground ${focus}`}>
            Xem cách đặt <ArrowDown aria-hidden className="size-4" />
          </Link>
        </div>
        <p className="mt-12 font-serif text-base leading-relaxed font-bold text-primary">
          Printora · Chi nhánh Trung tâm, mở cửa 07–19h
          <br />
          “Gửi tệp hôm nay, ghé quầy là có ngay.”
        </p>
      </section>
  );
}
