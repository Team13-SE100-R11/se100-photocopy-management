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
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortalQuote, PortalQuoteLine } from "../../dto/portal";
import { DEPOSIT_PCT, DEPOSIT_THRESHOLD } from "../../services";

const noop = () => () => {};

type Tone = "print" | "finish" | "free";

const tones: Record<Tone, { chip: string; icon: React.ReactNode }> = {
  print: { chip: "bg-primary", icon: <FileText className="size-4" /> },
  finish: { chip: "bg-primary", icon: <Wrench className="size-4" /> },
  free: { chip: "bg-primary", icon: <Scissors className="size-4" /> },
};

function Line({ l, tone }: { l: PortalQuoteLine; tone: Tone }) {
  const t = tones[tone];
  return (
    <li className="group flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-primary/5">
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white shadow-sm transition-transform", t.chip)}>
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
  blocker,
  onSubmit,
  onSaveQuote,
  minutesLeft,
  expired,
  onRequote,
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
  /** Lý do chưa bấm Đặt in được */
  blocker?: string | null;
  onSubmit: () => void;
  onSaveQuote: () => void;
  /** Số phút báo giá còn hiệu lực, null khi chưa có báo giá */
  minutesLeft: number | null;
  expired: boolean;
  onRequote: () => void;
}) {
  const row = "flex items-center justify-between gap-3";
  const remaining = Math.max(0, quote.total - quote.deposit);
  const itemCount = quote.printLines.length + quote.finishLines.length;
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  return (
    <div className="space-y-4 lg:sticky lg:top-20">
      <aside className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Tạm tính</h2>
          <span className="font-mono text-xs text-muted-foreground">{orderCode}</span>
        </div>

        <ul className="mt-3 space-y-2 text-sm">
          {[...quote.printLines, ...quote.finishLines].map((l) => (
            <li key={l.key} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block break-all">{l.title}</span>
                <span className="block text-xs text-muted-foreground">{l.detail}</span>
              </span>
              <span className="shrink-0 tabular-nums">{l.free ? "Miễn phí" : formatVnd(l.amount)}</span>
            </li>
          ))}
          {itemCount === 0 && <li className="text-muted-foreground">Chưa có tệp.</li>}
        </ul>

        <div className={cn(row, "mt-4 border-t border-border pt-3")}>
          <span className="font-semibold">Tổng tiền</span>
          <span className="text-xl font-bold text-brand-accent tabular-nums">{formatVnd(quote.total)}</span>
        </div>

        {quote.deposit > 0 ? (
          <div className="mt-3 space-y-1 rounded-lg bg-primary/5 p-3 text-sm">
            <p className="font-medium">
              {quote.prepayAll ? "Cần trả trước toàn bộ (số điện thoại đã bỏ đơn từ 2 lần)" : `Đơn trên ${formatVnd(DEPOSIT_THRESHOLD)}: đặt cọc ${DEPOSIT_PCT}%`}
            </p>
            <div className={row}><span className="text-muted-foreground">Cọc ngay</span><span className="font-semibold tabular-nums">{formatVnd(quote.deposit)}</span></div>
            <div className={row}><span className="text-muted-foreground">Trả khi nhận</span><span className="tabular-nums">{formatVnd(remaining)}</span></div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Không cần đặt cọc, trả tiền khi nhận.</p>
        )}

        {expired && (
          <button type="button" onClick={onRequote} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-amber-100 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Clock className="size-4" />
            Xem lại giá
          </button>
        )}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarCheck className="size-4" />
          {quote.deposit > 0 ? "Đặt in và đặt cọc" : "Đặt in"}
        </button>
        {blocker && <p role="alert" className="mt-2 text-center text-xs font-medium text-red-600">{blocker}</p>}
        <button type="button" onClick={onSaveQuote} className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-primary hover:bg-primary/5">
          <Download className="size-4" />
          Tải báo giá
        </button>
        <p className="mt-3 text-xs text-muted-foreground">
          {expired ? "Báo giá đã hết hiệu lực." : minutesLeft === null ? "Báo giá giữ trong 30 phút." : `Báo giá còn hiệu lực ${minutesLeft} phút.`}
        </p>
      </aside>

      {/* Điện thoại và máy tính bảng: tổng tiền và nút Đặt in luôn nằm ngay trên thanh điều hướng dưới.
          Đưa ra document.body vì thẻ cha có hiệu ứng làm `fixed` bám theo thẻ cha thay vì màn hình. */}
      {mounted && createPortal(<div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card/95 px-4 py-2.5 shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.18)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{quote.deposit > 0 ? `Tổng tiền • cọc ${formatVnd(quote.deposit)}` : "Tổng tiền"}</p>
            <p className="text-lg leading-tight font-bold text-brand-accent tabular-nums">{formatVnd(quote.total)}</p>
            {blocker && <p className="truncate text-[11px] font-medium text-red-600">{blocker}</p>}
          </div>
          {expired ? (
            <button type="button" onClick={onRequote} className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-amber-100 px-5 text-sm font-semibold text-amber-900">
              <Clock className="size-4" />
              Xem lại giá
            </button>
          ) : (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmit}
            className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <CalendarCheck className="size-4" />
            Đặt in
          </button>
          )}
        </div>
      </div>, document.body)}
    </div>
  );
}
