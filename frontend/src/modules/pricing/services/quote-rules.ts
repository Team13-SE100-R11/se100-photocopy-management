/** Quy tắc báo giá và cọc (#76, #77). Hàm thuần, không đụng DB, để test và dùng ở cả server lẫn giao diện. */

export const DEFAULT_QUOTE_HOLD_MINUTES = 30;

export const DEPOSIT_PCT = 50;
/** Đơn có tổng tiền trên ngưỡng này mới phải đặt cọc */
export const DEPOSIT_THRESHOLD = 200_000;

/** Thời điểm hết hiệu lực của báo giá tạo lúc `createdAt` */
export function quoteValidUntil(createdAt: Date, holdMinutes = DEFAULT_QUOTE_HOLD_MINUTES): Date {
  return new Date(createdAt.getTime() + holdMinutes * 60_000);
}

/** Báo giá hết hạn khi đã đến hoặc quá `validUntil` */
export function isQuoteExpired(validUntil: Date, now: Date): boolean {
  return now.getTime() >= validUntil.getTime();
}

/** Số phút còn lại (làm tròn lên), 0 nếu đã hết hạn */
export function quoteMinutesLeft(validUntil: Date, now: Date): number {
  return Math.max(0, Math.ceil((validUntil.getTime() - now.getTime()) / 60_000));
}

/** Quy tắc cọc lấy từ chính sách kinh doanh đang hiệu lực */
export interface DepositPolicy {
  /** Đơn trên mức này phải đặt cọc (đ) */
  threshold: number;
  /** Tỷ lệ cọc (%) */
  pct: number;
  /** Bỏ đơn từ số lần này thì phải trả trước 100% */
  noShowPrepay: number;
}

/** Nhân viên tự duyệt hoàn tiền tới mức này khi chưa ban hành chính sách */
export const DEFAULT_STAFF_REFUND_LIMIT = 50_000;

export const DEFAULT_DEPOSIT_POLICY: DepositPolicy = { threshold: DEPOSIT_THRESHOLD, pct: DEPOSIT_PCT, noShowPrepay: 2 };

/** Khách phải trả trước toàn bộ: bị gắn cờ, hoặc đã bỏ đơn đủ số lần theo chính sách */
export function needsPrepay(
  customer: { no_show_count?: number | null; is_prepay_required?: boolean | null } | null | undefined,
  policy: DepositPolicy = DEFAULT_DEPOSIT_POLICY,
): boolean {
  return customer?.is_prepay_required === true || (policy.noShowPrepay > 0 && (customer?.no_show_count ?? 0) >= policy.noShowPrepay);
}

const roundUp1000 = (v: number) => Math.ceil(v / 1000) * 1000;

/**
 * Số tiền phải trả trước khi in:
 * - khách bị gắn cờ trả trước (bỏ đơn từ 2 lần): 100% tổng tiền, bất kể giá trị đơn;
 * - đơn trên ngưỡng của chính sách (mặc định 200.000đ): cọc theo tỷ lệ (mặc định 50%, làm tròn lên 1.000đ);
 * - còn lại: 0.
 */
export function computeDeposit(input: { total: number; prepayRequired: boolean; policy?: DepositPolicy }): number {
  const { total, prepayRequired, policy = DEFAULT_DEPOSIT_POLICY } = input;
  if (total <= 0) return 0;
  if (prepayRequired) return total;
  if (total <= policy.threshold) return 0;
  return Math.min(total, roundUp1000((total * policy.pct) / 100));
}
