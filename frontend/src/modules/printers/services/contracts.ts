import type { Result } from "@/lib/service-result";
import type {
  DispatchInput,
  MaintenanceInput,
  MaintenanceView,
  PrinterStatus,
  PrinterView,
  QueueEntryView,
} from "../dto/contracts";

/** Hàng đợi: sắp thứ tự (#86), gợi ý máy (#87), ước tính chờ (#88) */
export interface QueueService {
  /** In lại → hạn giao → tạo sớm → mã đơn */
  listWaiting(): Promise<Result<QueueEntryView[]>>;
  suggestPrinters(entryId: string): Promise<Result<PrinterView[]>>;
  estimateWaitMinutes(entryId: string): Promise<Result<number>>;
  enqueue(orderId: string): Promise<Result<QueueEntryView>>;
}

/** Điều phối khi máy lỗi; mỗi thao tác ghi dispatch_logs (chỉ thêm) */
export interface DispatchService {
  dispatch(input: DispatchInput): Promise<Result<QueueEntryView>>;
}

/** Máy in và 6 trạng thái (#89) */
export interface PrinterService {
  list(): Promise<Result<PrinterView[]>>;
  changeStatus(printerId: string, to: PrinterStatus, reason?: string): Promise<Result<PrinterView>>;
}

/** Lịch bảo trì (#90); chuyển trạng thái tự động do hàm DB apply_due_maintenance() */
export interface MaintenanceService {
  schedule(input: MaintenanceInput): Promise<Result<MaintenanceView>>;
  cancel(maintenanceId: string): Promise<Result<MaintenanceView>>;
  applyDue(): Promise<Result<{ changed: number }>>;
}

export interface PrintersRepository {
  listWaitingEntries(): Promise<QueueEntryView[]>;
  listPrinters(): Promise<PrinterView[]>;
}
