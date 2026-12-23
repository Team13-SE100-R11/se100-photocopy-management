// DTO hợp đồng của phân hệ orders (docs/data/orders.md).
export type OrderChannel = "online" | "counter";
export type OrderStatusValue =
  | "pending"
  | "quoted"
  | "confirmed"
  | "queued"
  | "printing"
  | "completed"
  | "delivered"
  | "cancelled";

export interface OrderView {
  id: string;
  orderCode: string;
  customerId: string;
  channel: OrderChannel;
  status: OrderStatusValue;
  isPriority: boolean;
  totalAmount: number;
  dueAt: string | null;
  createdAt: string;
}

export interface CreateOrderInput {
  customerId: string;
  channel: OrderChannel;
  dueAt?: string;
  note?: string;
}

export interface AddFileInput {
  orderId: string;
  source: { type: "storage"; fileName: string; sizeBytes: number } | { type: "external_link"; url: string };
}
