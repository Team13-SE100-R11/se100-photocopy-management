import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrinterStatus } from "../dto/contracts";
import type { ManagedPrinter, PrinterHistoryRow, PrinterInput, PrinterType } from "../dto/printer";
import { stateLabels, stateOfStatus } from "../services/printer-status";

interface PrinterRow {
  id: string;
  code: string;
  name: string;
  printer_type: PrinterType;
  status: PrinterStatus;
  location: string | null;
  asset_code: string | null;
  supports_color: boolean;
  supports_a3: boolean;
}

export async function listPrintersFromDb(db: SupabaseClient): Promise<ManagedPrinter[]> {
  const [printers, running, incidents] = await Promise.all([
    db.from("printers").select("id, code, name, printer_type, status, location, asset_code, supports_color, supports_a3").eq("is_active", true).order("code"),
    db.from("queue_entries").select("printer_id, print_orders(order_code)").eq("status", "printing").not("printer_id", "is", null),
    db.from("print_incidents").select("printer_id, description").in("status", ["open", "handling"]),
  ]);
  for (const r of [printers, running, incidents]) if (r.error) throw r.error;
  const jobOf = new Map(
    (running.data as unknown as { printer_id: string; print_orders: { order_code: string } | null }[]).map((q) => [q.printer_id, q.print_orders?.order_code]),
  );
  const incidentOf = new Map(incidents.data!.map((i) => [i.printer_id as string, i.description as string]));
  return (printers.data as PrinterRow[]).map((p) => {
    const state = stateOfStatus[p.status];
    return {
      id: p.id,
      code: p.code,
      name: `${p.code} ${p.name}`,
      type: p.printer_type,
      location: p.location ?? "",
      assetCode: p.asset_code ?? "",
      state,
      color: p.supports_color,
      a3: p.supports_a3,
      note: (state === "error" && incidentOf.get(p.id)) || stateLabels[state],
      currentJobCode: jobOf.get(p.id),
    };
  });
}

export async function changePrinterStatusInDb(db: SupabaseClient, id: string, to: string, reason?: string) {
  const { error } = await db.rpc("change_printer_status", { p_printer_id: id, p_to: to, p_reason: reason ?? null });
  if (error) throw error;
}

/** Thêm máy (không có id) hoặc sửa thông tin máy; trạng thái đổi riêng */
export async function savePrinterInDb(db: SupabaseClient, input: PrinterInput, id?: string) {
  const row = {
    code: input.code,
    name: input.name,
    printer_type: input.type,
    asset_code: input.assetCode || null,
    location: input.location || null,
    supports_color: input.color,
    supports_a3: input.a3,
  };
  const { error } = id ? await db.from("printers").update(row).eq("id", id) : await db.from("printers").insert(row);
  if (error) throw error;
}

export async function listPrinterHistoryFromDb(db: SupabaseClient, printerId: string): Promise<PrinterHistoryRow[]> {
  const [history, employees] = await Promise.all([
    db.from("printer_status_history").select("id, from_status, to_status, reason, changed_by, changed_at").eq("printer_id", printerId).order("changed_at", { ascending: false }).limit(20),
    db.from("employees").select("account_id, full_name"),
  ]);
  if (history.error) throw history.error;
  if (employees.error) throw employees.error;
  const names = new Map(employees.data.map((e) => [e.account_id as string, e.full_name as string]));
  const label = (s: string | null) => (s ? stateLabels[stateOfStatus[s as PrinterStatus]] : "");
  return history.data.map((h) => ({
    id: h.id,
    from: label(h.from_status),
    to: label(h.to_status),
    reason: h.reason ?? undefined,
    by: names.get(h.changed_by) ?? "Hệ thống",
    at: h.changed_at,
  }));
}
