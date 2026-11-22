// Chương trình tích điểm: phần mở rộng ngoài báo cáo, dùng chung cho phía khách và phía nhân viên.
// Điểm chỉ quy đổi thành giảm giá trên phiếu thanh toán (Tổng thanh toán = Thành tiền − Giảm giá, QĐ7).

/** Mỗi 10.000đ đã thanh toán đủ được 1 điểm */
export const POINT_EARN_PER_VND = 10_000;
/** 1 điểm giảm 100đ */
export const POINT_VALUE_VND = 100;
/** Phải dùng tối thiểu từng này điểm mỗi lần */
export const MIN_REDEEM_POINTS = 50;
/** Điểm chỉ được trừ tối đa từng này % thành tiền */
export const MAX_REDEEM_PCT = 30;

export const pointsToVnd = (points: number) => points * POINT_VALUE_VND;

/** Điểm nhận được khi đơn thanh toán đủ */
export const pointsEarned = (paid: number) => Math.max(0, Math.floor(paid / POINT_EARN_PER_VND));

/** Số điểm tối đa có thể dùng cho đơn có thành tiền `subtotal`; 0 nếu chưa đủ điều kiện */
export function maxRedeemable(points: number, subtotal: number) {
  const byCap = Math.floor((subtotal * MAX_REDEEM_PCT) / 100 / POINT_VALUE_VND);
  const usable = Math.min(points, byCap);
  return usable >= MIN_REDEEM_POINTS ? usable : 0;
}
