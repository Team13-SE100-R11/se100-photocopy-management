import type { Result } from "@/lib/service-result";
import type {
  CreateQuoteInput,
  CreateRefundInput,
  PaymentView,
  PriceRuleView,
  PriceVersionView,
  QuoteView,
  RecordPaymentInput,
  RefundView,
} from "../dto/contracts";

/** Quản lý phiên bản bảng giá (#74). Chỉ Admin (quyền pricing.manage). */
export interface PriceVersionService {
  getActive(): Promise<Result<PriceVersionView>>;
  createDraft(rules: Omit<PriceRuleView, "id">[], effectiveFrom: string): Promise<Result<PriceVersionView>>;
  activate(versionId: string): Promise<Result<PriceVersionView>>;
}

/** Báo giá, cọc, hiệu lực 30 phút (#75–#77) */
export interface QuoteService {
  create(input: CreateQuoteInput): Promise<Result<QuoteView>>;
  accept(quoteId: string): Promise<Result<QuoteView>>;
  /** Chuyển các báo giá quá hạn sang expired; gọi từ cron */
  expireDue(now: Date): Promise<Result<{ expired: number }>>;
}

/** Thu tiền và xuất hóa đơn; chống trùng mã giao dịch ngân hàng */
export interface PaymentService {
  record(input: RecordPaymentInput): Promise<Result<PaymentView>>;
  listByOrder(orderId: string): Promise<Result<PaymentView[]>>;
}

/** Hoàn tiền; nhân viên duyệt đến 50.000đ, trên mức đó cần quyền payments.refund */
export interface RefundService {
  request(input: CreateRefundInput): Promise<Result<RefundView>>;
  decide(refundId: string, approve: boolean): Promise<Result<RefundView>>;
}

/** DAO: chỉ truy vấn, không chứa quy tắc */
export interface PricingRepository {
  findActiveVersion(): Promise<PriceVersionView | null>;
  findOpenQuoteByOrder(orderId: string): Promise<QuoteView | null>;
}
