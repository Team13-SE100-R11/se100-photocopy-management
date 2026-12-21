import type { HandoverChannel, HandoverStatus } from "@/modules/delivery/dto";

/** Cửa hàng chỉ nhận tiền mặt hoặc chuyển khoản VietQR */
export type PayMethod = "qr" | "cash";

export interface SettlementItem {
  title: string;
  detail: string;
  amount: number;
}

export interface SettlementDetail {
  contact: string;
  taxCode?: string;
  /** Điểm tích lũy khách đã dùng để giảm giá đơn này */
  pointsUsed?: number;
  items: SettlementItem[];
}

export interface SettlementRow {
  code: string;
  customer: string;
  total: number;
  paid: number;
  channel: HandoverChannel;
  handover: HandoverStatus;
  /** Ví dụ "Đã đóng gói tại quầy B" */
  note?: string;
  detail?: SettlementDetail;
}

export type * from "./contracts";
