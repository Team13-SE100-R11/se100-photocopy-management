import { ArrowUpRight, CalendarCheck, PackageCheck, UploadCloud } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PortalFooter } from "@/components/layout/portal-chrome";
import { Hero } from "./hero";

const services = [
  { img: "/landing/print-output.jpg", title: "In và photocopy", text: "Trắng đen hoặc màu, một hay hai mặt, khổ A4 và A3." },
  { img: "/landing/books.jpg", title: "Đóng cuốn giáo trình", text: "Gáy lò xo hoặc gáy keo, chắc tay, lật dễ." },
  { img: "/landing/paper-stack.jpg", title: "In số lượng lớn", text: "Đề cương, tài liệu cho cả lớp, hẹn giờ lấy một lần." },
];

const steps = [
  { icon: UploadCloud, title: "Tải tệp", text: "PDF, Word, PowerPoint hoặc ảnh, tối đa 50 MB mỗi tệp." },
  { icon: CalendarCheck, title: "Chọn cách in và giờ nhận", text: "Giá hiện ngay khi bạn đổi cấu hình." },
  { icon: PackageCheck, title: "Ghé quầy lấy", text: "Theo dõi tiến độ online, thành phẩm được giữ 7 ngày." },
];

export function Landing() {
  return (
    <>
      <main className="w-full pb-10">
        <div className="p-2">
          <Hero />
        </div>
        <div className="mx-auto mt-14 max-w-7xl space-y-16 px-3 sm:px-6">

        <section aria-labelledby="services">
          <h2 id="services" className="text-3xl font-extrabold tracking-tight sm:text-4xl">Tiệm làm được gì</h2>
          <ul className="mt-6 grid gap-5 md:grid-cols-3">
            {services.map((s) => (
              <li key={s.title} className="group relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lg">
                <Image src={s.img} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-x-3 bottom-3 rounded-3xl bg-white/80 p-5 text-slate-900 backdrop-blur-xl">
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-700">{s.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="steps">
          <h2 id="steps" className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ba bước là xong</h2>
          <ol className="mt-6 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-[2rem] bg-card p-6 shadow-sm ring-1 ring-foreground/8">
                <div className="flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground"><s.icon className="size-5" /></span>
                  <span aria-hidden className="text-5xl font-extrabold text-foreground/10">{i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-5 rounded-[2.5rem] bg-primary p-8 text-primary-foreground sm:p-12">
          <p className="max-w-lg text-2xl font-bold sm:text-3xl">Có tệp cần in hôm nay? Đặt trước để khỏi xếp hàng.</p>
          <Link href="/order" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-slate-900 hover:shadow-xl">
            Đặt in ngay <ArrowUpRight className="size-4" />
          </Link>
        </section>
        </div>
      </main>
      <PortalFooter />
    </>
  );
}
