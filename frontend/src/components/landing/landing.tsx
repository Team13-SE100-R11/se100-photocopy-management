import { ArrowUpRight, BookOpen, CalendarCheck, Copy, Layers, PackageCheck, UploadCloud } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { PortalFooter } from "@/components/layout/portal-chrome";
import { formatVnd } from "@/lib/format";
import { finishPriceLabel, portalFinishings, unitPricePerPage } from "@/modules/orders/services";
import { getCurrentPrices } from "@/modules/pricing/repositories/price-versions";
import { Hero } from "./hero";

const formats = ["PDF", "DOCX", "PPTX", "JPG", "PNG", "Google Drive", "OneDrive"];

const services = [
  { icon: Copy, title: "In và photocopy", text: "Trắng đen hoặc màu, một hay hai mặt, khổ A4 và A3.", tone: "from-sky-700 to-primary text-white" },
  { icon: BookOpen, title: "Đóng cuốn giáo trình", text: "Gáy lò xo hoặc gáy keo, chắc tay, lật dễ.", tone: "from-orange-300 to-brand-accent text-slate-950" },
  { icon: Layers, title: "In số lượng lớn", text: "Đề cương cho cả lớp, hẹn giờ lấy một lần.", tone: "from-sky-100 to-sky-200 text-slate-950" },
];

const steps = [
  { icon: UploadCloud, title: "Tải tệp", text: "PDF, Word, PowerPoint hoặc ảnh, tối đa 50 MB mỗi tệp." },
  { icon: CalendarCheck, title: "Chọn cách in và giờ nhận", text: "Giá hiện ngay khi bạn đổi cấu hình." },
  { icon: PackageCheck, title: "Ghé quầy lấy", text: "Theo dõi tiến độ online, thành phẩm được giữ 7 ngày." },
];

const pill = "inline-flex rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground";
const wrap = "mx-auto max-w-6xl px-4 sm:px-8";

/** Giá đang áp dụng: thẻ tạm tính mẫu trong dải ba bước */
async function SampleQuote() {
  const unit = unitPricePerPage({ size: "A4", paper: "ford80", color: "bw" }, await getCurrentPrices());
  return (
    <>
      <p className="text-xs text-white/60">Ví dụ: 20 trang A4 trắng đen, in 1 mặt</p>
      <p className="mt-1 text-4xl font-bold tracking-tight">{formatVnd(unit * 20)}</p>
    </>
  );
}

async function PriceCards() {
  const prices = await getCurrentPrices();
  const page = (color: "color" | "bw") => formatVnd(unitPricePerPage({ size: "A4", paper: "ford80", color }, prices));
  const cards = [
    { name: "A4 trắng đen", value: page("bw"), unit: "/trang", lines: ["Giấy thường 70gsm", "Đề cương, tài liệu học"] },
    { name: "A4 in màu", value: page("color"), unit: "/trang", lines: ["Giấy thường 70gsm", "Slide, poster, báo cáo"], hot: true },
    { name: "Gia công", value: "Tùy chọn", unit: "", lines: portalFinishings.map((f) => `${f.label}: ${finishPriceLabel(f.id, prices)}`) },
  ];
  return (
    <ul className="mt-8 grid gap-4 md:grid-cols-3">
      {cards.map((c) => (
        <li key={c.name} className={`flex flex-col rounded-3xl p-6 ${c.hot ? "bg-gradient-to-br from-sky-700 to-primary text-white shadow-xl" : "bg-card"}`}>
          <h3 className="font-semibold">{c.name}</h3>
          <p className="mt-3 text-4xl font-bold tracking-tight">{c.value}<span className="ml-1 text-sm font-medium opacity-70">{c.unit}</span></p>
          <ul className="mt-5 flex-1 space-y-2 text-sm opacity-80">
            {c.lines.map((l) => <li key={l}>• {l}</li>)}
          </ul>
          <Link href="/order" className={`mt-6 rounded-full py-2.5 text-center text-sm font-bold ${c.hot ? "bg-brand-accent text-slate-950" : "border-2 border-primary text-primary"}`}>Đặt in</Link>
        </li>
      ))}
    </ul>
  );
}

export function Landing() {
  return (
    <>
      <main className="w-full p-2 sm:p-4">
        <div className="sheet overflow-hidden rounded-[2rem] py-3 md:rounded-[2.5rem]">
          <div className={wrap}>
            <Hero />

            <section aria-label="Định dạng tệp nhận in" className="pb-14 text-center">
              <p className="text-xs font-medium text-primary">Nhận tệp từ</p>
              <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-xl font-extrabold tracking-tight text-foreground/45">
                {formats.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </section>

            <section id="services" aria-labelledby="services-title" className="scroll-mt-4 pb-16">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={pill}>Dịch vụ</p>
              </div>
              <h2 id="services-title" className="mt-5 max-w-3xl text-2xl leading-snug font-bold tracking-tight sm:text-4xl">
                Lo gọn <span className="text-brand-accent">tài liệu học tập</span> và công việc: in, đóng cuốn, ép plastic,
                theo dõi <span className="text-primary">tiến độ đơn</span> ngay trên điện thoại.
              </h2>
              <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <li className="relative min-h-72 overflow-hidden rounded-3xl">
                  <Image src="/landing/books.jpg" alt="Chồng sách đã đóng gáy" fill sizes="(min-width: 1024px) 270px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                </li>
                {services.map((s) => (
                  <li key={s.title} className={`relative flex min-h-72 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br p-5 ${s.tone}`}>
                    <s.icon aria-hidden className="pointer-events-none absolute -bottom-6 -left-8 size-52 opacity-15" strokeWidth={2.5} />
                    <h3 className="text-base font-bold">{s.title}</h3>
                    <p className="relative text-sm">{s.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section id="steps" aria-labelledby="steps-title" className="relative scroll-mt-4 overflow-hidden bg-gradient-to-br from-primary to-sky-800 py-14 text-white">
            <p aria-hidden className="pointer-events-none absolute -bottom-6 left-0 text-[9rem] leading-none font-extrabold whitespace-nowrap text-white/5 sm:text-[14rem]">PrintFlow</p>
            <div className={`${wrap} relative grid items-center gap-10 lg:grid-cols-2`}>
              <div className="rounded-[2rem] bg-slate-950 p-6 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-white/25 px-4 py-1.5 text-xs font-semibold">Tạm tính</span>
                  <span className="grid size-9 place-items-center rounded-full border border-white/25"><Copy aria-hidden className="size-4" /></span>
                </div>
                <div className="mt-10 min-h-16">
                  <Suspense fallback={<p className="text-4xl font-bold">…</p>}>
                    <SampleQuote />
                  </Suspense>
                </div>
                <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
                  <Link href="/order/tracking" className="rounded-full border border-white/25 px-4 py-2.5 hover:bg-white/10">Theo dõi đơn</Link>
                  <Link href="/order/pricing" className="rounded-full border border-white/25 px-4 py-2.5 hover:bg-white/10">Bảng giá</Link>
                  <Link href="/order" aria-label="Đặt in ngay" className="ml-auto grid size-11 place-items-center rounded-full bg-brand-accent text-slate-950"><ArrowUpRight className="size-5" /></Link>
                </div>
              </div>
              <div>
                <h2 id="steps-title" className="text-3xl font-bold tracking-tight sm:text-4xl">Đặt in trong<br />3 bước dễ dàng</h2>
                <ol className="mt-7">
                  {steps.map((s, i) => (
                    <li key={s.title} className="relative pb-6 pl-14 last:pb-0">
                      <span aria-hidden className="absolute top-0 left-0 grid size-10 place-items-center rounded-full border-2 border-brand-accent bg-white text-primary">
                        <s.icon className="size-5" />
                      </span>
                      {i < steps.length - 1 && <span aria-hidden className="absolute top-11 bottom-1 left-[1.1875rem] w-0.5 rounded-full bg-brand-accent" />}
                      <p className="text-xs text-white/60">Bước {i + 1}</p>
                      <h3 className="text-base font-bold">{s.title}</h3>
                      <p className="mt-1 text-sm text-white/80">{s.text}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          <div className={wrap}>
            <section id="prices" aria-labelledby="prices-title" className="scroll-mt-4 py-16">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={pill}>Bảng giá</p>
              </div>
              <h2 id="prices-title" className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">Giá rõ ràng, <span className="text-brand-accent">đặt là biết</span></h2>
              <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-3xl bg-card" />}>
                <PriceCards />
              </Suspense>
            </section>

            <section className="mb-6 grid gap-4 sm:grid-cols-3">
              {[
                { value: "30 phút", text: "giữ nguyên báo giá" },
                { value: "48 giờ", text: "để khiếu nại, in lại miễn phí nếu lỗi do tiệm" },
                { value: "07–19h", text: "mở cửa tại Chi nhánh Trung tâm" },
              ].map((f) => (
                <p key={f.value} className="rounded-3xl bg-card p-6 text-sm text-muted-foreground"><b className="block text-3xl text-primary">{f.value}</b>{f.text}</p>
              ))}
            </section>
          </div>
        </div>
      </main>
      <PortalFooter />
    </>
  );
}
