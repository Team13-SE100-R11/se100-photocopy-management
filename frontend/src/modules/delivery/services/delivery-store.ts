export type NotificationType =
  | "order_status"
  | "pickup_reminder"
  | "incident_delay"
  | "claim_update"
  | "care_reply"
  | "system";

export interface DeliveryNotification {
  id: string;
  eventKey: string;
  ownerId: string;
  phone?: string;
  orderCode?: string;
  type: NotificationType;
  title: string;
  content: string;
  step?: number;
  createdAt: string;
  readAt?: string;
}

export interface PickupContactLog {
  id: string;
  orderCode: string;
  attempt: number;
  result: "reached" | "no_answer" | "rescheduled" | "confirmed_pickup";
  note: string;
  rescheduledAt?: string;
  actedBy: string;
  createdAt: string;
}

interface DeliveryState {
  notifications: DeliveryNotification[];
  contacts: PickupContactLog[];
  abandoned: Record<string, { phone: string; actor: string; reason: string; createdAt: string }>;
  noShowCounts: Record<string, number>;
}

const STORAGE_KEY = "printflow.delivery-state.v1";
const CHANGE_EVENT = "printflow:delivery-state";
const EMPTY_STATE: DeliveryState = { notifications: [], contacts: [], abandoned: {}, noShowCounts: {} };
let cachedRaw: string | null = null;
let cachedState = EMPTY_STATE;

function readState(): DeliveryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedState;
    cachedRaw = raw;
    if (!raw) {
      cachedState = EMPTY_STATE;
      return cachedState;
    }

    const parsed = JSON.parse(raw) as Partial<DeliveryState>;
    cachedState = {
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      abandoned: parsed.abandoned && typeof parsed.abandoned === "object" ? parsed.abandoned : {},
      noShowCounts: parsed.noShowCounts && typeof parsed.noShowCounts === "object" ? parsed.noShowCounts : {},
    };
    return cachedState;
  } catch {
    return EMPTY_STATE;
  }
}

function writeState(state: DeliveryState) {
  const raw = JSON.stringify(state);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    /* Keep the current page usable when browser storage is unavailable. */
  }
  cachedRaw = raw;
  cachedState = state;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeDelivery(cb: () => void) {
  const onStorage = (event: StorageEvent) => event.key === STORAGE_KEY && cb();
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function getDeliveryState() {
  return readState();
}

export function getServerDeliveryState() {
  return EMPTY_STATE;
}

export function createNotificationOnce(input: Omit<DeliveryNotification, "id" | "createdAt" | "readAt">) {
  const state = readState();
  if (state.notifications.some((notification) => notification.eventKey === input.eventKey)) return false;

  const notification: DeliveryNotification = {
    ...input,
    id: `notice-${Date.now().toString(36)}-${state.notifications.length}`,
    createdAt: new Date().toISOString(),
  };
  writeState({ ...state, notifications: [notification, ...state.notifications].slice(0, 200) });
  return true;
}

export function seedNotification(input: Omit<DeliveryNotification, "id" | "createdAt" | "readAt">) {
  createNotificationOnce(input);
}

export function markNotificationsRead(eventKeys: string[], ownerId: string) {
  if (!eventKeys.length) return;
  const wanted = new Set(eventKeys);
  const state = readState();
  const now = new Date().toISOString();
  const notifications = state.notifications.map((notification) =>
    notification.ownerId === ownerId && wanted.has(notification.eventKey) && !notification.readAt
      ? { ...notification, readAt: now }
      : notification,
  );
  if (notifications.some((notification, index) => notification !== state.notifications[index])) {
    writeState({ ...state, notifications });
  }
}

/** Khách hẹn ngày lấy xa thì chỉ tính là chờ nhận từ ngày hẹn */
export function pickupWaitingSince(readyAt: string, dueAt?: string) {
  return dueAt && Date.parse(dueAt) > Date.parse(readyAt) ? dueAt : readyAt;
}

export function syncPickupReminders(
  orders: Array<{ code: string; ownerId: string; phone?: string; title: string; step: number; readyAt?: string; dueAt?: string; abandonedAt?: string }>,
  now = Date.now(),
) {
  for (const order of orders) {
    if (order.step !== 4 || !order.readyAt || order.abandonedAt) continue;
    const age = now - new Date(pickupWaitingSince(order.readyAt, order.dueAt)).getTime();
    if (!Number.isFinite(age) || age < 0) continue;

    const reminders = [
      { days: 1, key: "reminder_day_1", title: "Nhắc nhận đơn", content: `Đơn ${order.code} đã sẵn sàng nhận từ hôm qua.` },
      { days: 3, key: "reminder_day_3", title: "Nhắc nhận đơn lần 2", content: `Đơn ${order.code} đã sẵn sàng nhận được 3 ngày.` },
      { days: 7, key: "overdue_day_7", title: "Đơn quá hạn nhận", content: `Đơn ${order.code} đã quá hạn nhận hơn 7 ngày.` },
    ];

    for (const reminder of reminders) {
      const threshold = reminder.days * 24 * 60 * 60 * 1000;
      if (age < threshold || (reminder.days === 7 && age <= threshold)) continue;
      createNotificationOnce({
        eventKey: `order:${order.code}:${reminder.key}`,
        ownerId: order.ownerId,
        phone: order.phone,
        orderCode: order.code,
        type: "pickup_reminder",
        title: reminder.title,
        content: `${reminder.content} ${order.title}`,
        step: 4,
      });
    }
  }
}

export function recordPickupContact(input: {
  orderCode: string;
  result: PickupContactLog["result"];
  note: string;
  rescheduledAt?: string;
  actedBy: string;
}) {
  const state = readState();
  const attempt = state.contacts.filter((contact) => contact.orderCode === input.orderCode).length + 1;
  const contact: PickupContactLog = {
    ...input,
    id: `contact-${Date.now().toString(36)}-${attempt}`,
    attempt,
    createdAt: new Date().toISOString(),
  };
  writeState({ ...state, contacts: [contact, ...state.contacts].slice(0, 300) });
}

export function confirmOrderAbandoned(input: { orderCode: string; phone: string; actor: string; reason: string; ownerId: string; title: string }) {
  const phoneKey = input.phone.replace(/\D/g, "");
  if (!phoneKey) return false;

  const state = readState();
  if (state.abandoned[input.orderCode]) return false;
  const now = new Date().toISOString();
  const contact: PickupContactLog = {
    id: `contact-${Date.now().toString(36)}-abandoned`,
    orderCode: input.orderCode,
    attempt: state.contacts.filter((item) => item.orderCode === input.orderCode).length + 1,
    result: "no_answer",
    note: input.reason,
    actedBy: input.actor,
    createdAt: now,
  };

  writeState({
    ...state,
    contacts: [contact, ...state.contacts].slice(0, 300),
    abandoned: { ...state.abandoned, [input.orderCode]: { phone: phoneKey, actor: input.actor, reason: input.reason, createdAt: now } },
    noShowCounts: { ...state.noShowCounts, [phoneKey]: (state.noShowCounts[phoneKey] ?? 0) + 1 },
  });
  createNotificationOnce({
    eventKey: `order:${input.orderCode}:abandoned`,
    ownerId: input.ownerId,
    phone: input.phone,
    orderCode: input.orderCode,
    type: "system",
    title: "Đơn đã được xác nhận bỏ",
    content: `Đơn ${input.orderCode} (${input.title}) đã được cửa hàng ghi nhận là không đến nhận.`,
    step: 4,
  });
  return true;
}

export function isOrderAbandoned(orderCode: string) {
  return Boolean(readState().abandoned[orderCode]);
}

export function getNoShowCount(phone: string) {
  return readState().noShowCounts[phone.replace(/\D/g, "")] ?? 0;
}
