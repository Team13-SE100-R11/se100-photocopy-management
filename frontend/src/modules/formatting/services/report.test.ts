import "./docx-test-dom";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { inspectDocx } from "./inspect";
import { getPreset } from "./presets";
import { buildReport, guessHeadings } from "./report";
import { W } from "./docx-xml";
import { cleanRules, rulesFrom } from "./rules";

const rules = rulesFrom(getPreset("course-report")!);
const prose = "Đây là một đoạn văn đủ dài để được xét canh lề và thụt đầu dòng, viết thêm cho chắc chắn vượt qua một trăm ký tự.";

async function docx(body: string, styles = "") {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`);
  if (styles) zip.file("word/styles.xml", `<w:styles xmlns:w="${W}">${styles}</w:styles>`);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "a.docx");
}
const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:bottom="1134" w:left="1701" w:right="1134"/></w:sectPr>';
const report = async (file: File) => {
  const doc = await inspectDocx(file);
  return buildReport(doc, rules, guessHeadings(doc));
};

describe("báo cáo định dạng", () => {
  it("tệp đúng mẫu, định dạng lấy từ kiểu, chỉ còn thiếu số trang", async () => {
    const styles = `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>
      <w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="567"/><w:jc w:val="both"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="26"/></w:rPr></w:style>`;
    const items = await report(await docx(`<w:p><w:r><w:t>${prose}</w:t></w:r></w:p>${sect}`, styles));
    expect(items.filter((i) => i.level !== "check").map((i) => i.title)).toEqual(["Số trang"]);
  });

  it("nêu lề, phông, cỡ chữ, giãn dòng và tiêu đề gõ tay", async () => {
    const run = (t: string) => `<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr><w:t>${t}</w:t></w:r></w:p>`;
    const items = await report(await docx(run("Chương 1. Mở đầu") + run(prose)));
    expect(items.map((i) => i.title)).toEqual(expect.arrayContaining(["Lề trang", "Phông chữ", "Cỡ chữ nội dung", "Giãn dòng", "Canh lề đoạn văn", "Thụt đầu dòng", "Tiêu đề chưa đặt kiểu Heading 1"]));
  });

  it("bắt số đề mục và số bảng sai, không bắt thụt đầu dòng của gạch đầu dòng", async () => {
    const p = (t: string, extra = "") => `<w:p><w:pPr>${extra}</w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const h = (level: number, t: string) => p(t, `<w:pStyle w:val="Heading${level}"/>`);
    const styles = [1, 2].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/></w:style>`).join("");
    const items = await report(await docx(h(1, "CHƯƠNG 2. LÝ THUYẾT") + h(2, "2.1. Unity") + h(2, "2.3. Vật lý") + h(2, "2.3. Điều hướng") + p(prose, '<w:numPr><w:numId w:val="4"/></w:numPr><w:jc w:val="both"/>') + p("Bảng 2.3. Các loại nút", '<w:pStyle w:val="Caption"/>'), `${styles}<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/></w:style>`));
    expect(items.find((i) => i.title === "Số đề mục không liên tục")?.where).toEqual(["2.3. Vật lý → đúng ra là 2.2"]);
    expect(items.find((i) => i.title === "Số hình, bảng không liên tục")?.where).toHaveLength(1);
    expect(items.map((i) => i.title)).not.toContain("Thụt đầu dòng");
  });

  it("bắt số hình nhảy cóc, không bắt khi chương mới đếm lại", async () => {
    const run = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const items = await report(await docx(["Hình 2.1: A", "Hình 2.3: B", "Hình 3.1: C"].map(run).join("")));
    expect(items.find((i) => i.title === "Số hình, bảng không liên tục")?.where).toEqual(["Hình 2.3: B"]);
  });

  it("từ chối tài liệu dài", async () => {
    await expect(inspectDocx(await docx("<w:p><w:r><w:t>a</w:t></w:r></w:p>".repeat(301)))).rejects.toThrow("đoạn");
  });

  it("bỏ tiêu chí AI trả về ngoài khoảng", () => {
    expect(cleanRules({ leftCm: 3.5, sizePt: 99, font: "Comic Sans", justify: true, hack: 1 })).toEqual({ leftCm: 3.5, justify: true });
  });
});
