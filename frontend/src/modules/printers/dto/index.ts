import type { OrderItem } from "@/modules/orders/services/tracking-mock";

export type JobStatus = "waiting" | "printing" | "finishing" | "ready";
export type JobSource = "counter" | "remote";
export type FinishingKind = "laminate" | "binding" | "trim";
/** 6 trạng thái máy theo QĐ5 */
export type PrinterState = "idle" | "running" | "paused" | "error" | "maintenance" | "retired";

export interface QueueJob {
  progressKey?: string;
  id: string;
  code: string;
  title: string;
  source: JobSource;
  urgent: boolean;
  status: JobStatus;
  customer?: string;
  /** Ví dụ "48 trang × 50 bản" */
  quantityLabel?: string;
  /** Ví dụ "A4 Couche 150" */
  paperLabel?: string;
  /** Các tài liệu trong đơn, mỗi tài liệu có cấu hình in riêng */
  items?: OrderItem[];
  printerId?: string;
  printed?: number;
  wasted?: number;
  total?: number;
  finishing: { kind: FinishingKind; label: string }[];
  kcsBy?: string;
  /** Đang chờ máy thay thế sau sự cố; giữ ở đầu hàng đợi */
  awaitingPrinter?: boolean;
  /** Hạn giao, định dạng "dd/MM HH:mm" */
  dueAt: string;
  /** Thời điểm tạo đơn, định dạng "dd/MM HH:mm" */
  createdAt: string;
  /** In lại do lỗi cửa hàng: xếp đầu hàng đợi */
  reprint?: boolean;
  reprintReason?: string;
  /** Dữ liệu thật: hạn giao ISO (null là không hẹn), đơn vị sản lượng, máy gợi ý và số phút chờ */
  dueIso?: string | null;
  unit?: string;
  paused?: boolean;
  suggested?: string[];
  waitMinutes?: number | null;
  /** Tóm tắt cho đơn đã xong, ví dụ "25 cuốn • Đã đóng gói tại quầy B" */
  summary?: string;
}

export interface PrinterUnit {
  id: string;
  name: string;
  /** Mã tài sản, ví dụ "TS-KONICA-02" */
  assetCode: string;
  state: PrinterState;
  /** In được màu / in được khổ A3 */
  color?: boolean;
  a3?: boolean;
  /** Dòng phụ dưới tên máy khi không chạy đơn */
  note: string;
  currentJobCode?: string;
}

export type DispatchAction = "reassign" | "wait" | "resume";

/** Nhật ký điều phối khi máy lỗi (DispatchLog): chỉ thêm, không sửa */
export interface DispatchLogEntry {
  id: string;
  time: string;
  jobCode: string;
  action: DispatchAction;
  fromPrinter?: string;
  toPrinter?: string;
  /** Số bản còn phải in tại thời điểm điều phối */
  remaining: number;
  reason: string;
  actor: string;
}

export type * from "./contracts";
