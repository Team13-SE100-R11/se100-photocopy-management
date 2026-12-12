import { pick } from "@/lib/mock-config";
import type { StockItem } from "../dto";
import { suppliers } from "../services";
import { initialStock } from "../services/stock";

/**
 * Ví dụ mẫu cho quy ước #160: giao diện chỉ gọi repository, repository chọn mock hoặc backend thật.
 * Khi nối Supabase, thêm hàm thật vào tham số thứ ba, không cần sửa component.
 */
export const stockRepository = {
  list: (): StockItem[] => pick("stockRepository.list", () => initialStock),
  listSuppliers: (): string[] => pick("stockRepository.listSuppliers", () => suppliers),
};
