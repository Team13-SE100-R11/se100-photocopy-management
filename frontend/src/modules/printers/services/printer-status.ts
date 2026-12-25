import type { PrinterState } from "../dto";
import type { PrinterStatus } from "../dto/contracts";

/** Ánh xạ trạng thái máy giữa database và giao diện (docs/data/printers.md mục 2) */
export const stateOfStatus: Record<PrinterStatus, PrinterState> = {
  ready: "idle",
  busy: "running",
  paused: "paused",
  incident: "error",
  maintenance: "maintenance",
  offline: "retired",
};

export const stateLabels: Record<PrinterState, string> = {
  idle: "Sẵn sàng",
  running: "Đang in",
  paused: "Tạm dừng",
  error: "Đang gặp sự cố",
  maintenance: "Đang bảo trì",
  retired: "Ngừng hoạt động",
};

export type ManualStatus = "ready" | "paused" | "maintenance" | "offline";

/** Trạng thái chọn được bằng tay từ trạng thái hiện tại; khớp hàm change_printer_status trong database */
export function manualTargets(state: PrinterState, isAdmin: boolean): ManualStatus[] {
  switch (state) {
    case "idle":
      return isAdmin ? ["paused", "maintenance", "offline"] : ["paused", "maintenance"];
    case "running":
      return ["paused"];
    case "paused":
      return isAdmin ? ["ready", "maintenance", "offline"] : ["ready", "maintenance"];
    case "maintenance":
      return ["ready"];
    case "retired":
      return isAdmin ? ["ready"] : [];
    case "error":
      return [];
  }
}

export const targetLabels: Record<ManualStatus, string> = {
  ready: "Dùng lại",
  paused: "Tạm dừng",
  maintenance: "Bảo trì",
  offline: "Ngừng dùng",
};

export interface StatusChange {
  to: ManualStatus;
  reason: string;
}

/** Mở ô nhập lý do: luôn bắt đầu trống để không mang lý do của lần trước sang nhật ký mới */
export const startChange = (to: ManualStatus): StatusChange => ({ to, reason: "" });

/** Lý do tối thiểu 3 ký tự, khớp hàm change_printer_status trong database */
export const canConfirmChange = (c: StatusChange) => c.reason.trim().length >= 3;
