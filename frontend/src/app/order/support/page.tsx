import type { Metadata } from "next";
import { Clock, FileCheck2, Headset, HelpCircle, LifeBuoy, MapPin, MessageCircle, PackageSearch, Phone, Printer } from "lucide-react";
import Link from "next/link";
import { SupportRequestForm } from "@/modules/accounts/components";
import { HeroChip, PageHero } from "@/components/layout/page-hero";

export const metadata: Metadata = {
  title: "Hỗ trợ khách hàng – PrintFlow",
};

const faqs = [
  { q: "Tôi cần gửi những định dạng tệp nào?", a: "PDF, DOCX, PPTX, JPG hoặc PNG. Tệp đến 50MB tải trực tiếp, mỗi đơn tối đa 10 tệp. Tệp lớn hơn 50MB hãy gửi bằng link Google Drive hoặc OneDrive (nhớ mở quyền chia sẻ để nhân viên xem được)." },
  { q: "Khi nào tôi phải đặt cọc?", a: "Đơn trên 200.000đ đặt cọc 50% giá trị đơn để cửa hàng lập lệnh in, phần còn lại thanh toán khi nhận hàng. Đơn không quá 200.000đ không cần cọc. Khách đã bỏ đơn từ 2 lần phải trả trước 100%." },
  { q: "Tôi có thể đổi hoặc hủy đơn không?", a: "Đơn chưa bắt đầu in được đổi hoặc hủy miễn phí. Đơn đang in vẫn hủy được nhưng bạn trả tiền phần đã in. Đơn đã hoàn thành hoặc đã giao thì không hủy được, chỉ xử lý theo khiếu nại." },
  { q: "In lỗi màu hoặc lệch khổ thì sao?", a: "Cửa hàng in lại miễn phí nếu lỗi do quy trình in, đơn in lại được ưu tiên in trước. Vui lòng báo trong vòng 48 giờ kể từ khi nhận hàng, cửa hàng phản hồi trong 1 ngày làm việc." },
  { q: "Tích điểm và dùng điểm như thế nào?", a: "Mỗi 10.000đ đã thanh toán đủ được 1 điểm. Khi đặt in, bạn có thể dùng điểm để giảm giá (1 điểm = 100đ, tối thiểu 50 điểm, tối đa 30% giá trị đơn)." },
  { q: "Khách chưa có tài khoản tra cứu đơn thế nào?", a: "Vào trang Theo dõi đơn hàng và nhập mã đơn cùng số điện thoại đã dùng khi đặt in." },
];

const channels = [
  { icon: Headset, tone: "from-sky-500 to-blue-600", title: "Hotline", text: "1900 6886", sub: "Nhân viên trả lời trực tiếp" },
  { icon: Clock, tone: "from-amber-400 to-orange-500", title: "Giờ làm việc", text: "07:00 – 19:00", sub: "Mở cửa hằng ngày" },
  { icon: MapPin, tone: "from-emerald-500 to-teal-600", title: "Chi nhánh", text: "120 Hai Bà Trưng", sub: "TP. Hồ Chí Minh" },
];

const steps = [
  { icon: Printer, title: "Đặt in", text: "Tải tệp, chọn quy cách, nhận báo giá tức thì." },
  { icon: FileCheck2, title: "Kiểm tra & thanh toán", text: "Nhân viên kiểm tra tệp, bạn đặt cọc nếu đơn trên 200.000đ." },
  { icon: PackageSearch, title: "Nhận hàng tại quầy", text: "Theo dõi tiến độ từng giai đoạn, nhận hàng khi đơn hoàn thành." },
];

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";

export default function SupportPage() {
  return (
    <div className="space-y-5">
      <PageHero
        icon={LifeBuoy}
        eyebrow="Trung tâm hỗ trợ"
        title="Hỗ trợ khách hàng"
        description="Chúng tôi luôn sẵn sàng hỗ trợ bạn về đơn in, báo giá và giao nhận."
        actions={
          <a
            href="tel:19006886"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <Phone className="size-4" />
            Gọi 1900 6886
          </a>
        }
      >
        <HeroChip tone="success" icon={MessageCircle}>Phản hồi trong 1 ngày làm việc</HeroChip>
        <HeroChip icon={Clock}>Tiếp nhận khiếu nại trong 48 giờ sau khi nhận hàng</HeroChip>
      </PageHero>

      <ul className="grid gap-4 md:grid-cols-3">
        {channels.map((c) => (
          <li key={c.title} className={`${card} group flex items-center gap-4 transition-all hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/15`}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br ${c.tone} text-white shadow-md transition-transform group-hover:scale-110 group-hover:-rotate-6`}>
              <c.icon className="size-6" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted-foreground">{c.title}</p>
              <p className="text-lg font-extrabold tracking-tight">{c.text}</p>
              <p className="text-xs text-muted-foreground">{c.sub}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={card}>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold"><HelpCircle className="size-5 text-primary" />Câu hỏi thường gặp</h2>
          <div className="divide-y divide-border">
            {faqs.map((f) => (
              <details key={f.q} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-primary transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <aside className="space-y-5">
          <section className={card}>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><MessageCircle className="size-5 text-primary" />Gửi yêu cầu hỗ trợ</h2>
            <p className="mb-3 text-sm text-muted-foreground">Yêu cầu được chuyển cho nhân viên xử lý và phản hồi trong 1 ngày làm việc.</p>
            <SupportRequestForm />
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold">Quy trình đặt in</h2>
            <ol className="mt-3 space-y-3">
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-sm">
                    <s.icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{i + 1}. {s.title}</p>
                    <p className="text-xs text-muted-foreground">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-primary via-indigo-600 to-violet-700 p-5 text-primary-foreground shadow-lg shadow-primary/20">
            <div aria-hidden className="pointer-events-none absolute -top-10 -right-8 size-36 rounded-full bg-white/15 blur-2xl" />
            <h2 className="relative text-lg font-bold">Cần xem đơn của bạn?</h2>
            <p className="relative mt-1 text-sm text-primary-foreground/90">Nhập mã đơn và số điện thoại để xem tiến độ từng giai đoạn.</p>
            <Link href="/order/tracking" className="relative mt-3 inline-flex h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold text-primary shadow-sm transition-transform hover:-translate-y-0.5">
              Theo dõi đơn hàng
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
