import type JSZip from "jszip";
import { all, attr, child, xml } from "./docx-xml";
import { guessStyle } from "./guess-styles";

export type Role = "heading1" | "heading2" | "heading3" | "caption" | "list" | "body" | "other";
export type Layout = { role: Role; align: "left" | "center" | "right"; /** Thuộc trang bìa */ front: boolean; /** Cả đoạn in đậm */ bold: boolean;
  /** Căn giữa giả bằng thụt đầu dòng thật sâu */ fakeCenter: boolean;
  /** Lùi cả đoạn từ lề trái, cm */ leftCm: number };

type StyleInfo = { id: string; name: string; basedOn?: string | null; jc?: string | null };
type Row = { p: Element; text: string; style: string; inTable: boolean };

export type Styles = Map<string, StyleInfo>;

/** Bảng kiểu trong tệp. Word tiếng Việt đặt mã kiểu khác nhau nên phải tra theo tên. */
export async function readStyles(zip: JSZip): Promise<Styles> {
  if (!zip.file("word/styles.xml")) return new Map();
  const root = await xml(zip, "word/styles.xml", "styles");
  return new Map(all(root, "style").map((el) => {
    const id = attr(el, "styleId") ?? "";
    const props = child(el, "pPr");
    return [id, { id, name: attr(child(el, "name")) ?? id, basedOn: attr(child(el, "basedOn")), jc: props && attr(child(props, "jc")) }];
  }));
}

export function roleOf(style: string, styles: Styles): Role {
  const name = (styles.get(style)?.name ?? style).toLowerCase().replace(/\s/g, "");
  const level = /^heading([1-3])$/.exec(name)?.[1];
  if (level) return `heading${level}` as Role;
  if (name === "caption") return "caption";
  if (/^list/.test(name)) return "list";
  if (/^(normal(\(web\))?|bodytext.*|textbody|nospacing|compact|firstparagraph)$/.test(name)) return "body";
  return "other";
}

/** Chữ của riêng đoạn này, không lấy chữ trong hộp văn bản nằm trên đoạn */
export const ownRuns = (p: Element) => all(p, "r").filter((r) => {
  if (!all(r, "t").length) return false;
  for (let el = r.parentElement; el && el !== p; el = el.parentElement) if (el.localName === "txbxContent") return false;
  return !child(r, "drawing") && !child(r, "pict") && !Array.from(r.children).some((c) => c.localName === "AlternateContent");
});

/** Gạch đầu dòng gõ tay và mục tài liệu tham khảo "[1]" */
const MARKER = /^([·•●○▪■◦*+–-]\s|\[\d+\])/;

const on = (el: Element | undefined) => !!el && !["0", "false", "off"].includes(attr(el) ?? "");
/** Dàn ý cắt chữ ở 120 ký tự nên chạm mức này là đoạn văn */
const isProse = (text: string) => text.length >= 120 && !text.includes("\n");
export const breaksPage = (p: Element) => all(p, "br").some((b) => attr(b, "type") === "page") || all(p, "sectPr").length > 0;

/** Cách trình bày hiện có của từng đoạn, để định dạng không phá trang bìa, chữ ký, hình căn giữa */
export function layoutOf(rows: Row[], styles: Styles, assigned: Map<number, string> = new Map()): Layout[] {
  const list = rows.map(({ p, style }): Layout => {
    const props = child(p, "pPr");
    let jc = props && attr(child(props, "jc"));
    const seen = new Set<string>();
    for (let s = styles.get(style); !jc && s && !seen.has(s.id); s = s.basedOn ? styles.get(s.basedOn) : undefined) {
      seen.add(s.id);
      jc = s.jc;
    }
    const role = roleOf(style, styles);
    const indent = props && child(props, "ind");
    const size = (name: string) => Number(attr(indent, name)) || 0;
    const left = size("left") || size("start");
    const text = (p.textContent ?? "").trim();
    // Hơn 2,1 cm thì không còn là thụt đầu dòng của đoạn văn
    const fakeCenter = jc !== "center" && jc !== "right" && left === 0 && text.length < 80 && size("firstLine") > 1200;
    const typedList = MARKER.test(text);
    const runs = ownRuns(p).filter((r) => r.textContent?.trim());
    return {
      role: role === "body" && (typedList || (props && child(props, "numPr"))) ? "list" : role,
      fakeCenter,
      leftCm: Math.max(0, left * 2.54 / 1440),
      align: jc === "center" || fakeCenter ? "center" : jc === "right" || jc === "end" ? "right" : "left",
      front: false,
      bold: runs.length > 0 && runs.every((r) => on(child(child(r, "rPr") ?? r, "b"))),
    };
  });
  // Trang bìa: từ đầu tệp đến chỗ ngắt trang, tiêu đề hoặc đoạn văn dài đầu tiên, và phải có dòng căn giữa
  let end = rows.findIndex(({ p, text }, i) =>
    list[i].role.startsWith("heading") || assigned.get(i + 1)?.startsWith("heading") || guessStyle(text)?.startsWith("heading") || breaksPage(p) || isProse(text));
  if (end >= 0 && breaksPage(rows[end].p) && !list[end].role.startsWith("heading") && !guessStyle(rows[end].text)) end++;
  // Không có chỗ ngắt trang thì bìa dừng ở dòng căn giữa hoặc căn phải cuối cùng
  if (end > 0 && !breaksPage(rows[end - 1].p)) end = list.slice(0, end).findLastIndex((l, i) => l.align !== "left" && rows[i].text.trim()) + 1;
  if (end > 0 && end <= 80 && list.slice(0, end).some((l, i) => l.align === "center" && rows[i].text.trim()))
    for (let i = 0; i < end; i++) list[i].front = true;
  return list;
}
