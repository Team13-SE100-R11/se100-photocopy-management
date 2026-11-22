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
import { DEPOSIT_PCT, DEPOSIT_THRESHOLD } from "../../services";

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
          <span className="text-xl font-bold tabular-nums">{formatVnd(quote.total)}</span>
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

        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarCheck className="size-4" />
          {quote.deposit > 0 ? "Đặt in và đặt cọc" : "Đặt in"}
        </button>
        <button type="button" onClick={onSaveQuote} className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-primary hover:bg-primary/5">
          <Download className="size-4" />
          Tải báo giá
        </button>
        <p className="mt-3 text-xs text-muted-foreground">Báo giá giữ trong 30 phút. Lỗi do tiệm thì in lại miễn phí.</p>
      </aside>
    </div>
  );
}
