"use client";

import { cn } from "@/lib/utils";
import type { JobStatus, PrinterUnit, QueueJob } from "../dto";
import { JobCard } from "./job-card";

const columns: { status: JobStatus; title: string; dot: string }[] = [
  { status: "waiting", title: "Chờ duyệt file & Xếp lịch", dot: "bg-slate-500" },
  { status: "printing", title: "Đang in tại máy", dot: "bg-primary" },
  { status: "finishing", title: "Đang gia công & KCS", dot: "bg-teal-700" },
  { status: "ready", title: "Hoàn tất - Sẵn sàng giao", dot: "bg-emerald-700" },
];

/** Máy gợi ý lên đầu theo thứ tự gợi ý, các máy còn lại giữ nguyên thứ tự */
const bySuggestion = (printers: PrinterUnit[], ids: string[]) => {
  const rank = (p: PrinterUnit) => (ids.includes(p.id) ? ids.indexOf(p.id) : ids.length);
  return [...printers].sort((a, b) => rank(a) - rank(b));
};

export function QueueBoard({
  jobs,
  printers,
  onPush,
  onFinishPrint,
  onRecordProgress,
  onPassKcs,
  onHandoff,
}: {
  jobs: QueueJob[];
  printers: PrinterUnit[];
  onPush: (jobId: string, printerId: string) => void;
  onFinishPrint: (jobId: string) => void;
  onRecordProgress: (jobId: string, completed: number, wasted: number) => void;
  onPassKcs: (jobId: string) => void;
  onHandoff?: (jobId: string) => void;
}) {
  const usable = printers.filter((p) => p.state === "idle" || p.state === "running");
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {columns.map((col) => {
        const items = jobs.filter((j) => j.status === col.status);
        return (
          <section
            key={col.status}
            aria-label={col.title}
            className="rounded-xl bg-primary/5 p-3"
          >
            <header className="mb-3 flex items-center justify-between gap-2 px-1">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <span className={cn("size-2.5 rounded-full", col.dot)} />
                {col.title}
              </h2>
              <span className="grid min-w-6 place-items-center rounded-full bg-primary/10 px-1.5 text-xs font-semibold text-primary">
                {items.length}
              </span>
            </header>
            <div className="space-y-3">
              {items.map((job) => (
                <JobCard
                  key={job.progressKey ?? job.id}
                  job={job}
                  printerName={printers.find((p) => p.id === job.printerId)?.name}
                  availablePrinters={job.suggested ? bySuggestion(usable, job.suggested) : usable}
                  onPush={(pid) => onPush(job.id, pid)}
                  onFinishPrint={() => onFinishPrint(job.id)}
                  onRecordProgress={(completed, wasted) => onRecordProgress(job.id, completed, wasted)}
                  onPassKcs={() => onPassKcs(job.id)}
                  onHandoff={onHandoff && (() => onHandoff(job.id))}
                />
              ))}
              {items.length === 0 && (
                <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                  Không có đơn nào.
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
