import { getCustomerOrGuest } from "@/lib/auth";
import { MyRequests } from "@/modules/accounts/components/my-requests";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Clock, Headset, HelpCircle, LifeBuoy, MapPin, MessageCircle, Phone } from "lucide-react";
import { SupportRequestForm } from "@/modules/accounts/components";
import { PageHero } from "@/components/layout/page-hero";

export const metadata: Metadata = {
  title: "Hỗ trợ khách hàng – PrintFlow",
};

const faqs = [
  { q: "Tôi cần gửi những định dạng tệp nào?", a: "PDF, DOCX, PPTX, JPG hoặc PNG. Tệp đến 50MB tải trực tiếp, mỗi đơn tối đa 10 tệp. Tệp lớn hơn 50MB hãy gửi bằng link Google Drive hoặc OneDrive (nhớ mở quyền chia sẻ để nhân viên xem được)." },
  { q: "Khi nào tôi phải đặt cọc?", a: "Đơn trên 200.000đ đặt cọc 50% giá trị đơn để cửa hàng lập lệnh in, phần còn lại thanh toán khi nhận hàng. Đơn không quá 200.000đ không cần cọc. Khách đã bỏ đơn từ 2 lần phải trả trước 100%." },
  { q: "Tôi có thể đổi hoặc hủy đơn không?", a: "Đơn chưa bắt đầu in được đổi hoặc hủy miễn phí. Đơn đang in vẫn hủy được nhưng bạn trả tiền phần đã in. Đơn đã hoàn thành hoặc đã giao thì không hủy được, chỉ xử lý theo khiếu nại." },
  { q: "In lỗi màu hoặc lệch khổ thì sao?", a: "Cửa hàng in lại miễn phí nếu lỗi do quy trình in, đơn in lại được ưu tiên in trước. Vui lòng báo trong vòng 48 giờ kể từ khi nhận hàng, cửa hàng phản hồi trong 1 ngày làm việc." },
  { q: "Khách chưa có tài khoản tra cứu đơn thế nào?", a: "Vào trang Theo dõi đơn hàng và nhập mã đơn cùng số điện thoại đã dùng khi đặt in." },
];

const channels = [
  { icon: Headset, tone: "from-sky-500 to-blue-600", title: "Hotline", text: "0909 000 000", sub: "" },
  { icon: Clock, tone: "from-amber-400 to-orange-500", title: "Giờ làm việc", text: "07:00 – 19:00", sub: "" },
  { icon: MapPin, tone: "from-emerald-500 to-teal-600", title: "Chi nhánh", text: "120 Đường số 1", sub: "TP. Hồ Chí Minh" },
];


const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";

/** Phần cần biết khách là ai: đọc phiên trong Suspense để trang vẫn hiện ngay */
async function RequestArea() {
  const user = await getCustomerOrGuest();
  return (
    <>
      <section className={card}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><MessageCircle className="size-5 text-primary" />Gửi yêu cầu hỗ trợ</h2>
        <div className="mt-3"><SupportRequestForm key={user?.id ?? "guest"} defaultName={user?.name ?? ""} defaultPhone={user?.phone ?? ""} /></div>
      </section>
      <MyRequests phone={user?.phone} />
    </>
  );
}

export default function SupportPage() {
  return (
    <div className="space-y-5">
      <PageHero
        icon={LifeBuoy}
        eyebrow="Trung tâm hỗ trợ"
        title="Hỗ trợ khách hàng"
        actions={
          <a
            href="tel:0909000000"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <Phone className="size-4" />
            Gọi 0909 000 000
          </a>
        }
      >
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
              {c.sub && <p className="text-xs text-muted-foreground">{c.sub}</p>}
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
          <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-card" aria-busy="true" />}>
            <RequestArea />
          </Suspense>

        </aside>
      </div>
    </div>
  );
}
