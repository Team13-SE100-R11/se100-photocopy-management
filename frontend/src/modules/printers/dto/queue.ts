import type { Incident } from "@/modules/production/dto";
import type { DispatchLogEntry } from "./index";
import type { QueueEntryView } from "./contracts";
import type { ManagedPrinter } from "./printer";

/** Một lệnh in = một tài liệu của đơn, kèm thông tin để hiện trên thẻ hàng đợi */
export interface QueueEntryDetail extends QueueEntryView {
  channel: "online" | "counter";
  /** Đơn đang tạm dừng: không bắt đầu in được */
  paused: boolean;
  customer: string;
  /** Tổng bản đạt và bản hỏng của mọi phiên in, kể cả trước khi chuyển máy */
  progress?: { id: string; version: number };
  completed: number;
  wasted: number;
  document: {
    fileId: string;
    name: string;
    size: string;
    gsm: number;
    color: boolean;
    sides: 1 | 2;
    range?: string;
    pages: number;
    copies: number;
    finishing: string[];
  } | null;
}

export interface LiveQueue {
  entries: QueueEntryDetail[];
  printers: ManagedPrinter[];
  incidents: (Incident & { version: number })[];
  log: DispatchLogEntry[];
}
