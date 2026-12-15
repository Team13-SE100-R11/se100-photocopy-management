/** Số liệu một ngày, ứng với các view báo cáo trong docs/data/reports.md */
export interface DayStat {
  /** yyyy-mm-dd */
  day: string;
  counter: number;
  remote: number;
  cash: number;
  transfer: number;
  refund: number;
  printers: { id: string; name: string; pages: number; busyMinutes: number; incidents: number }[];
  materials: { id: string; name: string; unit: string; used: number; damaged: number }[];
  /** Số đơn theo giờ (view v_hourly_orders) */
  hours: Record<number, number>;
}

/** Phần số liệu nguồn dữ liệu hiện có; phần chưa có thì giao diện ẩn đi, không hiện số 0 gây hiểu nhầm */
export interface ReportScope {
  revenue: boolean;
  printers: boolean;
  materials: boolean;
}

/** Tầng DAO của báo cáo: giao diện chỉ dùng kiểu này, không biết dữ liệu là mẫu hay từ Supabase */
export interface ReportRepository {
  scope: ReportScope;
  /** Các ngày trong khoảng [from, to], cũ trước mới sau */
  days(from: string, to: string): Promise<DayStat[]>;
  /** Khoảng ngày được chọn */
  bounds(): { from: string; to: string };
}

/** Kết quả server action: lỗi trả về dạng chữ vì Next.js ẩn nội dung lỗi ném ra ở bản production */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
