import { dueLevel, type DueLevel } from "./queue-rules";
import type { PrinterUnit, QueueJob } from "../dto";

// Dữ liệu mẫu cho BM4/BM5 – thay bằng repository khi nối Supabase.
export const initialPrinters: PrinterUnit[] = [
  { id: "konica", assetCode: "TS-KONICA-02", name: "MI-01 Photocopy đen trắng A4–A3", a3: true, state: "running", note: "", currentJobCode: "DH-250524-088" },
  { id: "xerox", assetCode: "TS-XEROX-01", name: "MI-02 Photocopy đen trắng A4–A3", a3: true, state: "error", note: "Kẹt giấy khay 2" },
  { id: "ricoh", assetCode: "TS-RICOH-03", name: "MI-03 In laser màu A4–A3", color: true, a3: true, state: "running", note: "", currentJobCode: "DH-250524-089" },
  { id: "hp", assetCode: "TS-HP-04", name: "MI-04 In đen trắng A4 (dự phòng)", state: "idle", note: "Sẵn sàng" },
];

/** Giờ hiện tại của dữ liệu mẫu, dùng để tính hạn giao và cảnh báo sắp trễ */
export const DEMO_NOW = "24/05 14:20";

export const initialJobs: QueueJob[] = [
  {
    id: "24077", dueAt: "24/05 16:00", createdAt: "24/05 13:50", reprint: true, code: "DH-250524-077", title: "In lại: Báo cáo thực tập (lệch lề do tiệm)",
    source: "counter", urgent: false, status: "waiting", customer: "Chị Mai",
    quantityLabel: "45 trang × 1 bản", paperLabel: "A4 giấy thường", finishing: [],
  },
  {
    id: "24091", dueAt: "24/05 17:00", createdAt: "24/05 09:10", code: "DH-250524-091", title: "Tài liệu ôn thi Giải tích 2",
    source: "remote", urgent: true, status: "waiting", customer: "Minh Anh",
    quantityLabel: "60 trang × 2 bản", paperLabel: "A4 2 mặt", finishing: [],
  },
  {
    id: "24092", dueAt: "24/05 17:30", createdAt: "24/05 09:45", code: "DH-250524-092", title: "Hồ sơ xin việc",
    source: "counter", urgent: false, status: "waiting", customer: "Anh Tuấn",
    quantityLabel: "8 trang × 3 bộ", paperLabel: "A4 giấy dày", finishing: [],
  },
  {
    id: "24094", dueAt: "24/05 16:30", createdAt: "24/05 10:30", code: "DH-250524-094", title: "Bản vẽ đồ án Kiến trúc A3",
    source: "counter", urgent: true, status: "waiting", customer: "Bạn Hoàng",
    quantityLabel: "12 tờ × 2 bộ", paperLabel: "A3 giấy thường", finishing: [],
  },
  {
    id: "24088", dueAt: "24/05 14:30", createdAt: "24/05 08:30", code: "DH-250524-088", title: "Đề cương ôn tập Mạng máy tính (cho lớp)",
    source: "counter", urgent: true, status: "printing", printerId: "konica",
    printed: 780, total: 1000, finishing: [],
  },
  {
    id: "24090", dueAt: "24/05 15:00", createdAt: "24/05 09:00", code: "DH-250524-090", title: "Slide bài giảng Lập trình hướng đối tượng",
    source: "remote", urgent: true, status: "printing", printerId: "xerox", customer: "Thu Hà",
    printed: 120, total: 300, finishing: [],
  },
  {
    id: "24089", dueAt: "24/05 17:00", createdAt: "24/05 08:50", code: "DH-250524-089", title: "Báo cáo đồ án in màu",
    source: "counter", urgent: false, status: "printing", printerId: "ricoh",
    printed: 40, total: 80, finishing: [],
  },
  {
    id: "24085", dueAt: "24/05 16:00", createdAt: "23/05 15:20", code: "DH-250524-085", title: "Luận văn tốt nghiệp (3 cuốn)",
    source: "remote", urgent: false, status: "finishing", kcsBy: "NV. Hùng",
    finishing: [
      { kind: "laminate", label: "Ép plastic bìa" },
      { kind: "binding", label: "Đóng gáy lò xo" },
    ],
  },
  {
    id: "24086", dueAt: "24/05 15:30", createdAt: "23/05 16:00", code: "DH-250524-086", title: "Danh thiếp câu lạc bộ (in màu)",
    source: "counter", urgent: true, status: "finishing", kcsBy: "NV. Hà",
    finishing: [{ kind: "trim", label: "Cắt viền" }],
  },
  {
    id: "24081", dueAt: "24/05 12:00", createdAt: "22/05 09:00", code: "DH-250524-081", title: "Giáo trình Cấu trúc dữ liệu",
    source: "counter", urgent: false, status: "ready", finishing: [],
    summary: "2 cuốn • Đã đóng gói tại quầy",
  },
  {
    id: "24082", dueAt: "24/05 13:00", createdAt: "22/05 10:00", code: "DH-250524-082", title: "Báo cáo nghiên cứu khoa học",
    source: "remote", urgent: false, status: "ready", finishing: [],
    summary: "5 cuốn • Chờ khách đến nhận tại quầy",
  },
];

/** Lý do máy không in được đơn: đơn có tài liệu màu hoặc khổ A3 mà máy không hỗ trợ; null là in được */
export function cannotPrint(job: QueueJob, p: PrinterUnit): string | null {
  if (job.items?.some((i) => i.color) && !p.color) return "Không in màu";
  if (job.items?.some((i) => i.size === "A3") && !p.a3) return "Không có khổ A3";
  return null;
}

const parseStamp = (v: string) => {
  const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(v);
  return m ? new Date(2025, Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4])).getTime() : 0;
};

/** Thứ tự hàng đợi: đơn in lại và đơn chờ máy lên đầu, sau đó theo hạn giao, thời điểm tạo, mã đơn */
export function compareQueue(a: QueueJob, b: QueueJob) {
  const top = (j: QueueJob) => (j.reprint || j.awaitingPrinter ? 0 : 1);
  return (
    top(a) - top(b) ||
    parseStamp(a.dueAt) - parseStamp(b.dueAt) ||
    parseStamp(a.createdAt) - parseStamp(b.createdAt) ||
    a.code.localeCompare(b.code)
  );
}

/** Còn bao nhiêu phút đến hạn giao: "late" khi đã quá hạn, "soon" khi còn không quá 15 phút */
export function dueInfo(job: QueueJob, now = new Date()): { mins: number; level: DueLevel; time: string } {
  if (job.dueIso === null) return { mins: 0, level: "ok", time: "chưa hẹn" };
  if (job.dueIso) {
    const { minutes, level } = dueLevel(job.dueIso, now);
    return { mins: minutes, level, time: job.dueAt };
  }
  const mins = Math.round((parseStamp(job.dueAt) - parseStamp(DEMO_NOW)) / 60_000);
  return { mins, level: mins < 0 ? ("late" as const) : mins <= 15 ? ("soon" as const) : ("ok" as const), time: job.dueAt.slice(6) };
}
