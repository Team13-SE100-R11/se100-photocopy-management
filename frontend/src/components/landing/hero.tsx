import { BrandLogo } from "@/components/brand-logo";
import { ArrowDown, Bell, Check, FileText, Printer } from "lucide-react";
import Link from "next/link";

const links = [
  { href: "#services", label: "Dịch vụ" },
  { href: "#steps", label: "Cách đặt" },
  { href: "#prices", label: "Bảng giá" },
  { href: "/order/tracking", label: "Theo dõi đơn" },
  { href: "/order/support", label: "Hỗ trợ" },
];
const chips = ["PDF", "Word", "PowerPoint", "Ảnh", "A4 · A3", "Đóng cuốn", "Ép plastic"];
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Đầu trang giới thiệu: thanh điều hướng, tiêu đề lớn và cụm thẻ minh họa */
export function Hero() {
  return (
    <>
      <header className="sticky top-3 z-30 flex items-center justify-between gap-3 rounded-full bg-card/90 py-2 pr-2 pl-5 shadow-lg ring-1 shadow-slate-900/5 ring-foreground/8 backdrop-blur-xl">
        <Link href="/" className={`flex items-center gap-2 rounded-full text-2xl font-extrabold tracking-tight text-primary ${focus}`}>
          <BrandLogo />
        </Link>
        <nav aria-label="Điều hướng chính" className="hidden gap-1 rounded-full bg-tile p-1 text-sm font-medium lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={`rounded-full px-4 py-2 hover:bg-card hover:text-primary hover:shadow-sm ${focus}`}>{l.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Link href="/login" className={`rounded text-primary ${focus}`}>Đăng nhập</Link>
          <Link href="/order" className={`hidden rounded-full border-2 border-primary px-5 py-2 text-primary hover:bg-primary hover:text-primary-foreground sm:block ${focus}`}>Đặt in</Link>
        </div>
      </header>

      <section className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:py-16">
        <div>
          <h1 className="text-4xl leading-[1.08] font-bold tracking-tight sm:text-6xl">
            Tiệm in của bạn,
            <br />
            <span className="text-primary">đặt online,</span>{" "}
            <span className="text-ember">nhận đúng hẹn</span>
          </h1>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link href="/order" className={`rounded-full bg-brand-accent px-7 py-3.5 text-sm font-bold text-slate-950 hover:shadow-xl ${focus}`}>Đặt in ngay</Link>
            <Link href="#steps" className={`group flex items-center gap-3 rounded-full text-sm font-semibold ${focus}`}>
              <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground group-hover:translate-y-0.5"><ArrowDown className="size-5" /></span>
              Xem cách đặt
            </Link>
          </div>
          <ul className="mt-10 flex max-w-md flex-wrap gap-2 border-t border-foreground/15 pt-6">
            {chips.map((c) => (
              <li key={c} className="rounded-full border border-foreground/45 bg-card/50 px-4 py-1 text-xs font-medium">{c}</li>
            ))}
          </ul>
        </div>

        {/* Minh họa một đơn in, chỉ để trang trí */}
        <div aria-hidden className="relative mx-auto h-80 w-full max-w-md sm:h-[27rem]">
          <span className="absolute top-1/2 left-1/2 aspect-square h-full -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/10" />
          <span className="absolute top-1/2 left-1/2 aspect-square h-[76%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-accent/50" />
          <span className="absolute top-1/2 left-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-accent/25 blur-3xl" />

          <div className="absolute top-[14%] right-0 w-[68%] rounded-3xl bg-gradient-to-br from-orange-300 to-brand-accent p-5 text-slate-950 shadow-2xl">
            <p className="flex items-center justify-between text-xs font-bold">Đơn mẫu<Printer className="size-5" /></p>
            <p className="mt-6 font-mono text-lg tracking-widest sm:text-2xl">ĐANG IN</p>
            <div className="mt-4 h-2 rounded-full bg-slate-950/20"><div className="h-full w-2/3 rounded-full bg-slate-950" /></div>
          </div>
          <div className="absolute bottom-[12%] left-0 w-[70%] rounded-3xl bg-gradient-to-br from-sky-700 to-primary p-5 text-white shadow-2xl">
            <p className="flex items-center justify-between text-sm font-extrabold">Printora<FileText className="size-5" /></p>
            <p className="mt-8 font-mono text-base tracking-widest sm:text-xl">GIAO-TRINH.PDF</p>
            <p className="mt-2 flex justify-between text-xs text-white/80"><span>A4 · 2 mặt</span><span>Gáy lò xo</span></p>
          </div>

          <div className="absolute top-0 left-[8%] rounded-2xl bg-card p-3 shadow-xl">
            <p className="text-xs font-bold">Tiến độ</p>
            <div className="mt-2 flex h-12 items-end gap-1.5">
              {[35, 55, 45, 75, 60, 90, 70, 100].map((h, i) => (
                <span key={i} className={i % 2 ? "w-2 rounded-full bg-brand-accent" : "w-2 rounded-full bg-primary"} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <p className="absolute right-[4%] bottom-[26%] flex items-center gap-2 rounded-full bg-card/95 py-2 pr-4 pl-2 text-xs font-semibold shadow-xl">
            <span className="grid size-7 place-items-center rounded-full bg-emerald-600 text-white"><Check className="size-4" /></span>
            Sẵn sàng nhận
          </p>
          <span className="absolute right-[14%] bottom-0 grid size-14 place-items-center rounded-full bg-brand-accent text-slate-950 shadow-xl"><Bell className="size-6" /></span>
        </div>
      </section>
    </>
  );
}
