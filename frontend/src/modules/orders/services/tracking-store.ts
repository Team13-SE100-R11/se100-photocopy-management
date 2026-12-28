import { nowStamp, trackedOrders, type DepositState, type TrackedOrder } from "./tracking-mock";
import { createNotificationOnce } from "@/modules/delivery/services";
import type { CopyrightState } from "./tracking-mock";

const KEY = "printflow.tracked-orders";
const EVENT = "printflow:orders";
const EMPTY: TrackedOrder[] = [];

/**
 * Đơn khách đặt online, lưu tạm trong trình duyệt cho đến khi nối Supabase.
 * Trang theo dõi đơn của khách và hàng đợi của nhân viên cùng đọc kho này,
 * nên đặt đơn xong là hai bên thấy ngay (cùng trình duyệt).
 */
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
  window.dispatchEvent(new Event(EVENT));
}

// ---- Đăng ký theo dõi thay đổi (dùng với useSyncExternalStore) ----
let cacheRaw: string | null = null;
let cache: TrackedOrder[] = EMPTY;

export function subscribeOrders(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage); // tab khác thay đổi
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Danh sách đơn đã lưu; trả về cùng một mảng nếu dữ liệu không đổi */
export function getSavedOrders(): TrackedOrder[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* bỏ qua */
  }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cache = raw ? (JSON.parse(raw) as TrackedOrder[]) : EMPTY;
    } catch {
      cache = EMPTY;
    }
  }
  return cache;
}

export const getServerSavedOrders = () => EMPTY;

// ---- Ghi ----
export function saveOrder(order: TrackedOrder) {
  const saved = { times: [nowStamp()], ...order };
  write([saved, ...loadSavedOrders().filter((o) => o.code !== order.code)]);
  createNotificationOnce({
    eventKey: `order:${saved.code}:created`,
    ownerId: saved.ownerId,
    phone: saved.phone,
    orderCode: saved.code,
    type: "order_status",
    title: "Đã tiếp nhận đơn",
    content: `Printora đã tiếp nhận đơn ${saved.code}.`,
    step: saved.step,
  });
}

export function setDepositState(code: string, depositState: DepositState, txnId?: string) {
  write(
    loadSavedOrders().map((o) => {
      if (o.code !== code) return o;
      if (depositState === "reported") return { ...o, depositState, depositAt: nowStamp() };
      // Nhân viên xác nhận đã nhận cọc: đơn chuyển sang Chờ in
      if (depositState === "confirmed") {
        const times = [...(o.times ?? [])];
        while (times.length < 3) times.push(nowStamp());
        return {
          ...o,
          depositState,
          depositTxn: txnId,
          amountPaid: Math.max(o.amountPaid ?? 0, o.deposit ?? 0),
          step: Math.max(o.step, 2),
          times,
        };
      }
      return { ...o, depositState };
    }),
  );
  if (depositState === "confirmed") {
    const order = loadSavedOrders().find((item) => item.code === code);
    if (order && order.step >= 2) {
      createNotificationOnce({
        eventKey: `order:${code}:status:2`,
        ownerId: order.ownerId,
        phone: order.phone,
        orderCode: code,
        type: "order_status",
        title: "Đơn đã sẵn sàng đưa vào in",
        content: `Cửa hàng đã xác nhận tiền cọc cho đơn ${code}.`,
        step: 2,
      });
    }
  }
}

/** Kết quả kiểm tra bản quyền: "allowed" mới được vào hàng đợi in */
export function setCopyright(code: string, copyright: CopyrightState, note?: string) {
  write(loadSavedOrders().map((o) => (o.code === code ? { ...o, copyright, copyrightNote: note } : o)));
}

/** Nhân viên chuyển đơn sang bước mới trong trackingSteps; khách thấy ngay ở trang theo dõi */
export function setOrderStep(code: string, step: number) {
  const currentOrders = loadSavedOrders();
  const before = currentOrders.find((order) => order.code === code) ?? trackedOrders.find((order) => order.code === code);
  if (!before || before.step >= step) return;
  const times = [...(before.times ?? [])];
  while (times.length < step) times.push(times[times.length - 1] ?? nowStamp());
  times[step] = nowStamp();
  const now = new Date().toISOString();
  const next: TrackedOrder = {
    ...before,
    step,
    times,
    ...(step >= 4 && !before.readyAt ? { readyAt: now } : {}),
    ...(step >= 5 ? { deliveredAt: now } : {}),
  };
  const updated = [next, ...currentOrders.filter((order) => order.code !== code)];
  write(updated);
  createNotificationOnce({
    eventKey: `order:${code}:status:${step}`,
    ownerId: before.ownerId,
    phone: before.phone,
    orderCode: code,
    type: "order_status",
    title: `Đơn chuyển sang ${["Chờ kiểm tra", "Chờ thanh toán", "Chờ in", "Đang in", "Hoàn thành", "Đã giao"][step] ?? "trạng thái mới"}`,
    content: `Đơn ${code} đã chuyển sang trạng thái mới.`,
    step,
  });
}

export function setOrderPayment(code: string, amount: number) {
  const currentOrders = loadSavedOrders();
  const current = currentOrders.find((order) => order.code === code) ?? trackedOrders.find((order) => order.code === code);
  if (!current) return;
  write([{ ...current, amountPaid: Math.max(0, amount) }, ...currentOrders.filter((order) => order.code !== code)]);
}

export function setOrderAbandoned(code: string) {
  const currentOrders = loadSavedOrders();
  const current = currentOrders.find((order) => order.code === code) ?? trackedOrders.find((order) => order.code === code);
  if (!current) return;
  write([{ ...current, abandonedAt: new Date().toISOString() }, ...currentOrders.filter((order) => order.code !== code)]);
}

export function createReprintOrder(source: TrackedOrder, reason: string, defectQty?: number, sourceClaimId?: string) {
  const existing = sourceClaimId && loadSavedOrders().find((order) => order.sourceClaimId === sourceClaimId);
  if (existing) return existing;

  const now = new Date();
  const p = (value: number) => String(value).padStart(2, "0");
  const prefix = `DH-${p(now.getFullYear() % 100)}${p(now.getMonth() + 1)}${p(now.getDate())}-`;
  const used = new Set(loadSavedOrders().map((order) => order.code));
  let sequence = now.getTime() % 1000;
  let code = `${prefix}${String(sequence).padStart(3, "0")}`;
  while (used.has(code)) {
    sequence = (sequence + 1) % 1000;
    code = `${prefix}${String(sequence).padStart(3, "0")}`;
  }

  const copiesPattern = /([×x]\s*)\d+(\s*(?:bản|bộ|cuốn))/i;
  const quantityLabel = defectQty
    ? source.quantityLabel && copiesPattern.test(source.quantityLabel)
      ? source.quantityLabel.replace(copiesPattern, `$1${defectQty}$2`)
      : `${defectQty} sản phẩm`
    : source.quantityLabel;

  const order: TrackedOrder = {
    code,
    ownerId: source.ownerId,
    source: source.source ?? "remote",
    phone: source.phone,
    customer: source.customer,
    title: `In lại: ${source.title}`,
    quantityLabel,
    paperLabel: source.paperLabel,
    finishing: source.finishing,
    step: 2,
    eta: "Ưu tiên xử lý",
    receive: source.receive,
    times: [nowStamp(now), nowStamp(now), nowStamp(now)],
    total: 0,
    amountPaid: 0,
    reprint: true,
    reprintReason: reason.trim(),
    sourceClaimId,
  };
  saveOrder(order);
  return order;
}

// ---- Đơn thật đã đặt trên trình duyệt này ----
const DEVICE_KEY = "printflow.device-orders";
export type DeviceOrder = { code: string; phone: string; savedAt: number };
/** Máy dùng chung: đơn của khách vãng lai tự mất sau 30 ngày */
const DEVICE_TTL = 30 * 24 * 60 * 60 * 1000;

/** Chỉ giữ mã đơn và số điện thoại; nội dung đơn luôn lấy lại từ máy chủ. */
export function getDeviceOrders(): DeviceOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "[]") as DeviceOrder[];
    if (!Array.isArray(list)) return [];
    return list.filter((o) => typeof o?.code === "string" && typeof o?.phone === "string" && Date.now() - o.savedAt < DEVICE_TTL);
  } catch {
    return [];
  }
}

export function rememberDeviceOrder(code: string, phone: string) {
  try {
    const list = [{ code, phone, savedAt: Date.now() }, ...getDeviceOrders().filter((o) => o.code !== code)];
    localStorage.setItem(DEVICE_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* bộ nhớ trình duyệt bị chặn: khách vẫn tra cứu được bằng mã đơn */
  }
}

export function forgetDeviceOrder(code: string) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(getDeviceOrders().filter((o) => o.code !== code)));
  } catch {
    /* bộ nhớ trình duyệt bị chặn */
  }
}

export function clearDeviceOrders() {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* bộ nhớ trình duyệt bị chặn */
  }
}
