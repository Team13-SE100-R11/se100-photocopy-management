import { listNumbers } from "./list-numbers";
import { all, attr, child, openDocx, R, REL, xml } from "./docx-xml";
import { FormatError } from "./docx-file";
import { layoutOf, ownRuns, readStyles } from "./docx-layout";
import { hasPageField } from "./docx-parts";
import { paragraphs } from "./docx-read";
import { PLAN_LIMITS } from "./plan-request";
import { REVIEW_LIMITS } from "./review-limits";

export type Margins = { top: number; bottom: number; left: number; right: number };
export type InspectedParagraph = {
  id: number;
  text: string;
  style: string;
  inTable: boolean;
  /** Đoạn văn của phần nội dung: ngoài bìa, bảng, mục lục và không phải tiêu đề */
  body: boolean;
  /** Đoạn được xét phông chữ: có chữ, ngoài bìa, bảng và mục lục */
  checked: boolean;
  /** Đã đặt kiểu tiêu đề hoặc chú thích trong Word */
  styled: boolean;
  fonts: string[];
  sizes: number[];
  /** null khi giãn dòng đặt theo số điểm cố định */
  lineSpacing: number | null;
  justified: boolean;
  indentCm: number;
  listItem?: boolean;
  /** Đã có kiểu Heading */
  heading?: boolean;
  /** Số tự động đứng trước đoạn ("CHƯƠNG 1.", "1.3."), không nằm trong text */
  number?: string;
};
export type Inspection = {
  sections: { widthCm: number; heightCm: number; marginsCm: Margins }[];
  paragraphs: InspectedParagraph[];
  hasPageNumber: boolean;
  /** Có hộp văn bản hoặc hình nổi */
  floating: boolean;
};

const cm = (twips: number) => Math.round((twips * 2.54 / 1440) * 100) / 100;
const find = (els: (Element | undefined)[], tag: string) => els.map((el) => el && child(el, tag)).filter((el) => !!el);
const first = (els: Element[], name: string) => els.map((el) => attr(el, name)).find((v) => !!v);

/** Đọc cách trình bày thật của tệp: định dạng gắn trực tiếp, rồi tới kiểu và mặc định của tệp. */
export async function inspectDocx(file: Blob): Promise<Inspection> {
  if (file.size > REVIEW_LIMITS.fileMb * 1024 * 1024) throw new FormatError(`Tệp quá lớn, tối đa ${REVIEW_LIMITS.fileMb} MB.`, "invalid");
  const { zip, body, sections } = await openDocx(file);
  const rows = paragraphs(body);
  if (rows.filter((r) => !r.inTable && r.text.trim()).length > REVIEW_LIMITS.paragraphs) {
    throw new FormatError(`Tài liệu dài hơn ${REVIEW_LIMITS.paragraphs} đoạn. Bản này chỉ kiểm tra tài liệu ngắn.`, "invalid");
  }
  const layout = layoutOf(rows, await readStyles(zip));

  const styleRoot = zip.file("word/styles.xml") ? await xml(zip, "word/styles.xml", "styles") : null;
  const styles = new Map((styleRoot ? all(styleRoot, "style") : []).map((el) => [attr(el, "styleId") ?? "", el]));
  const defaultStyle = [...styles.values()].find((el) => attr(el, "type") === "paragraph" && attr(el, "default") === "1");
  const chain = (id: string | null | undefined) => {
    const out: Element[] = [];
    for (let el = id ? styles.get(id) : undefined; el && !out.includes(el); el = styles.get((child(el, "basedOn") && attr(child(el, "basedOn"))) || "")) out.push(el);
    return out;
  };
  const runDefault = styleRoot ? all(styleRoot, "rPrDefault")[0] : undefined;
  const paraDefault = styleRoot ? all(styleRoot, "pPrDefault")[0] : undefined;

  // Phông theo theme ("Calibri (Body)") phải tra trong theme1.xml
  const theme = await zip.file("word/theme/theme1.xml")?.async("string");
  const themeDoc = theme ? new DOMParser().parseFromString(theme, "application/xml") : null;
  const themeFont = (key: string) => {
    const group = themeDoc?.getElementsByTagNameNS("*", key.startsWith("major") ? "majorFont" : "minorFont")[0];
    return group?.getElementsByTagNameNS("*", "latin")[0]?.getAttribute("typeface") || "Calibri";
  };

  const numberOf = await listNumbers(zip);
  const numberFor = (own: Element | undefined) => {
    const numPr = own && child(own, "numPr");
    const values = [["pStyle", own && child(own, "pStyle")], ["numId", numPr && child(numPr, "numId")], ["ilvl", numPr && child(numPr, "ilvl")]] as const;
    return numberOf(values.map(([tag, el]) => (el ? `<w:${tag} w:val="${attr(el, "val")}"/>` : "")).join(""));
  };

  const list = rows.map((row, i): InspectedParagraph => {
    const { p, id, text, style, inTable, locked } = row;
    const own = child(p, "pPr");
    const number = numberFor(own); // gọi cho mọi đoạn để đếm đúng
    const styleEls = chain((own && child(own, "pStyle") && attr(child(own, "pStyle"))) || (defaultStyle && attr(defaultStyle, "styleId")));
    const pPr = [own, ...find(styleEls, "pPr"), ...find([paraDefault], "pPr")].filter((el) => !!el);
    const spacing = find(pPr, "spacing");
    const line = first(spacing, "line");
    const rule = first(spacing, "lineRule");
    const indent = find(pPr, "ind").find((el) => attr(el, "firstLine") || attr(el, "hanging"));

    const fonts = new Set<string>();
    const sizes = new Set<number>();
    for (const run of ownRuns(p)) {
      if (!run.textContent?.trim()) continue;
      const direct = child(run, "rPr");
      const runStyle = direct && child(direct, "rStyle") && attr(child(direct, "rStyle"));
      const rPr = [direct, ...find([...chain(runStyle), ...styleEls], "rPr"), ...find([runDefault], "rPr")].filter((el) => !!el);
      const font = find(rPr, "rFonts").map((el) => attr(el, "asciiTheme") ? themeFont(attr(el, "asciiTheme")!) : attr(el, "ascii")).find((v) => !!v);
      fonts.add(font || "Times New Roman");
      sizes.add(Number(first(find(rPr, "sz"), "val") ?? 20) / 2);
    }

    const role = layout[i].role;
    const checked = !!text.trim() && !inTable && !locked && !layout[i].front;
    return {
      id, text, style, inTable, checked,
      body: checked && role === "body",
      styled: role.startsWith("heading") || role === "caption",
      fonts: [...fonts],
      sizes: [...sizes],
      lineSpacing: rule && rule !== "auto" ? null : Number(line ?? 240) / 240,
      justified: first(find(pPr, "jc"), "val") === "both",
      // Mục gạch đầu dòng và danh sách thụt theo kiểu danh sách, không theo đoạn văn
      listItem: !role.startsWith("heading") && find(pPr, "numPr").some((el) => child(el, "numId") && attr(child(el, "numId")) !== "0"),
      number: number || undefined,
      heading: role.startsWith("heading"),
      indentCm: cm(Number((indent && attr(indent, "firstLine")) || 0)),
    };
  });

  const relPath = "word/_rels/document.xml.rels";
  const links = zip.file(relPath) ? Array.from((await xml(zip, relPath, "Relationships", REL)).children) : [];
  let hasPageNumber = false;
  for (const ref of sections.flatMap((s) => Array.from(s.children)).filter((el) => /^(header|footer)Reference$/.test(el.localName))) {
    const target = links.find((l) => l.getAttribute("Id") === ref.getAttributeNS(R, "id"))?.getAttribute("Target");
    const path = target && new URL(target, "https://docx.local/word/document.xml").pathname.slice(1);
    if (!path || !zip.file(path)) continue;
    const part = await xml(zip, path, ref.localName === "headerReference" ? "hdr" : "ftr");
    if (all(part, "p").some(hasPageField)) hasPageNumber = true;
  }

  const num = (el: Element | undefined, name: string, fallback: number) => cm(Math.abs(Number((el && attr(el, name)) || fallback)));
  return {
    // Tệp không khai báo trang thì Word dùng khổ Letter, lề 2,54 cm
    sections: (sections.length ? sections : [body]).map((s) => {
      const size = child(s, "pgSz");
      const margin = child(s, "pgMar");
      return {
        widthCm: num(size, "w", 12240),
        heightCm: num(size, "h", 15840),
        marginsCm: { top: num(margin, "top", 1440), bottom: num(margin, "bottom", 1440), left: num(margin, "left", 1440), right: num(margin, "right", 1440) },
      };
    }),
    paragraphs: list.map((p) => ({ ...p, text: p.text.slice(0, PLAN_LIMITS.textChars) })),
    hasPageNumber,
    floating: all(body, "txbxContent").length > 0 || body.getElementsByTagNameNS("*", "anchor").length > 0,
  };
}
