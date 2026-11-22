import type { Metadata } from "next";
import { Banknote, Coins, Layers, Percent, Scissors, Tags, Zap } from "lucide-react";
import Link from "next/link";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { formatVnd } from "@/lib/format";
import { MAX_REDEEM_PCT, POINT_EARN_PER_VND, POINT_VALUE_VND } from "@/modules/accounts/loyalty";
import {
  PORTAL_VAT_PCT,
  portalFinishings,
  portalPapers,
  portalSizes,
  unitPricePerPage,
} from "@/modules/orders/services";

export const metadata: Metadata = {
  title: "Bảng giá dịch vụ – PrintFlow",
};

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";

const price = (size: "A4" | "A3" | "A2" | "A1" | "A0", color: "color" | "bw") =>
  unitPricePerPage({ size, paper: "ford80", color, sides: 1, copies: 1, finishing: [] });

export default function PricingPage() {
  const stats = [
    { icon: Banknote, tone: "from-emerald-500 to-teal-600", label: "A4 trắng đen từ", value: formatVnd(price("A4", "bw")) },
    { icon: Layers, tone: "from-sky-500 to-blue-600", label: "A4 màu từ", value: formatVnd(price("A4", "color")) },
    { icon: Scissors, tone: "from-amber-400 to-orange-500", label: "Xén biên", value: "Miễn phí" },
    { icon: Coins, tone: "from-violet-500 to-fuchsia-600", label: "Tích điểm", value: `1 điểm / ${formatVnd(POINT_EARN_PER_VND)}` },
  ];

  return (
    <div className="space-y-5">
      <PageHero
        icon={Tags}
        eyebrow="Bảng giá đang áp dụng"
        title="Bảng giá dịch vụ"
        description="Đơn giá in màu theo trang (chưa VAT, chưa chiết khấu thành viên). In trắng đen có giá thấp hơn, xem báo giá chính xác khi đặt in."
        actions={
          <Link
            href="/order"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <Zap className="size-4" />
            Báo giá ngay
          </Link>
        }
      >
        <HeroChip icon={Percent}>VAT {PORTAL_VAT_PCT}% xuất e-HĐ</HeroChip>
        <HeroChip icon={Coins}>1 điểm = {formatVnd(POINT_VALUE_VND)}, dùng tối đa {MAX_REDEEM_PCT}% giá trị đơn</HeroChip>
      </PageHero>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className={`${card} group flex items-center gap-4 transition-all hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/15`}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br ${s.tone} text-white shadow-md transition-transform group-hover:scale-110 group-hover:-rotate-6`}>
              <s.icon className="size-6" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
              <p className="text-xl font-extrabold tracking-tight">{s.value}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className={`${card} overflow-x-auto`}>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Layers className="size-5 text-primary" />In ấn theo khổ và loại giấy (in màu)</h2>
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="rounded-l-lg px-4 py-3 text-left font-semibold">Khổ giấy</th>
                  {portalPapers.map((p, i) => (
                    <th key={p.id} className={`px-4 py-3 text-right font-semibold ${i === portalPapers.length - 1 ? "rounded-r-lg" : ""}`}>
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {portalSizes.map((s) => (
                  <tr key={s.id} className="border-b border-border/60 transition-colors last:border-0 hover:bg-primary/5">
                    <th scope="row" className="px-4 py-3 text-left font-medium">
                      {s.label}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">{s.sub}</span>
                    </th>
                    {portalPapers.map((p) => (
                      <td key={p.id} className="px-4 py-3 text-right tabular-nums">
                        {formatVnd(unitPricePerPage({ size: s.id, paper: p.id, color: "color", sides: 1, copies: 1, finishing: [] }))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className={card}>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Scissors className="size-5 text-primary" />Gia công sau in</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {portalFinishings.map((f) => (
                <li key={f.id} className="rounded-xl bg-primary/5 p-3.5 transition-all hover:-translate-y-0.5 hover:bg-primary/10 hover:shadow-md">
                  <p className="flex justify-between gap-2 text-sm font-semibold">
                    {f.label}
                    <span className={f.price === 0 ? "text-emerald-700" : "text-primary"}>{f.priceLabel}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{f.desc}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-20">
          <section className={card}>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Banknote className="size-5 text-primary" />In trắng đen (A4 – A0)</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(["A4", "A3", "A2", "A1", "A0"] as const).map((s) => (
                <li key={s} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2">
                  <span className="font-medium">{s}</span>
                  <span className="font-semibold tabular-nums">{formatVnd(price(s, "bw"))}<span className="text-xs font-normal text-muted-foreground"> /trang</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Giá cho giấy Ford 80gsm, in 1 mặt.</p>
          </section>

          <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-primary via-indigo-600 to-violet-700 p-5 text-primary-foreground shadow-lg shadow-primary/20">
            <div aria-hidden className="pointer-events-none absolute -top-10 -right-8 size-36 rounded-full bg-white/15 blur-2xl" />
            <h2 className="relative flex items-center gap-2 text-lg font-bold"><Percent className="size-5" />Mẹo tiết kiệm</h2>
            <ul className="relative mt-3 space-y-2 text-sm text-primary-foreground/90">
              <li>• In 2 mặt và gộp nhiều trang trên một mặt để giảm số tờ.</li>
              <li>• Chọn trắng đen cho tài liệu không cần màu.</li>
              <li>• Tích điểm mỗi đơn, dùng điểm để giảm giá ở những đơn sau.</li>
              <li>• Đơn không quá 200.000đ không cần đặt cọc.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
