import type { DocOutline } from "../types";
import { all, attr, child, openDocx, W } from "./docx-xml";

export function paragraphs(body: Element) {
  // Keep IDs identical on read and apply. A TOC field can span multiple paragraphs.
  let fieldDepth = 0;
  return all(body, "p").map((p, index) => {
    let inTable = false;
    let protectedContent = fieldDepth > 0;
    for (let el = p.parentElement; el && el !== body; el = el.parentElement) {
      if (el.localName === "tbl") inTable = true;
      if (["sdt", "txbxContent", "AlternateContent", "del"].includes(el.localName)) protectedContent = true;
    }
    const props = child(p, "pPr");
    const style = (props && attr(child(props, "pStyle"))) || "Normal";
    let text = "";
    for (const el of p.getElementsByTagName("*")) {
      if (["oMath", "oMathPara", "drawing", "pict", "object", "fldSimple", "instrText", "fldChar"].includes(el.localName))
        protectedContent = true;
      if (el.namespaceURI !== W) continue;
      if (el.localName === "fldChar") {
        const kind = attr(el, "fldCharType");
        if (kind === "begin") fieldDepth++;
        if (kind === "end" && fieldDepth) fieldDepth--;
      }
      if (text.length >= 120) continue;
      if (el.localName === "t") text += el.textContent;
      if (el.localName === "tab") text += "\t";
      if (el.localName === "br" || el.localName === "cr") text += "\n";
    }
    const editable = !inTable && !protectedContent && !/^TOC/i.test(style);
    return { p, editable, id: index + 1, text: text.slice(0, 120).replace(/[\uD800-\uDBFF]$/, ""), style, inTable };
  });
}

function cm(el: Element | undefined, name: string, fallback: number) {
  const value = attr(el, name);
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 254 / 1440) / 100 : fallback;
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
    paragraphs: paragraphs(body).map(({ id, text, style, inTable }) => ({ id, text, style, inTable })),
  };
}
