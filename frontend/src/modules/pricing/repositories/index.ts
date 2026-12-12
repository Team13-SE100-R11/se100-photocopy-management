import { pick } from "@/lib/mock-config";
import type { BillingOrder, InvoiceRecord, RefundRecord, SettlementRow } from "../dto";
import { initialBillingOrders, initialInvoices, initialRefunds, initialSettlements } from "../services";

/**
 * Lớp truy cập dữ liệu phân hệ Pricing & Billing (#84, #160).
 * Giao diện chỉ gọi repository, không import trực tiếp tệp mock.
 */
export const settlementRepository = {
  list: (): SettlementRow[] => pick("settlementRepository.list", () => initialSettlements),
};

export const billingRepository = {
  listOrders: (): BillingOrder[] => pick("billingRepository.listOrders", () => initialBillingOrders),
  listRefunds: (): RefundRecord[] => pick("billingRepository.listRefunds", () => initialRefunds),
  listInvoices: (): InvoiceRecord[] => pick("billingRepository.listInvoices", () => initialInvoices),
};
