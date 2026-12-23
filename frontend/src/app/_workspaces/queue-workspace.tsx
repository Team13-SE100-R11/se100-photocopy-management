"use client";

import { cannotPrint } from "@/modules/printers/services/queue-mock";
import { AlertTriangle, Ban, CheckCircle2, ListOrdered, PauseCircle, PlayCircle, Printer } from "lucide-react";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isLive } from "@/lib/mock-config";
import {
  DispatchPanel,
  PrinterFleet,
  QueueBoard,
  QueueFilters,
  type PriorityFilter,
  type SourceFilter,
} from "@/modules/printers/components";
import type { DispatchLogEntry, PrinterUnit, QueueJob } from "@/modules/printers/dto";
import { compareQueue, initialJobs, initialPrinters } from "@/modules/printers/services";
import { deductSupplyForPrintAction } from "@/modules/inventory/actions";
import { buildPrintDeductionKey, pagesToReams } from "@/modules/inventory/services";
import { transitionOrderAction } from "@/modules/orders/actions";
import { PendingOrders } from "@/modules/orders/components/pending-orders";
import { orderRepository } from "@/modules/orders/repositories";
import { canCancelOrder, canPauseOrder, type TrackedOrder } from "@/modules/orders/services";
import { IncidentDialog, IncidentHistory } from "@/modules/production/components";
import type { Incident, IncidentPrinterOption, IncidentReport } from "@/modules/production/dto";
import { initialIncidents, nextTicketCode } from "@/modules/production/services";
import { isOrderAbandoned } from "@/modules/delivery/services";
import { loadProductionSnapshot, saveProductionSnapshot } from "@/modules/production/services/production-store";

/** Máy đang chạy đơn nào thì trả về máy về trạng thái rảnh khi đơn kết thúc */
function releasePrinter(printers: PrinterUnit[], job: QueueJob): PrinterUnit[] {
  return printers.map((p) =>
    p.id === job.printerId && p.state === "running" && p.currentJobCode === job.code
      ? { ...p, state: "idle", currentJobCode: undefined, note: "Sẵn sàng" }
      : p,
  );
}

/** Định dạng ISO timestamptz thành "dd/MM HH:mm" theo giờ Việt Nam */
function formatDueStamp(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const pickPart = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${pickPart("day")}/${pickPart("month")} ${pickPart("hour")}:${pickPart("minute")}`;
}

/** Đơn khách đặt online thành lệnh chờ in trong hàng đợi */
function toJob(o: TrackedOrder): QueueJob {
  const at = o.times?.[0] ?? "";
  const reprintTotal = o.reprint && !/\d+\D+\d+/.test(o.quantityLabel ?? "")
    ? Number(/^\s*(\d+)/.exec(o.quantityLabel ?? "")?.[1] ?? 1)
    : undefined;
  const itemTotal = o.items?.reduce((n, i) => n + i.pages * i.copies, 0);
  // Ưu tiên dueAt chuẩn ISO (#173); fallback sang phân tích chuỗi eta với đơn cũ
  const isoDue = formatDueStamp(o.dueAt);
  const [d, m] = at.split(" ")[0]?.split("/").map(Number) ?? [];
  const next = new Date(new Date().getFullYear(), (m ?? 1) - 1, (d ?? 1) + (o.eta.startsWith("Ngày mai") ? 1 : 0));
  const pad = (n: number) => String(n).padStart(2, "0");
  const fallbackDue = `${pad(next.getDate())}/${pad(next.getMonth() + 1)} ${/\d{2}:\d{2}/.exec(o.eta)?.[0] ?? (o.eta.startsWith("Ngày mai") ? "12:00" : "19:00")}`;
  const due = isoDue ?? (at ? fallbackDue : "");
  return {
    id: `web-${o.code}`,
    code: o.code,
    title: o.title,
    source: o.source ?? "remote",
    urgent: false,
    reprint: o.reprint,
    reprintReason: o.reprintReason,
    total: reprintTotal ?? itemTotal,
    status: "waiting",
    customer: o.customer,
    quantityLabel: o.quantityLabel,
    paperLabel: o.paperLabel,
    items: o.items,
    printed: 0,
    finishing: (o.finishing ?? []).map((label) => ({
      kind: /lò xo|keo|gáy/i.test(label) ? "binding" : /plastic/i.test(label) ? "laminate" : "trim",
      label,
    })),
    createdAt: at,
    dueAt: due,
  };
}

export function QueueWorkspace() {
  const liveOrdersEnabled = isLive("orders");
  const [snapshot] = useState(() => loadProductionSnapshot({ jobs: initialJobs, printers: initialPrinters, incidents: initialIncidents, dispatchLog: [] }));
  const [localJobs, setLocalJobs] = useState(snapshot.jobs);
  const [dropped, setDropped] = useState<string[]>([]);
  const [liveOrders, setLiveOrders] = useState<TrackedOrder[]>([]);
  const [orderAction, setOrderAction] = useState<{ code: string; type: "pause" | "cancel" } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Đơn khách đặt online (chưa in) hiện trong hàng đợi ngay, không cần tải lại trang
  const saved = useSyncExternalStore(
    orderRepository.subscribe,
    orderRepository.getSavedSnapshot,
    orderRepository.getServerSavedSnapshot,
  );

  useEffect(() => {
    if (!liveOrdersEnabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/orders?limit=100");
        if (!res.ok) return;
        const body = (await res.json().catch(() => null)) as { orders?: TrackedOrder[] } | null;
        if (!cancelled && Array.isArray(body?.orders)) {
          setLiveOrders(body.orders);
        }
      } catch {
        /* giữ danh sách rỗng nếu không gọi được API */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liveOrdersEnabled]);

  const activeSource = liveOrdersEnabled ? liveOrders : saved;
  const jobs: QueueJob[] = [
    // Đơn chờ kiểm tra bản quyền chưa được in (#121). Đơn cần đặt cọc chỉ vào hàng đợi khi nhân viên đã xác nhận nhận cọc; bỏ qua đơn đã hủy/tạm dừng
    ...activeSource
      .filter(
        (o) =>
          o.step < 3 &&
          o.dbStatus !== "cancelled" &&
          // Đơn thật phải được xác nhận mới vào hàng đợi (#200)
          o.dbStatus !== "pending" &&
          o.dbStatus !== "quoted" &&
          !o.isPaused &&
          (!o.deposit || o.depositState === "confirmed") &&
          (!o.copyright || o.copyright === "allowed") &&
          !isOrderAbandoned(o.code) &&
          !dropped.includes(o.code) &&
          !localJobs.some((j) => j.code === o.code),
      )
      .map(toJob),
    ...localJobs,
  ];
  const setJobs = (fn: (js: QueueJob[]) => QueueJob[]) => {
    const next = fn(jobs);
    setDropped((d) => [...d, ...jobs.filter((j) => !next.some((n) => n.code === j.code)).map((j) => j.code)]);
    setLocalJobs(next);
  };
  const [printers, setPrinters] = useState(snapshot.printers);
  const [incidents, setIncidents] = useState<Incident[]>(snapshot.incidents);
  const [printerId, setPrinterId] = useState("all");
  const [priority, setPriority] = useState<PriorityFilter>("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dispatchLog, setDispatchLog] = useState<DispatchLogEntry[]>(snapshot.dispatchLog);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => saveProductionSnapshot({ jobs: localJobs, printers, incidents, dispatchLog }), [localJobs, printers, incidents, dispatchLog]);

  const visible = useMemo(
    () =>
      [...jobs].sort(compareQueue).filter(
        (j) =>
          (printerId === "all" || !j.printerId || j.printerId === printerId) &&
          (priority === "all" || (priority === "urgent") === j.urgent) &&
          (source === "all" || j.source === source),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localJobs, saved, liveOrders, dropped, printerId, priority, source],
  );

  const update = (id: string, patch: Partial<QueueJob>) =>
    setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  const push = (jobId: string, pid: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const total = job.total ?? parsePages(job.quantityLabel);
    update(jobId, { status: "printing", printerId: pid, printed: 0, total });
    if (job.source === "remote") orderRepository.updateStep(job.code, 3);
    setPrinters((ps) =>
      ps.map((p) =>
        p.id === pid && p.state === "idle"
          ? { ...p, state: "running", currentJobCode: job.code }
          : p,
      ),
    );
    setMessage(`${job.code} đã được đẩy vào ${printers.find((p) => p.id === pid)?.name}.`);
  };

  const finishPrint = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job || (job.printed ?? 0) < (job.total ?? 0)) return;
    setPrinters((ps) => releasePrinter(ps, job));
    if (job.source === "remote" && !job.finishing.length) orderRepository.updateStep(job.code, 4);
    update(jobId, {
      status: job.finishing.length ? "finishing" : "ready",
      printed: job.total,
      kcsBy: job.finishing.length ? "Chưa phân công" : undefined,
      summary: job.finishing.length ? undefined : (job.quantityLabel ?? "Đã in xong"),
    });
    // Móc trừ kho tự động theo định mức giấy khi phân hệ inventory bật Supabase (#109)
    if (isLive("inventory")) {
      const isA3 = /A3/i.test(job.paperLabel ?? "");
      const supplyCode = isA3 ? "VT-A3-IK70" : "VT-A4-DA80";
      const sides: 1 | 2 = /1 mặt/i.test(job.paperLabel ?? "") ? 1 : 2;
      const reams = pagesToReams(job.total ?? 1, sides);
      void deductSupplyForPrintAction({
        supplyCode,
        quantity: reams,
        movementType: "print_out",
        idempotencyKey: buildPrintDeductionKey(job.code, supplyCode, "finish"),
        note: `Trừ giấy tự động cho lệnh ${job.code}`,
      }).then((res) => {
        if (res.ok) {
          setMessage(
            `${job.code} đã in xong. Đã trừ ${reams} ram ${supplyCode} (tồn còn ${res.data.qty_after}).`,
          );
        } else {
          setMessage(`${job.code} đã in xong (chưa trừ kho tự động: ${res.error}).`);
        }
      });
    }
  };

  const recordProgress = (jobId: string, completed: number, wasted: number) => {
    const job = jobs.find((candidate) => candidate.id === jobId);
    if (!job || job.status !== "printing" || !Number.isInteger(completed) || completed < 1 || !Number.isInteger(wasted) || wasted < 0) return;
    const total = job.total ?? 0;
    const currentCompleted = job.printed ?? 0;
    if (currentCompleted + completed > total) {
      setMessage("Số bản đạt không thể vượt quá kế hoạch " + total.toLocaleString("vi-VN") + " bản.");
      return;
    }
    update(job.id, { printed: currentCompleted + completed, wasted: (job.wasted ?? 0) + wasted });
    setMessage(job.code + ": đã ghi " + completed.toLocaleString("vi-VN") + " bản đạt và " + wasted.toLocaleString("vi-VN") + " bản hỏng.");
  };

  const stateLabel = (p: PrinterUnit) =>
    p.state === "running"
      ? "Đang in"
      : p.state === "error"
        ? `Đang gặp sự cố: ${p.note}`
        : p.state === "idle"
          ? "Sẵn sàng"
          : p.state === "paused"
            ? "Tạm dừng"
            : p.state === "maintenance"
              ? "Đang bảo trì"
              : "Ngừng hoạt động";

  const incidentPrinters: IncidentPrinterOption[] = printers.map((p) => {
    const mine = jobs.filter((j) => j.printerId === p.id && j.status === "printing");
    return {
      id: p.id,
      name: p.name,
      assetCode: p.assetCode,
      stateLabel: stateLabel(p),
      jobCount: mine.length,
      remainingPages: mine.reduce((s, j) => s + Math.max(0, (j.total ?? 0) - (j.printed ?? 0)), 0),
      alternatives: printers.filter((o) => o.id !== p.id && o.state === "idle").length,
    };
  });

  const reportIncident = (v: IncidentReport) => {
    const printer = printers.find((p) => p.id === v.printerId);
    if (!printer) return;
    const stopped = v.severity === "critical";
    const affected = jobs.filter((j) => j.printerId === printer.id && j.status === "printing");

    setIncidents((is) => [
      {
        id: `i${Date.now()}`,
        ticketCode: v.ticketCode,
        printerId: printer.id,
        printerName: printer.name,
        title: v.type,
        severity: v.severity,
        detail: `${v.description || "Chưa có mô tả"} • Giao ${v.technician} • Vừa xong`,
        status: "processing",
      },
      ...is,
    ]);
    if (stopped && affected.length) {
      setLocalJobs((current) => current.map((job) => affected.some((item) => item.id === job.id)
        ? { ...job, status: "waiting", awaitingPrinter: true }
        : job));
    }
    setPrinters((ps) =>
      ps.map((p) => {
        if (p.id === printer.id && stopped) {
          return { ...p, state: "error", note: v.type, currentJobCode: undefined };
        }
        return p;
      }),
    );
    setDialogOpen(false);
    // Có chọn "Chuyển đơn sang máy khác": tự chuyển sang máy đang rảnh, lý do điền sẵn; hết máy rảnh thì để bảng Điều phối xử lý
    if (stopped && v.failover && affected.length) {
      const idle = printers.filter((p) => p.id !== printer.id && p.state === "idle");
      const used = new Set<string>();
      const moved: { job: QueueJob; target: PrinterUnit }[] = [];
      affected.forEach((j) => {
        const target = idle.find((p) => !used.has(p.id) && !cannotPrint(j, p));
        if (!target) return;
        used.add(target.id);
        update(j.id, { printerId: target.id, awaitingPrinter: false });
        setPrinters((ps) => ps.map((p) => (p.id === target.id ? { ...p, state: "running", currentJobCode: j.code } : p)));
        logDispatch({ jobCode: j.code, action: "reassign", fromPrinter: printer.name, toPrinter: target.name, remaining: Math.max(0, (j.total ?? 0) - (j.printed ?? 0)), reason: `Máy ${printer.name} lỗi: ${v.type}` });
        moved.push({ job: j, target });
      });
      const left = affected.length - moved.length;
      setMessage(
        `Đã lập phiếu ${v.ticketCode} cho ${printer.name}` +
          (moved.length ? `. Đã tự chuyển ${moved.map(({ job, target }) => `${job.code} → ${target.name}`).join(", ")}` : "") +
          (left ? `. ${left} lệnh chưa có máy rảnh, xử lý ở bảng Điều phối.` : "."),
      );
      return;
    }
    setMessage(
      `Đã lập phiếu ${v.ticketCode} cho ${printer.name}` +
        (stopped && affected.length
          ? `. ${affected.length} lệnh in bị gián đoạn, chọn máy thay thế ở bảng Điều phối bên dưới.`
          : "."),
    );
  };

  const resolveIncident = (id: string) => {
    const inc = incidents.find((i) => i.id === id);
    if (!inc) return;
    const next = incidents.map((i) =>
      i.id === id
        ? { ...i, status: "resolved" as const, detail: `Đã khắc phục • Vừa xong` }
        : i,
    );
    setIncidents(next);
    const stillBroken = next.some((i) => i.printerId === inc.printerId && i.status === "processing");
    if (!stillBroken) {
      setPrinters((ps) =>
        ps.map((p) =>
          p.id === inc.printerId && p.state === "error"
            ? { ...p, state: "idle", note: "Sẵn sàng" }
            : p,
        ),
      );
    }
  };

  const stamp = () => new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const logDispatch = (e: Omit<DispatchLogEntry, "id" | "time" | "actor">) =>
    setDispatchLog((l) => [{ ...e, id: `d${Date.now()}${l.length}`, time: stamp(), actor: "Nhân viên quầy" }, ...l]);

  const reassign = (jobId: string, pid: string, reason: string) => {
    const job = jobs.find((j) => j.id === jobId);
    const target = printers.find((p) => p.id === pid);
    if (!job || !target) return;
    const from = printers.find((p) => p.id === job.printerId)?.name;
    const remaining = Math.max(0, (job.total ?? 0) - (job.printed ?? 0));
    update(jobId, { status: "printing", printerId: pid, awaitingPrinter: false });
    setPrinters((ps) => ps.map((p) => (p.id === pid && p.state === "idle" ? { ...p, state: "running", currentJobCode: job.code } : p)));
    logDispatch({ jobCode: job.code, action: "reassign", fromPrinter: from, toPrinter: target.name, remaining, reason });
    setMessage(`${job.code} đã chuyển sang ${target.name}, còn ${remaining.toLocaleString("vi-VN")} bản cần in (không in trùng phần đã in).`);
  };

  // Không có máy thay thế: giữ đơn ở đầu hàng đợi với trạng thái Chờ máy
  const waitForPrinter = (jobId: string, reason: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const from = printers.find((p) => p.id === job.printerId)?.name;
    const remaining = Math.max(0, (job.total ?? 0) - (job.printed ?? 0));
    const held: QueueJob = { ...job, status: "waiting", printerId: undefined, awaitingPrinter: true, urgent: true };
    setJobs((js) => [held, ...js.filter((j) => j.id !== jobId)]);
    logDispatch({ jobCode: job.code, action: "wait", fromPrinter: from, remaining, reason });
    setMessage(`${job.code} chuyển sang Chờ máy, giữ ở đầu hàng đợi. Có nguy cơ trễ hạn giao, hãy báo khách.`);
  };

  // Lỗi nhẹ đã khắc phục: tiếp tục trên máy cũ
  const resumeOnSame = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    const printer = printers.find((p) => p.id === job?.printerId);
    if (!job || !printer) return;
    incidents.filter((i) => i.printerId === printer.id && i.status === "processing").forEach((i) => resolveIncident(i.id));
    setPrinters((ps) => ps.map((p) => (p.id === printer.id ? { ...p, state: "running", note: "", currentJobCode: job.code } : p)));
    logDispatch({ jobCode: job.code, action: "resume", fromPrinter: printer.name, remaining: Math.max(0, (job.total ?? 0) - (job.printed ?? 0)), reason: "Lỗi nhẹ đã khắc phục, tiếp tục in trên máy cũ" });
    setMessage(`${job.code} tiếp tục in trên ${printer.name}.`);
  };

  const submitOrderTransition = async (code: string, action: "pause" | "resume" | "cancel" | "confirm", reason?: string) => {
    const target = liveOrders.find((o) => o.code === code);
    if (!target) return;
    setActionBusy(true);
    try {
      const res = await transitionOrderAction({
        orderCode: code,
        action,
        expectedVersion: target.version,
        reason: reason?.trim() || undefined,
      });
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      setLiveOrders((prev) =>
        prev.map((o) =>
          o.code === code
            ? {
                ...o,
                dbStatus: res.data.status as TrackedOrder["dbStatus"],
                version: res.data.version,
                isPaused: res.data.is_paused,
                pauseReason: res.data.pause_reason ?? undefined,
                cancelReason: res.data.cancel_reason ?? undefined,
              }
            : o,
        ),
      );
      setOrderAction(null);
      setActionReason("");
      setMessage(
        action === "pause"
          ? `Đã tạm dừng đơn ${code}.`
          : action === "resume"
            ? `Đã tiếp tục đơn ${code}.`
            : action === "confirm"
              ? `Đơn ${code} đã vào hàng đợi in.`
              : `Đã hủy đơn ${code}.`,
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <>
      <PageHero
        icon={Printer}
        eyebrow="Vận hành chi nhánh"
        title="Hàng đợi in & Máy in"
        description="Điều phối lệnh in theo hạn giao, theo dõi máy và xử lý sự cố ngay tại xưởng."
      >
        <HeroChip icon={Printer}>{printers.length} máy in</HeroChip>
        <HeroChip icon={ListOrdered}>{jobs.length} lệnh trong hàng đợi</HeroChip>
        <HeroChip tone={incidents.some((i) => i.status === "processing") ? "warn" : "success"} icon={AlertTriangle}>
          {incidents.filter((i) => i.status === "processing").length} sự cố đang xử lý
        </HeroChip>
      </PageHero>

      <QueueFilters
        printers={printers}
        printerId={printerId}
        onPrinterChange={setPrinterId}
        priority={priority}
        onPriorityChange={setPriority}
        source={source}
        onSourceChange={setSource}
        onReportIncident={() => setDialogOpen(true)}
      />

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="size-5" />
          {message}
        </div>
      )}

      <PendingOrders orders={liveOrders} busy={actionBusy} onConfirm={(code) => void submitOrderTransition(code, "confirm")} />

      <DispatchPanel jobs={jobs} printers={printers} log={dispatchLog} onReassign={reassign} onWait={waitForPrinter} onResume={resumeOnSame} />

      <QueueBoard
        jobs={visible}
        printers={printers}
        onPush={push}
        onFinishPrint={finishPrint}
        onRecordProgress={recordProgress}
        onPassKcs={(id) => {
          const job = jobs.find((j) => j.id === id);
          if (job?.source === "remote") orderRepository.updateStep(job.code, 4);
          update(id, {
            status: "ready",
            summary: "Đã đạt KCS • Chờ bàn giao",
          });
        }}
        onHandoff={(id) => {
          const job = jobs.find((j) => j.id === id);
          setJobs((js) => js.filter((j) => j.id !== id));
          setMessage(
            `${job?.code} đã chuyển sang ${job?.source === "remote" ? "giao nhận" : "thu ngân"}.`,
          );
        }}
      />

      {liveOrdersEnabled && liveOrders.length > 0 && (
        <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
          <h2 className="text-lg font-semibold">Điều phối đơn trực tuyến & tại quầy ({liveOrders.length})</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {liveOrders.slice(0, 15).map((o) => (
              <li key={o.code} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-primary">
                    {o.code}
                    {o.isPaused && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-sans text-xs text-amber-800">
                        Tạm dừng
                      </span>
                    )}
                    {o.dbStatus === "cancelled" && (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-sans text-xs text-red-700">
                        Đã hủy
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground">{o.customer} • {o.title}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {o.dbStatus && canPauseOrder(o.dbStatus, !!o.isPaused) && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => { setOrderAction({ code: o.code, type: "pause" }); setActionReason(""); }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <PauseCircle className="size-3.5" />
                      Tạm dừng
                    </button>
                  )}
                  {o.isPaused && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void submitOrderTransition(o.code, "resume")}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <PlayCircle className="size-3.5" />
                      Tiếp tục
                    </button>
                  )}
                  {o.dbStatus && canCancelOrder(o.dbStatus, "staff") && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => { setOrderAction({ code: o.code, type: "cancel" }); setActionReason(""); }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Ban className="size-3.5" />
                      Hủy đơn
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {orderAction && (
            <div className="mt-3 space-y-2 rounded-xl bg-muted/60 p-3 text-sm">
              <p className="font-medium">
                {orderAction.type === "pause" ? `Tạm dừng đơn ${orderAction.code}` : `Hủy đơn ${orderAction.code}`}
              </p>
              <input
                aria-label="Lý do thao tác đơn"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Nhập lý do (tối thiểu 3 ký tự)..."
                className="h-9 w-full rounded-md bg-card px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={actionBusy || actionReason.trim().length < 3}
                  onClick={() => void submitOrderTransition(orderAction.code, orderAction.type, actionReason)}
                  className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Xác nhận
                </button>
                <button
                  type="button"
                  onClick={() => { setOrderAction(null); setActionReason(""); }}
                  className="h-9 rounded-lg bg-card px-3.5 text-xs font-medium ring-1 ring-border"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <PrinterFleet printers={printers} />
        <IncidentHistory incidents={incidents} onResolve={resolveIncident} />
      </div>

      <IncidentDialog
        open={dialogOpen}
        printers={incidentPrinters}
        ticketCode={nextTicketCode(incidents)}
        onClose={() => setDialogOpen(false)}
        onSubmit={reportIncident}
      />
    </>
  );
}

/** Lấy tổng số trang in từ chuỗi "48 trang × 50 bản"; không đọc được thì mặc định 1 */
function parsePages(label?: string) {
  const m = label?.match(/(\d+)\D+(\d+)/);
  return m ? Number(m[1]) * Number(m[2]) : 1;
}
