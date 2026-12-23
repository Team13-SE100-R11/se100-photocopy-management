import type { PrinterUnit } from "./index";

export type PrinterType = "mono_laser" | "color_laser" | "inkjet" | "large_format" | "photocopier";

/** Máy in trên trang quản lý (Admin) */
export interface ManagedPrinter extends PrinterUnit {
  code: string;
  type: PrinterType;
  location: string;
}

export interface PrinterInput {
  code: string;
  name: string;
  type: PrinterType;
  assetCode: string;
  location: string;
  color: boolean;
  a3: boolean;
}

export interface PrinterHistoryRow {
  id: string;
  from: string;
  to: string;
  reason?: string;
  by: string;
  /** ISO timestamptz */
  at: string;
}
