import type { FormatOp, FormatPlan } from "../types";

export type PresetId = "course-report" | "uit-thesis" | "thesis" | "administrative";

type OpOf<T extends FormatOp["type"]> = Extract<FormatOp, { type: T }>;

export type FormatPreset = {
  id: PresetId;
  name: string;
  description: string;
  page: OpOf<"setPage">;
  body: OpOf<"setBody">;
  pageNumber: OpOf<"pageNumber">;
  /** Nơi lấy số đo. `url` bỏ trống khi mẫu do nhóm chọn, không theo văn bản nào. */
  source: { title: string; url?: string };
  /** Điều khách cần biết trước khi dùng mẫu */
  note: string;
};

export const FORMAT_PRESETS: readonly FormatPreset[] = [
  {
    id: "course-report",
    name: "Báo cáo môn học",
    description: "Lề trái 3 cm để đóng gáy, giãn dòng 1,5.",
    page: { type: "setPage", paper: "A4", orientation: "portrait", marginsCm: { top: 2, bottom: 2, left: 3, right: 2 } },
    body: { type: "setBody", font: "Times New Roman", sizePt: 13, lineSpacing: 1.5, align: "justify", firstLineIndentCm: 1 },
    pageNumber: { type: "pageNumber", position: "center" },
    source: { title: "Nhóm chọn theo cách trình bày thường gặp, chưa có quy định chung" },
    note: "Nếu giảng viên có yêu cầu riêng, hãy sửa lại tiêu chí theo yêu cầu đó.",
  },
  {
    id: "uit-thesis",
    name: "Khóa luận, đồ án UIT",
    description: "Times New Roman 13, giãn dòng 1,5, lề trái 3,5 cm.",
    page: { type: "setPage", paper: "A4", orientation: "portrait", marginsCm: { top: 3, bottom: 3.5, left: 3.5, right: 2 } },
    // Phụ lục không ghi canh lề và thụt đầu dòng: hai số này do nhóm chọn
    body: { type: "setBody", font: "Times New Roman", sizePt: 13, lineSpacing: 1.5, align: "justify", firstLineIndentCm: 1 },
    pageNumber: { type: "pageNumber", position: "center" },
    source: { title: "Phụ lục 2: Hình thức trình bày khóa luận tốt nghiệp (Trường ĐH Công nghệ Thông tin, ĐHQG-HCM)" },
    note: "Tiêu đề chương đậm cỡ 14, mục đậm cỡ 13. Đánh số trang từ phần Tóm tắt, tài liệu tham khảo theo IEEE: bạn tự kiểm tra các phần này.",
  },
  {
    id: "thesis",
    name: "Khóa luận",
    description: "Lề trái 3,5 cm để đóng quyển, giãn dòng 1,5.",
    page: { type: "setPage", paper: "A4", orientation: "portrait", marginsCm: { top: 3, bottom: 3.5, left: 3.5, right: 2 } },
    // Nguồn không ghi canh lề và thụt đầu dòng: hai số này do nhóm chọn
    body: { type: "setBody", font: "Times New Roman", sizePt: 13, lineSpacing: 1.5, align: "justify", firstLineIndentCm: 1 },
    pageNumber: { type: "pageNumber", position: "center" },
    source: {
      title: "Một số qui định về hình thức trình bày khóa luận tốt nghiệp, mục 3 (Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM)",
      url: "https://www.ctda.hcmus.edu.vn/wp-content/uploads/2022/06/CTTT_Quy-dinh-trinh-bay-KLTN-1.pdf",
    },
    note: "Mỗi trường quy định khác nhau, hãy đối chiếu với quy định của trường bạn.",
  },
  {
    id: "administrative",
    name: "Văn bản hành chính",
    description: "Theo Nghị định 30/2020/NĐ-CP, chữ cỡ 14.",
    // Khoảng cho phép: trên, dưới 2–2,5 cm; trái 3–3,5 cm; phải 1,5–2 cm
    page: { type: "setPage", paper: "A4", orientation: "portrait", marginsCm: { top: 2, bottom: 2, left: 3, right: 2 } },
    // Khoảng cho phép: cỡ 13–14; dòng đơn đến 1,5; thụt đầu dòng 1 hoặc 1,27 cm
    body: { type: "setBody", font: "Times New Roman", sizePt: 14, lineSpacing: 1.15, align: "justify", firstLineIndentCm: 1.27 },
    pageNumber: { type: "pageNumber", position: "center" },
    source: {
      title: "Nghị định 30/2020/NĐ-CP, Phụ lục I, Phần I (thể thức văn bản hành chính)",
      url: "https://vanban.vcci.com.vn/hm_content/uploads/van-ban/ND_30-2020-ND-CP_Phu_luc.pdf",
    },
    note: "Mẫu chỉ chỉnh trang, chữ và số trang. Quốc hiệu, số ký hiệu, chữ ký bạn cần tự kiểm tra. Nghị định yêu cầu số trang nằm ở lề trên và ẩn ở trang đầu.",
  },
];

export function getPreset(id: string): FormatPreset | undefined {
  return FORMAT_PRESETS.find((p) => p.id === id);
}

/** Kế hoạch lấy thẳng từ mẫu, chưa có AI: dùng khi chưa bật AI và làm mốc để AI tự kiểm tra. */
export function presetPlan(preset: FormatPreset): FormatPlan {
  const { page, body, pageNumber } = structuredClone({ page: preset.page, body: preset.body, pageNumber: preset.pageNumber });
  return {
    summary: `Áp dụng mẫu ${preset.name.toLowerCase()}.`,
    ops: [
      { op: page, reason: `Khổ giấy và lề theo mẫu ${preset.name.toLowerCase()}.` },
      { op: body, reason: "Thống nhất phông, cỡ chữ và giãn dòng của phần nội dung." },
      { op: pageNumber, reason: "Đánh số trang để dễ tra cứu." },
    ],
  };
}
