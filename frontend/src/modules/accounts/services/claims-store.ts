import { createNotificationOnce } from "@/modules/delivery/services";

export type ClaimCause = "shop" | "customer" | "none";
export type ClaimResolution = "reprintFree" | "refund" | "reprintPaid" | "reject";
export type ClaimStatus = "open" | "escalated" | "closed";

export interface QualityClaim {
  id: string;
  order: string;
  ownerId: string;
  customer: string;
  phone: string;
  description: string;
  defectQty: number;
  document?: string;
  cause?: ClaimCause;
  resolution?: ClaimResolution;
  refundAmount?: number;
  paidAmount?: number;
  unitPrice?: number;
  status: ClaimStatus;
  handler: string;
  time: string;
  createdAt: string;
  deliveredAt: string;
  isOverdue: boolean;
  reprintOrder?: string;
}

const STORAGE_KEY = "printflow.quality-claims.v1";
const CHANGE_EVENT = "printflow:quality-claims";

const seedClaims: QualityClaim[] = [
  {
    id: "KN-2405-003",
    order: "DH-250520-009",
    ownerId: "u-customer",
    customer: "Trần Thị Mai",
    phone: "0912 345 678",
    description: "5 cuốn bị lệch màu bìa so với bản duyệt",
    defectQty: 5,
    cause: "shop",
    resolution: "reprintFree",
    status: "closed",
    handler: "Phạm Minh Quân",
    time: "22/05 10:15",
    createdAt: "2025-05-22T10:15:00+07:00",
    deliveredAt: "2025-05-21T16:30:00+07:00",
    isOverdue: false,
  },
];

const EMPTY = seedClaims;
let cachedRaw: string | null | undefined;
let cachedClaims = EMPTY;

function savedClaims() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedClaims.slice(seedClaims.length);

    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const saved = Array.isArray(parsed)
      ? parsed.filter((claim): claim is QualityClaim => Boolean(claim && typeof claim === "object" && "id" in claim))
      : [];
    const seedIds = new Set(seedClaims.map((claim) => claim.id));
    const uniqueSaved = saved.filter((claim) => !seedIds.has(claim.id));
    cachedRaw = raw;
    cachedClaims = [...seedClaims, ...uniqueSaved];
    return uniqueSaved;
  } catch {
    cachedRaw = undefined;
    cachedClaims = EMPTY;
    return [];
  }
}

function writeClaims(claims: QualityClaim[]) {
  const seedIds = new Set(seedClaims.map((claim) => claim.id));
  const saved = claims.filter((claim) => !seedIds.has(claim.id));
  const raw = JSON.stringify(saved);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Keep the current page usable if browser storage is unavailable.
  }
  cachedRaw = raw;
  cachedClaims = [...seedClaims, ...saved];
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getClaims() {
  savedClaims();
  return cachedClaims;
}

export function getServerClaims() {
  return EMPTY;
}

export function subscribeClaims(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function createQualityClaim(
  input: Omit<QualityClaim, "id" | "status" | "handler" | "time" | "createdAt" | "reprintOrder">,
) {
  const saved = savedClaims();
  const now = new Date();
  const prefix = `KN-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-`;
  const existing = new Set(cachedClaims.map((claim) => claim.id));
  let sequence = saved.length + 1;
  let id = `${prefix}${String(sequence).padStart(3, "0")}`;
  while (existing.has(id)) {
    sequence += 1;
    id = `${prefix}${String(sequence).padStart(3, "0")}`;
  }

  const claim: QualityClaim = {
    ...input,
    id,
    status: "open",
    handler: "Chưa phân công",
    time: now.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }),
    createdAt: now.toISOString(),
  };
  writeClaims([...cachedClaims, claim]);
  return claim;
}

export function updateQualityClaim(id: string, patch: Partial<QualityClaim>) {
  savedClaims();
  const current = cachedClaims.find((claim) => claim.id === id);
  if (!current) return false;

  const updated = { ...current, ...patch };
  writeClaims(cachedClaims.map((claim) => (claim.id === id ? updated : claim)));
  if (updated.status !== current.status || updated.resolution !== current.resolution) {
    createNotificationOnce({
      eventKey: `claim:${id}:updated:${updated.status}:${updated.resolution ?? "pending"}`,
      ownerId: updated.ownerId,
      phone: updated.phone,
      orderCode: updated.order,
      type: "claim_update",
      title: updated.status === "closed" ? "Khiếu nại đã được xử lý" : "Khiếu nại đang được xem xét",
      content: `Cửa hàng đã cập nhật khiếu nại ${id} của đơn ${updated.order}.`,
    });
  }
  return true;
}
