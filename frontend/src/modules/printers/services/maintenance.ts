import type { EmployeeOption, MaintenanceItem, MaintenanceKind } from "../dto/maintenance";

export const kindLabels: Record<MaintenanceKind, string> = {
  routine: "Bảo trì định kỳ",
  cleaning: "Vệ sinh máy",
  repair: "Thay linh kiện",
  calibration: "Cân chỉnh màu",
  cartridge: "Thay hộp mực",
  other: "Khác",
};

const DAY = 86_400_000;
const VN_OFFSET = 7 * 3_600_000;

/** Đổi thời điểm sang "yyyy-MM-ddTHH:mm" giờ Việt Nam và ngược lại, không phụ thuộc múi giờ của máy */
export const toVnLocal = (d: Date | string) => new Date(new Date(d).getTime() + VN_OFFSET).toISOString().slice(0, 16);
export const fromVnLocal = (v: string) => new Date(`${v}:00+07:00`).toISOString();
export const addDays = (v: string, days: number) => toVnLocal(new Date(new Date(fromVnLocal(v)).getTime() + days * DAY));

export function maintenanceTimeError(startAt: string, endAt: string, now: string): string | null {
  if (!startAt || !endAt || endAt <= startAt) return "Thời gian kết thúc phải sau thời gian bắt đầu.";
  if (startAt < now) return "Thời gian bắt đầu không được ở quá khứ.";
  return null;
}

/** Giờ hiện tại của dữ liệu mẫu */
export const MAINTENANCE_DEMO_NOW = "2025-05-24T14:20";

export const mockEmployees: EmployeeOption[] = [
  { id: "hung", name: "Lê Văn Hùng" },
  { id: "ha", name: "Ngô Thu Hà" },
];

export const initialMaintenance: MaintenanceItem[] = [
  { id: "m1", printerId: "hp", kind: "routine", startAt: "2025-05-25T07:00", endAt: "2025-05-25T08:00", repeatDays: 30, assigneeId: "hung", assignee: "Lê Văn Hùng", status: "scheduled" },
  { id: "m2", printerId: "ricoh", kind: "calibration", startAt: "2025-05-26T08:00", endAt: "2025-05-26T09:30", repeatDays: 0, assigneeId: "ha", assignee: "Ngô Thu Hà", status: "scheduled" },
  { id: "m3", printerId: "konica", kind: "cleaning", startAt: "2025-05-28T18:00", endAt: "2025-05-28T19:00", repeatDays: 14, assigneeId: "hung", assignee: "Lê Văn Hùng", status: "scheduled" },
  { id: "m4", printerId: "xerox", kind: "repair", startAt: "2025-05-20T10:00", endAt: "2025-05-20T11:30", repeatDays: 0, assigneeId: "hung", assignee: "Lê Văn Hùng", status: "done", result: "Thay con lăn kéo giấy khay 2, in thử 20 bản đạt" },
];
