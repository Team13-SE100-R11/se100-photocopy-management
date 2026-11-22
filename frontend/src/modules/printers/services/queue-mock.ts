import type { PrinterUnit, QueueJob } from "../dto";

// Dữ liệu mẫu cho BM4/BM5 – thay bằng repository khi nối Supabase.
export const initialPrinters: PrinterUnit[] = [
  { id: "konica", assetCode: "TS-KONICA-02", name: "Konica Minolta C3070", state: "running", note: "", currentJobCode: "DH-250524-088" },
  { id: "xerox", assetCode: "TS-XEROX-01", name: "Xerox Versant 180", state: "error", note: "Kẹt giấy khay 2" },
  { id: "ricoh", assetCode: "TS-RICOH-03", name: "Ricoh Pro C7200", state: "running", note: "", currentJobCode: "DH-250524-089" },
  { id: "hp", assetCode: "TS-HP-04", name: "HP DesignJet T1700", state: "idle", note: "Khổ lớn A0 - Sẵn sàng" },
  { id: "canon", assetCode: "TS-CANON-05", name: "Canon imagePRESS C910", state: "maintenance", note: "Bảo trì định kỳ đến 16:00" },
];

/** Giờ hiện tại của dữ liệu mẫu, dùng để tính hạn giao và cảnh báo sắp trễ */
export const DEMO_NOW = "24/05 14:20";

export const initialJobs: QueueJob[] = [
  {
    id: "24077", dueAt: "24/05 16:00", createdAt: "24/05 13:50", reprint: true, code: "DH-250524-077", title: "In lại: Menu Nhà hàng Hải sản (lỗi lệch màu do cửa hàng)",
    source: "counter", urgent: false, status: "waiting", customer: "Chị Mai",
    quantityLabel: "6 trang × 20 bản", paperLabel: "A4 Couche 150", finishing: [],
  },
  {
    id: "24091", dueAt: "24/05 17:00", createdAt: "24/05 09:10", code: "DH-250524-091", title: "Catalogue Giới thiệu Dự án BĐS EcoPark 2025",
    source: "remote", urgent: true, status: "waiting", customer: "Minh Anh",
    quantityLabel: "48 trang × 50 bản", paperLabel: "A4 Couche 150", finishing: [],
  },
  {
    id: "24092", dueAt: "24/05 17:30", createdAt: "24/05 09:45", code: "DH-250524-092", title: "Hồ sơ năng lực Công ty Xây dựng An Phát",
    source: "counter", urgent: false, status: "waiting", customer: "Anh Tuấn",
    quantityLabel: "32 trang × 10 bản", paperLabel: "A4 Ford 100", finishing: [],
  },
  {
    id: "24094", dueAt: "24/05 16:30", createdAt: "24/05 10:30", code: "DH-250524-094", title: "Bản vẽ hoàn công mặt bằng tầng 1-5",
    source: "counter", urgent: true, status: "waiting", customer: "KTS. Hoàng",
    quantityLabel: "12 bản vẽ × 2 bộ", paperLabel: "A0 Giấy 80", finishing: [],
  },
  {
    id: "24088", dueAt: "24/05 14:30", createdAt: "24/05 08:30", code: "DH-250524-088", title: "Tờ rơi Khai trương Showroom Thời trang",
    source: "counter", urgent: true, status: "printing", printerId: "konica",
    printed: 780, total: 1000, finishing: [],
  },
  {
    id: "24090", dueAt: "24/05 15:00", createdAt: "24/05 09:00", code: "DH-250524-090", title: "Poster sự kiện Lễ hội Ẩm thực Mùa hè",
    source: "remote", urgent: true, status: "printing", printerId: "xerox", customer: "Thu Hà",
    printed: 120, total: 300, finishing: [],
  },
  {
    id: "24089", dueAt: "24/05 17:00", createdAt: "24/05 08:50", code: "DH-250524-089", title: "Sách hướng dẫn sử dụng thiết bị y tế",
    source: "counter", urgent: false, status: "printing", printerId: "ricoh",
    printed: 180, total: 400, finishing: [],
  },
  {
    id: "24085", dueAt: "24/05 16:00", createdAt: "23/05 15:20", code: "DH-250524-085", title: "Menu Nhà hàng Hải sản Biển Đông",
    source: "remote", urgent: false, status: "finishing", kcsBy: "NV. Hùng",
    finishing: [
      { kind: "laminate", label: "Ép plastic" },
      { kind: "binding", label: "Đóng gáy lò xo" },
    ],
  },
  {
    id: "24086", dueAt: "24/05 15:30", createdAt: "23/05 16:00", code: "DH-250524-086", title: "Thiệp mời Hội nghị Khách hàng VIP",
    source: "counter", urgent: true, status: "finishing", kcsBy: "NV. Thảo",
    finishing: [{ kind: "trim", label: "Cắt xén thành phẩm" }],
  },
  {
    id: "24081", dueAt: "24/05 12:00", createdAt: "22/05 09:00", code: "DH-250524-081", title: "Bộ tài liệu đào tạo nội bộ Quý 2",
    source: "counter", urgent: false, status: "ready", finishing: [],
    summary: "25 cuốn • Đã đóng gói tại quầy B",
  },
  {
    id: "24082", dueAt: "24/05 13:00", createdAt: "22/05 10:00", code: "DH-250524-082", title: "Standee cuốn nhôm sự kiện TechDay",
    source: "remote", urgent: false, status: "ready", finishing: [],
    summary: "4 bộ • Chờ khách đến nhận tại quầy",
  },
];

const parseStamp = (v: string) => {
  const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(v);
  return m ? new Date(2025, Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4])).getTime() : 0;
};

/** Thứ tự hàng đợi (QĐ4): đơn in lại và đơn chờ máy lên đầu, sau đó theo hạn giao, thời điểm tạo, mã đơn */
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
export function dueInfo(job: QueueJob) {
  const mins = Math.round((parseStamp(job.dueAt) - parseStamp(DEMO_NOW)) / 60_000);
  return { mins, level: mins < 0 ? ("late" as const) : mins <= 15 ? ("soon" as const) : ("ok" as const), time: job.dueAt.slice(6) };
}
