import { nowStamp, type DepositState, type TrackedOrder } from "./tracking-mock";

const KEY = "printflow.tracked-orders";

/** Đơn khách vừa đặt, lưu tạm trong trình duyệt cho đến khi nối Supabase. */
export function loadSavedOrders(ownerId?: string): TrackedOrder[] {
  try {
    const raw = localStorage.getItem(KEY);
    const all = raw ? (JSON.parse(raw) as TrackedOrder[]) : [];
    return ownerId ? all.filter((o) => o.ownerId === ownerId) : all;
  } catch {
    return [];
  }
}

function write(orders: TrackedOrder[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(orders.slice(0, 50)));
  } catch {
    /* bộ nhớ trình duyệt bị chặn: bỏ qua */
  }
}

export function saveOrder(order: TrackedOrder) {
  write([{ times: [nowStamp()], ...order }, ...loadSavedOrders().filter((o) => o.code !== order.code)]);
}

export function setDepositState(code: string, depositState: DepositState) {
  write(loadSavedOrders().map((o) => (o.code === code ? { ...o, depositState, ...(depositState === "reported" ? { depositAt: nowStamp() } : {}) } : o)));
}
