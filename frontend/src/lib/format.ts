const vnd = new Intl.NumberFormat("vi-VN");

export const formatVnd = (n: number) => `${vnd.format(n)}đ`;
/** Thu tiền mặt làm tròn lên 1.000đ để khỏi thối tiền lẻ; chuyển khoản/QR giữ nguyên số tiền */
export const roundCash = (n: number) => Math.ceil(n / 1000) * 1000;
export const formatPct = (n: number) =>
  `${n.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

/** Số có dấu, dùng cho chênh lệch: +20.000đ, −5.000đ */
export const formatSignedVnd = (n: number) =>
  n === 0 ? "0đ" : `${n > 0 ? "+" : "−"}${vnd.format(Math.abs(n))}đ`;
