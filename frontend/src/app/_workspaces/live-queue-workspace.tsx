"use client";

import { AlertTriangle, ListOrdered, Printer } from "lucide-react";
import { useState } from "react";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { Notice } from "@/components/ui-kit";
import { OrderControlList } from "@/modules/orders/components/order-control-list";
import { PendingOrders } from "@/modules/orders/components/pending-orders";
import { useOrderControls } from "@/modules/orders/components/use-order-controls";
import {
  advanceEntryAction,
  changePrinterStatusAction,
  recordOutputAction,
  reportIncidentAction,
  resolveIncidentAction,
  startEntryAction,
} from "@/modules/printers/actions";
import { DispatchPanel, PrinterFleet, QueueBoard, QueueFilters, type PriorityFilter, type SourceFilter } from "@/modules/printers/components";
import { PrinterStatusControls } from "@/modules/printers/components/printer-status-controls";
import { useLiveQueue } from "@/modules/printers/components/use-live-queue";
import { stateLabels } from "@/modules/printers/services/printer-status";
import { cannotPrint } from "@/modules/printers/services/queue-mock";
import { IncidentDialog, IncidentHistory } from "@/modules/production/components";
import { severityOptions, type IncidentReport } from "@/modules/production/dto";
import type { ActionResult } from "@/modules/reports/dto/report";

const newTicketCode = () => {
  const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(2, 10).replaceAll("-", "");
  return `SC-${day}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
};

/** Hàng đợi in trên Supabase (#86–#88): mỗi tài liệu của đơn là một lệnh in */
export function LiveQueueWorkspace() {
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const orders = useOrderControls((text, ok) => setMessage({ text, ok }));
  const queue = useLiveQueue(orders.reload);
  const { jobs, printers, incidents } = queue;
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [printerId, setPrinterId] = useState("all");
  const [priority, setPriority] = useState<PriorityFilter>("all");
  const [source, setSource] = useState<SourceFilter>("all");

  const jobOf = (id: string) => jobs.find((j) => j.id === id);
  const nameOf = (id: string) => printers.find((p) => p.id === id)?.name ?? "máy in";
  const openIncidents = incidents.filter((i) => i.status === "processing");

  /** Chạy một thao tác, báo kết quả; bỏ qua lần bấm khi thao tác trước chưa xong */
  const act = async <T,>(fn: () => Promise<ActionResult<T>>, done: (data: T) => string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    const r = await queue.run(fn);
    void orders.reload();
    setBusy(false);
    setMessage(r.ok ? { text: done(r.data), ok: true } : { text: r.error, ok: false });
    return r.ok;
  };

  const start = (entryId: string, pid: string, reason?: string) =>
    act(() => startEntryAction(entryId, pid, reason), () => `${jobOf(entryId)?.code} bắt đầu in trên ${nameOf(pid)}.`);

  const advance = (entryId: string) =>
    act(
      () => advanceEntryAction(entryId),
      ({ next, stockWarning }) =>
        `${jobOf(entryId)?.code}: ${next === "finishing" ? "đã in xong, chuyển sang gia công" : "đã hoàn tất"}.${stockWarning ? ` Chưa trừ được kho: ${stockWarning}` : ""}`,
    );

  const report = async (v: IncidentReport) => {
    const ok = await act(
      () => reportIncidentAction(v),
      ({ interrupted, moved }) =>
        `Đã lập phiếu ${v.ticketCode} cho ${nameOf(v.printerId)}.` +
        (moved.length ? ` Đã chuyển ${moved.join(", ")}.` : "") +
        (interrupted > moved.length ? ` ${interrupted - moved.length} lệnh chờ chọn máy ở bảng Điều phối.` : ""),
    );
    if (ok) setTicket(null);
  };

  const resolve = (id: string, resolution = "Đã khắc phục xong") => {
    const incident = incidents.find((i) => i.id === id);
    if (incident) void act(() => resolveIncidentAction(id, incident.version, resolution), () => `Đã đóng phiếu ${incident.ticketCode}.`);
  };

  // Lỗi nhẹ đã khắc phục: đóng phiếu rồi in tiếp trên chính máy đó
  const resumeOnSame = (entryId: string) => {
    const pid = jobOf(entryId)?.printerId;
    const incident = openIncidents.find((i) => i.printerId === pid);
    if (!pid || !incident) return;
    void act(
      async () => {
        const closed = await resolveIncidentAction(incident.id, incident.version, "Đã khắc phục, in tiếp trên máy cũ");
        return closed.ok ? startEntryAction(entryId, pid, "Đã khắc phục, in tiếp trên máy cũ") : closed;
      },
      () => `${jobOf(entryId)?.code} in tiếp trên ${nameOf(pid)}.`,
    );
  };

  const visible = jobs.filter(
    (j) =>
      (printerId === "all" || !j.printerId || j.printerId === printerId) &&
      (priority === "all" || (priority === "urgent") === j.urgent) &&
      (source === "all" || j.source === source),
  );

  const incidentPrinters = printers
    .filter((p) => p.state !== "error" && p.state !== "retired")
    .map((p) => {
      const mine = jobs.filter((j) => j.printerId === p.id && j.status === "printing");
      return {
        id: p.id,
        name: p.name,
        assetCode: p.assetCode,
        stateLabel: stateLabels[p.state],
        jobCount: mine.length,
        remainingPages: mine.reduce((s, j) => s + ((j.total ?? 0) - (j.printed ?? 0)) * (j.items?.[0]?.pages ?? 1), 0),
        alternatives: printers.filter((o) => o.id !== p.id && o.state === "idle" && mine.every((j) => !cannotPrint(j, o))).length,
      };
    });

  return (
    <>
      <PageHero icon={Printer} eyebrow="Vận hành chi nhánh" title="Hàng đợi in & Máy in" description="Điều phối lệnh in theo hạn giao, theo dõi máy và xử lý sự cố ngay tại xưởng.">
        <HeroChip icon={Printer}>{printers.length} máy in</HeroChip>
        <HeroChip icon={ListOrdered}>{jobs.filter((j) => j.status !== "ready").length} lệnh trong hàng đợi</HeroChip>
        <HeroChip tone={openIncidents.length ? "warn" : "success"} icon={AlertTriangle}>{openIncidents.length} sự cố đang xử lý</HeroChip>
      </PageHero>

      <QueueFilters
        printers={printers}
        printerId={printerId}
        onPrinterChange={setPrinterId}
        priority={priority}
        onPriorityChange={setPriority}
        source={source}
        onSourceChange={setSource}
        onReportIncident={() => setTicket(newTicketCode())}
      />

      {queue.error && <Notice tone="error">{queue.error}</Notice>}
      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}
      {queue.loading && <p className="text-sm text-muted-foreground">Đang tải hàng đợi…</p>}

      <PendingOrders orders={orders.orders} busy={orders.busy} onConfirm={async (code) => { if (await orders.submit(code, "confirm")) await queue.reload(); }} />

      {!queue.loading && !queue.error && <DispatchPanel jobs={jobs} printers={printers} log={queue.log} onReassign={(id, pid, reason) => void start(id, pid, reason)} onResume={resumeOnSame} />}

      <QueueBoard
        jobs={visible}
        printers={printers}
        onPush={(id, pid) => void start(id, pid)}
        onFinishPrint={(id) => void advance(id)}
        onRecordProgress={(id, completed, wasted) =>
          void act(() => recordOutputAction(id, completed, wasted, queue.entries.find((entry) => entry.id === id)?.progress), () => `${jobOf(id)?.code}: đã ghi ${completed} bản đạt và ${wasted} bản hỏng.`)
        }
        onPassKcs={(id) => void advance(id)}
      />

      <OrderControlList orders={orders.orders} busy={orders.busy} onSubmit={async (code, action, reason) => {
        const ok = await orders.submit(code, action, reason);
        if (ok) await queue.reload();
        return ok;
      }} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <PrinterFleet
          printers={printers}
          controls={(p) => (
            <PrinterStatusControls printer={p} isAdmin={queue.isAdmin} disabled={busy} onChange={(to, reason) => act(() => changePrinterStatusAction(p.id, to, reason), () => `Đã đổi trạng thái ${p.name}.`)} />
          )}
        />
        <IncidentHistory incidents={incidents} onResolve={resolve} askResolution />
      </div>

      <IncidentDialog
        open={ticket !== null}
        printers={incidentPrinters}
        ticketCode={ticket ?? ""}
        reporter={queue.me}
        people={queue.people}
        // Trong database, mọi phiếu sự cố đều dừng máy (create_print_incident)
        severities={severityOptions.filter((s) => s.id === "critical")}
        onClose={() => setTicket(null)}
        onSubmit={(v) => void report(v)}
      />
    </>
  );
}
