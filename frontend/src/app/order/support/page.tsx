import { getCustomerOrGuest } from "@/lib/auth";
import { MyRequests } from "@/modules/accounts/components/my-requests";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ArrowUpRight, Clock, Headset, HelpCircle, LifeBuoy, MapPin, MessageCircle, Phone } from "lucide-react";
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
      <MyRequests accountId={user?.role === "customer" ? user.id : undefined} phone={user?.phone} />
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
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg"
          >
            <Phone className="size-4" />
            Gọi 0909 000 000
          </a>
        }
      >
      </PageHero>

      <ul className="grid gap-4 md:grid-cols-3">
        <li>
          <a href="tel:0909000000" className="group relative flex h-full min-h-40 flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-sky-700 to-primary p-6 text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none">
            <Headset aria-hidden className="pointer-events-none absolute -right-6 -bottom-8 size-36 opacity-10" />
            <span className="flex items-center justify-between gap-3 text-lg font-semibold">
              <span className="flex items-center gap-2"><Headset className="size-5" />Hotline</span>
              <ArrowUpRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
            <span className="text-3xl font-bold tracking-tight">0909 000 000</span>
          </a>
        </li>
        <li className="flex min-h-40 flex-col justify-between gap-6 rounded-3xl bg-card p-6 ring-1 ring-foreground/8">
          <p className="flex items-center gap-2 text-lg font-semibold"><Clock className="size-5 text-primary" />Giờ làm việc</p>
          <p className="text-3xl font-bold tracking-tight">07:00 – 19:00</p>
        </li>
        <li className="flex min-h-40 flex-col justify-between gap-6 rounded-3xl bg-card p-6 ring-1 ring-foreground/8">
          <p className="flex items-center gap-2 text-lg font-semibold"><MapPin className="size-5 text-primary" />Chi nhánh</p>
          <p className="text-3xl font-bold tracking-tight">120 Đường số 1<span className="mt-1 block text-sm font-medium text-muted-foreground">TP. Hồ Chí Minh</span></p>
        </li>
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
