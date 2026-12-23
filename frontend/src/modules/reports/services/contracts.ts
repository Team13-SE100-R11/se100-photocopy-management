import type { Result } from "@/lib/service-result";
import type { PolicyView, RevenuePoint, RevenueReportInput } from "../dto/contracts";

/** Chính sách kinh doanh (hủy, đổi, hoàn tiền, cọc) và áp dụng cho đơn (#117–#121) */
export interface PolicyService {
  getActive(): Promise<Result<PolicyView>>;
  issue(draftId: string): Promise<Result<PolicyView>>;
}

/** Báo cáo doanh thu, giờ cao điểm, máy, vật tư; xuất Excel/PDF */
export interface ReportService {
  revenue(input: RevenueReportInput): Promise<Result<RevenuePoint[]>>;
  closePeriod(from: string, to: string): Promise<Result<{ snapshotId: string }>>;
}

export interface ReportRepository {
  listRevenue(input: RevenueReportInput): Promise<RevenuePoint[]>;
}
