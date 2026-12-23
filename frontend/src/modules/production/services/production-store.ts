import type { DispatchLogEntry, PrinterUnit, QueueJob } from "@/modules/printers/dto";
import type { Incident } from "../dto";

export interface ProductionSnapshot {
  jobs: QueueJob[];
  printers: PrinterUnit[];
  incidents: Incident[];
  dispatchLog: DispatchLogEntry[];
}

const KEY = "printflow.production-state.v1";

export function loadProductionSnapshot(fallback: ProductionSnapshot): ProductionSnapshot {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<ProductionSnapshot>;
    return {
      jobs: Array.isArray(saved.jobs) ? saved.jobs : fallback.jobs,
      printers: Array.isArray(saved.printers) ? saved.printers : fallback.printers,
      incidents: Array.isArray(saved.incidents) ? saved.incidents : fallback.incidents,
      dispatchLog: Array.isArray(saved.dispatchLog) ? saved.dispatchLog : fallback.dispatchLog,
    };
  } catch {
    return fallback;
  }
}

export function saveProductionSnapshot(snapshot: ProductionSnapshot) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Keep the current queue usable when browser storage is unavailable.
  }
}
