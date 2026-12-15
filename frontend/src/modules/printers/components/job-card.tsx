"use client";

import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Layers,
  Printer,
  Receipt,
  Scissors,
  Truck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { cannotPrint } from "../services/queue-mock";
import { dueInfo } from "../services";
import { OrderItems } from "@/modules/orders/components/order-items";
import { cn } from "@/lib/utils";
import type { FinishingKind, PrinterUnit, QueueJob } from "../dto";

const finishingIcon: Record<FinishingKind, LucideIcon> = {
  laminate: Layers,
  binding: BookOpen,
  trim: Scissors,
};

const tag = "rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

export function JobCard({
  job,
  printerName,
  availablePrinters,
  onPush,
  onFinishPrint,
  onPassKcs,
  onHandoff,
}: {
  job: QueueJob;
  printerName?: string;
  availablePrinters: PrinterUnit[];
  onPush: (printerId: string) => void;
  onFinishPrint: () => void;
  onPassKcs: () => void;
  onHandoff: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const pct = job.total ? Math.round(((job.printed ?? 0) / job.total) * 100) : 0;

  return (
    <article className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-primary">{job.code}</span>
        <div className="flex gap-1.5">
          {job.urgent && (
            <span className={cn(tag, "inline-flex items-center gap-1 bg-red-100 text-red-700")}>
              <Zap className="size-3" />
              Gấp
            </span>
          )}
          {job.awaitingPrinter && (
            <span className={cn(tag, "bg-amber-100 text-amber-800")}>Chờ máy</span>
          )}
          {job.status === "ready" ? (
            <span className={cn(tag, "inline-flex items-center gap-1 bg-emerald-100 text-emerald-800")}>
              <CheckCircle2 className="size-3" />
              Xong
            </span>
          ) : (
            <span className={cn(tag, "bg-primary/10 text-primary")}>
              {job.source === "remote" ? "Online" : "Tại quầy"}
            </span>
          )}
        </div>
      </div>

      <h3 className="mt-2 leading-snug font-semibold">{job.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
        {job.reprint && <span className={cn(tag, "bg-orange-100 text-orange-800")}>In lại • Ưu tiên đầu hàng đợi</span>}
        {(() => {
          const d = dueInfo(job);
          return (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", d.level === "late" ? "bg-red-100 text-red-700" : d.level === "soon" ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground")}>
              <Clock className="size-3" />
              Hạn giao {d.time}
              {job.status !== "ready" && d.level === "late" && " • Trễ hạn"}
              {job.status !== "ready" && d.level === "soon" && ` • Còn ${d.mins} phút`}
            </span>
          );
        })()}
      </p>

      {job.status === "waiting" && (
        <>
          {/* Thẻ chỉ hiện mã, hạn và mức gấp; số trang, giấy, khách xem khi mở Chi tiết */}
          <div className="mt-3 flex items-start justify-between gap-2">
            <details className="group min-w-0 flex-1 text-sm">
              <summary className="cursor-pointer list-none py-2 text-xs font-medium text-muted-foreground hover:text-foreground">
                <span className="group-open:hidden">{job.items && job.items.length > 1 ? `${job.items.length} tài liệu` : "Chi tiết"} ▾</span>
                <span className="hidden group-open:inline">Thu gọn ▴</span>
              </summary>
              {job.items?.length ? (
                <div className="space-y-2">
                  <OrderItems items={job.items} />
                  <p className="text-xs text-muted-foreground">Khách: {job.customer}</p>
                </div>
              ) : (
              <ul className="space-y-1 text-muted-foreground">
                <li className="flex items-center gap-2"><FileText className="size-4 shrink-0" />{job.quantityLabel}</li>
                <li className="flex items-center gap-2"><ImageIcon className="size-4 shrink-0" />{job.paperLabel}</li>
                <li className="text-xs">Khách: {job.customer}</li>
              </ul>
              )}
            </details>
            <button
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking((v) => !v)}
              className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Đẩy vào máy
            </button>
          </div>
          {picking && (
            <ul className="mt-2 space-y-1 rounded-lg bg-primary/5 p-1.5" aria-label="Chọn máy in">
              {availablePrinters.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!!cannotPrint(job, p)}
                    onClick={() => {
                      setPicking(false);
                      onPush(p.id);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-card disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {cannotPrint(job, p) ?? (p.state === "idle" ? "Rảnh" : "Đang chạy")}
                    </span>
                  </button>
                </li>
              ))}
              {availablePrinters.length === 0 && (
                <li className="px-2.5 py-2 text-sm text-muted-foreground">
                  Không có máy khả dụng.
                </li>
              )}
            </ul>
          )}
        </>
      )}

      {job.status === "printing" && (
        <>
          {job.items && job.items.length > 0 && <div className="mt-3"><OrderItems items={job.items} /></div>}
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm">
            <Printer className="size-4 text-primary" />
            {printerName}
          </div>
          <div className="mt-3 flex justify-between text-xs">
            <span>
              Tiến độ: {(job.printed ?? 0).toLocaleString("vi-VN")} /{" "}
              {(job.total ?? 0).toLocaleString("vi-VN")} trang
            </span>
            <span className="font-semibold text-primary">{pct}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={`Tiến độ ${job.code}`}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <button
            type="button"
            onClick={onFinishPrint}
            className="mt-3 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Hoàn tất in →
          </button>
        </>
      )}

      {job.status === "finishing" && (
        <>
          <ul className="mt-3 space-y-2">
            {job.finishing.map((f) => {
              const Icon = finishingIcon[f.kind];
              return (
                <li
                  key={f.label}
                  className="flex w-fit items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                >
                  <Icon className="size-3.5" />
                  {f.label}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">KCS: {job.kcsBy}</span>
            <button
              type="button"
              onClick={onPassKcs}
              className="rounded-md bg-emerald-100 px-3 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Đạt KCS
            </button>
          </div>
        </>
      )}

      {job.status === "ready" && (
        <>
          <p className="mt-2 text-sm text-muted-foreground">{job.summary}</p>
          <button
            type="button"
            onClick={onHandoff}
            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {job.source === "remote" ? <Truck className="size-4" /> : <Receipt className="size-4" />}
            Chuyển thu ngân / Giao
          </button>
        </>
      )}
    </article>
  );
}
