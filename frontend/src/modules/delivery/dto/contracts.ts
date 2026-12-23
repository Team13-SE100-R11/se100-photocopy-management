// DTO hợp đồng của phân hệ delivery (docs/data/delivery.md).
export interface DeliveryView {
  id: string;
  deliveryCode: string;
  orderId: string;
  status: string;
}

export interface HandoverInput {
  orderId: string;
  /** Số tiền còn lại thu khi bàn giao */
  collectedAmount: number;
  note?: string;
}

export interface NotificationView {
  id: string;
  orderId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface ContactLogInput {
  orderId: string;
  channel: "phone" | "sms" | "in_person";
  outcome: string;
}
