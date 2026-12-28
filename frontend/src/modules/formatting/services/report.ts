import { guessStyleOps } from "./guess-styles";
import type { InspectedParagraph, Inspection } from "./inspect";
import type { Rules } from "./rules";

export type HeadingKind = "heading1" | "heading2" | "heading3" | "caption";
export type ReportItem = {
  /** fix: sai tiêu chí; should: nên làm; check: máy không chắc, khách tự xem */
  level: "fix" | "should" | "check";
  title: string;
  found: string;
  how: string;
  /** Vài chữ đầu của các đoạn bị lỗi */
  where: string[];
};

const vi = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const excerpt = (p: InspectedParagraph) => (p.text.length > 60 ? `${p.text.slice(0, 60)}…` : p.text).trim();
const unique = <T,>(list: T[]) => [...new Set(list)];
const STYLE_NAMES: Record<HeadingKind, string> = { heading1: "Heading 1", heading2: "Heading 2", heading3: "Heading 3", caption: "Caption" };

/** Đoán tiêu đề và chú thích theo cách đánh số, dùng khi chưa nhờ AI */
export function guessHeadings(doc: Inspection): Map<number, HeadingKind> {
  const size = doc.sections[0] ?? { widthCm: 21, heightCm: 29.7, marginsCm: { top: 2, bottom: 2, left: 3, right: 2 } };
  const ops = guessStyleOps({ page: size, paragraphs: doc.paragraphs });
  // Dòng trong mục lục, trang bìa và bảng trông giống tiêu đề nhưng không phải
  const skip = new Set(doc.paragraphs.filter((p) => !p.checked).map((p) => p.id));
  return new Map(ops.flatMap((o) => o.paragraphIds.filter((id) => !skip.has(id)).map((id) => [id, o.style as HeadingKind] as const)));
}

const CAPTION_NUMBER = /^(hình|bảng|biểu đồ|sơ đồ)\s+((?:\d+[.-])*)(\d+)/i;

/** Chú thích có số không nối tiếp chú thích cùng loại, cùng chương đứng trước */
function skippedNumbers(captions: InspectedParagraph[]) {
  const last = new Map<string, number>();
  return captions.filter((p) => {
    const found = CAPTION_NUMBER.exec(p.text.trim());
    if (!found) return false;
    const key = `${found[1].toLowerCase()} ${found[2]}`;
    const n = Number(found[3]);
    const previous = last.get(key);
    last.set(key, n);
    // Số bắt đầu từ 1, riêng tệp chỉ là một chương thì có thể bắt đầu từ số khác
    // Có số chương ("Bảng 2.3") thì chú thích đầu tiên của chương phải là 1
    if (previous === undefined) return !!found[2] && n !== 1;
    return n !== previous + 1 && n !== 1;
  });
}

/** Đề mục có số không nối tiếp đề mục đứng trước, kể cả số tự động của Word */
function wrongNumbers(headings: InspectedParagraph[]) {
  let current: number[] = [];
  const wrong: { p: InspectedParagraph; expected: string }[] = [];
  for (const p of headings) {
    const label = `${p.number ?? ""} ${p.text}`.trim();
    const chapter = /^chương\s+(\d+)/i.exec(label);
    if (chapter) {
      current = [Number(chapter[1])];
      continue;
    }
    const found = /^(\d+(?:\.\d+)+)\.?(?:\s|$)/.exec(label)?.[1];
    if (!found) continue;
    const parts = found.split(".").map(Number);
    const depth = parts.length;
    // Tệp bắt đầu giữa chừng hoặc nhảy hẳn một cấp thì không đoán được số đúng
    if (current.length < depth - 1) {
      current = parts;
      continue;
    }
    const expected = [...current.slice(0, depth - 1), (current[depth - 1] ?? 0) + 1];
    const first = current.length === 0;
    if (!first && expected.join(".") !== found) wrong.push({ p, expected: expected.join(".") });
    current = first ? parts : expected;
  }
  return wrong;
}

export function buildReport(doc: Inspection, rules: Rules, headings: Map<number, HeadingKind>): ReportItem[] {
  const items: ReportItem[] = [];
  const add = (level: ReportItem["level"], title: string, found: string, how: string, list: InspectedParagraph[] = []) =>
    items.push({ level, title, found, how, where: list.map(excerpt) });

  const [w, h] = rules.paper === "A4" ? [21, 29.7] : [29.7, 42];
  const badPaper = doc.sections.find((s) => Math.abs(Math.min(s.widthCm, s.heightCm) - w) > 0.2 || Math.abs(Math.max(s.widthCm, s.heightCm) - h) > 0.2);
  if (badPaper) add("fix", "Khổ giấy", `Đang là ${vi(badPaper.widthCm)} × ${vi(badPaper.heightCm)} cm, cần ${rules.paper}.`, "Bố cục (Layout) → Kích thước (Size).");

  const sides = [["top", "topCm", "trên"], ["bottom", "bottomCm", "dưới"], ["left", "leftCm", "trái"], ["right", "rightCm", "phải"]] as const;
  const wrong = sides.flatMap(([side, key, label]) => {
    const bad = doc.sections.find((s) => Math.abs(s.marginsCm[side] - rules[key]) > 0.1);
    return bad ? [`lề ${label} ${vi(bad.marginsCm[side])} cm (cần ${vi(rules[key])})`] : [];
  });
  if (wrong.length) add("fix", "Lề trang", `Đang có ${wrong.join(", ")}.`, "Bố cục (Layout) → Lề (Margins) → Lề tùy chỉnh.");

  const checked = doc.paragraphs.filter((p) => p.checked);
  const fontBad = checked.filter((p) => p.fonts.some((f) => f !== rules.font));
  if (fontBad.length) {
    const used = unique(fontBad.flatMap((p) => p.fonts.filter((f) => f !== rules.font)));
    add("fix", "Phông chữ", `${fontBad.length} đoạn dùng ${used.join(", ")}, cần ${rules.font}.`, "Bôi đen đoạn (hoặc Ctrl+A), chọn lại phông ở thẻ Trang đầu (Home).", fontBad);
  }

  const text = doc.paragraphs.filter((p) => p.body && !headings.has(p.id));
  const sizeBad = text.filter((p) => p.sizes.some((s) => s !== rules.sizePt));
  if (sizeBad.length) {
    const used = unique(sizeBad.flatMap((p) => p.sizes.filter((s) => s !== rules.sizePt))).map(vi);
    add("fix", "Cỡ chữ nội dung", `${sizeBad.length} đoạn dùng cỡ ${used.join(", ")}, cần cỡ ${vi(rules.sizePt)}.`, "Sửa cỡ chữ trong kiểu Normal để áp cho cả tài liệu.", sizeBad);
  }

  const spacingBad = text.filter((p) => p.lineSpacing === null || Math.abs(p.lineSpacing - rules.lineSpacing) > 0.05);
  if (spacingBad.length) add("fix", "Giãn dòng", `${spacingBad.length} đoạn chưa giãn dòng ${vi(rules.lineSpacing)}.`, "Đoạn văn (Paragraph) → Giãn dòng (Line spacing).", spacingBad);

  // Canh lề và thụt đầu dòng chỉ xét đoạn văn dài, dòng ngắn thường là nhãn hoặc tên
  const prose = text.filter((p) => p.text.length >= 100);
  const alignBad = prose.filter((p) => p.justified !== rules.justify);
  if (alignBad.length) add("fix", "Canh lề đoạn văn", `${alignBad.length} đoạn cần ${rules.justify ? "canh đều hai bên" : "canh trái"}.`, rules.justify ? "Chọn đoạn rồi bấm Ctrl+J." : "Chọn đoạn rồi bấm Ctrl+L.", alignBad);
  const indentBad = prose.filter((p) => !p.listItem && Math.abs(p.indentCm - rules.indentCm) > 0.1);
  if (indentBad.length) add("fix", "Thụt đầu dòng", `${indentBad.length} đoạn chưa thụt đầu dòng ${vi(rules.indentCm)} cm.`, "Đoạn văn (Paragraph) → Đặc biệt (Special) → Dòng đầu (First line).", indentBad);

  if (rules.pageNumber && !doc.hasPageNumber) add("fix", "Số trang", "Chưa đánh số trang.", "Chèn (Insert) → Số trang (Page Number).");

  for (const kind of Object.keys(STYLE_NAMES) as HeadingKind[]) {
    const list = doc.paragraphs.filter((p) => headings.get(p.id) === kind && !p.styled && !p.inTable);
    if (!list.length) continue;
    add("should", kind === "caption" ? "Chú thích chưa đặt kiểu" : `Tiêu đề chưa đặt kiểu ${STYLE_NAMES[kind]}`,
      `${list.length} dòng đang là chữ thường nên không vào mục lục.`, `Đặt con trỏ vào dòng, chọn kiểu ${STYLE_NAMES[kind]} ở thẻ Trang đầu (Home).`, list);
  }

  const skipped = skippedNumbers(doc.paragraphs.filter((p) => !p.inTable && (headings.get(p.id) === "caption" || (p.styled && CAPTION_NUMBER.test(p.text)))));
  if (skipped.length) add("should", "Số hình, bảng không liên tục", `${skipped.length} chú thích bị nhảy hoặc lặp số.`, "Sửa lại số theo thứ tự, hoặc dùng Tham chiếu (References) → Chèn chú thích.", skipped);

  const misnumbered = wrongNumbers(doc.paragraphs.filter((p) => !p.inTable && (p.heading || headings.get(p.id)?.startsWith("heading"))));
  if (misnumbered.length) items.push({
    level: "should",
    title: "Số đề mục không liên tục",
    found: `${misnumbered.length} đề mục bị nhảy hoặc lặp số.`,
    how: "Đánh số lại theo thứ tự trong chương, hoặc dùng Danh sách đa cấp (Multilevel list).",
    where: misnumbered.map(({ p, expected }) => `${excerpt(p)} → đúng ra là ${expected}`),
  });

  if (doc.floating) add("check", "Hộp văn bản và hình nổi", "Tài liệu có nội dung nổi trên trang.", "Mở bản xem trước khi in để chắc chúng không đè lên chữ.");
  add("check", "Trang bìa, bảng và mục lục", "Công cụ không chấm các phần này.", "Tự đối chiếu với quy định của trường.");
  return items;
}
