import type { Result } from "@/lib/service-result";
import type {
  PrintProgressView,
  ReportIncidentInput,
  ReportProgressInput,
  TransferRemainingInput,
} from "../dto/contracts";

/** Tiến trình in (#94, #95), chuyển máy (#96), in lại (#97) */
export interface ProductionService {
  startProgress(queueEntryId: string, printerId: string): Promise<Result<PrintProgressView>>;
  reportProgress(input: ReportProgressInput): Promise<Result<PrintProgressView>>;
  reportIncident(input: ReportIncidentInput): Promise<Result<{ incidentId: string }>>;
  /** Phần còn lại sang máy khác, không in trùng trang */
  transferRemaining(input: TransferRemainingInput): Promise<Result<PrintProgressView>>;
}

export interface ProductionRepository {
  findProgress(progressId: string): Promise<PrintProgressView | null>;
}
