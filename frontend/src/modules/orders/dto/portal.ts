import type { ColorMode, Sides } from "./index";

export type PortalSize = "A4" | "A3" | "A2" | "A1" | "A0" | "Decal" | "Photo";
export type PortalPaper = "ford80" | "couche150" | "couche300";
export type PortalFinishId = "spiral" | "glue" | "laminate" | "plastic" | "fold" | "trim";
export type DeliverySlot = "today" | "tomorrow";

export interface PortalConfig {
  size: PortalSize;
  paper: PortalPaper;
  color: ColorMode;
  sides: Sides;
  copies: number;
  finishing: PortalFinishId[];
}

export interface PortalFile {
  id: string;
  name: string;
  kind: "pdf" | "doc";
  /** Số trang sẽ in (sau khi áp khoảng trang), dùng để tính tiền */
  pages: number;
  /** Tổng số trang của tệp; chỉ có khi đọc được tệp (PDF, ảnh) */
  filePages?: number;
  /** Khoảng trang muốn in, ví dụ "2-5, 8"; để trống là in cả tệp */
  range?: string;
  /** Đang phân tích số trang bất đồng bộ (#67) */
  counting?: boolean;
  /** Khách đã tự nhập số trang (tệp không tự đếm được) */
  pagesEntered?: boolean;
  /** Ghi chú khi đếm trang (ước tính hoặc cần nhập thủ công) */
  pageNote?: string;
  /** Tệp nhị phân thật trên trình duyệt (phục vụ gộp PDF #174 / upload Storage #66) */
  rawFile?: File;
  sizeMb: number;
  /** Đường link Google Drive/OneDrive với tệp lớn hơn 50MB */
  link?: string;
  /** Ví dụ "A1 (594 × 841 mm)" */
  nativeSize: string;
  /** Nhận xét sau khi kiểm tra tệp, ví dụ "Hợp lệ để in khổ lớn" */
  verdict: string;
  previewUrl?: string;
  config: PortalConfig;
}

export interface PortalQuoteLine {
  key: string;
  title: string;
  detail: string;
  /** Đơn giá hiển thị, ví dụ "6.000đ/bản" */
  unit?: string;
  amount: number;
  free?: boolean;
}

export interface PortalQuote {
  printLines: PortalQuoteLine[];
  finishLines: PortalQuoteLine[];
  subtotal: number;
  /** Phần cộng thêm do làm tròn tổng tiền lên 1.000đ */
  rounding: number;
  redeemablePoints: number;
  pointsUsed: number;
  pointsDiscount: number;
  pointsEarned: number;
  /** Khách đã bỏ đơn từ 2 lần: phải trả trước 100% */
  prepayAll: boolean;
  vat: number;
  total: number;
  deposit: number;
  totalPages: number;
}
