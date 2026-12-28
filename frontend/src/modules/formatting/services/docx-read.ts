import type { DocOutline } from "../types";
import { all, attr, child, openDocx, W } from "./docx-xml";
import { documentParts } from "./docx-parts";
import { layoutOf, readStyles, type Layout } from "./docx-layout";
import { PLAN_LIMITS } from "./plan-request";

const truncate = (value: string, limit: number) => value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");

function inTextBox(el: Element, stop: Element) {
  for (let parent = el.parentElement; parent && parent !== stop; parent = parent.parentElement) {
    if (["p", "txbxContent", "AlternateContent"].includes(parent.localName)) return true;
  }
  return false;
}

export function paragraphs(body: Element) {
  // Keep IDs identical on read and apply. A TOC field can span multiple paragraphs.
  let fieldDepth = 0;
  return all(body, "p").filter(p => !inTextBox(p, body)).map((p, index) => {
    let inTable = false;
    // Nằm trong mục lục, khung điều khiển hoặc phần đã xóa: không đụng vào cả định dạng
    let locked = fieldDepth > 0;
    let protectedContent = false;
    for (let el = p.parentElement; el && el !== body; el = el.parentElement) {
      if (el.localName === "tbl") inTable = true;
      if (["sdt", "del"].includes(el.localName)) locked = true;
    }
    const props = child(p, "pPr");
    const style = (props && attr(child(props, "pStyle"))) || "Normal";
    let text = "";
    for (const el of p.getElementsByTagName("*")) {
      if (["txbxContent", "AlternateContent", "oMath", "oMathPara", "drawing", "pict", "object", "fldSimple", "instrText", "fldChar"].includes(el.localName))
        protectedContent = true;
      if (el.namespaceURI !== W || inTextBox(el, p)) continue;
      if (el.localName === "fldChar") {
        const kind = attr(el, "fldCharType");
        if (kind === "begin") fieldDepth++;
        if (kind === "end" && fieldDepth) fieldDepth--;
      }
      if (text.length >= PLAN_LIMITS.textChars) continue;
      if (el.localName === "t") text += el.textContent;
      if (el.localName === "tab") text += "\t";
      if (el.localName === "br" || el.localName === "cr") text += "\n";
    }
    if (/^(TOC|TableofFigures|Mclc)/i.test(style)) locked = true;
    const editable = !inTable && !protectedContent && !locked;
    return { p, editable, locked, id: index + 1, text: truncate(text, PLAN_LIMITS.textChars), style, inTable };
  });
}

function cm(el: Element | undefined, name: string, fallback: number) {
  const value = attr(el, name);
  if (!value) return fallback;
  const margin = el?.localName === "pgMar";
  const twips = Number(value);
  const cm = (margin ? Math.abs(twips) : twips) * 2.54 / 1440;
  const valid = margin ? cm >= 0 && cm <= 100 : cm >= 1 && cm <= 200;
  return valid ? Math.round(cm * 100) / 100 : fallback;
}

export type DocLayout = {
  paragraphs: Map<number, Layout>;
  /** Đầu trang đã có số trang nên không đánh thêm */ numberedInHeader: boolean;
  /** Trang đầu không in số trang */ coverUnnumbered: boolean;
};

/** Cách trình bày hiện có, chỉ dùng cho khung xem trước, không gửi đi đâu */
export async function readLayout(file: Blob): Promise<DocLayout> {
  const { zip, root, body, sections } = await openDocx(file);
  const rows = paragraphs(body);
  const layout = layoutOf(rows, await readStyles(zip));
  const has = (tag: RegExp) => !!sections[0] && Array.from(sections[0].children).some(el => tag.test(el.localName));
  return {
    paragraphs: new Map(rows.map((r, i) => [r.id, layout[i]])),
    numberedInHeader: sections.length > 0 && await (await documentParts(zip, root)).numberedInHeader(sections),
    coverUnnumbered: has(/^titlePg$/) || (layout.some(l => l.front) && !has(/^(header|footer)Reference$/)),
  };
}

export async function readDocx(file: Blob): Promise<DocOutline> {
  const { body, sections } = await openDocx(file);
  const section = sections[0];
  const size = section && child(section, "pgSz");
  const margins = section && child(section, "pgMar");
  return {
    page: {
      widthCm: cm(size, "w", 21.59), heightCm: cm(size, "h", 27.94),
      marginsCm: {
        top: cm(margins, "top", 2.54), bottom: cm(margins, "bottom", 2.54),
        left: cm(margins, "left", 2.54), right: cm(margins, "right", 2.54),
      },
    },
    paragraphs: paragraphs(body).map(({ id, text, style, inTable }) => ({
      id, text, style: truncate(style, PLAN_LIMITS.styleChars), inTable,
    })),
  };
}
