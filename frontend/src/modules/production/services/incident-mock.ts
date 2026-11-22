import type { Incident } from "../dto";

// Dữ liệu mẫu cho BM10 – thay bằng repository khi nối Supabase.
export const initialIncidents: Incident[] = [
  {
    id: "i1", ticketCode: "#SC-2405-011", printerId: "xerox", printerName: "MI-02 Photocopy đen trắng", title: "Kẹt giấy khay 2",
    severity: "critical", detail: "Đang xử lý bởi Kỹ thuật viên Nam • 10 phút trước", status: "processing",
  },
  {
    id: "i2", ticketCode: "#SC-2405-012", printerId: "konica", printerName: "MI-01 Photocopy đen trắng", title: "Hết mực Cyan",
    severity: "moderate", detail: "Đã thay hộp mực mới bởi NV. Hùng • 2 giờ trước", status: "resolved",
  },
  {
    id: "i3", ticketCode: "#SC-2405-013", printerId: "ricoh", printerName: "MI-03 In laser màu A4–A3", title: "Lệch lề bản in",
    severity: "minor", detail: "Đã cân chỉnh lại trục cuốn • Hôm qua", status: "resolved",
  },
];

/** Mã phiếu kế tiếp, ví dụ "#SC-2405-014" */
export function nextTicketCode(existing: Incident[], now = new Date()) {
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const max = existing.reduce((m, i) => Math.max(m, Number(i.ticketCode.split("-")[2]) || 0), 10);
  return `#SC-${yymm}-${String(max + 1).padStart(3, "0")}`;
}
