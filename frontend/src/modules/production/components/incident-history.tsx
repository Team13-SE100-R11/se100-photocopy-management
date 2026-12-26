"use client";

import { useState } from "react";
import { Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Incident } from "../dto";

export function IncidentHistory({
  incidents,
  onResolve,
  askResolution,
}: {
  incidents: Incident[];
  onResolve: (id: string, resolution?: string) => void;
  /** Bắt buộc ghi kết quả xử lý trước khi đóng phiếu */
  askResolution?: boolean;
}) {
  const [closing, setClosing] = useState<string | null>(null);
  const [text, setText] = useState("");
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Wrench className="size-6 text-red-600" />
          Lịch sử sự cố gần đây
        </h2>
      </header>
      <ul className="mt-4 space-y-3">
        {incidents.map((i) => (
          <li key={i.id} className="rounded-lg bg-primary/5 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">
                  {i.printerName} - {i.title}
                </p>
                <p className="text-xs font-semibold text-primary">{i.ticketCode}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  i.status === "processing"
                    ? "bg-red-100 text-red-700"
                    : "bg-emerald-100 text-emerald-800",
                )}
              >
                {i.status === "processing" ? "Đang xử lý" : "Đã khắc phục"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{i.detail}</p>
            {i.status === "processing" && (
              <button
                type="button"
                onClick={() => (askResolution ? setClosing(i.id) : onResolve(i.id))}
                className="mt-2 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Đánh dấu đã khắc phục
              </button>
            )}
            {i.status === "processing" && closing === i.id && (
              <div className="mt-2 flex flex-wrap gap-2">
                <input autoFocus aria-label="Kết quả xử lý" value={text} onChange={(e) => setText(e.target.value)} placeholder="Kết quả xử lý (tối thiểu 5 ký tự)" className="h-9 min-w-0 flex-1 rounded-lg bg-card px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                <button type="button" disabled={text.trim().length < 5} onClick={() => { onResolve(i.id, text.trim()); setClosing(null); setText(""); }} className="h-9 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Đóng phiếu</button>
              </div>
            )}
          </li>
        ))}
        {incidents.length === 0 && (
          <li className="py-6 text-center text-sm text-muted-foreground">Chưa có sự cố nào.</li>
        )}
      </ul>
    </section>
  );
}
