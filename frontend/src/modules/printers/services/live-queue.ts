import type { QueueJob } from "../dto";
import type { PrinterStatus, PrinterView } from "../dto/contracts";
import type { ManagedPrinter } from "../dto/printer";
import type { QueueEntryDetail } from "../dto/queue";
import { stateOfStatus } from "./printer-status";
import { estimateWaitMinutes, sortQueue, suggestPrinters, type PrintNeeds } from "./queue-rules";

const stamp = (iso: string) => {
  const vn = new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString();
  return `${vn.slice(8, 10)}/${vn.slice(5, 7)} ${vn.slice(11, 16)}`;
};

export const needsOf = (e: QueueEntryDetail): PrintNeeds => ({ color: !!e.document?.color, a3: !!e.document && !["A4", "A5"].includes(e.document.size) });

const statusOf = Object.fromEntries(Object.entries(stateOfStatus).map(([s, state]) => [state, s])) as Record<ManagedPrinter["state"], PrinterStatus>;
export const toPrinterView = (p: ManagedPrinter): PrinterView => ({ id: p.id, code: p.code, name: p.name, status: statusOf[p.state], supportsColor: !!p.color, supportsA3: !!p.a3 });

/** Lệnh in trong database → thẻ hàng đợi, đã xếp thứ tự và kèm máy gợi ý, thời gian chờ */
export function toQueueJobs(entries: QueueEntryDetail[], printers: ManagedPrinter[]): QueueJob[] {
  const views = printers.map(toPrinterView);
  return sortQueue(entries).map((e) => {
    const d = e.document;
    const waiting = e.status === "waiting" || e.status === "assigned";
    return {
      id: e.id,
      code: e.orderCode,
      title: d?.name ?? "Đơn chưa có tài liệu",
      source: e.channel === "counter" ? "counter" : "remote",
      urgent: e.isUrgent,
      status: waiting ? "waiting" : e.status === "printing" ? "printing" : e.status === "finishing" ? "finishing" : "ready",
      customer: e.customer,
      quantityLabel: d ? `${d.pages} trang × ${d.copies} bản` : undefined,
      items: d
        ? [{ fileId: d.fileId, name: d.name, pages: d.pages, range: d.range, copies: d.copies, size: d.size, color: d.color, spec: `${d.size} • ${d.gsm}gsm • ${d.color ? "In màu" : "Trắng đen"} • ${d.sides} mặt`, finishing: d.finishing }]
        : [],
      printerId: e.printerId ?? undefined,
      progressKey: e.progress ? `${e.progress.id}:${e.progress.version}` : undefined,
      printed: e.completed,
      wasted: e.wasted,
      total: d?.copies ?? 0,
      unit: "bản",
      finishing: (d?.finishing ?? []).map((label) => ({ kind: /lò xo|keo|gáy|spiral|glue/i.test(label) ? "binding" : /plastic|cán/i.test(label) ? "laminate" : "trim", label })),
      awaitingPrinter: e.awaitingPrinter,
      paused: e.paused,
      dueAt: e.dueAt ? stamp(e.dueAt) : "",
      dueIso: e.dueAt,
      createdAt: stamp(e.enqueuedAt),
      reprint: e.isReprint,
      waitMinutes: waiting ? estimateWaitMinutes(e.id, entries, views) : null,
      suggested: waiting && d ? suggestPrinters(needsOf(e), views).map((p) => p.id) : undefined,
      summary: d ? `${e.completed.toLocaleString("vi-VN")} bản • Đã xong` : undefined,
    };
  });
}
