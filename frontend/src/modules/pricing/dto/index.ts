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
  /** UUID đơn hàng trong public.print_orders (khi nối Supabase) */
  id?: string;
  code: string;
  customer: string;
  total: number;
  paid: number;
  channel: HandoverChannel;
  handover: HandoverStatus;
  readyForPickup?: boolean;
  /** Ví dụ "Đã đóng gói tại quầy B" */
  note?: string;
  detail?: SettlementDetail;
}

export type * from "./contracts";
export type RefundSituation = "cancelUnprinted" | "cancelPrinting" | "repriced" | "shopDefect";
export type RefundStatus = "pending" | "done" | "rejected";

export interface BillingOrder {
  /** UUID đơn hàng trong public.print_orders (khi nối Supabase) */
  id?: string;
  code: string;
  customer: string;
  phone?: string;
  total: number;
  paid: number;
  /** Đã trả trừ các khoản hoàn đã duyệt hoặc đang chờ */
  refundable?: number;
  cancelled?: boolean;
  unitPrice: number;
  pages: number;
}

export interface RefundRecord {
  /** UUID thật trong public.refund_requests (khi nối Supabase) */
  dbId?: string;
  id: string;
  order: string;
  customer: string;
  situation: RefundSituation;
  basis: string;
  amount: number;
  status: RefundStatus;
  requestedBy: string;
  handledBy?: string;
  txnId?: string;
  note?: string;
  time: string;
}

export type InvoiceStatus = "issued" | "cancelled" | "adjustment";

export interface InvoiceRecord {
  id: string;
  no: string;
  order: string;
  buyer: string;
  taxCode?: string;
  total: number;
  status: InvoiceStatus;
  issuedAt: string;
  note?: string;
}

export interface InvoiceListFilter {
  query?: string;
  status?: "all" | InvoiceStatus;
}
