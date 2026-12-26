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
  onRecordProgress,
  onPassKcs,
  onHandoff,
}: {
  job: QueueJob;
  printerName?: string;
  availablePrinters: PrinterUnit[];
  onPush: (printerId: string) => void;
  onFinishPrint: () => void;
  onRecordProgress: (completed: number, wasted: number) => void;
  onPassKcs: () => void;
  /** Bỏ trống khi việc bàn giao làm ở màn hình khác */
  onHandoff?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [completedBatch, setCompletedBatch] = useState("");
  const [wastedBatch, setWastedBatch] = useState("0");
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
          {job.paused && <span className={cn(tag, "bg-amber-100 text-amber-800")}>Tạm dừng</span>}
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
        {job.waitMinutes != null && (
          <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground">
            {job.waitMinutes === 0 ? "Đến lượt" : `Chờ khoảng ${job.waitMinutes} phút`}
          </span>
        )}
      </p>
      {job.reprintReason && <p className="mt-1 text-xs text-muted-foreground">Lý do in lại: {job.reprintReason}</p>}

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
              disabled={job.paused}
              onClick={() => setPicking((v) => !v)}
              className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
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
                    disabled={!!cannotPrint(job, p) || (!!job.suggested && !job.suggested.includes(p.id))}
                    onClick={() => {
                      setPicking(false);
                      onPush(p.id);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-card disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {cannotPrint(job, p) ?? (p.id === job.suggested?.[0] ? "Gợi ý" : p.state === "idle" ? "Rảnh" : "Đang chạy")}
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
              {(job.total ?? 0).toLocaleString("vi-VN")} {job.unit ?? "trang"}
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
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs font-medium text-muted-foreground">Bản đạt vừa in
              <input type="number" min={0} step={1} inputMode="numeric" value={completedBatch} onChange={(event) => setCompletedBatch(event.target.value)} className="mt-1 h-10 w-full rounded-lg bg-muted px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            <label className="text-xs font-medium text-muted-foreground">Bản hỏng
              <input type="number" min={0} step={1} inputMode="numeric" value={wastedBatch} onChange={(event) => setWastedBatch(event.target.value)} className="mt-1 h-10 w-full rounded-lg bg-muted px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Tổng bản hỏng: {(job.wasted ?? 0).toLocaleString("vi-VN")}</p>
          <button
            type="button"
            disabled={!Number.isInteger(Number(completedBatch)) || Number(completedBatch) < 0 || Number(completedBatch) + Number(wastedBatch) === 0 || !Number.isInteger(Number(wastedBatch)) || Number(wastedBatch) < 0 || (job.printed ?? 0) + Number(completedBatch) > (job.total ?? 0)}
            onClick={() => {
              onRecordProgress(Number(completedBatch), Number(wastedBatch));
              setCompletedBatch("");
              setWastedBatch("0");
            }}
            className="mt-2 h-9 w-full rounded-lg bg-primary/10 px-3 text-sm font-semibold text-primary hover:bg-primary/15 disabled:opacity-50"
          >
            Lưu sản lượng
          </button>
          <button
            type="button"
            disabled={(job.printed ?? 0) < (job.total ?? 0)}
            onClick={onFinishPrint}
            className="mt-3 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
          >
            {(job.printed ?? 0) < (job.total ?? 0) ? `Còn ${((job.total ?? 0) - (job.printed ?? 0)).toLocaleString("vi-VN")} bản cần in` : "Hoàn tất in →"}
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
            <span className="text-xs text-muted-foreground">{job.kcsBy && `KCS: ${job.kcsBy}`}</span>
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
          {onHandoff && <button
            type="button"
            onClick={onHandoff}
            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {job.source === "remote" ? <Truck className="size-4" /> : <Receipt className="size-4" />}
            Chuyển thu ngân / Giao
          </button>}
        </>
      )}
    </article>
  );
}
