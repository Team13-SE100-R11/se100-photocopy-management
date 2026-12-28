"use client";

import { CalendarClock, Clock, MapPin, PackageCheck, Store, Zap } from "lucide-react";
import type { DeliverySlot } from "../../dto/portal";
import type { StepState } from "@/components/layout/timeline";
import { IntakeSection, Segment } from "../intake-section";

const NOTE_MAX = 300;
/** Giờ hẹn lấy: mỗi 30 phút trong giờ mở cửa (07:30 – 19:00) */
export const PICKUP_TIMES = Array.from({ length: 24 }, (_, i) => {
  const m = 7 * 60 + 30 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`;
});
/** Đổi "16:30" thành 16.5 để so với giờ hiện tại */
export const timeValue = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;

/** Cửa hàng chỉ giao nhận trực tiếp tại quầy: khách chọn thời gian muốn nhận. */
export function DeliverySection({
  slot,
  onSlot,
  date,
  minDate,
  maxDate,
  onDate,
  onDateBlur,
  time,
  onTime,
  disabledTimes = [],
  todayClosed = false,
  note,
  onNote,
  state,
}: {
  state: StepState;
  slot: DeliverySlot;
  onSlot: (s: DeliverySlot) => void;
  /** Ngày đang chọn (YYYY-MM-DD) khi hẹn ngày khác */
  date: string;
  minDate: string;
  maxDate: string;
  onDate: (d: string) => void;
  /** Đưa ô ngày về giá trị hợp lệ sau khi khách gõ xong */
  onDateBlur: () => void;
  /** Giờ hẹn lấy, ví dụ "16:00" */
  time: string;
  onTime: (t: string) => void;
  disabledTimes?: string[];
  /** Đã quá giờ nhận trong hôm nay */
  todayClosed?: boolean;
  note: string;
  onNote: (v: string) => void;
}) {
  return (
    <IntakeSection
      step="4" state={state} last
      title="Nhận tại quầy"
      subtitle=""
    >
      <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-primary/5 p-4 ring-1 ring-primary/15">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <Store className="size-6" />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-bold">Chi nhánh Trung tâm</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0 text-primary" />
            120 Đường số 1, TP. Hồ Chí Minh
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <li className="inline-flex items-center gap-1 rounded-md bg-card px-2 py-1 font-medium shadow-sm"><Clock className="size-3.5 text-primary" />07:00 – 19:00</li>
            <li className="inline-flex items-center gap-1 rounded-md bg-card px-2 py-1 font-medium shadow-sm"><PackageCheck className="size-3.5 text-primary" />Giữ thành phẩm 7 ngày</li>
            <li className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-1 font-semibold text-emerald-800">Miễn phí nhận tại quầy</li>
          </ul>
        </div>
      </div>

      <div className="mt-5">
        <span className="mb-2 flex items-center gap-2 text-sm font-medium">
          <CalendarClock className="size-4 text-primary" />
          Thời gian muốn nhận hàng
        </span>
        <Segment
          label="Thời gian muốn nhận hàng"
          value={slot}
          onChange={onSlot}
          options={[
            ...(todayClosed ? [] : [{ value: "today" as const, label: "Trong hôm nay", icon: <Zap className="size-4" /> }]),
            { value: "later", label: "Hẹn ngày khác" },
          ]}
        />
        <div className="mt-3 flex flex-wrap gap-4">
        {slot === "later" && (
          <div>
            <label htmlFor="pickup-date" className="mb-1.5 block text-sm font-medium">Ngày hẹn lấy</label>
            <input
              id="pickup-date"
              type="date"
              value={date}
              min={minDate}
              max={maxDate}
              onChange={(e) => onDate(e.target.value)}
              onBlur={onDateBlur}
              className="h-10 w-44 rounded-lg bg-primary/5 px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}
        <div>
        <label htmlFor="pickup-time" className="mb-1.5 block text-sm font-medium">Giờ hẹn lấy</label>
        <select
          id="pickup-time"
          value={time}
          onChange={(e) => onTime(e.target.value)}
          className="h-10 w-40 rounded-lg bg-primary/5 px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {PICKUP_TIMES.filter((t) => !disabledTimes.includes(t)).map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor="portal-note" className="text-sm font-medium">
            Ghi chú cho nhân viên
          </label>
        </div>
        <textarea
          id="portal-note"
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          placeholder="VD: In thử 1 bản bìa để duyệt màu trước khi in hết, bản vẽ gấp gọn khổ A4..."
          className="w-full resize-none rounded-lg bg-primary/5 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">{note.length}/{NOTE_MAX}</p>
      </div>
    </IntakeSection>
  );
}
