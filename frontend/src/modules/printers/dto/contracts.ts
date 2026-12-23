// DTO hợp đồng của phân hệ printers (docs/data/printers.md).
/** Giá trị cột printers.status; ánh xạ sang PrinterState của giao diện ở docs/data/printers.md mục 2 */
export type PrinterStatus = "ready" | "busy" | "paused" | "incident" | "maintenance" | "offline";
export type QueueEntryStatus = "waiting" | "assigned" | "printing" | "finishing" | "done" | "cancelled";
export type MaintenanceStatus = "scheduled" | "in_progress" | "done" | "cancelled";

export interface PrinterView {
  id: string;
  code: string;
  name: string;
  status: PrinterStatus;
  supportsColor: boolean;
  supportsA3: boolean;
}

export interface QueueEntryView {
  id: string;
  orderId: string;
  orderCode: string;
  printerId: string | null;
  status: QueueEntryStatus;
  isReprint: boolean;
  isUrgent: boolean;
  awaitingPrinter: boolean;
  dueAt: string | null;
  enqueuedAt: string;
  estimatedMinutes: number | null;
}

export interface DispatchInput {
  entryId: string;
  action: "assign" | "reassign" | "wait" | "resume";
  toPrinterId?: string;
  incidentId?: string;
  remainingQty?: number;
  reason: string;
}

export interface MaintenanceInput {
  printerId: string;
  assigneeId?: string;
  kind: "routine" | "repair" | "cartridge" | "other";
  startsAt: string;
  endsAt: string;
  note?: string;
}

export interface MaintenanceView extends Required<Pick<MaintenanceInput, "printerId" | "kind" | "startsAt" | "endsAt">> {
  id: string;
  status: MaintenanceStatus;
}
