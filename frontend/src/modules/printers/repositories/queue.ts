import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Incident, IncidentSeverity } from "@/modules/production/dto";
import type { DispatchAction } from "../dto";
import type { PrinterView } from "../dto/contracts";
import type { LiveQueue, QueueEntryDetail } from "../dto/queue";

const ENTRY_SELECT = `
  id, order_id, printer_id, status, is_reprint, is_urgent, awaiting_printer, due_at, enqueued_at, estimated_minutes, finished_at,
  print_orders ( order_code, channel, is_paused, customers ( customer_name ) ),
  print_configs (
    paper_size, print_side, color_mode, paper_gsm, page_range, selected_page_count, copies, binding_type, finishing_options,
    print_files ( id, original_name )
  )
`;

interface EntryRow {
  id: string;
  order_id: string;
  printer_id: string | null;
  status: QueueEntryDetail["status"];
  is_reprint: boolean;
  is_urgent: boolean;
  awaiting_printer: boolean;
  due_at: string | null;
  enqueued_at: string;
  estimated_minutes: number | null;
  finished_at: string | null;
  print_orders: { order_code: string; channel: string; is_paused: boolean; customers: { customer_name: string } | null };
  print_configs: {
    paper_size: string;
    print_side: string;
    color_mode: string;
    paper_gsm: number;
    page_range: string;
    selected_page_count: number;
    copies: number;
    binding_type: string;
    finishing_options: { labels?: string[] } | null;
    print_files: { id: string; original_name: string };
  } | null;
}

function toDetail(e: EntryRow, done: Map<string, { good: number; bad: number; progress?: QueueEntryDetail["progress"] }>): QueueEntryDetail {
  const c = e.print_configs;
  const output = done.get(e.id);
  const labels = c?.finishing_options?.labels;
  return {
    id: e.id,
    orderId: e.order_id,
    orderCode: e.print_orders.order_code,
    printerId: e.printer_id,
    status: e.status,
    isReprint: e.is_reprint,
    isUrgent: e.is_urgent,
    awaitingPrinter: e.awaiting_printer,
    dueAt: e.due_at,
    enqueuedAt: e.enqueued_at,
    estimatedMinutes: e.estimated_minutes,
    channel: e.print_orders.channel === "counter" ? "counter" : "online",
    paused: e.print_orders.is_paused,
    customer: e.print_orders.customers?.customer_name ?? "Khách",
    progress: output?.progress,
    completed: output?.good ?? 0,
    wasted: output?.bad ?? 0,
    document: c && {
      fileId: c.print_files.id,
      name: c.print_files.original_name,
      size: c.paper_size,
      gsm: c.paper_gsm,
      color: c.color_mode === "color",
      sides: c.print_side === "single" ? 1 : 2,
      range: c.page_range === "all" ? undefined : c.page_range,
      pages: c.selected_page_count,
      copies: c.copies,
      finishing: Array.isArray(labels) ? labels : c.binding_type !== "none" ? [c.binding_type] : [],
    },
  };
}

export async function listPrinterViews(db: SupabaseClient): Promise<PrinterView[]> {
  const { data, error } = await db.from("printers").select("id, code, name, status, supports_color, supports_a3").eq("is_active", true).order("code");
  if (error) throw error;
  return data.map((p) => ({ id: p.id, code: p.code, name: p.name, status: p.status, supportsColor: p.supports_color, supportsA3: p.supports_a3 }));
}

const severityOf: Record<string, IncidentSeverity> = { critical: "critical", high: "moderate", medium: "moderate", low: "minor" };

export async function loadQueueFromDb(db: SupabaseClient): Promise<Omit<LiveQueue, "printers">> {
  const dayAgo = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [open, finished, incidents, logs, employees, printers] = await Promise.all([
    db.from("queue_entries").select(ENTRY_SELECT).in("status", ["waiting", "assigned", "printing", "finishing"]).limit(300),
    db.from("queue_entries").select(ENTRY_SELECT).eq("status", "done").gte("finished_at", dayAgo).order("finished_at", { ascending: false }).limit(20),
    db.from("print_incidents").select("id, incident_code, printer_id, severity, description, status, handling_plan, resolution, occurred_at, version").order("status").order("occurred_at", { ascending: false }).limit(100),
    db.from("dispatch_logs").select("id, action, from_printer_id, to_printer_id, remaining_qty, reason, actor_id, created_at, queue_entries ( print_orders ( order_code ) )").neq("action", "assign").order("created_at", { ascending: false }).limit(10),
    db.from("employees").select("account_id, full_name"),
    db.from("printers").select("id, code, name"),
  ]);
  for (const r of [open, finished, incidents, logs, employees, printers]) if (r.error) throw r.error;

  const rows = [...open.data!, ...finished.data!] as unknown as EntryRow[];
  // Lệnh đã chuyển máy có nhiều phiên in: cộng số bản của các phiên lại
  const done = new Map<string, { good: number; bad: number; progress?: QueueEntryDetail["progress"] }>();
  if (rows.length) {
    const { data, error } = await db.from("print_progresses").select("id, version, status, queue_entry_id, completed_qty, wasted_qty").in("queue_entry_id", rows.map((r) => r.id));
    if (error) throw error;
    for (const g of data) {
      const sum = done.get(g.queue_entry_id) ?? { good: 0, bad: 0 };
      done.set(g.queue_entry_id, {
        good: sum.good + g.completed_qty,
        bad: sum.bad + g.wasted_qty,
        progress: g.status === "printing" ? { id: g.id, version: g.version } : sum.progress,
      });
    }
  }
  const printerName = new Map(printers.data!.map((p) => [p.id as string, `${p.code} ${p.name}`]));
  const personName = new Map(employees.data!.map((e) => [e.account_id as string, e.full_name as string]));

  return {
    entries: rows.map((r) => toDetail(r, done)),
    incidents: incidents.data!.map((i): Incident & { version: number } => ({
      id: i.id,
      ticketCode: i.incident_code,
      printerId: i.printer_id,
      printerName: printerName.get(i.printer_id) ?? "Máy đã gỡ",
      title: i.description,
      severity: severityOf[i.severity] ?? "moderate",
      detail: i.status === "resolved" ? `Đã khắc phục: ${i.resolution}` : (i.handling_plan ?? "Chưa có hướng xử lý"),
      status: i.status === "resolved" ? "resolved" : "processing",
      version: i.version,
    })),
    log: (logs.data as unknown as { id: string; action: DispatchAction; from_printer_id: string | null; to_printer_id: string | null; remaining_qty: number | null; reason: string; actor_id: string; created_at: string; queue_entries: { print_orders: { order_code: string } } }[]).map((l) => ({
      id: l.id,
      time: new Date(l.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
      jobCode: l.queue_entries.print_orders.order_code,
      action: l.action,
      fromPrinter: l.from_printer_id ? printerName.get(l.from_printer_id) : undefined,
      toPrinter: l.to_printer_id ? printerName.get(l.to_printer_id) : undefined,
      remaining: l.remaining_qty ?? 0,
      reason: l.reason,
      actor: personName.get(l.actor_id) ?? "Nhân viên",
    })),
  };
}

export async function startEntryInDb(db: SupabaseClient, entryId: string, printerId: string, reason?: string) {
  const { error } = await db.rpc("start_queue_entry", { p_entry_id: entryId, p_printer_id: printerId, p_reason: reason ?? null });
  if (error) throw error;
}

export async function recordOutputInDb(db: SupabaseClient, entryId: string, completed: number, wasted: number, progress: { id: string; version: number }) {
  const { error } = await db.rpc("record_queue_output", { p_entry_id: entryId, p_completed: completed, p_wasted: wasted, p_progress_id: progress.id, p_expected_version: progress.version });
  if (error) throw error;
}

export async function advanceEntryInDb(db: SupabaseClient, entryId: string): Promise<"finishing" | "done"> {
  const { data, error } = await db.rpc("advance_queue_entry", { p_entry_id: entryId });
  if (error) throw error;
  return data;
}

export async function getEntryDetail(db: SupabaseClient, entryId: string): Promise<QueueEntryDetail> {
  const [entry, progress] = await Promise.all([
    db.from("queue_entries").select(ENTRY_SELECT).eq("id", entryId).single(),
    db.from("print_progresses").select("completed_qty, wasted_qty").eq("queue_entry_id", entryId),
  ]);
  if (entry.error) throw entry.error;
  if (progress.error) throw progress.error;
  const sum = progress.data.reduce((s, g) => ({ good: s.good + g.completed_qty, bad: s.bad + g.wasted_qty }), { good: 0, bad: 0 });
  return toDetail(entry.data as unknown as EntryRow, new Map([[entryId, sum]]));
}
