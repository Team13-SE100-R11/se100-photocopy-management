const vnd = new Intl.NumberFormat("vi-VN");

export const formatVnd = (n: number) => `${vnd.format(n)}đ`;
export const formatPct = (n: number) =>
  `${n.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

/** Số có dấu, dùng cho chênh lệch: +20.000đ, −5.000đ */
export const formatSignedVnd = (n: number) =>
  n === 0 ? "0đ" : `${n > 0 ? "+" : "−"}${vnd.format(Math.abs(n))}đ`;
