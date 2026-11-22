"use client";

import { Calculator, Coins, FileDown, Printer } from "lucide-react";
import { formatVnd } from "@/lib/format";
import type { Customer, Quote } from "../dto";
import { VAT_PCT } from "../services";

export function QuoteSummary({
  quote,
  customer,
  deposit,
  onDepositChange,
  note,
  onNoteChange,
  canSubmit,
  onSubmit,
  onExport,
  usePoints,
  onUsePoints,
}: {
  quote: Quote;
  customer: Customer | null;
  deposit: number;
  onDepositChange: (v: number) => void;
  note: string;
  onNoteChange: (v: string) => void;
  canSubmit: boolean;
  onSubmit: () => void;
  onExport: () => void;
  usePoints: boolean;
  onUsePoints: (v: boolean) => void;
}) {
  const remaining = Math.max(0, quote.total - deposit);
  return (
    <aside className="overflow-hidden rounded-2xl bg-card shadow-lg shadow-primary/10 ring-1 ring-primary/10 xl:sticky xl:top-20">
      <div className="flex items-start justify-between gap-3 bg-linear-to-br from-primary/15 via-primary/8 to-transparent p-5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            BM3 • Tự động tính giá
          </p>
          <h2 className="mt-1 text-xl leading-tight font-bold">
            Báo giá & Tóm tắt đơn hàng
          </h2>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/30"><Calculator className="size-5" /></span>
      </div>

      <div className="space-y-5 p-5">
        <ul className="space-y-4 text-sm">
          {quote.lines.map((l) => (
            <li key={l.fileId} className="space-y-4">
              <div className="flex justify-between gap-3">
                <div>
                  <p className="font-medium">{l.title}</p>
                  <p className="text-xs text-muted-foreground">{l.detail}</p>
                </div>
                <span className="font-semibold whitespace-nowrap">
                  {formatVnd(l.amount)}
                </span>
              </div>
              {l.finishing.map((f) => (
                <div key={f.label} className="flex justify-between gap-3">
                  <div>
                    <p className="font-medium">{f.label}</p>
                    <p className="text-xs text-muted-foreground">{f.detail}</p>
                  </div>
                  <span className="font-semibold whitespace-nowrap">
                    {formatVnd(f.amount)}
                  </span>
                </div>
              ))}
            </li>
          ))}
          {quote.lines.length === 0 && (
            <li className="text-center text-muted-foreground">
              Chưa có dòng nào để báo giá.
            </li>
          )}
        </ul>

        <dl className="space-y-3 rounded-lg bg-primary/5 p-4 text-sm">
          <div className="flex justify-between">
            <dt>Tạm tính</dt>
            <dd className="font-medium">{formatVnd(quote.subtotal)}</dd>
          </div>
          {customer && (
            <div className="rounded-lg bg-amber-50 p-2.5 text-amber-900 ring-1 ring-amber-200">
              <p className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5"><Coins className="size-4" />Điểm tích lũy: {customer.points.toLocaleString("vi-VN")}</span>
                <span>+{quote.pointsEarned.toLocaleString("vi-VN")} điểm đơn này</span>
              </p>
              {quote.redeemablePoints > 0 ? (
                <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={usePoints} onChange={(e) => onUsePoints(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                  Dùng {quote.redeemablePoints.toLocaleString("vi-VN")} điểm, giảm {formatVnd(quote.redeemablePoints * 100)}
                </label>
              ) : (
                <p className="mt-1 text-xs opacity-80">Chưa đủ điều kiện dùng điểm (tối thiểu 50 điểm, tối đa 30% giá trị đơn).</p>
              )}
            </div>
          )}
          {quote.pointsUsed > 0 && (
            <div className="flex justify-between text-amber-800">
              <dt>Giảm giá từ điểm ({quote.pointsUsed.toLocaleString("vi-VN")} điểm)</dt>
              <dd className="font-medium">-{formatVnd(quote.pointsDiscount)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <dt>
              <label htmlFor="deposit">Thu trước (nếu có)</label>
            </dt>
            <dd className="flex items-center gap-1.5">
              <input
                id="deposit"
                inputMode="numeric"
                value={deposit.toLocaleString("vi-VN")}
                onChange={(e) =>
                  onDepositChange(Number(e.target.value.replace(/\D/g, "")) || 0)
                }
                className="h-8 w-28 rounded-md bg-card px-2 text-right text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-muted-foreground">đ</span>
            </dd>
          </div>
        </dl>

        <div className="rounded-lg bg-primary/5 p-4">
          <div className="flex items-end justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">Tổng thanh toán</p>
              <p className="text-xs text-muted-foreground">
                Đã bao gồm VAT {VAT_PCT}%
              </p>
            </div>
            <p className="bg-linear-to-r from-primary to-violet-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
              {formatVnd(quote.total)}
            </p>
          </div>
          {deposit > 0 && (
            <p className="mt-2 text-right text-xs text-muted-foreground">
              Còn phải thu: <b className="text-foreground">{formatVnd(remaining)}</b>
            </p>
          )}
        </div>

        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm text-muted-foreground">
            Ghi chú giao nhận & xưởng in
          </label>
          <textarea
            id="note"
            rows={3}
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="Ví dụ: Khách hẹn lấy lúc 16:30 chiều nay…"
            className="w-full resize-none rounded-lg bg-primary/5 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/40 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="size-5" />
            Xác nhận & Đẩy vào hàng đợi in
          </button>
          {!canSubmit && (
            <p className="text-center text-xs text-muted-foreground">
              {customer ? "Cần ít nhất một tệp tài liệu." : "Cần chọn khách hàng và tải ít nhất một tệp."}
            </p>
          )}
          <button
            type="button"
            onClick={onExport}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary/10 px-4 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <FileDown className="size-4" />
            Xuất báo giá PDF
          </button>
        </div>
      </div>
    </aside>
  );
}
