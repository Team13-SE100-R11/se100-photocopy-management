// DTO hợp đồng của phân hệ pricing (docs/data/pricing.md). Tên cột DB snake_case đổi sang camelCase.
export type PriceVersionStatus = "draft" | "scheduled" | "active" | "retired";
export type PriceRuleType = "base" | "paper" | "finishing" | "qty_tier" | "surcharge" | "setting";
export type QuoteStatus = "draft" | "sent" | "accepted" | "expired" | "superseded";
export type PaymentKind = "deposit" | "balance" | "full";
export type PaymentMethod = "cash" | "bank_transfer";
export type RefundStatus = "pending" | "approved" | "rejected" | "paid";

export interface PriceRuleView {
  id: string;
  ruleType: PriceRuleType;
  ruleKey: string;
  value: number;
  unit: string | null;
  qtyMin: number | null;
  qtyMax: number | null;
}

export interface PriceVersionView {
  id: string;
  versionNo: number;
  status: PriceVersionStatus;
  effectiveFrom: string;
  rules: PriceRuleView[];
}

export interface QuoteLineView {
  id: string;
  lineType: "print" | "finishing" | "urgent_fee" | "file_edit" | "discount";
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface QuoteView {
  id: string;
  quoteCode: string;
  orderId: string;
  status: QuoteStatus;
  subtotal: number;
  totalAmount: number;
  depositRequired: number;
  validUntil: string;
  lines: QuoteLineView[];
}

export interface CreateQuoteInput {
  orderId: string;
  urgent: boolean;
}

export interface RecordPaymentInput {
  orderId: string;
  quoteId?: string;
  kind: PaymentKind;
  method: PaymentMethod;
  amount: number;
  /** Bắt buộc khi chuyển khoản */
  externalTxnId?: string;
}

export interface PaymentView {
  id: string;
  paymentCode: string;
  orderId: string;
  kind: PaymentKind;
  method: PaymentMethod;
  amount: number;
  receivedAt: string;
}

export interface CreateRefundInput {
  orderId: string;
  paymentId?: string;
  amount: number;
  reason: string;
}

export interface RefundView {
  id: string;
  refundCode: string;
  orderId: string;
  amount: number;
  status: RefundStatus;
}
