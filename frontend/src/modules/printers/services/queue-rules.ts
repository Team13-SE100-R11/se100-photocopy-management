import type { PrinterView, QueueEntryView } from "../dto/contracts";

/** Quy tắc hàng đợi (#86–#88). Hàm thuần trên DTO khớp bảng queue_entries/printers. */

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.POSITIVE_INFINITY);

/** Đơn in lại và đơn đang chờ máy thay thế lên đầu; sau đó hạn giao, thời điểm vào hàng đợi, mã đơn */
export function compareQueueEntries(a: QueueEntryView, b: QueueEntryView): number {
  const top = (e: QueueEntryView) => (e.isReprint || e.awaitingPrinter ? 0 : 1);
  return (
    top(a) - top(b) ||
    time(a.dueAt) - time(b.dueAt) ||
    time(a.enqueuedAt) - time(b.enqueuedAt) ||
    a.orderCode.localeCompare(b.orderCode)
  );
}

export const sortQueue = (entries: QueueEntryView[]): QueueEntryView[] => [...entries].sort(compareQueueEntries);

export interface PrintNeeds {
  color: boolean;
  a3: boolean;
}

/** Lý do máy không in được yêu cầu này; null nghĩa là in được */
export function cannotPrintReason(needs: PrintNeeds, p: PrinterView): string | null {
  if (needs.color && !p.supportsColor) return "Không in màu";
  if (needs.a3 && !p.supportsA3) return "Không có khổ A3";
  return null;
}

/**
 * Gợi ý máy Sẵn sàng phù hợp cấu hình. Ưu tiên máy "vừa đủ": việc trắng đen không chiếm máy màu,
 * việc A4 không chiếm máy A3, để máy đa năng còn trống cho việc cần đến nó.
 */
export function suggestPrinters(needs: PrintNeeds, printers: PrinterView[]): PrinterView[] {
  const surplus = (p: PrinterView) => Number(p.supportsColor && !needs.color) + Number(p.supportsA3 && !needs.a3);
  return printers
    .filter((p) => p.status === "ready" && cannotPrintReason(needs, p) === null)
    .sort((a, b) => surplus(a) - surplus(b) || a.code.localeCompare(b.code));
}

/** Máy đang nhận việc được (Sẵn sàng hoặc Đang in) */
const working = (p: PrinterView) => p.status === "ready" || p.status === "busy";

/**
 * Ước tính số phút chờ trước khi đến lượt: tổng thời gian ước tính của các hạng mục xếp trước
 * trong hàng đợi, chia cho số máy đang hoạt động. Trả null nếu không tìm thấy hạng mục hoặc
 * không có máy hoạt động.
 */
export function estimateWaitMinutes(entryId: string, entries: QueueEntryView[], printers: PrinterView[]): number | null {
  const waiting = sortQueue(entries.filter((e) => e.status === "waiting" || e.status === "assigned"));
  const idx = waiting.findIndex((e) => e.id === entryId);
  const active = printers.filter(working).length;
  if (idx < 0 || active === 0) return null;
  const ahead = waiting.slice(0, idx).reduce((s, e) => s + (e.estimatedMinutes ?? 0), 0);
  return Math.ceil(ahead / active);
}

export type DueLevel = "late" | "soon" | "ok";

/** Cảnh báo sắp trễ: "late" khi quá hạn, "soon" khi còn không quá 15 phút */
export function dueLevel(dueAt: string, now: Date, soonMinutes = 15): { minutes: number; level: DueLevel } {
  const minutes = Math.round((new Date(dueAt).getTime() - now.getTime()) / 60_000);
  return { minutes, level: minutes < 0 ? "late" : minutes <= soonMinutes ? "soon" : "ok" };
}
