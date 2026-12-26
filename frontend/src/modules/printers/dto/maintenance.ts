import type { MaintenanceStatus } from "./contracts";

export type MaintenanceKind = "routine" | "cleaning" | "repair" | "calibration" | "cartridge" | "other";

export interface MaintenanceItem {
  id: string;
  printerId: string;
  kind: MaintenanceKind;
  /** "yyyy-MM-ddTHH:mm" theo giờ Việt Nam, khớp ô datetime-local */
  startAt: string;
  endAt: string;
  repeatDays: number;
  assigneeId: string;
  assignee: string;
  status: MaintenanceStatus;
  result?: string;
}

export type MaintenanceDraft = Pick<MaintenanceItem, "printerId" | "kind" | "startAt" | "endAt" | "repeatDays" | "assigneeId">;

export interface EmployeeOption {
  id: string;
  name: string;
}
