import "./docx-test-dom";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { FormatOp } from "../types";
import { applyOps } from "./docx-apply";
import { readDocx } from "./docx-read";
import { all, attr, CT, R, REL, W, xml } from "./docx-xml";

const body: FormatOp = { type: "setBody", font: "Times New Roman", sizePt: 13, lineSpacing: 1.5, firstLineIndentCm: 1, align: "justify" };
const page: FormatOp = { type: "setPage", paper: "A3", orientation: "landscape", marginsCm: { top: 2, bottom: 3, left: 3.5, right: 2 } };
const number: FormatOp = { type: "pageNumber", position: "center" };
const heading: FormatOp = { type: "setStyle", paragraphIds: [1, 3, 4, 5, 6], style: "heading1" };
const text = "Tiếng Việt ".repeat(13);
const content = `<w:p><w:pPr><w:sectPr/></w:pPr><w:r><w:t>Chương</w:t></w:r><w:r><w:t> 1</w:t></w:r></w:p>
  <w:p><w:pPr><w:ind w:hanging="20"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>${text}</w:t></w:r></w:p>
  <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Bảng</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  <w:p><w:r><w:drawing/></w:r></w:p>
  <w:p><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x</m:t></m:r></m:oMath></w:p>
  <w:sdt><w:sdtContent><w:p><w:fldSimple w:instr="TOC"><w:r><w:t>Mục lục</w:t></w:r></w:fldSimple></w:p></w:sdtContent></w:sdt>`;

async function fixture(data = content, footer = false) {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${data}
    <w:sectPr>${footer ? '<w:footerReference w:type="default" r:id="f"/>' : ""}<w:pgMar w:gutter="12"/></w:sectPr>
    </w:body></w:document>`);
  zip.file("[Content_Types].xml", `<Types xmlns="${CT}"/>`);
  zip.file("word/media/1.png", new Uint8Array([0, 128, 255]));
  zip.file("word/footnotes.xml", "ghi chú");
  if (footer) {
    zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="${REL}"><Relationship Id="f" Type="${R}/footer" Target="footer9.xml"/></Relationships>`);
    zip.file("word/footer9.xml", `<w:ftr xmlns:w="${W}"><w:p><w:r><w:t>Bảo lưu</w:t></w:r></w:p></w:ftr>`);
  }
  return new Blob([await zip.generateAsync({ type: "arraybuffer" })]);
}

const unpack = async (file: Blob) => JSZip.loadAsync(await file.arrayBuffer());
const documentOf = async (file: Blob) => xml(await unpack(file), "word/document.xml", "document");

describe("DOCX", () => {
  it("ghép các run, giới hạn 120 ký tự, đánh dấu bảng và giữ thứ tự", async () => {
    const { paragraphs } = await readDocx(await fixture());
    expect(paragraphs[0]).toEqual({ id: 1, text: "Chương 1", style: "Normal", inTable: false });
    expect(paragraphs[1].text).toBe(text.slice(0, 120));
    expect(paragraphs[2]).toMatchObject({ id: 3, inTable: true, text: "Bảng" });
  });

  it("setPage đổi mọi section và giữ lề gáy", async () => {
    const file = await applyOps(await fixture(), [page]);
    expect((await readDocx(file)).page).toEqual({ widthCm: 42, heightCm: 29.7, marginsCm: page.marginsCm });
    const doc = await documentOf(file);
    expect(all(doc, "pgSz").map(s => attr(s, "orient"))).toEqual(["landscape", "landscape"]);
    expect(attr(all(doc, "pgMar")[1], "gutter")).toBe("12");
  });

  it("setBody dùng đúng đơn vị Word và giữ chữ đậm", async () => {
    const p = all(await documentOf(await applyOps(await fixture(), [body])), "p")[1];
    expect(attr(all(p, "rFonts")[0], "ascii")).toBe(body.font);
    expect(attr(all(p, "sz")[0])).toBe("26");
    expect(attr(all(p, "spacing")[0], "line")).toBe("360");
    expect(attr(all(p, "ind")[0], "firstLine")).toBe("567");
    expect(attr(all(p, "ind")[0], "hanging")).toBeNull();
    expect(attr(all(p, "jc")[0])).toBe("both");
    expect(all(p, "b")).toHaveLength(1);
  });

  it("setStyle tạo kiểu thiếu và chỉ tác động đến đoạn được phép", async () => {
    const file = await applyOps(await fixture(), [body, heading]);
    const doc = await documentOf(file);
    expect(all(doc, "pStyle").map(el => attr(el))).toEqual(["Heading1"]);
    expect(all(all(doc, "p")[0], "rFonts")).toHaveLength(0);
    const styles = await xml(await unpack(file), "word/styles.xml", "styles");
    expect(attr(all(styles, "outlineLvl")[0])).toBe("0");
  });

  it("pageNumber nối quan hệ, khai báo kiểu và chỉ tạo một trường PAGE", async () => {
    const file = await applyOps(await fixture(), [number]);
    const zip = await unpack(await applyOps(file, [{ ...number, position: "right" }]));
    const rels = await xml(zip, "word/_rels/document.xml.rels", "Relationships", REL);
    const types = await xml(zip, "[Content_Types].xml", "Types", CT);
    expect(types.firstElementChild?.getAttribute("PartName")).toBe("/word/footer1.xml");
    expect(rels.firstElementChild?.getAttribute("Id")).toBe(all(await documentOf(file), "footerReference")[0].getAttributeNS(R, "id"));
    const footer = await xml(zip, "word/footer1.xml", "ftr");
    expect(all(footer, "fldSimple").map(f => attr(f, "instr")?.trim())).toEqual(["PAGE"]);
    expect(attr(all(footer, "jc")[0])).toBe("right");
  });

  it("giữ chân trang có sẵn", async () => {
    const zip = await unpack(await applyOps(await fixture("<w:p/>", true), [number]));
    const footer = await xml(zip, "word/footer9.xml", "ftr");
    expect(footer.textContent).toBe("Bảo lưu");
    expect(attr(all(footer, "jc")[0])).toBe("center");
    expect(zip.file("word/footer1.xml")).toBeNull();
  });

  it("căn lại trường PAGE phức hợp mà không nhân đôi số trang", async () => {
    const zip = await unpack(await fixture("<w:p/>", true));
    zip.file("word/footer9.xml", `<w:ftr xmlns:w="${W}"><w:p>
      <w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r>
      <w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r>
      <w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`);
    const output = await applyOps(await zip.generateAsync({ type: "blob" }), [number]);
    const footer = await xml(await unpack(output), "word/footer9.xml", "ftr");
    expect(all(footer, "fldSimple")).toHaveLength(0);
    expect(attr(all(footer, "jc")[0])).toBe("center");
    expect(all(footer, "t")[0].textContent).toBe("1");
  });

  it("giữ nguyên văn bản, bảng, hình, công thức, mục lục, chú thích và bản gốc", async () => {
    const input = await fixture();
    const bytes = await input.arrayBuffer();
    const output = await applyOps(input, [page, body, heading, number]);
    expect(output).not.toBe(input);
    expect(await input.arrayBuffer()).toEqual(bytes);
    const before = await documentOf(input);
    const after = await documentOf(output);
    expect(all(after, "t").map(t => t.textContent)).toEqual(all(before, "t").map(t => t.textContent));
    expect(all(after, "p").slice(2).map(p => p.outerHTML)).toEqual(all(before, "p").slice(2).map(p => p.outerHTML));
    for (const path of ["word/media/1.png", "word/footnotes.xml"])
      expect(await (await unpack(output)).file(path)!.async("uint8array")).toEqual(await (await unpack(input)).file(path)!.async("uint8array"));
  });

  it("từ chối XML lỗi, tệp mã hóa và tệp lớn ở cả hai đầu vào", async () => {
    for (const run of [readDocx, (file: Blob) => applyOps(file, [page])]) {
      await expect(run(await fixture("<w:p>"))).rejects.toThrow("hỏng");
      await expect(run(new Blob([new Uint8Array([208, 207, 17, 224])]))).rejects.toThrow("mật khẩu");
      await expect(run({ size: 50 * 1024 * 1024 + 1 } as Blob)).rejects.toThrow("50 MB");
    }
  });
});
