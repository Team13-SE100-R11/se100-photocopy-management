// DTO hợp đồng của phân hệ production (docs/data/production.md).
export interface PrintProgressView {
  id: string;
  progressCode: string;
  orderId: string;
  configId: string;
  printerId: string;
  plannedQty: number;
  completedQty: number;
  wastedQty: number;
  finishingCompleted: boolean;
  status: string;
  version: number;
}

export interface ReportProgressInput {
  progressId: string;
  completedQty?: number;
  wastedQty?: number;
  finishingCompleted?: boolean;
  /** Khóa lạc quan */
  expectedVersion: number;
}

export interface ReportIncidentInput {
  printerId: string;
  description: string;
  handlingPlan?: string;
  affectedProgressIds: string[];
}

export interface TransferRemainingInput {
  progressId: string;
  toPrinterId: string;
  incidentId: string;
}
