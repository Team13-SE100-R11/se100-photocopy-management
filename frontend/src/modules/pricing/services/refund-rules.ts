import type { BillingOrder, InvoiceRecord, InvoiceStatus, RefundRecord, RefundStatus } from "../dto";

export const STAFF_REFUND_LIMIT = 50_000;

export function canApproveRefund(role: "admin" | "staff", amount: number): boolean {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  return role === "admin" || amount <= STAFF_REFUND_LIMIT;
}

const plain = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/** Trang Hoàn tiền chỉ tải chừng này đơn mới nhất, nên ô tìm cũng chỉ tìm trong đó */
export const BILLING_ORDER_LIMIT = 300;

/** Đưa số điện thoại về dạng 0…; +84 luôn là đầu số quốc tế nên đổi được cả khi mới gõ dở */
const localPhone = (s: string) =>
  /^\s*\+\s*84/.test(s) ? s.replace(/\D/g, "").replace(/^840?/, "0") : s.replace(/\D/g, "").replace(/^84(?=\d{9}$)/, "0");

/**
 * Tìm đơn để hoàn tiền theo mã đơn, tên khách (có hoặc không dấu) hoặc số điện thoại.
 * Kết quả đầu được chọn sẵn nên xếp theo độ khớp: đuôi mã đơn, rồi mã/tên, cuối cùng mới đến số điện thoại.
 */
export function filterBillingOrders(orders: BillingOrder[], query: string): BillingOrder[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return orders;
  const phoneQuery = /^[\d\s.+-]+$/.test(query) ? localPhone(query) : "";
  const byCode: BillingOrder[] = [];
  const byText: BillingOrder[] = [];
  const byPhone: BillingOrder[] = [];
  for (const o of orders) {
    const text = plain(`${o.code} ${o.customer}`);
    if (words.length === 1 && plain(o.code).endsWith(words[0])) byCode.push(o);
    else if (words.every((w) => text.includes(w))) byText.push(o);
    else if (phoneQuery.length >= 3 && localPhone(o.phone ?? "").includes(phoneQuery)) byPhone.push(o);
  }
  return [...byCode, ...byText, ...byPhone];
}

export function validateTaxCode(taxCode: string): string | null {
  const clean = taxCode.replace(/[\s-]/g, "");
  if (!clean) return null;
  return /^\d{10}(\d{3})?$/.test(clean) ? clean : null;
}

export function validatePaymentRequest(input: {
  method: "cash" | "bank_transfer";
  amount: number;
  remaining: number;
  externalTxnId?: string;
}): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return "Số tiền thu phải lớn hơn 0.";
  }
  if (input.amount > input.remaining) {
    return "Số tiền thu vượt quá phần còn lại của đơn hàng.";
  }
  if (input.method === "bank_transfer") {
    const txn = input.externalTxnId?.trim() ?? "";
    if (txn.length < 5) {
      return "Chuyển khoản bắt buộc có mã giao dịch ngân hàng (tối thiểu 5 ký tự).";
    }
  }
  return null;
}

export interface DbInvoiceRow {
  id: string;
  invoice_code: string;
  order_id: string;
  status: "issued" | "adjusted" | "voided";
  buyer_name: string | null;
  tax_code: string | null;
  total_amount: number | string;
  issued_at: string;
  note?: string | null;
  print_orders?: { order_code?: string } | null;
}

export interface DbRefundRow {
  id: string;
  refund_code: string;
  order_id: string;
  amount: number | string;
  reason: string;
  status: "pending" | "approved" | "rejected" | "paid";
  refund_txn_id?: string | null;
  decision_note?: string | null;
  created_at: string;
  print_orders?: {
    order_code?: string;
    customers?: { customer_name?: string } | null;
  } | null;
}

function formatVnShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const pickPart = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${pickPart("day")}/${pickPart("month")} ${pickPart("hour")}:${pickPart("minute")}`;
}

export function mapDbInvoiceToRecord(row: DbInvoiceRow): InvoiceRecord {
  const status: InvoiceStatus =
    row.status === "adjusted"
      ? "adjustment"
      : row.status === "voided"
        ? "cancelled"
        : "issued";
  const amount = Math.abs(Number(row.total_amount ?? 0));
  return {
    id: row.id,
    no: row.invoice_code,
    order: row.print_orders?.order_code ?? row.order_id,
    buyer: row.buyer_name ?? "Khách hàng",
    taxCode: row.tax_code ?? undefined,
    // Hóa đơn điều chỉnh giảm lưu dương trong DB (PR #185 CHECK >= 0), hiển thị âm trên UI
    total: status === "adjustment" ? -amount : amount,
    status,
    issuedAt: formatVnShort(row.issued_at),
    note: row.note ?? undefined,
  };
}

export function mapDbRefundToRecord(row: DbRefundRow): RefundRecord {
  const status: RefundStatus =
    row.status === "paid" || row.status === "approved"
      ? "done"
      : row.status === "rejected"
        ? "rejected"
        : "pending";
  return {
    dbId: row.id,
    id: row.refund_code,
    order: row.print_orders?.order_code ?? row.order_id,
    customer: row.print_orders?.customers?.customer_name ?? "Khách hàng",
    situation: "cancelPrinting",
    basis: row.reason,
    amount: Number(row.amount ?? 0),
    status,
    requestedBy: "Nhân viên quầy",
    txnId: row.refund_txn_id ?? undefined,
    note: row.decision_note ?? undefined,
    time: formatVnShort(row.created_at),
  };
}
