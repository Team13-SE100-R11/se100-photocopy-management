export type IncidentStatus = "processing" | "resolved";
export type IncidentSeverity = "critical" | "moderate" | "minor";

export interface Incident {
  id: string;
  /** Mã phiếu, ví dụ "#SC-2405-014" */
  ticketCode: string;
  printerId: string;
  printerName: string;
  title: string;
  severity: IncidentSeverity;
  /** Dòng mô tả xử lý, ví dụ "Đang xử lý bởi Kỹ thuật viên Nam • 10 phút trước" */
  detail: string;
  status: IncidentStatus;
}

/** Máy in hiển thị trong hộp thoại báo sự cố, kèm tác động lên hàng đợi */
export interface IncidentPrinterOption {
  id: string;
  name: string;
  assetCode: string;
  stateLabel: string;
  /** Số lệnh in đang gắn với máy này */
  jobCount: number;
  remainingPages: number;
  /** Số máy khác còn dùng được để chuyển lệnh sang */
  alternatives: number;
}

export interface IncidentReport {
  printerId: string;
  type: string;
  severity: IncidentSeverity;
  description: string;
  technician: string;
  failover: boolean;
  ticketCode: string;
}

export const incidentTypes = [
  "Kẹt giấy",
  "Hết mực",
  "Lệch lề bản in",
  "Lỗi cơ khí / Hỏng linh kiện",
  "Lỗi kết nối / Phần mềm",
  "Khác",
] as const;

export const technicians = ["Lê Văn Hùng", "Ngô Thu Hà", "Thợ sửa máy bên ngoài"] as const;

export const severityOptions: {
  id: IncidentSeverity;
  label: string;
  hint: string;
}[] = [
  { id: "critical", label: "Nghiêm trọng", hint: "Dừng máy, ngừng nhận lệnh in" },
  { id: "moderate", label: "Trung bình", hint: "Giảm hiệu suất, vẫn chạy được" },
  { id: "minor", label: "Nhẹ", hint: "Cảnh báo, không ảnh hưởng đơn" },
];

export type * from "./contracts";
