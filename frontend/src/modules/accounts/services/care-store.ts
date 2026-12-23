// Yêu cầu hỗ trợ khách gửi từ web, lưu tạm trong trình duyệt cho đến khi nối Supabase.
export interface CareInteraction {
  id: string;
  time: string;
  actor: string;
  /** in: khách → cửa hàng; out: cửa hàng → khách */
  direction: "in" | "out";
  content: string;
}

export type CareStatus = "new" | "processing" | "closed";
export type CareChannel = "Tại quầy" | "Web" | "Điện thoại";

export interface CareRequest {
  id: string;
  customer: string;
  phone: string;
  order?: string;
  channel: CareChannel;
  content: string;
  status: CareStatus;
  assignedTo?: string;
  resolution?: string;
  createdAt: string;
  interactions: CareInteraction[];
}

const KEY = "printflow.care-requests";
const STAFF_KEY = "printflow.staff-care-requests";
const listeners = new Set<() => void>();
let cacheRaw: string | null = null;
let cacheVal: CareRequest[] = [];
const EMPTY: CareRequest[] = [];
let staffCacheRaw: string | null = null;
let staffCacheVal: CareRequest[] = EMPTY;

export function getStaffRequests(): CareRequest[] {
  try {
    const raw = localStorage.getItem(STAFF_KEY);
    if (raw === staffCacheRaw) return staffCacheVal;
    staffCacheRaw = raw;
    const value: unknown = raw ? JSON.parse(raw) : [];
    staffCacheVal = Array.isArray(value) ? value as CareRequest[] : EMPTY;
    return staffCacheVal;
  } catch {
    return EMPTY;
  }
}

export function loadStaffRequests(fallback: CareRequest[]): CareRequest[] {
  try {
    const raw = localStorage.getItem(STAFF_KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value as CareRequest[] : fallback;
  } catch {
    return fallback;
  }
}

export function saveStaffRequests(requests: CareRequest[]) {
  const raw = JSON.stringify(requests.slice(0, 100));
  try {
    localStorage.setItem(STAFF_KEY, raw);
  } catch {
    // Keep in-memory work usable when storage is unavailable.
  }
  staffCacheRaw = raw;
  staffCacheVal = requests.slice(0, 100);
  listeners.forEach((listener) => listener());
}

export function getWebRequests(): CareRequest[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      cacheVal = raw ? (JSON.parse(raw) as CareRequest[]) : EMPTY;
    }
    return cacheVal;
  } catch {
    return EMPTY;
  }
}

export const getServerRequests = () => EMPTY;

export function subscribeRequests(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveWebRequests(all: CareRequest[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all.slice(0, 50)));
  } catch {
    /* bộ nhớ trình duyệt bị chặn: bỏ qua */
  }
  listeners.forEach((l) => l());
}

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (d = new Date()) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Khách gửi yêu cầu hỗ trợ trên web: hệ thống tạo yêu cầu và chuyển cho nhân viên (4.9.3) */
export function addWebRequest(v: { customer: string; phone: string; order?: string; content: string }): CareRequest {
  const now = new Date();
  const req: CareRequest = {
    id: `YC-WEB-${String(now.getTime()).slice(-5)}`,
    customer: v.customer,
    phone: v.phone,
    order: v.order || undefined,
    channel: "Web",
    content: v.content,
    status: "new",
    createdAt: stamp(now),
    interactions: [{ id: "i1", time: stamp(now), actor: v.customer, direction: "in", content: v.content }],
  };
  saveWebRequests([req, ...getWebRequests()]);
  return req;
}
