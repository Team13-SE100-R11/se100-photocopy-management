import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ReceiptInput,
  StockAlertRecord,
  StockItem,
  StockKind,
  StockReceiptSummary,
  SupplierRecord,
  SupplierUpsertInput,
  SupplyUpsertInput,
} from "../dto";
import type { PaperSupply } from "../services/deduction";

const UNIT_TO_DB: Record<string, string> = {
  ram: "ream",
  ream: "ream",
  tờ: "sheet",
  sheet: "sheet",
  ống: "cartridge",
  "hộp mực": "cartridge",
  cartridge: "cartridge",
  hộp: "box",
  box: "box",
  cuộn: "roll",
  roll: "roll",
  xấp: "piece",
  chiếc: "piece",
  cái: "piece",
  piece: "piece",
};

const DB_TO_UNIT: Record<string, string> = {
  ream: "Ram",
  sheet: "Tờ",
  cartridge: "Ống",
  box: "Hộp",
  roll: "Cuộn",
  piece: "Xấp",
};

const KIND_TO_CATEGORY: Record<StockKind, string> = {
  paper: "paper",
  ink: "toner",
  supply: "other",
};

const CATEGORY_TO_KIND = (cat: string): StockKind => {
  if (cat === "paper") return "paper";
  if (cat === "toner") return "ink";
  return "supply";
};

interface DbSupplyRow {
  id: string;
  supply_code: string;
  name: string;
  category: string;
  spec: string | null;
  unit: string;
  receive_unit_label: string;
  receive_factor: number | string;
  current_qty: number | string;
  min_threshold: number | string;
  max_threshold: number | string;
  alert_enabled: boolean;
  unit_cost: number | string;
}

interface DbAlertRow {
  id: string;
  supply_id: string;
  alert_level: "low" | "critical" | "out_of_stock";
  qty_at_alert: number | string;
  threshold_at_alert: number | string;
  status: "open" | "acknowledged" | "resolved";
}

export async function listActiveStockAlerts(db: SupabaseClient): Promise<StockAlertRecord[]> {
  const { data, error } = await db
    .from("stock_alerts")
    .select("id, supply_id, alert_level, qty_at_alert, threshold_at_alert, status")
    .in("status", ["open", "acknowledged"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as DbAlertRow[]).map((a) => ({
    id: a.id,
    supplyId: a.supply_id,
    alertLevel: a.alert_level,
    qtyAtAlert: Number(a.qty_at_alert),
    thresholdAtAlert: Number(a.threshold_at_alert),
    status: a.status,
  }));
}

export async function listSupplies(db: SupabaseClient): Promise<StockItem[]> {
  const [supRes, alertRes] = await Promise.all([
    db
      .from("supplies")
      .select(
        "id, supply_code, name, category, spec, unit, receive_unit_label, receive_factor, current_qty, min_threshold, max_threshold, alert_enabled, unit_cost",
      )
      .eq("is_active", true)
      .order("name", { ascending: true }),
    listActiveStockAlerts(db),
  ]);
  if (supRes.error) throw supRes.error;

  const alertBySupply = new Map(alertRes.map((a) => [a.supplyId, a]));

  return ((supRes.data ?? []) as DbSupplyRow[]).map((s) => {
    const alert = alertBySupply.get(s.id);
    return {
      id: s.id,
      alertId: alert?.id,
      alertStatus: alert?.status,
      code: s.supply_code,
      name: s.name,
      unit: DB_TO_UNIT[s.unit] ?? s.unit,
      kind: CATEGORY_TO_KIND(s.category),
      spec: s.spec ?? undefined,
      opening: Number(s.current_qty),
      received: 0,
      issued: 0,
      minLevel: Number(s.min_threshold),
      maxLevel: Number(s.max_threshold),
      alertEnabled: s.alert_enabled,
      receiveUnit: {
        label: s.receive_unit_label || DB_TO_UNIT[s.unit] || s.unit,
        factor: Number(s.receive_factor) || 1,
      },
      unitCost: Number(s.unit_cost),
    };
  });
}

export async function upsertSupply(
  db: SupabaseClient,
  input: SupplyUpsertInput,
): Promise<{ id: string }> {
  const category = KIND_TO_CATEGORY[input.kind];
  const dbUnit = UNIT_TO_DB[input.unit.trim().toLowerCase()] ?? "piece";
  const payload: Record<string, unknown> = {
    supply_code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    category,
    paper_size: category === "paper" ? input.paperSize || "A4" : null,
    spec: input.spec?.trim() || null,
    unit: dbUnit,
    receive_unit_label: input.receiveUnitLabel.trim() || input.unit.trim(),
    receive_factor: Math.max(0.01, input.receiveFactor || 1),
    min_threshold: Math.max(0, input.minLevel),
    max_threshold: Math.max(0, input.maxLevel),
    alert_enabled: input.alertEnabled,
    unit_cost: Math.max(0, Math.round(input.unitCost)),
  };

  if (input.id) {
    const { data, error } = await db
      .from("supplies")
      .update(payload)
      .eq("id", input.id)
      .select("id")
      .single();
    if (error) throw error;
    await db.rpc("sync_supply_alert", { p_supply_id: data.id });
    return data as { id: string };
  }

  payload.current_qty = Math.max(0, input.initialQty ?? 0);
  const { data, error } = await db
    .from("supplies")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw error;
  await db.rpc("sync_supply_alert", { p_supply_id: data.id });
  return data as { id: string };
}

export async function setSupplyActive(
  db: SupabaseClient,
  id: string,
  active: boolean,
): Promise<void> {
  const { error } = await db
    .from("supplies")
    .update({ is_active: active })
    .eq("id", id);
  if (error) throw error;
  await db.rpc("sync_supply_alert", { p_supply_id: id });
}

export async function listSuppliers(db: SupabaseClient): Promise<SupplierRecord[]> {
  const { data, error } = await db
    .from("suppliers")
    .select("id, supplier_code, name, phone, contact_name, email, is_active")
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    code: r.supplier_code,
    name: r.name,
    phone: r.phone,
    contactName: r.contact_name ?? undefined,
    email: r.email ?? undefined,
    isActive: r.is_active,
  }));
}

export async function upsertSupplier(
  db: SupabaseClient,
  input: SupplierUpsertInput,
): Promise<SupplierRecord> {
  const payload = {
    supplier_code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    phone: input.phone.trim(),
    contact_name: input.contactName?.trim() || null,
    email: input.email?.trim() || null,
  };
  const q = input.id
    ? db.from("suppliers").update(payload).eq("id", input.id)
    : db.from("suppliers").insert(payload);
  const { data, error } = await q
    .select("id, supplier_code, name, phone, contact_name, email, is_active")
    .single();
  if (error) throw error;
  return {
    id: data.id,
    code: data.supplier_code,
    name: data.name,
    phone: data.phone,
    contactName: data.contact_name ?? undefined,
    email: data.email ?? undefined,
    isActive: data.is_active,
  };
}

export async function confirmStockReceipt(
  db: SupabaseClient,
  receipt: ReceiptInput,
  supplierId: string,
  supplyIdByCode: Record<string, string>,
  actorId: string,
): Promise<StockReceiptSummary> {
  const items = receipt.lines.map((l) => {
    const supplyId = supplyIdByCode[l.code];
    if (!supplyId) throw new Error(`Không tìm thấy vật tư ${l.code} trong kho.`);
    return {
      supply_id: supplyId,
      quantity: l.quantity,
      unit_cost: l.unitCost,
    };
  });

  const settings: Record<string, Record<string, unknown>> = {};
  for (const [code, s] of Object.entries(receipt.settings)) {
    settings[code] = {
      min_threshold: s.minLevel,
      max_threshold: s.maxLevel,
      alert_enabled: s.alertEnabled,
    };
  }

  const { data, error } = await db.rpc("confirm_stock_receipt", {
    // Database tự cấp mã phiếu theo tháng, tham số này không còn được dùng
    p_receipt_code: "",
    p_supplier_id: supplierId,
    p_invoice_number: receipt.invoiceNo,
    p_received_at: receipt.invoiceDate ? `${receipt.invoiceDate}T08:00:00+07:00` : new Date().toISOString(),
    p_note: null,
    p_items: items,
    p_settings: settings,
    p_actor_id: actorId,
  });
  if (error) throw error;
  return {
    id: data.id,
    receiptCode: data.receipt_code,
    supplierId: data.supplier_id,
    totalAmount: Number(data.total_amount),
    invoiceNumber: data.invoice_number ?? undefined,
    status: data.status,
    receivedAt: data.received_at,
  };
}

export async function listStockReceipts(
  db: SupabaseClient,
  limit = 50,
): Promise<StockReceiptSummary[]> {
  const { data, error } = await db
    .from("stock_receipts")
    .select("id, receipt_code, supplier_id, total_amount, invoice_number, status, received_at")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    receiptCode: r.receipt_code,
    supplierId: r.supplier_id,
    totalAmount: Number(r.total_amount),
    invoiceNumber: r.invoice_number ?? undefined,
    status: r.status,
    receivedAt: r.received_at,
  }));
}

/** Các loại giấy đang dùng, để chọn giấy trừ kho cho lệnh in */
export async function listPaperSupplies(db: SupabaseClient): Promise<PaperSupply[]> {
  const { data, error } = await db
    .from("supplies")
    .select("id, supply_code, name, spec, paper_size, unit, conversion_pages_per_unit")
    .eq("category", "paper")
    .eq("is_active", true)
    .order("supply_code");
  if (error) throw error;
  return data.map((s) => ({
    id: s.id,
    code: s.supply_code,
    name: s.name,
    spec: s.spec,
    paperSize: s.paper_size,
    unit: s.unit,
    pagesPerUnit: s.conversion_pages_per_unit,
  }));
}

export async function deductSupplyForPrint(
  db: SupabaseClient,
  input: {
    supplyId: string;
    quantity: number;
    movementType: "print_out" | "waste_out" | "incident_out";
    idempotencyKey: string;
    orderId?: string | null;
    progressId?: string | null;
    incidentId?: string | null;
    printerId?: string | null;
    actorId: string;
    note?: string | null;
  },
) {
  const { data, error } = await db.rpc("deduct_supply_for_print", {
    p_supply_id: input.supplyId,
    p_quantity: input.quantity,
    p_movement_type: input.movementType,
    p_idempotency_key: input.idempotencyKey,
    p_order_id: input.orderId ?? null,
    p_progress_id: input.progressId ?? null,
    p_incident_id: input.incidentId ?? null,
    p_printer_id: input.printerId ?? null,
    p_actor_id: input.actorId,
    p_note: input.note ?? null,
  });
  if (error) throw error;
  return data;
}

export async function acknowledgeStockAlert(
  db: SupabaseClient,
  alertId: string,
  actorId: string,
) {
  const { data, error } = await db.rpc("acknowledge_stock_alert", {
    p_alert_id: alertId,
    p_actor_id: actorId,
  });
  if (error) throw error;
  return data;
}
