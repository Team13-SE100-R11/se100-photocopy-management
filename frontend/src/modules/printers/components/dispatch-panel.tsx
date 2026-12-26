"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Clock, History, PauseCircle, Printer, RotateCcw, ShieldAlert, Zap } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { dueInfo } from "../services";
import { cannotPrint } from "../services/queue-mock";
import type { DispatchAction, DispatchLogEntry, PrinterUnit, QueueJob } from "../dto";

const actionMeta: Record<DispatchAction, { label: string; cls: string; icon: typeof Printer }> = {
  reassign: { label: "Chuyển máy", cls: "bg-primary/10 text-primary", icon: ArrowRight },
  wait: { label: "Chờ máy", cls: "bg-amber-100 text-amber-800", icon: PauseCircle },
  resume: { label: "Tiếp tục máy cũ", cls: "bg-emerald-100 text-emerald-800", icon: RotateCcw },
};

const remainingOf = (j: QueueJob) => Math.max(0, (j.total ?? 0) - (j.printed ?? 0));

function JobDispatchCard({
  job,
  printers,
  failedPrinter,
  onReassign,
  onWait,
  onResume,
}: {
  job: QueueJob;
  printers: PrinterUnit[];
  failedPrinter?: PrinterUnit;
  onReassign: (jobId: string, printerId: string, reason: string) => void;
  /** Bỏ trống khi lệnh tự chuyển sang chờ máy lúc có sự cố */
  onWait?: (jobId: string, reason: string) => void;
  onResume: (jobId: string) => void;
}) {
  const ready = printers.filter((p) => p.state === "idle" && !cannotPrint(job, p));
  const busy = printers.filter((p) => p.state === "running" && p.id !== job.printerId);
  const [pick, setPick] = useState<string | null>(ready[0]?.id ?? null);
  const [reason, setReason] = useState(failedPrinter ? `Máy ${failedPrinter.name} lỗi: ${failedPrinter.note}` : "Chờ máy thay thế");
  const remaining = remainingOf(job);
  const total = job.total ?? 0;
  const printedPct = total ? Math.round(((job.printed ?? 0) / total) * 100) : 0;
  const reasonOk = reason.trim().length >= 5;
  // Chọn lại máy rảnh khi danh sách máy thay đổi (máy cũ không còn rảnh)
  const effectivePick = pick && ready.some((p) => p.id === pick) ? pick : (ready[0]?.id ?? null);

  return (
    <li className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-red-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-primary">{job.code}</span>
            {job.urgent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700"><Zap className="size-3" />Gấp</span>
            )}
            {job.awaitingPrinter ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"><PauseCircle className="size-3" />Đang chờ máy</span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700"><AlertTriangle className="size-3" />Gián đoạn</span>
            )}
          </p>
          <h3 className="mt-1 text-sm leading-snug font-semibold">{job.title}</h3>
          <p className="text-xs text-muted-foreground">
            {job.customer ?? "Khách"} • {job.source === "remote" ? "Online" : "Tại quầy"}
            {failedPrinter && <> • Máy lỗi: <b className="text-red-700">{failedPrinter.name}</b></>}
          </p>
        </div>
        <div className="text-right text-xs">
          {(() => {
            const d = dueInfo(job);
            return (
              <p className={cn("mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", d.level === "late" ? "bg-red-100 text-red-700" : d.level === "soon" ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground")}>
                <Clock className="size-3" />
                Hạn giao {d.time}
                {d.level === "late" ? " • Trễ hạn" : d.level === "soon" ? ` • Còn ${d.mins} phút` : ""}
              </p>
            );
          })()}
          <p className="text-muted-foreground">Còn phải in</p>
          <p className="text-2xl font-extrabold tracking-tight text-red-600 tabular-nums">{remaining.toLocaleString("vi-VN")}</p>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="bg-primary" style={{ width: `${printedPct}%` }} />
        </div>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
          <ShieldAlert className="size-3.5" />
          Đã in đạt {(job.printed ?? 0).toLocaleString("vi-VN")}/{total.toLocaleString("vi-VN")} ({printedPct}%). Máy mới in tiếp phần còn lại, không in trùng trang đã in.
        </p>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Chọn máy thay thế</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ready.map((p, i) => (
            <label
              key={p.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 transition-all",
                effectivePick === p.id ? "bg-primary/10 ring-2 ring-primary" : "bg-muted/50 ring-foreground/8 hover:bg-primary/5",
              )}
            >
              <input type="radio" name={`pick-${job.id}`} checked={effectivePick === p.id} onChange={() => setPick(p.id)} className="size-4 accent-[var(--primary)]" />
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-200 text-emerald-800"><Printer className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{p.note}</span>
              </span>
              {i === 0 && <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Gợi ý</span>}
            </label>
          ))}
          {busy.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 opacity-70 ring-1 ring-foreground/8" aria-disabled>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Printer className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground">Đang chạy {p.currentJobCode}</span>
              </span>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Đang bận</span>
            </div>
          ))}
        </div>
        {ready.length === 0 && (
          <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {job.awaitingPrinter
              ? "Chưa có máy rảnh để thay thế. Lệnh đang chờ máy ở đầu hàng đợi và được ưu tiên khi có máy rảnh, có nguy cơ trễ hạn giao."
              : 'Không có máy rảnh để thay thế. Chuyển đơn sang "Chờ máy": đơn giữ ở đầu hàng đợi và được ưu tiên khi có máy rảnh, có nguy cơ trễ hạn giao.'}
          </p>
        )}
      </fieldset>

      <div className="mt-3">
        <label htmlFor={`reason-${job.id}`} className="mb-1 block text-xs font-semibold text-muted-foreground">Lý do điều phối</label>
        <input
          id={`reason-${job.id}`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-10 w-full rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!effectivePick || !reasonOk}
          onClick={() => effectivePick && onReassign(job.id, effectivePick, reason.trim())}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-all disabled:opacity-50 disabled:shadow-none"
        >
          <ArrowRight className="size-4" />
          Chuyển sang máy đã chọn
        </button>
        {onWait && !job.awaitingPrinter && (
          <button
            type="button"
            disabled={!reasonOk}
            onClick={() => onWait(job.id, reason.trim())}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber-100 px-4 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-200 disabled:opacity-50"
          >
            <PauseCircle className="size-4" />
            Chờ máy
          </button>
        )}
        {failedPrinter && (
          <button
            type="button"
            onClick={() => onResume(job.id)}
            title="Dùng khi lỗi nhẹ đã khắc phục xong"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-100 px-4 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-200"
          >
            <RotateCcw className="size-4" />
            Đã khắc phục, tiếp tục máy cũ
          </button>
        )}
      </div>
    </li>
  );
}

/** Điều phối khi máy lỗi: nhân viên chọn máy thay thế, cho đơn chờ máy hoặc tiếp tục máy cũ; mọi thao tác ghi nhật ký. */
export function DispatchPanel({
  jobs,
  printers,
  log,
  onReassign,
  onWait,
  onResume,
}: {
  jobs: QueueJob[];
  printers: PrinterUnit[];
  log: DispatchLogEntry[];
  onReassign: (jobId: string, printerId: string, reason: string) => void;
  /** Bỏ trống khi lệnh tự chuyển sang chờ máy lúc có sự cố */
  onWait?: (jobId: string, reason: string) => void;
  onResume: (jobId: string) => void;
}) {
  const failedOf = (j: QueueJob) => printers.find((p) => p.id === j.printerId && p.state === "error");
  const affected = jobs.filter((j) => (j.status === "printing" && failedOf(j)) || j.awaitingPrinter);
  const failedCount = printers.filter((p) => p.state === "error").length;

  if (!affected.length && !log.length) {
    return (
      <section className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
        <CheckCircle2 className="size-5 shrink-0" />
        Không có lệnh in nào bị gián đoạn. Khi máy báo lỗi, các lệnh bị ảnh hưởng sẽ hiện ở đây để bạn chọn máy thay thế.
        {failedCount > 0 && <span className="text-emerald-800/80"> ({failedCount} máy đang lỗi nhưng không có lệnh gắn với máy đó.)</span>}
      </section>
    );
  }

  return (
    <section className="space-y-4" aria-label="Điều phối khi máy lỗi">
      {affected.length > 0 && (
        <div className="rounded-2xl bg-red-50 p-5 ring-1 ring-red-200">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-red-600 text-white"><AlertTriangle className="size-6" /></span>
              <div>
                <h2 className="text-lg font-bold text-red-800">Điều phối khi máy lỗi</h2>
                <p className="text-sm text-red-900/80">{affected.length} lệnh in cần xử lý ngay để không trễ hạn giao.</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-red-800 ring-1 ring-red-200"><Clock className="size-3.5" />Cảnh báo khi còn ≤ 15 phút so với hạn giao</span>
          </header>
          <ul className="mt-4 space-y-3">
            {affected.map((j) => (
              <JobDispatchCard key={j.id} job={j} printers={printers} failedPrinter={failedOf(j)} onReassign={onReassign} onWait={onWait} onResume={onResume} />
            ))}
          </ul>
        </div>
      )}

      {log.length > 0 && (
        <div className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><History className="size-5 text-primary" />Nhật ký điều phối</h2>
          <ol className="mt-3 space-y-2">
            {log.map((l) => {
              const m = actionMeta[l.action];
              return (
                <li key={l.id} className="flex gap-3 rounded-xl bg-muted/50 p-3 text-sm">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", m.cls)}><m.icon className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span className="text-primary">{l.jobCode}</span> • {m.label}
                      {l.fromPrinter && <> từ <b>{l.fromPrinter}</b></>}
                      {l.toPrinter && <> sang <b>{l.toPrinter}</b></>}
                    </p>
                    <p className="text-xs text-muted-foreground">Còn {l.remaining.toLocaleString("vi-VN")} bản • {l.reason}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground/80 tabular-nums">{l.time} • {l.actor}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
