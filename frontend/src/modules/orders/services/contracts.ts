import type { Result } from "@/lib/service-result";
import type { AddFileInput, CreateOrderInput, OrderStatusValue, OrderView } from "../dto/contracts";

/** Vòng đời đơn in (#64–#71) */
export interface OrderService {
  create(input: CreateOrderInput): Promise<Result<OrderView>>;
  getByCode(orderCode: string): Promise<Result<OrderView>>;
  /** Khách vãng lai: tra cứu bằng mã đơn + số điện thoại đã xác minh OTP */
  lookupAsGuest(orderCode: string, phone: string): Promise<Result<OrderView>>;
  addFile(input: AddFileInput): Promise<Result<{ fileId: string; uploadUrl?: string }>>;
  changeStatus(orderId: string, to: OrderStatusValue, reason?: string): Promise<Result<OrderView>>;
  cancel(orderId: string, reason: string): Promise<Result<OrderView>>;
}

export interface OrderRepository {
  findByCode(orderCode: string): Promise<OrderView | null>;
}
