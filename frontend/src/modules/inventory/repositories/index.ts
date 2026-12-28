import { pick } from "@/lib/mock-config";
import type { StockItem } from "../dto";
import { suppliers } from "../services";
import { initialStock } from "../services/stock";

/**
 * Dữ liệu mẫu ban đầu của kho (#160). Khi tắt dữ liệu mẫu, kho thật tải qua server action nên ban đầu là rỗng.
 */
export const stockRepository = {
  list: (): StockItem[] => pick("stockRepository.list", () => initialStock, () => []),
  listSuppliers: (): string[] => pick("stockRepository.listSuppliers", () => suppliers, () => []),
};
