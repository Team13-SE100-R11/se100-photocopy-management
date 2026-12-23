import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReconcileRow } from "@/modules/inventory/services";
import type { ClosedShift, DashboardData, OrderStatus, PeriodRevenue, PrinterState, ShiftClosingInput, ShiftState } from "../dto";
import { unitLabel } from "./report-queries";

const withUnit = <T extends { unit: string }>(r: T): T => ({ ...r, unit: unitLabel[r.unit] ?? r.unit });

type DbPrinterStatus = "ready" | "busy" | "paused" | "incident" | "maintenance" | "offline";
type DbOrderStatus = "pending" | "quoted" | "confirmed" | "queued" | "printing" | "completed" | "delivered";

interface Summary {
  today: string;
  kpi: Omit<DashboardData["kpi"], "revenueTarget" | "revenueTargetLabel" | "revenueGrowthPct"> & { revenueYesterday: number };
  days: DashboardData["days"];
  printers: { id: string; name: string; status: DbPrinterStatus }[];
  recent: { code: string; customer: string; source: "counter" | "remote"; document: string; status: DbOrderStatus; paid: number; total: number }[];
}

const printerMeta: Record<DbPrinterStatus, { state: PrinterState; stateLabel: string }> = {
  ready: { state: "ready", stateLabel: "Sẵn sàng" },
  busy: { state: "printing", stateLabel: "Đang in" },
  paused: { state: "stopped", stateLabel: "Tạm dừng" },
  incident: { state: "jam", stateLabel: "Sự cố" },
  maintenance: { state: "stopped", stateLabel: "Bảo trì" },
  offline: { state: "stopped", stateLabel: "Ngừng hoạt động" },
};
const orderStatus: Record<DbOrderStatus, OrderStatus> = {
  pending: "pending",
  quoted: "pending",
  confirmed: "queued",
  queued: "queued",
  printing: "printing",
  completed: "done",
  delivered: "done",
};

export interface ReconcileState {
  label: string;
  ended: boolean;
  closedAt: string | null;
  revenue: Omit<PeriodRevenue, "label">;
  shifts: ClosedShift[];
  stock: ReconcileRow[];
}

/** Tổng quan, chốt ca, đối chiếu: mọi phép tính và kiểm tra quyền nằm trong hàm database */
export const operationsRepository = {
  async dashboard(db: SupabaseClient): Promise<DashboardData> {
    const { data, error } = await db.rpc("dashboard_summary");
    if (error) throw error;
    const { today, kpi, days, printers, recent } = data as Summary;
    const { revenueYesterday, ...rest } = kpi;
    return {
      today,
      kpi: {
        ...rest,
        revenueTarget: revenueYesterday,
        revenueTargetLabel: "Hôm qua",
        revenueGrowthPct: revenueYesterday > 0 ? ((kpi.revenueToday - revenueYesterday) / revenueYesterday) * 100 : null,
      },
      days,
      printers: printers.map((p) => ({ id: p.id, name: p.name, ...printerMeta[p.status], supplies: [] })),
      recent: recent.map(({ paid, ...o }) => ({
        ...o,
        status: orderStatus[o.status],
        payment: paid >= o.total ? "paid" : paid > 0 ? "partial" : "unpaid",
        paymentLabel: paid >= o.total ? "Đã thanh toán" : paid > 0 ? `Đã thu ${paid.toLocaleString("vi-VN")}đ` : "Chưa thanh toán",
      })),
    };
  },

  async shift(db: SupabaseClient): Promise<ShiftState> {
    const { data, error } = await db.rpc("current_shift_state");
    if (error) throw error;
    const state = data as ShiftState;
    return { ...state, stock: state.stock.map(withUnit) };
  },

  async closeShift(db: SupabaseClient, openedAt: string, v: ShiftClosingInput): Promise<string> {
    const { data, error } = await db.rpc("close_shift", {
      p_opened_at: openedAt,
      p_opening_float: v.openingFloat,
      p_expected_cash: v.expectedCash,
      p_denominations: v.denominations,
      p_cash_note: v.cashNote,
      p_stock: v.stock,
      p_stock_note: v.stockNote,
    });
    if (error) throw error;
    return (data as { code: string }).code;
  },

  async reconcile(db: SupabaseClient, month: string): Promise<ReconcileState> {
    const { data, error } = await db.rpc("reconcile_state", { p_month: `${month}-01` });
    if (error) throw error;
    const state = data as ReconcileState;
    return { ...state, stock: state.stock.map(withUnit) };
  },

  async resolveShift(db: SupabaseClient, code: string, reason: string) {
    const { error } = await db.rpc("resolve_shift", { p_code: code, p_reason: reason });
    if (error) throw error;
  },

  async adjustStock(db: SupabaseClient, closingCode: string, supplyCode: string, reason: string) {
    const { error } = await db.rpc("adjust_counted_stock", { p_closing_code: closingCode, p_supply_code: supplyCode, p_reason: reason });
    if (error) throw error;
  },

  async closePeriod(db: SupabaseClient, month: string) {
    const { error } = await db.rpc("close_report_period", { p_month: `${month}-01` });
    if (error) throw error;
  },
};
