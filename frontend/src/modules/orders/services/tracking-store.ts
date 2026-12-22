import { nowStamp, type CopyrightState, type DepositState, type TrackedOrder } from "./tracking-mock";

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
  write([{ times: [nowStamp()], ...order }, ...loadSavedOrders().filter((o) => o.code !== order.code)]);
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
        return { ...o, depositState, depositTxn: txnId, step: Math.max(o.step, 2), times };
      }
      return { ...o, depositState };
    }),
  );
}

/** Kết quả kiểm tra bản quyền: "allowed" mới được vào hàng đợi in */
export function setCopyright(code: string, copyright: CopyrightState, note?: string) {
  write(loadSavedOrders().map((o) => (o.code === code ? { ...o, copyright, copyrightNote: note } : o)));
}

/** Nhân viên chuyển đơn sang bước mới trong trackingSteps; khách thấy ngay ở trang theo dõi */
export function setOrderStep(code: string, step: number) {
  write(
    loadSavedOrders().map((o) => {
      if (o.code !== code || o.step >= step) return o;
      const times = [...(o.times ?? [])];
      while (times.length < step) times.push(times[times.length - 1] ?? nowStamp());
      times[step] = nowStamp();
      return { ...o, step, times };
    }),
  );
}
