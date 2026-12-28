import type { FormatOp } from "../types";
import { documentParts } from "./docx-parts";
import { layoutOf, ownRuns, readStyles, type Layout } from "./docx-layout";
import { paragraphs } from "./docx-read";
import { attr, attrs, child, invalid, openDocx, prop, save, W } from "./docx-xml";

const twips = (cm: number) => Math.round(cm * 1440 / 2.54);
const styleNames = { heading1: "heading 1", heading2: "heading 2", heading3: "heading 3", body: "normal", caption: "caption" };
const styleIds = { heading1: "Heading1", heading2: "Heading2", heading3: "Heading3", body: "Normal", caption: "Caption" };
type Body = Extract<FormatOp, { type: "setBody" }>;

function setPage(section: Element, op: Extract<FormatOp, { type: "setPage" }>, orientation = op.orientation) {
  const [short, long] = op.paper === "A4" ? [21, 29.7] : [29.7, 42];
  const portrait = orientation === "portrait";
  const size = prop(section, "pgSz", {
    w: twips(portrait ? short : long), h: twips(portrait ? long : short), orient: orientation,
  });
  size.removeAttributeNS(W, "code");
  const { top, bottom, left, right } = op.marginsCm;
  const margins = prop(section, "pgMar", { top: twips(top), bottom: twips(bottom), left: twips(left), right: twips(right) });
  for (const [key, value] of Object.entries({ header: 720, footer: 720, gutter: 0 }))
    if (!margins.hasAttributeNS(W, key)) margins.setAttributeNS(W, "w:" + key, String(value));
}

/** Phông ký hiệu và phông mã nguồn phải giữ, đổi là sai chữ */
const KEEP_FONT = /symbol|wingdings|webdings|courier|consolas|mono|math/i;

function setFont(p: Element, font: string, sizePt?: number, more?: (rPr: Element) => void) {
  for (const run of ownRuns(p)) {
    const old = child(run, "rPr");
    const fonts = old && child(old, "rFonts");
    if (fonts && KEEP_FONT.test(attr(fonts, "ascii") ?? "")) continue;
    const r = prop(run, "rPr");
    const el = prop(r, "rFonts", { ascii: font, hAnsi: font, eastAsia: font, cs: font });
    for (const key of ["asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"]) el.removeAttributeNS(W, key);
    if (sizePt) for (const key of ["sz", "szCs"]) prop(r, key, { val: Math.round(2 * sizePt) });
    more?.(r);
  }
}

const lineOf = (op: Body) => ({ line: Math.round(240 * op.lineSpacing), lineRule: "auto" });

function noIndent(props: Element) {
  const indent = prop(props, "ind", { firstLine: 0 });
  for (const name of ["hanging", "hangingChars", "firstLineChars"]) indent.removeAttributeNS(W, name);
}

function setBody(p: Element, op: Body, { role, align, bold }: Layout, text: string) {
  const props = prop(p, "pPr");
  prop(props, "spacing", lineOf(op));
  // Dòng căn giữa, căn phải và dòng đậm ngắn giữ vị trí, chỉ đoạn văn mới canh đều và thụt đầu dòng
  if (align === "left") {
    const label = bold && text.length < 100;
    if (role !== "list" && !child(props, "numPr")) {
      noIndent(props);
      if (!label) prop(props, "ind", { firstLine: twips(op.firstLineIndentCm) });
    }
    prop(props, "jc", { val: op.align === "justify" && !label ? "both" : "left" });
  }
  // Số thứ tự và dấu đầu dòng lấy cỡ chữ của dấu hết đoạn
  if (role === "list") for (const key of ["sz", "szCs"]) prop(prop(props, "rPr"), key, { val: Math.round(2 * op.sizePt) });
  setFont(p, op.font, op.sizePt);
}

/** Tiêu đề cùng phông với nội dung, chữ đen, lớn dần theo cấp */
function setHeading(p: Element, op: Body, level: number, isNew: boolean) {
  const props = prop(p, "pPr");
  prop(props, "keepNext");
  prop(props, "spacing", { before: [360, 240, 160][level - 1], after: [160, 120, 80][level - 1], ...lineOf(op) });
  if (isNew && !child(props, "numPr")) noIndent(props);
  const jc = child(props, "jc");
  if (jc && attr(jc) === "both") attrs(jc, { val: "left" });
  setFont(p, op.font, op.sizePt + [3, 1, 0][level - 1], (r) => {
    prop(r, "b", { val: 1 });
    prop(r, "color", { val: "000000" }).removeAttributeNS(W, "themeColor");
  });
}

function setCaption(p: Element, op: Body) {
  const props = prop(p, "pPr");
  prop(props, "spacing", { before: 80, after: 160, ...lineOf(op) });
  noIndent(props);
  prop(props, "jc", { val: "center" });
  setFont(p, op.font, op.sizePt - 1, (r) => {
    prop(r, "i", { val: 1 });
    prop(r, "color", { val: "000000" }).removeAttributeNS(W, "themeColor");
  });
}

export async function applyOps(file: Blob, ops: FormatOp[]): Promise<Blob> {
  if (!ops.length) throw invalid("Hãy chọn ít nhất một thay đổi.");
  const { zip, root, body, sections } = await openDocx(file);
  if (ops.some(o => o.type === "setPage" || o.type === "pageNumber") && !child(body, "sectPr"))
    sections.push(prop(body, "sectPr"));

  const rows = paragraphs(body);
  const styles = await readStyles(zip);
  // Kiểu có sẵn trong tệp có thể mang mã khác, ví dụ Word tiếng Việt
  const idOf = (style: keyof typeof styleIds) =>
    [...styles.values()].find(s => s.name.toLowerCase() === styleNames[style])?.id ?? styleIds[style];
  const assigned = new Map<number, keyof typeof styleIds>();
  for (const op of ops) {
    if (op.type === "setPage") {
      // Tệp có cả trang dọc lẫn trang ngang (bảng rộng): giữ hướng của trang ngang
      const wide = sections.map(section => attr(child(section, "pgSz"), "orient") === "landscape");
      const mixed = wide.includes(true) && wide.includes(false);
      sections.forEach((section, i) => setPage(section, op, mixed && wide[i] ? "landscape" : op.orientation));
    }
    if (op.type === "setStyle") {
      for (const id of op.paragraphIds) {
        if (rows[id - 1]?.editable) assigned.set(id, op.style);
      }
    }
  }
  const layout = layoutOf(rows, styles, assigned);
  const bodyOp = ops.findLast(o => o.type === "setBody");
  for (const [i, { p, id, locked, inTable, text }] of rows.entries()) {
    const next = assigned.get(id);
    if (next) prop(prop(p, "pPr"), "pStyle", { val: idOf(next) });
    if (!bodyOp || locked || !ownRuns(p).length) continue;
    const role = next ?? layout[i].role;
    if (inTable || (layout[i].front && !next)) setFont(p, bodyOp.font);
    else if (role.startsWith("heading")) setHeading(p, bodyOp, Number(role.at(-1)), !!next);
    else if (role === "caption") setCaption(p, bodyOp);
    else if (role === "body" || role === "list") setBody(p, bodyOp, { ...layout[i], role }, text);
  }
  const number = ops.findLast(o => o.type === "pageNumber");
  if (assigned.size || number || bodyOp) {
    const parts = await documentParts(zip, root);
    if (assigned.size) await parts.ensureStyles(new Set([...assigned.values()].map(idOf)));
    if (bodyOp) await parts.setDefaultFont(bodyOp.font, { id: idOf("caption"), sizePt: bodyOp.sizePt - 1 });
    if (number) await parts.numberPages(sections, number.position);
  }
  save(zip, "word/document.xml", root);
  return zip.generateAsync({
    type: "blob", compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
