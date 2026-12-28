import { pick } from "@/lib/mock-config";
import type { Customer, OrderFile } from "../dto";
import { customers, finishings, paperSizes, papers, sampleFiles } from "../services/pricing";
import { trackedOrders, type DepositState, type TrackedOrder } from "../services/tracking-mock";
import {
  getSavedOrders,
  getServerSavedOrders,
  loadSavedOrders,
  saveOrder,
  setDepositState,
  setOrderStep,
  subscribeOrders,
} from "../services/tracking-store";

/**
 * Lớp truy cập dữ liệu phân hệ Orders (#72, #160).
 * Giao diện chỉ gọi `orderRepository`, không import trực tiếp tệp mock.
 * Khi tắt dữ liệu mẫu, đơn thật đọc qua API nên các danh sách ở đây trả về rỗng.
 */
const NO_ORDERS: TrackedOrder[] = [];

export const orderRepository = {
  listCustomers: (): Customer[] => pick("orderRepository.listCustomers", () => customers, () => []),
  listSampleFiles: (): OrderFile[] => pick("orderRepository.listSampleFiles", () => sampleFiles, () => []),
  // Danh mục cố định, dùng chung cho cả hai chế độ
  listPapers: () => papers,
  listFinishings: () => finishings,
  listPaperSizes: () => paperSizes,
  listTracked: (): TrackedOrder[] => pick("orderRepository.listTracked", () => trackedOrders, () => NO_ORDERS),
  listSaved: (ownerId?: string): TrackedOrder[] => pick("orderRepository.listSaved", () => loadSavedOrders(ownerId), () => NO_ORDERS),
  save: (order: TrackedOrder): void => pick("orderRepository.save", () => saveOrder(order)),
  updateDepositState: (code: string, state: DepositState, txnId?: string): void =>
    pick("orderRepository.updateDepositState", () => setDepositState(code, state, txnId)),
  updateStep: (code: string, step: number): void => pick("orderRepository.updateStep", () => setOrderStep(code, step)),
  subscribe: (cb: () => void) => pick("orderRepository.subscribe", () => subscribeOrders(cb), () => () => {}),
  getSavedSnapshot: (): TrackedOrder[] => pick("orderRepository.getSavedSnapshot", () => getSavedOrders(), () => NO_ORDERS),
  getServerSavedSnapshot: (): TrackedOrder[] => pick("orderRepository.getServerSavedSnapshot", () => getServerSavedOrders(), () => NO_ORDERS),
};
