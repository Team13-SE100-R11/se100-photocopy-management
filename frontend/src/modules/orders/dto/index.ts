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
