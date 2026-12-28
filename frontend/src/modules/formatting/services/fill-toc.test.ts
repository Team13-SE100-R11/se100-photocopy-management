import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { fillToc } from "./fill-toc";
import { paragraphTexts } from "./text-check";

const run = (t: string) => `<w:r><w:t>${t}</w:t></w:r>`;
const heading = (level: number, t: string) => `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr>${run(t)}</w:p>`;
const toc = `<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> TOC \\o "1-3" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run("Mục lục sẽ hiện khi cập nhật")}<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;

const docx = async (body: string) => {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document><w:body>${body}</w:body></w:document>`);
  zip.file("word/settings.xml", "<w:settings></w:settings>");
  return zip.generateAsync({ type: "uint8array" });
};

describe("điền mục lục", () => {
  it("hiện sẵn các tiêu đề thay cho dòng giữ chỗ", async () => {
    const result = await fillToc(await docx(toc + heading(1, "CHƯƠNG 1") + heading(2, "1.1. Mở đầu")));
    expect(await paragraphTexts(result)).toEqual(["CHƯƠNG 1", "1.1. Mở đầu", "CHƯƠNG 1", "1.1. Mở đầu"]);
    const zip = await JSZip.loadAsync(result);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain('<w:hyperlink w:anchor="_TocPrintora2">');
    expect(xml).toContain('w:name="_TocPrintora2"');
    expect(xml.match(/fldCharType="begin"/g)).toHaveLength(xml.match(/fldCharType="end"/g)!.length);
    expect(await zip.file("word/settings.xml")!.async("string")).toContain("updateFields");
  });

  it("ghép số tự động của Word vào đề mục", async () => {
    const num = (level: number, t: string) => heading(level, t).replace("</w:pPr>", `<w:numPr><w:ilvl w:val="${level - 1}"/><w:numId w:val="1"/></w:numPr></w:pPr>`);
    const zip = await JSZip.loadAsync(await docx(toc + num(1, "GIỚI THIỆU") + num(2, "Mục tiêu") + num(2, "Phạm vi") + num(1, "LÝ THUYẾT") + num(2, "Unity")));
    const lvl = (i: number, text: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="${text}"/></w:lvl>`;
    zip.file("word/numbering.xml", `<w:numbering><w:abstractNum w:abstractNumId="0">${lvl(0, "CHƯƠNG %1.")}${lvl(1, "%1.%2.")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
    const result = await fillToc(await zip.generateAsync({ type: "uint8array" }));
    expect((await paragraphTexts(result)).slice(0, 5)).toEqual(["CHƯƠNG 1. GIỚI THIỆU", "1.1. Mục tiêu", "1.2. Phạm vi", "CHƯƠNG 2. LÝ THUYẾT", "2.1. Unity"]);
  });

  it("để yên tệp không có mục lục hoặc không có tiêu đề", async () => {
    for (const data of [await docx(heading(1, "A")), await docx(toc)]) expect(await fillToc(data)).toBe(data);
  });
});
