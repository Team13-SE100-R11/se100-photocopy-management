/** Thời gian hiệu lực của mã VietQR: 10 phút (#80) */
export const VIETQR_TTL_SECONDS = 600;

export interface VietQrBankConfig {
  bin: string;
  name: string;
  account: string;
  holder: string;
  template: string;
}

function formatAccountDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

const rawAccount = process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NO?.trim() || "068899998888";

export const VIETQR_BANK: VietQrBankConfig = {
  bin: process.env.NEXT_PUBLIC_VIETQR_BANK_BIN?.trim() || "970422",
  name: process.env.NEXT_PUBLIC_VIETQR_BANK_NAME?.trim() || "MB Bank (Quân Đội)",
  account: formatAccountDisplay(rawAccount),
  holder: process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NAME?.trim() || "CTY TNHH IN AN PRINTFLOW",
  template: process.env.NEXT_PUBLIC_VIETQR_TEMPLATE?.trim() || "compact2",
};

/** Chuẩn hóa nội dung chuyển khoản VietQR: không dấu, chỉ chữ/số/khoảng trắng/gạch nối, tối đa 25 ký tự */
export function sanitizeTransferContent(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/#/g, "")
    .replace(/[^A-Za-z0-9 -]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 25);
}

/** Tạo URL ảnh VietQR QuickLink theo chuẩn NAPAS 247 */
export function buildVietQrUrl({
  amount,
  orderCode,
  bankBin = VIETQR_BANK.bin,
  accountNo = VIETQR_BANK.account,
  accountName = VIETQR_BANK.holder,
  template = VIETQR_BANK.template,
}: {
  amount: number;
  orderCode: string;
  bankBin?: string;
  accountNo?: string;
  accountName?: string;
  template?: string;
}): string {
  const cleanAcc = accountNo.replace(/\D/g, "");
  const cleanAmount = Math.max(0, Math.round(amount));
  const addInfo = sanitizeTransferContent(orderCode);
  const params = new URLSearchParams({
    amount: String(cleanAmount),
    addInfo,
    accountName,
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(cleanAcc)}-${encodeURIComponent(template)}.png?${params.toString()}`;
}

/** Định dạng số giây còn lại thành MM:SS */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}
