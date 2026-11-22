"use client";

import {
  CalendarCheck,
  Clock,
  Download,
  FileText,
  Lightbulb,
  Coins,
  Receipt,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortalQuote, PortalQuoteLine } from "../../dto/portal";
import { MAX_REDEEM_PCT, MIN_REDEEM_POINTS, POINT_VALUE_VND } from "@/modules/accounts/loyalty";
import { PORTAL_VAT_PCT, DEPOSIT_PCT, DEPOSIT_THRESHOLD } from "../../services";

type Tone = "print" | "finish" | "free";

const tones: Record<Tone, { chip: string; icon: React.ReactNode }> = {
  print: { chip: "bg-linear-to-br from-primary to-violet-500", icon: <FileText className="size-4" /> },
  finish: { chip: "bg-linear-to-br from-amber-400 to-orange-500", icon: <Wrench className="size-4" /> },
  free: { chip: "bg-linear-to-br from-emerald-500 to-teal-500", icon: <Scissors className="size-4" /> },
};

function Line({ l, tone }: { l: PortalQuoteLine; tone: Tone }) {
  const t = tones[tone];
  return (
    <li className="group flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-primary/5">
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white shadow-sm transition-transform group-hover:scale-110", t.chip)}>
        {t.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm leading-snug font-semibold break-all">{l.title}</p>
          {l.free ? (
            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">MIỄN PHÍ</span>
          ) : (
            <span className="shrink-0 text-sm font-bold whitespace-nowrap tabular-nums">{formatVnd(l.amount)}</span>
          )}
        </div>
        <p className="mt-0.5 text-xs leading-snug break-words text-muted-foreground">{l.detail}</p>
        {l.unit && (
          <span className="mt-1.5 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">{l.unit}</span>
        )}
      </div>
    </li>
  );
}

export function QuotePanel({
  quote,
  orderCode,
  points,
  isGuest,
  usePoints,
  onUsePoints,
  canSubmit,
  onSubmit,
  onSaveQuote,
}: {
  quote: PortalQuote;
  orderCode: string;
  /** Điểm tích lũy hiện có của khách */
  points: number;
  /** Khách vãng lai không tích và không dùng điểm */
  isGuest: boolean;
  usePoints: boolean;
  onUsePoints: (v: boolean) => void;
  canSubmit: boolean;
  onSubmit: () => void;
  onSaveQuote: () => void;
}) {
  const row = "flex items-center justify-between gap-3";
  const remaining = Math.max(0, quote.total - quote.deposit);
  const itemCount = quote.printLines.length + quote.finishLines.length;

  return (
    <div className="space-y-4 lg:sticky lg:top-20">
      <aside className="overflow-hidden rounded-2xl bg-card shadow-lg shadow-primary/10 ring-1 ring-primary/10">
        {/* Đầu phiếu báo giá */}
        <div className="relative overflow-hidden bg-linear-to-br from-primary via-indigo-600 to-violet-700 p-5 text-primary-foreground">
          <div aria-hidden className="pointer-events-none absolute -top-12 -right-10 size-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Receipt className="size-5" />
                Tóm tắt đơn & Báo giá
              </h2>
              <p className="mt-1 font-mono text-[11px] text-primary-foreground/80">{orderCode}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/25 backdrop-blur">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-300" />
              </span>
              Live Price
            </span>
          </div>
          <p className="relative mt-4 text-[11px] font-medium tracking-wider text-primary-foreground/70 uppercase">Tổng thanh toán tạm tính</p>
          <p className="relative text-4xl font-extrabold tracking-tight tabular-nums">{formatVnd(quote.total)}</p>
          <p className="relative mt-0.5 text-xs text-primary-foreground/80">{itemCount} hạng mục • đã gồm VAT {PORTAL_VAT_PCT}%</p>
        </div>

        <div className="p-5">
          <h3 className="mb-1 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Chi tiết hạng mục</h3>
          <ul className="-mx-1 space-y-0.5">
            {quote.printLines.map((l) => (
              <Line key={l.key} l={l} tone="print" />
            ))}
            {quote.finishLines.map((l) => (
              <Line key={l.key} l={l} tone={l.free ? "free" : "finish"} />
            ))}
            {quote.printLines.length === 0 && (
              <li className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                <Sparkles className="mx-auto mb-1.5 size-5 text-primary" />
                Tải tệp lên để xem báo giá tức thì.
              </li>
            )}
          </ul>

          {/* Đường xé phiếu */}
          <div aria-hidden className="relative my-4">
            <div className="border-t-2 border-dashed border-border" />
            <span className="absolute -top-2.5 -left-8 size-5 rounded-full bg-background ring-1 ring-primary/10" />
            <span className="absolute -top-2.5 -right-8 size-5 rounded-full bg-background ring-1 ring-primary/10" />
          </div>

          <dl className="space-y-2.5 text-sm">
            <div className={row}><dt className="text-muted-foreground">Tạm tính giá dịch vụ</dt><dd className="font-medium tabular-nums">{formatVnd(quote.subtotal)}</dd></div>
            {quote.pointsUsed > 0 && (
              <div className={cn(row, "rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900")}>
                <dt className="flex items-center gap-1.5"><Coins className="size-4" />Dùng {quote.pointsUsed.toLocaleString("vi-VN")} điểm</dt>
                <dd className="font-semibold tabular-nums">−{formatVnd(quote.pointsDiscount)}</dd>
              </div>
            )}
            <div className={row}><dt className="text-muted-foreground">Thuế GTGT ({PORTAL_VAT_PCT}%, xuất e-HĐ)</dt><dd className="font-medium tabular-nums">{formatVnd(quote.vat)}</dd></div>
            <div className={cn(row, "border-t border-border pt-3 text-base")}>
              <dt className="font-bold">Tổng thanh toán</dt>
              <dd className="bg-linear-to-r from-primary to-violet-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent tabular-nums">{formatVnd(quote.total)}</dd>
            </div>
          </dl>

          {/* Điểm tích lũy */}
          {isGuest ? (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              <Coins className="mt-0.5 size-4 shrink-0" />
              Bạn đang đặt với tư cách khách vãng lai nên không tích điểm. Đăng nhập để nhận thêm điểm cho đơn này và dùng điểm giảm giá.
            </p>
          ) : (
            <div className="mt-4 rounded-xl bg-linear-to-br from-amber-50 to-orange-50 p-3.5 ring-1 ring-amber-200">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                  <Coins className="size-4" />
                  Điểm tích lũy: {points.toLocaleString("vi-VN")}
                </p>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">+{quote.pointsEarned.toLocaleString("vi-VN")} điểm đơn này</span>
              </div>
              {quote.redeemablePoints > 0 ? (
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={usePoints} onChange={(e) => onUsePoints(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                  Dùng {quote.redeemablePoints.toLocaleString("vi-VN")} điểm, giảm {formatVnd(quote.redeemablePoints * POINT_VALUE_VND)}
                </label>
              ) : (
                <p className="mt-1.5 text-xs text-amber-900/80">
                  Cần tối thiểu {MIN_REDEEM_POINTS} điểm để dùng, và chỉ giảm tối đa {MAX_REDEEM_PCT}% giá trị đơn.
                </p>
              )}
              <p className="mt-1.5 text-[11px] text-amber-900/70">1 điểm = {POINT_VALUE_VND}đ • Điểm được cộng khi đơn thanh toán đủ.</p>
            </div>
          )}

          {/* Cọc và phần còn lại */}
          {quote.deposit > 0 ? (
            <div className="mt-4 rounded-xl bg-primary/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ShieldCheck className="size-4 text-primary" />
                {quote.prepayAll ? "Bạn cần trả trước 100% (đã bỏ đơn từ 2 lần)" : `Đặt cọc ${DEPOSIT_PCT}% để cửa hàng lập lệnh in`}
              </p>
              <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="bg-linear-to-r from-primary to-violet-500" style={{ width: `${quote.prepayAll ? 100 : DEPOSIT_PCT}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs">
                <span>
                  <span className="block text-muted-foreground">Cọc ngay</span>
                  <b className="text-sm text-primary tabular-nums">{formatVnd(quote.deposit)}</b>
                </span>
                <span className="text-right">
                  <span className="block text-muted-foreground">Còn lại khi nhận hàng</span>
                  <b className="text-sm tabular-nums">{formatVnd(remaining)}</b>
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-900 ring-1 ring-emerald-200">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              Đơn không quá {formatVnd(DEPOSIT_THRESHOLD)} nên không cần đặt cọc, thanh toán khi nhận hàng.
            </p>
          )}

          <div className="mt-4 space-y-2">
            <button
              type="button"
              disabled={!canSubmit}
              onClick={onSubmit}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <CalendarCheck className="size-5" />
              {quote.deposit > 0 ? "Xác nhận đặt in & Đặt cọc ngay" : "Xác nhận đặt in"}
            </button>
            <button
              type="button"
              onClick={onSaveQuote}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Download className="size-4" />
              Lưu cấu hình / Tải Báo giá PDF
            </button>
          </div>

          <ul className="mt-4 grid gap-2 text-xs text-muted-foreground">
            <li className="flex items-center gap-2.5"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-600"><Clock className="size-3.5" /></span>Báo giá có hiệu lực 30 phút</li>
            <li className="flex items-center gap-2.5"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><ShieldCheck className="size-3.5" /></span>In lại miễn phí nếu lỗi do cửa hàng</li>
            <li className="flex items-center gap-2.5"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-600"><Coins className="size-3.5" /></span>Tích điểm mỗi đơn, dùng điểm để giảm giá</li>
          </ul>
        </div>
      </aside>

      <aside className="flex items-start gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-amber-400 to-orange-500 text-white shadow-sm">
          <Lightbulb className="size-5" />
        </span>
        <div className="text-sm">
          <p className="font-semibold">Cần xuất hóa đơn VAT điện tử?</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Thông tin xuất hóa đơn công ty được đồng bộ tự động tại bước duyệt thanh toán.
          </p>
        </div>
      </aside>
    </div>
  );
}
