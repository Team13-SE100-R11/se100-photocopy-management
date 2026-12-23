"use client";

import { CalendarClock, Clock, MapPin, PackageCheck, Store, Truck, Zap } from "lucide-react";
import { AddressInput, type AddressValue } from "@/components/address/address-input";
import type { DeliverySlot, ReceiveMethod } from "../../dto/portal";
import { IntakeSection, Segment } from "../intake-section";

const NOTE_MAX = 300;
/** Giờ hẹn lấy: mỗi 30 phút trong giờ mở cửa (07:30 – 19:00) */
export const PICKUP_TIMES = Array.from({ length: 24 }, (_, i) => {
  const m = 7 * 60 + 30 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`;
});
/** Đổi "16:30" thành 16.5 để so với giờ hiện tại */
export const timeValue = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;

/** Khách chọn nhận tại quầy hoặc giao tận nơi (nhập địa chỉ theo cấp hành chính) và thời gian muốn nhận. */
export function DeliverySection({
  method,
  onMethod,
  address,
  onAddress,
  slot,
  onSlot,
  time,
  onTime,
  disabledTimes = [],
  todayClosed = false,
  note,
  onNote,
}: {
  method: ReceiveMethod;
  onMethod: (m: ReceiveMethod) => void;
  address: AddressValue;
  onAddress: (v: AddressValue) => void;
  slot: DeliverySlot;
  onSlot: (s: DeliverySlot) => void;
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
      step="4"
      title="Nhận hàng"
      subtitle=""
    >
      <Segment
        label="Hình thức nhận hàng"
        value={method}
        onChange={onMethod}
        options={[
          { value: "pickup", label: "Nhận tại quầy", icon: <Store className="size-4" /> },
          { value: "ship", label: "Giao tận nơi", icon: <Truck className="size-4" /> },
        ]}
      />

      <div className="mt-4">
        {method === "pickup" ? (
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
        ) : (
          <AddressInput label="Địa chỉ giao hàng" required value={address} onChange={onAddress} />
        )}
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
            { value: "tomorrow", label: "Hẹn ngày mai" },
          ]}
        />
        <label htmlFor="pickup-time" className="mt-3 mb-1.5 block text-sm font-medium">Giờ hẹn lấy</label>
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
