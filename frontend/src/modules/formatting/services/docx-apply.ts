import type { FormatOp } from "../types";
import { documentParts } from "./docx-parts";
import { paragraphs } from "./docx-read";
import { all, child, invalid, openDocx, prop, save, W } from "./docx-xml";

const twips = (cm: number) => Math.round(cm * 1440 / 2.54);
const styles = { heading1: "Heading1", heading2: "Heading2", heading3: "Heading3", body: "Normal", caption: "Caption" };

function setPage(section: Element, op: Extract<FormatOp, { type: "setPage" }>) {
  const [short, long] = op.paper === "A4" ? [21, 29.7] : [29.7, 42];
  const portrait = op.orientation === "portrait";
  const size = prop(section, "pgSz", {
    w: twips(portrait ? short : long), h: twips(portrait ? long : short), orient: op.orientation,
  });
  size.removeAttributeNS(W, "code");
  const { top, bottom, left, right } = op.marginsCm;
  const margins = prop(section, "pgMar", { top: twips(top), bottom: twips(bottom), left: twips(left), right: twips(right) });
  for (const [key, value] of Object.entries({ header: 720, footer: 720, gutter: 0 }))
    if (!margins.hasAttributeNS(W, key)) margins.setAttributeNS(W, "w:" + key, String(value));
}

function setBody(p: Element, op: Extract<FormatOp, { type: "setBody" }>) {
  const props = prop(p, "pPr");
  prop(props, "spacing", { line: Math.round(240 * op.lineSpacing), lineRule: "auto" });
  const indent = prop(props, "ind", { firstLine: twips(op.firstLineIndentCm) });
  for (const name of ["hanging", "hangingChars", "firstLineChars"]) indent.removeAttributeNS(W, name);
  prop(props, "jc", { val: op.align === "justify" ? "both" : "left" });
  for (const run of all(p, "r")) {
    if (!child(run, "t")) continue;
    const r = prop(run, "rPr");
    const font = prop(r, "rFonts", { ascii: op.font, hAnsi: op.font, eastAsia: op.font, cs: op.font });
    for (const key of ["asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"]) font.removeAttributeNS(W, key);
    for (const key of ["sz", "szCs"]) prop(r, key, { val: Math.round(2 * op.sizePt) });
  }
}

export async function applyOps(file: Blob, ops: FormatOp[]): Promise<Blob> {
  if (!ops.length) throw invalid("Hãy chọn ít nhất một thay đổi.");
  const { zip, root, body, sections } = await openDocx(file);
  if (ops.some(o => o.type === "setPage" || o.type === "pageNumber") && !child(body, "sectPr"))
    sections.push(prop(body, "sectPr"));

  const rows = paragraphs(body);
  const assigned = new Map<number, string>();
  for (const op of ops) {
    if (op.type === "setPage") sections.forEach(section => setPage(section, op));
    if (op.type === "setStyle") {
      for (const id of op.paragraphIds) {
        if (rows[id - 1]?.editable) assigned.set(id, styles[op.style]);
      }
    }
  }
  // Resolve styles first so setBody never overrides a newly assigned heading.
  const bodyOp = ops.findLast(o => o.type === "setBody");
  for (const { p, id, editable, style } of rows) {
    if (!editable) continue;
    const next = assigned.get(id);
    if (next) prop(prop(p, "pPr"), "pStyle", { val: next });
    const props = child(p, "pPr");
    if (bodyOp && /^(Normal|BodyText\d*)$/i.test(next ?? style) && !(props && child(props, "numPr")))
      setBody(p, bodyOp);
  }
  const number = ops.findLast(o => o.type === "pageNumber");
  if (assigned.size || number) {
    const parts = await documentParts(zip, root);
    if (assigned.size) await parts.ensureStyles(new Set(assigned.values()));
    if (number) await parts.numberPages(sections, number.position);
  }
  save(zip, "word/document.xml", root);
  return zip.generateAsync({
    type: "blob", compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
