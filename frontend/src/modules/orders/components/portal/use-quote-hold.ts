import { useEffect, useState } from "react";
import { isQuoteExpired, quoteMinutesLeft, quoteValidUntil } from "@/modules/pricing/services/quote-rules";

/** Thời hạn giữ báo giá trên trang đặt in (#76): tính từ lúc khách bắt đầu thấy giá. */
export function useQuoteHold() {
  const [quotedAt, setQuotedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (quotedAt === null) return;
    const i = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(i);
  }, [quotedAt]);

  const validUntil = quotedAt === null ? null : quoteValidUntil(new Date(quotedAt));

  return {
    /** Số phút còn lại, null khi chưa có báo giá */
    minutesLeft: validUntil && quoteMinutesLeft(validUntil, new Date(now)),
    expired: validUntil !== null && isQuoteExpired(validUntil, new Date(now)),
    /** Bắt đầu (hoặc làm mới) thời hạn giữ giá */
    start() {
      const t = Date.now();
      setQuotedAt(t);
      setNow(t);
    },
    clear: () => setQuotedAt(null),
    /** Kiểm tra lại đúng thời điểm bấm gửi, không chờ nhịp đồng hồ */
    checkExpired() {
      const t = Date.now();
      setNow(t);
      return validUntil !== null && isQuoteExpired(validUntil, new Date(t));
    },
  };
}
