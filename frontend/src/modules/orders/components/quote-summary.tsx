"use client";

import { Calculator, CalendarClock, FileDown, Printer } from "lucide-react";
import { formatVnd, roundCash } from "@/lib/format";
import type { Quote } from "../dto";
import type { DeliverySlot } from "../dto/portal";
import { PICKUP_TIMES } from "./portal/delivery-section";

export function QuoteSummary({
  quote,
  hasCustomer,
  deposit,
  onDepositChange,
  pickupSlot,
  onPickupSlotChange,
  pickupDate,
  minDate,
  maxDate,
  onPickupDateChange,
  onPickupDateBlur,
  pickupTime,
  onPickupTimeChange,
  disabledTimes = [],
  todayClosed = false,
  note,
  onNoteChange,
  canSubmit,
  onSubmit,
  onExport,
}: {
  quote: Quote;
  hasCustomer: boolean;
  deposit: number;
  onDepositChange: (v: number) => void;
  pickupSlot: DeliverySlot;
  onPickupSlotChange: (s: DeliverySlot) => void;
  pickupDate: string;
  minDate: string;
  maxDate: string;
  onPickupDateChange: (d: string) => void;
  onPickupDateBlur: () => void;
  pickupTime: string;
  onPickupTimeChange: (t: string) => void;
  disabledTimes?: string[];
  todayClosed?: boolean;
  note: string;
  onNoteChange: (v: string) => void;
  canSubmit: boolean;
  onSubmit: () => void;
  onExport: () => void;
}) {
  const remaining = Math.max(0, quote.total - deposit);
  const availableTimes = PICKUP_TIMES.filter((t) => !disabledTimes.includes(t));

  return (
    <aside className="overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-primary/10 xl:sticky xl:top-20">
      <div className="flex items-start justify-between gap-3 bg-primary/5 p-5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Tạm tính
          </p>
          <h2 className="mt-1 text-xl leading-tight font-bold">
            Tạm tính
          </h2>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"><Calculator className="size-5" /></span>
      </div>

      <div className="space-y-5 p-5">
        <ul className="space-y-4 text-sm">
          {quote.lines.map((l) => (
            <li key={l.fileId} className="space-y-4">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium break-words">{l.title}</p>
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
                onBlur={() => onDepositChange(roundCash(deposit))}
                className="h-9 w-28 rounded-md bg-card px-2 text-right text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-muted-foreground">đ</span>
            </dd>
          </div>
        </dl>

        <div className="rounded-lg bg-primary/5 p-4">
          <div className="flex items-end justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">Tổng thanh toán</p>
            </div>
            <p className="bg-primary bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
              {formatVnd(quote.total)}
            </p>
          </div>
          {deposit > 0 && (
            <p className="mt-2 text-right text-xs text-muted-foreground">
              Còn phải thu: <b className="text-foreground">{formatVnd(remaining)}</b>
            </p>
          )}
          {roundCash(deposit) !== deposit && (
            <p className="mt-1 text-right text-xs text-muted-foreground">
              Thu trước bằng tiền mặt: <b className="text-foreground">{formatVnd(roundCash(deposit))}</b>
            </p>
          )}
          {roundCash(remaining) !== remaining && (
            <p className="mt-1 text-right text-xs text-muted-foreground">
              Nếu thu tiền mặt: <b className="text-foreground">{formatVnd(roundCash(remaining))}</b>
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-lg bg-primary/5 p-3.5 text-sm">
          <p className="flex items-center gap-1.5 font-medium">
            <CalendarClock className="size-4 text-primary" />
            Giờ hẹn lấy hàng
          </p>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Hôm nay hoặc ngày khác"
              value={pickupSlot}
              onChange={(e) => onPickupSlotChange(e.target.value as DeliverySlot)}
              className="h-9 rounded-md bg-card px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {!todayClosed && <option value="today">Hôm nay</option>}
              <option value="later">Ngày khác</option>
            </select>
            <select
              aria-label="Giờ hẹn lấy"
              value={pickupTime}
              onChange={(e) => onPickupTimeChange(e.target.value)}
              className="h-9 rounded-md bg-card px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {availableTimes.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          {pickupSlot === "later" && (
            <input
              type="date"
              aria-label="Ngày hẹn lấy"
              value={pickupDate}
              min={minDate}
              max={maxDate}
              onChange={(e) => onPickupDateChange(e.target.value)}
              onBlur={onPickupDateBlur}
              className="h-9 w-full rounded-md bg-card px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          )}
        </div>

        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm text-muted-foreground">
            Ghi chú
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
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg active:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="size-5" />
            Tạo đơn
          </button>
          {!canSubmit && (
            <p className="text-center text-xs text-muted-foreground">
              {hasCustomer ? "Cần ít nhất một tệp tài liệu." : "Cần chọn khách hàng và tải ít nhất một tệp."}
            </p>
          )}
          <button
            type="button"
            onClick={onExport}
            disabled={quote.lines.length === 0}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary/10 px-4 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown className="size-4" />
            Xuất báo giá PDF
          </button>
        </div>
      </div>
    </aside>
  );
}
