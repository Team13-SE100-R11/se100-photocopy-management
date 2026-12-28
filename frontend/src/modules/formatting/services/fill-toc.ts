import JSZip from "jszip";
import { listNumbers } from "./list-numbers";

// Đoạn văn không lồng đoạn khác (hộp chữ được giữ nguyên)
const PARAGRAPH = /<w:p(?:\s[^>]*)?(?<!\/)>(?:(?!<w:p[\s>/])[\s\S])*?<\/w:p>/g;
const TOC = /<w:instrText[^>]*>\s*TOC\b|<w:fldSimple[^>]*w:instr="\s*TOC\b/;

const textOf = (p: string) => [...p.matchAll(/<w:t(?:\s[^>]*)?(?<!\/)>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("").trim();
const char = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const instr = (code: string) => `<w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>`;

/**
 * AI chỉ chèn được trường mục lục rỗng, mở ra chưa thấy đề mục nào. Điền sẵn các tiêu đề vào đó;
 * số trang do Word tính khi khách cho cập nhật trường (chỉ Word biết tiêu đề rơi vào trang nào).
 */
export async function fillToc(data: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(data);
  let xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return data;
  // Chỉ điền mục lục gói trong một đoạn; mục lục đã có đề mục của khách thì để yên
  const holder = (xml.match(PARAGRAPH) ?? []).find((p) => TOC.test(p) && (p.includes("w:fldSimple") || /fldCharType="end"/.test(p)));
  if (!holder) return data;

  const headings: { level: number; text: string; mark: string }[] = [];
  const numberOf = await listNumbers(zip);
  xml = xml.replace(PARAGRAPH, (p) => {
    const number = numberOf(p); // gọi cho mọi đoạn để đếm đúng
    const level = Number(/<w:pStyle w:val="Heading([1-3])"/.exec(p)?.[1]);
    const text = level && !TOC.test(p) ? textOf(p) : "";
    if (!text) return p;
    const n = headings.length + 1;
    const mark = `_TocPrintora${n}`;
    headings.push({ level, text: number ? `${number} ${text}` : text, mark });
    const start = `<w:bookmarkStart w:id="${9000 + n}" w:name="${mark}"/>`;
    const opened = p.includes("</w:pPr>") ? p.replace("</w:pPr>", "</w:pPr>" + start) : p.replace(/^<w:p[^>]*>/, (tag) => tag + start);
    return opened.replace(/<\/w:p>$/, `<w:bookmarkEnd w:id="${9000 + n}"/></w:p>`);
  });
  if (!headings.length) return data;

  const entries = headings.map(({ level, text, mark }, i) =>
    `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="8780"/></w:tabs><w:spacing w:before="0" w:after="60"/><w:ind w:left="${(level - 1) * 440}" w:firstLine="0"/><w:jc w:val="left"/></w:pPr>` +
    (i === 0 ? char("begin") + instr('TOC \\o "1-3" \\h \\z \\u') + char("separate") : "") +
    `<w:hyperlink w:anchor="${mark}"><w:r><w:t xml:space="preserve">${text}</w:t></w:r><w:r><w:tab/></w:r>` +
    char("begin") + instr(`PAGEREF ${mark} \\h`) + char("separate") + char("end") +
    `</w:hyperlink>${i === headings.length - 1 ? char("end") : ""}</w:p>`);
  zip.file("word/document.xml", xml.replace(holder, () => entries.join("")));

  const settings = await zip.file("word/settings.xml")?.async("string");
  if (settings && !settings.includes("w:updateFields")) {
    zip.file("word/settings.xml", settings.replace(/<w:settings\b[^>]*>/, (tag) => `${tag}<w:updateFields w:val="true"/>`));
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
