export type PaperSize = "A4" | "A3" | "A1" | "Decal";
export type ColorMode = "color" | "bw";
export type Sides = 1 | 2;
export type IntakeSource = "counter" | "remote";
export type FinishingId = "spiral" | "glue" | "laminate" | "trim";

export interface PrintConfig {
  size: PaperSize;
  paperId: string;
  color: ColorMode;
  sides: Sides;
  copies: number;
  finishing: FinishingId[];
}

export interface OrderFile {
  id: string;
  name: string;
  sizeMb: number;
  pages: number;
  /** Tổng số trang gốc đọc được từ tệp (PDF, DOCX, PPTX, ảnh) */
  filePages?: number;
  /** Khoảng trang muốn in, ví dụ "2-5, 8"; để trống là in cả tệp (#173) */
  range?: string;
  /** Đang phân tích số trang bất đồng bộ (#67) */
  counting?: boolean;
  /** Nhân viên đã tự nhập số trang */
  pagesEntered?: boolean;
  /** Ghi chú khi đếm trang (ước tính hoặc cần nhập thủ công) */
  pageNote?: string;
  /** Tệp nhị phân thật trên trình duyệt (phục vụ gộp PDF / upload Storage) */
  rawFile?: File;
  /** Khổ gốc nhận diện từ tệp, ví dụ "A1 (594×841mm)" */
  nativeSize: string;
  kind: "pdf" | "doc";
  /** Object URL để xem trước (chỉ có với tệp tải lên thật) */
  previewUrl?: string;
  config: PrintConfig;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  invoice: boolean;
  /** Điểm tích lũy hiện có */
  points: number;
  /** Số lần đã bỏ đơn */
  noShowCount: number;
}

export interface QuoteLine {
  fileId: string;
  title: string;
  detail: string;
  amount: number;
  /** Chi tiết riêng cho phần gia công, nếu có */
  finishing: { label: string; detail: string; amount: number }[];
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  /** Phần cộng thêm do làm tròn tổng tiền lên 1.000đ */
  rounding: number;
  /** Số điểm tối đa có thể dùng cho đơn này (0 nếu chưa đủ điều kiện) */
  redeemablePoints: number;
  pointsUsed: number;
  pointsDiscount: number;
  /** Điểm khách sẽ được tích khi đơn thanh toán đủ */
  pointsEarned: number;
  total: number;
  vatIncluded: number;
  totalPages: number;
}

export type * from "./contracts";
