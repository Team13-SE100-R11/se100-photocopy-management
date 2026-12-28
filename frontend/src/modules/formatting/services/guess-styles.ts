import type { DocOutline, FormatOp, FormatPlan } from "../types";
import { presetPlan, type FormatPreset } from "./presets";

type StyleOp = Extract<FormatOp, { type: "setStyle" }>;
type Guess = "heading1" | "heading2" | "heading3" | "caption";

const TITLES = /^(lời (cảm ơn|cam đoan|mở đầu|nói đầu)|mở đầu|giới thiệu|tóm tắt|danh mục .{2,40}|kết luận( và .{2,40})?|tài liệu tham khảo|phụ lục( [a-z\d]{1,2})?([.:].*)?)$/i;
const CHAPTER = /^(chương|phần)\s+(\d+|[ivx]+)(?![\p{L}\d])/iu;
const CAPTION = /^(hình|bảng|biểu đồ|sơ đồ)\s+\d+([.-]\d+)*(\s*[:.–-]\s*\S|\s+\S.{0,60}[^.]$|$)/i;

/** Dòng chữ trông như tiêu đề hay chú thích, xét theo chữ và cách đánh số. Câu văn thì trả về null. */
export function guessStyle(raw: string): Guess | null {
  const text = raw.trim();
  // Dòng mục lục gõ tay kết thúc bằng số trang
  if (!text || text.length >= 120 || /(\t|\.{3,}|…)\s*\d+$/.test(text)) return null;
  if (CAPTION.test(text) && !/[;,]$/.test(text)) return "caption";
  if (/[.;,:]$/.test(text)) return null;
  if (CHAPTER.test(text) || TITLES.test(text)) return "heading1";
  if (/^\d+\.\d+\.\d+\.?\s+\S/.test(text)) return "heading3";
  if (/^\d+\.\d+\.?\s+\S/.test(text)) return "heading2";
  return null;
}

/** Tìm tiêu đề và chú thích chưa đặt kiểu, dùng khi không có AI */
export function guessStyleOps(outline: DocOutline): StyleOp[] {
  const rows = outline.paragraphs.filter((p) => !p.inTable && p.text.trim() && !/^(TOC|Heading|Title|Caption|u\d$)/i.test(p.style));
  const hasChapter = outline.paragraphs.some((p) => CHAPTER.test(p.text.trim()));
  // "1. Giới thiệu" là tiêu đề khi có mục con "1.1"; nếu không thì có thể chỉ là danh sách
  const parents = new Set(rows.map((p) => /^(\d+)\.\d+\.?\s/.exec(p.text.trim())?.[1]).filter(Boolean));
  // Danh mục hình liệt kê lại các chú thích: bỏ dòng dưới tên danh mục, hoặc các dòng liền nhau còn lặp lại phía sau.
  // Mỗi chương có thể đánh số lại từ "Hình 1" nên trùng nhãn chưa đủ để bỏ
  const label = (text: string) => /^\S+(?: \p{L}+)? \d+([.-]\d+)*/u.exec(text.trim())?.[0].toLowerCase();
  const lastCaption = new Map(outline.paragraphs.filter((p) => guessStyle(p.text) === "caption").map((p) => [label(p.text), p.id]));
  const captionIds = new Set(lastCaption.size ? outline.paragraphs.filter((p) => guessStyle(p.text) === "caption").map((p) => p.id) : []);
  const groups: Record<Guess, number[]> = { heading1: [], heading2: [], heading3: [], caption: [] };
  let inList = false;
  const candidates = new Set(rows);
  for (const p of outline.paragraphs) {
    const text = p.text.trim();
    if (!text) continue;
    if (/^danh (mục|sách) (các )?(hình|bảng|biểu|sơ đồ)/i.test(text)) inList = true;
    else if (guessStyle(text) !== "caption") inList = false;
    if (!candidates.has(p)) continue;
    const top = !hasChapter && text.length < 120 && !/[.;,:]$/.test(text) ? /^(\d+)\.\s+\S/.exec(text)?.[1] : undefined;
    const style = guessStyle(text) ?? (top && parents.has(top) ? "heading1" : null);
    if (style === "caption" && (inList || (lastCaption.get(label(text)) !== p.id && (captionIds.has(p.id - 1) || captionIds.has(p.id + 1))))) continue;
    if (style) groups[style].push(p.id);
  }
  return (Object.keys(groups) as Guess[]).filter((s) => groups[s].length).map((style) => ({ type: "setStyle", style, paragraphIds: groups[style] }));
}

const REASONS: Record<Guess, string> = {
  heading1: "Tên chương và phần lớn đang là chữ thường.",
  heading2: "Tên mục đang là chữ thường.",
  heading3: "Tên tiểu mục đang là chữ thường.",
  caption: "Chú thích hình, bảng cần tách khỏi đoạn văn.",
};

/** Kế hoạch theo mẫu kèm tiêu đề tìm được trong tài liệu, dùng khi chưa có AI hoặc AI không trả lời */
export function planWithoutAi(preset: FormatPreset, outline: DocOutline): FormatPlan {
  const plan = presetPlan(preset);
  plan.ops.splice(2, 0, ...guessStyleOps(outline).map((op) => ({ op, reason: REASONS[op.style as Guess] })));
  return plan;
}
