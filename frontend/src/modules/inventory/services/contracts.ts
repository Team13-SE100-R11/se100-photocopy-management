import type { Result } from "@/lib/service-result";
import type { StockAdjustInput, StockReceiptInput, SupplyView } from "../dto/contracts";

/** Kho vật tư: nhập, xuất theo sản lượng in, kiểm kê, cảnh báo tồn thấp */
export interface InventoryService {
  list(): Promise<Result<SupplyView[]>>;
  receive(input: StockReceiptInput): Promise<Result<{ receiptId: string }>>;
  /** Trừ tồn nguyên tử (hàm DB), từ chối khi tồn âm */
  consume(supplyId: string, qty: number, progressId: string): Promise<Result<SupplyView>>;
  adjust(input: StockAdjustInput): Promise<Result<SupplyView>>;
}

export interface InventoryRepository {
  listSupplies(): Promise<SupplyView[]>;
}
