import type { Result } from "@/lib/service-result";
import type { ContactLogInput, DeliveryView, HandoverInput, NotificationView } from "../dto/contracts";

/** Bàn giao tại quầy, thu nốt tiền, đơn bỏ nhận (#100–#104) */
export interface DeliveryService {
  handOver(input: HandoverInput): Promise<Result<DeliveryView>>;
  logContact(input: ContactLogInput): Promise<Result<{ id: string }>>;
  /** Admin xác nhận bỏ nhận và tăng số lần bỏ của khách */
  confirmAbandoned(orderId: string): Promise<Result<DeliveryView>>;
}

/** Thông báo cho khách và nhắc nhận hàng; chạy từ cron, idempotent */
export interface NotificationService {
  listForCurrentCustomer(): Promise<Result<NotificationView[]>>;
  sendPickupReminders(now: Date): Promise<Result<{ sent: number }>>;
  flushOutbox(): Promise<Result<{ sent: number; failed: number }>>;
}

export interface DeliveryRepository {
  findByOrder(orderId: string): Promise<DeliveryView | null>;
}
