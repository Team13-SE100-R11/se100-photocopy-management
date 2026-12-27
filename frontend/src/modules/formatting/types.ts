// Kiểu dữ liệu dùng chung của trợ lý định dạng, chép đúng theo #253. Muốn đổi thì ghi vào #253 trước.

export type DocOutline = {
  page: { widthCm: number; heightCm: number; marginsCm: { top: number; bottom: number; left: number; right: number } };
  /** `text` tối đa 120 ký tự */
  paragraphs: { id: number; text: string; style: string; inTable: boolean }[];
};

export type FormatOp =
  | { type: "setPage"; paper: "A4" | "A3"; orientation: "portrait" | "landscape"; marginsCm: { top: number; bottom: number; left: number; right: number } }
  | { type: "setBody"; font: string; sizePt: number; lineSpacing: number; align: "left" | "justify"; firstLineIndentCm: number }
  | { type: "setStyle"; paragraphIds: number[]; style: "heading1" | "heading2" | "heading3" | "body" | "caption" }
  | { type: "pageNumber"; position: "center" | "right" };

export type FormatPlan = { ops: { op: FormatOp; reason: string }[]; summary: string };
