import { ArrowUpRight, BookOpen, CalendarCheck, Copy, Layers, PackageCheck, ShieldCheck, Sparkles, UploadCloud } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PortalFooter } from "@/components/layout/portal-chrome";
import { Eyebrow, ListRow, SectionTitle } from "@/components/layout/section";
import { Hero } from "./hero";

const facts = [
  { label: "Mở cửa", value: "07:00 – 19:00" },
  { label: "Tệp nhận in", value: "PDF, Word, ảnh" },
  { label: "Đặt cọc", value: "Đơn trên 200k" },
  { label: "Giữ thành phẩm", value: "7 ngày" },
];

const services = [
  { icon: Copy, title: "In và photocopy", text: "Trắng đen hoặc màu, một hay hai mặt, khổ A4 và A3." },
  { icon: BookOpen, title: "Đóng cuốn giáo trình", text: "Gáy lò xo hoặc gáy keo, chắc tay, lật dễ." },
  { icon: Sparkles, title: "Ép plastic", text: "Ép bìa và thẻ để giữ lâu, không thấm nước." },
  { icon: Layers, title: "In số lượng lớn", text: "Đề cương, tài liệu cho cả lớp, hẹn giờ lấy một lần." },
];

const steps = [
  { icon: UploadCloud, title: "Tải tệp", text: "PDF, Word, PowerPoint hoặc ảnh, tối đa 50 MB mỗi tệp." },
  { icon: CalendarCheck, title: "Chọn cách in và giờ nhận", text: "Giá hiện ngay khi bạn đổi cấu hình." },
  { icon: PackageCheck, title: "Ghé quầy lấy", text: "Theo dõi tiến độ online, thành phẩm được giữ 7 ngày." },
];

const darkPill = "inline-flex h-11 items-center gap-2 rounded-full bg-slate-900 px-6 text-sm font-semibold text-white hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

export function Landing() {
  return (
    <>
      <main className="w-full pb-10">
        <div className="p-2">
          <Hero />
        </div>

        <div className="mx-2 mt-2 rounded-[2rem] bg-card px-4 py-10 ring-1 ring-foreground/8 sm:px-6 md:rounded-[2.5rem] md:py-14">
          <div className="mx-auto max-w-6xl space-y-20">
            <dl className="grid grid-cols-2 gap-6 text-center md:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="mt-1 text-lg font-bold text-foreground/60 sm:text-xl">{f.value}</dd>
                </div>
              ))}
            </dl>

            <section aria-labelledby="promises">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <Eyebrow>Cam kết</Eyebrow>
                <SectionTitle id="promises" lead="Rõ giá, đúng hẹn," rest="không phải chờ ở quầy" className="max-w-md md:text-right" />
              </div>
              <ul className="mt-8 grid gap-4 md:grid-cols-3">
                <li className="flex min-h-64 flex-col justify-between gap-8 rounded-3xl bg-tile p-6">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-xl font-bold">In lại miễn phí</h3>
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-primary"><ShieldCheck className="size-5" /></span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">Nếu lỗi do cửa hàng, đơn in lại được ưu tiên.</p>
                  </div>
                  <p className="flex items-center gap-3"><span className="text-4xl font-bold">48</span><span className="text-sm leading-tight font-semibold">giờ để<br />khiếu nại</span></p>
                </li>
                <li className="relative isolate flex min-h-64 flex-col justify-between gap-8 overflow-hidden rounded-3xl bg-slate-800 p-6 text-white">
                  <Image src="/landing/books.jpg" alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="-z-20 object-cover" />
                  <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-900/90 via-slate-900/65 to-slate-900/25" />
                  <div>
                    <h3 className="text-xl font-bold">Đóng cuốn gọn gàng</h3>
                    <p className="mt-2 text-sm text-white/90">Gáy lò xo hoặc gáy keo cho giáo trình và báo cáo.</p>
                  </div>
                  <p className="w-fit rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-900">Nhận tại quầy đúng giờ hẹn</p>
                </li>
                <li className="flex min-h-64 flex-col justify-between gap-8 rounded-3xl bg-primary p-6 text-primary-foreground">
                  <div>
                    <p className="text-5xl font-bold tracking-tight">50%</p>
                    <p className="mt-3 text-sm text-white/85">Đặt cọc một nửa cho đơn trên 200.000đ, phần còn lại trả khi nhận hàng.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
                    <span className="flex h-16 items-end rounded-2xl bg-white p-3 text-primary">Đặt cọc</span>
                    <span className="flex h-16 items-end rounded-2xl bg-white/20 p-3">Khi nhận</span>
                  </div>
                </li>
              </ul>
            </section>

            <section aria-labelledby="services" className="grid gap-10 lg:grid-cols-2">
              <div className="flex flex-col items-start gap-5">
                <Eyebrow>Dịch vụ</Eyebrow>
                <SectionTitle id="services" lead="Tiệm làm được gì" rest="cho tài liệu của bạn" />
                <Link href="/order/pricing" className={darkPill}>Xem bảng giá</Link>
                <div className="mt-auto grid w-full grid-cols-2 gap-3 pt-6">
                  {["/landing/desk-printer.jpg", "/landing/paper-stack.jpg"].map((src) => (
                    <div key={src} className="relative aspect-[3/2] overflow-hidden rounded-2xl">
                      <Image src={src} alt="" fill sizes="(min-width: 1024px) 280px, 50vw" className="object-cover" />
                    </div>
                  ))}
                </div>
              </div>
              <ul className="divide-y divide-border">
                {services.map((s) => (
                  <ListRow key={s.title} {...s} href="/order" />
                ))}
              </ul>
            </section>

            <section aria-labelledby="steps">
              <Eyebrow>Cách đặt</Eyebrow>
              <SectionTitle id="steps" lead="Ba bước là xong," rest="không cần xếp hàng" className="mt-4" />
              <ol className="mt-8 grid gap-4 md:grid-cols-3">
                {steps.map((s, i) => (
                  <li key={s.title} className="rounded-3xl bg-tile p-6">
                    <div className="flex items-center justify-between">
                      <span className="grid size-11 place-items-center rounded-full bg-card text-primary"><s.icon className="size-5" /></span>
                      <span aria-hidden className="text-5xl font-bold text-foreground/10">{i + 1}</span>
                    </div>
                    <h3 className="mt-6 text-lg font-bold">{s.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-primary p-8 text-primary-foreground sm:p-12">
              <p className="max-w-lg text-2xl font-bold sm:text-3xl">Có tệp cần in hôm nay? Đặt trước để khỏi xếp hàng.</p>
              <Link href="/order" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-slate-900 hover:shadow-xl">
                Đặt in ngay <ArrowUpRight className="size-4" />
              </Link>
            </section>
          </div>
        </div>
      </main>
      <PortalFooter />
    </>
  );
}
