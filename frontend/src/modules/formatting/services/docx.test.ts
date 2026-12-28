import "./docx-test-dom";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { FormatOp } from "../types";
import { countFilePages } from "@/modules/orders/services/page-count";
import { applyOps } from "./docx-apply";
import { readDocx, readLayout } from "./docx-read";
import { parsePlanRequest } from "./plan-request";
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
  it("chuẩn hóa lề âm, khổ giấy và kiểu dài theo giới hạn API", async () => {
    const style = "a".repeat(90);
    const input = await fixture(`<w:p><w:pPr><w:pStyle w:val="${style}"/><w:sectPr>
      <w:pgSz w:w="-1440" w:h="120000"/>
      <w:pgMar w:top="-720" w:bottom="-2880" w:left="60000" w:right="0"/>
    </w:sectPr></w:pPr></w:p>`);
    const outline = await readDocx(input);
    expect(outline.page).toEqual({ widthCm: 21.59, heightCm: 27.94,
      marginsCm: { top: 1.27, bottom: 5.08, left: 2.54, right: 0 } });
    expect(outline.paragraphs[0].style).toBe(style.slice(0, 80));
    expect(parsePlanRequest({ outline, consent: true, presetId: "thesis" })).toMatchObject({ outline });
  });

  it("không đọc lặp chữ hoặc trường trong hộp văn bản, giữ đúng mã đoạn", async () => {
    const input = await fixture(`<w:p><w:r><w:t>Ngoài</w:t><w:txbxContent><w:p><w:r>
      <w:fldChar w:fldCharType="begin"/><w:t>Trong</w:t></w:r></w:p></w:txbxContent></w:r></w:p>
      <w:p><w:r><w:t>Sau</w:t></w:r></w:p>`);
    const result = await applyOps(input, [{ ...heading, paragraphIds: [2] }]);
    expect((await readDocx(result)).paragraphs.map(p => [p.id, p.text, p.style]))
      .toEqual([[1, "Ngoài", "Normal"], [2, "Sau", "Heading1"]]);
  });

  it.each(["TextBody", "BodyTextFirstIndent", "Normal"])("giữ thụt lề danh sách %s khi đổi phông và giãn dòng", async style => {
    const input = await fixture(`<w:p><w:pPr><w:pStyle w:val="${style}"/><w:numPr/><w:ind w:hanging="450"/></w:pPr>
      <w:r><w:t>Danh sách</w:t></w:r></w:p>`);
    const doc = await documentOf(await applyOps(input, [body]));
    expect(attr(all(doc, "ind")[0], "hanging")).toBe("450");
    expect(attr(all(doc, "ind")[0], "firstLine")).toBeNull();
    expect(attr(all(doc, "spacing")[0], "line")).toBe("360");
    expect(attr(all(doc, "rFonts")[0], "ascii")).toBe(body.font);
  });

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

  it("setPage giữ trang ngang xen giữa các trang dọc", async () => {
    const input = await fixture('<w:p><w:pPr><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/></w:sectPr></w:pPr></w:p>');
    const doc = await documentOf(await applyOps(input, [{ ...page, paper: "A4", orientation: "portrait" }]));
    expect(all(doc, "pgSz").map(s => [attr(s, "orient"), attr(s, "w")])).toEqual([["landscape", "16838"], ["portrait", "11906"]]);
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
    const title = all(doc, "p")[0];
    expect(attr(all(title, "rFonts")[0], "ascii")).toBe(body.font);
    expect(attr(all(title, "sz")[0])).toBe("32");
    expect(attr(all(title, "ind")[0], "firstLine")).toBe("0");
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

  it("đầu trang đã có số trang thì không đánh số lần nữa", async () => {
    const zip = await unpack(await fixture("<w:p/>"));
    const path = "word/document.xml";
    zip.file(path, (await zip.file(path)!.async("string")).replace("<w:pgMar", '<w:headerReference w:type="default" r:id="h"/><w:pgMar'));
    zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="${REL}"><Relationship Id="h" Type="${R}/header" Target="header1.xml"/></Relationships>`);
    zip.file("word/header1.xml", `<w:hdr xmlns:w="${W}"><w:p><w:fldSimple w:instr=" PAGE "/></w:p></w:hdr>`);
    const output = await applyOps(await zip.generateAsync({ type: "blob" }), [number]);
    expect(all(await documentOf(output), "footerReference")).toHaveLength(0);
    expect((await readLayout(output)).numberedInHeader).toBe(true);
  });

  it("giữ chân trang có sẵn", async () => {
    const zip = await unpack(await applyOps(await fixture("<w:p/>", true), [number]));
    const footer = await xml(zip, "word/footer9.xml", "ftr");
    expect(footer.textContent).toBe("Bảo lưu");
    expect(attr(all(footer, "jc")[0])).toBe("center");
    expect(zip.file("word/footer1.xml")).toBeNull();
  });

  it("tách chân trang dùng chung với bìa, giữ liên kết và tái sử dụng Override", async () => {
    const zip = await unpack(await fixture("<w:p/>", true));
    const doc = await zip.file("word/document.xml")!.async("string");
    zip.file("word/document.xml", doc.replace("</w:sectPr>", '<w:footerReference w:type="first" r:id="f"/><w:titlePg/></w:sectPr>'));
    zip.file("[Content_Types].xml", `<Types xmlns="${CT}"><Override PartName="/word/footer1.xml"/></Types>`);
    const rels = "word/_rels/document.xml.rels";
    zip.file(rels, (await zip.file(rels)!.async("string")).replace("footer9.xml", "footer%209.xml"));
    const original = await zip.file("word/footer9.xml")!.async("string");
    zip.file("word/footer 9.xml", original);
    zip.file("word/_rels/footer 9.xml.rels", `<Relationships xmlns="${REL}"/>`);
    const output = await unpack(await applyOps(await zip.generateAsync({ type: "blob" }), [number]));
    expect(await output.file("word/footer 9.xml")!.async("string")).toBe(original);
    expect(all(await xml(output, "word/footer1.xml", "ftr"), "fldSimple")).toHaveLength(1);
    expect(output.file("word/_rels/footer1.xml.rels")).toBeTruthy();
    const parts = Array.from((await xml(output, "[Content_Types].xml", "Types", CT)).children, (el) => el.getAttribute("PartName"));
    expect(parts.filter((name) => name?.startsWith("/word/footer"))).toHaveLength(1);
    const refs = all(await xml(output, "word/document.xml", "document"), "footerReference");
    expect(refs.map(ref => ref.getAttributeNS(R, "id"))).toEqual(["rId1", "f"]);
  });

  it("không ghép lệnh giữa hai trường riêng biệt", async () => {
    const zip = await unpack(await fixture("<w:p/>", true));
    const field = (code: string) => `<w:r><w:fldChar w:fldCharType="begin"/><w:instrText>${code}</w:instrText><w:fldChar w:fldCharType="end"/></w:r>`;
    zip.file("word/footer9.xml", `<w:ftr xmlns:w="${W}"><w:p>${field("PA")}${field("GE")}${field("NUMPAGES")}</w:p></w:ftr>`);
    const output = await unpack(await applyOps(await zip.generateAsync({ type: "blob" }), [number]));
    expect(all(await xml(output, "word/footer9.xml", "ftr"), "fldSimple")).toHaveLength(1);
  });

  it.each(["", '<w:fldSimple w:instr=" PAGE "/>'])("giữ số trường PAGE trên trang bìa [%s]", async field => {
    const zip = await unpack(await fixture("<w:p/>", true));
    const doc = await zip.file("word/document.xml")!.async("string");
    zip.file("word/document.xml", doc.replace('w:type="default"', 'w:type="first"').replace("</w:sectPr>", "<w:titlePg/></w:sectPr>"));
    const original = `<w:ftr xmlns:w="${W}"><w:p>${field}</w:p></w:ftr>`;
    zip.file("word/footer9.xml", original);
    const output = await unpack(await applyOps(await zip.generateAsync({ type: "blob" }), [number]));
    const first = await xml(output, "word/footer9.xml", "ftr");
    expect(all(first, "fldSimple")).toHaveLength(field ? 1 : 0);
    if (field) expect(attr(all(first, "jc")[0])).toBe("center");
    else expect(await output.file("word/footer9.xml")!.async("string")).toBe(original);
    expect(all(await xml(output, "word/footer1.xml", "ftr"), "fldSimple")).toHaveLength(1);
  });

  it.each([" PAGE ", " PA</w:instrText></w:r><w:r><w:instrText>GE "])("căn trường PAGE phức hợp %s mà không nhân đôi", async instruction => {
    const zip = await unpack(await fixture("<w:p/>", true));
    zip.file("word/footer9.xml", `<w:ftr xmlns:w="${W}"><w:p>
      <w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>${instruction}</w:instrText></w:r>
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
    // Ô bảng chỉ đổi phông, các đoạn hình, công thức giữ nguyên hoàn toàn
    expect(all(all(after, "tbl")[0], "sz")).toHaveLength(0);
    expect(all(after, "p").slice(3, 5).map(p => p.outerHTML)).toEqual(all(before, "p").slice(3, 5).map(p => p.outerHTML));
    for (const path of ["word/media/1.png", "word/footnotes.xml"])
      expect(await (await unpack(output)).file(path)!.async("uint8array")).toEqual(await (await unpack(input)).file(path)!.async("uint8array"));
  });

  it("giữ bìa, dòng căn giữa, căn phải và cỡ chữ bìa", async () => {
    const line = (jc: string, size: number, t: string) => `<w:p><w:pPr><w:jc w:val="${jc}"/></w:pPr><w:r><w:rPr><w:sz w:val="${size}"/></w:rPr><w:t>${t}</w:t></w:r></w:p>`;
    const input = await fixture(`${line("center", 40, "ĐỒ ÁN MÔN HỌC")}${line("center", 28, "Nhóm 1")}
      <w:p><w:r><w:br w:type="page"/></w:r></w:p>${line("both", 22, text)}${line("right", 22, "Người viết")}`);
    const rows = all(await documentOf(await applyOps(input, [body])), "p");
    expect(rows.map(p => attr(all(p, "jc")[0]) ?? null)).toEqual(["center", "center", null, "both", "right"]);
    expect([0, 1, 3, 4].map(i => attr(all(rows[i], "sz")[0]))).toEqual(["40", "28", "26", "26"]);
    expect(all(rows[0], "ind")).toHaveLength(0);
    expect(all(rows[4], "ind")).toHaveLength(0);
    expect([0, 3, 4].every(i => attr(all(rows[i], "rFonts")[0], "ascii") === body.font)).toBe(true);
  });

  it("căn giữa thật cho dòng bìa được đẩy vào bằng thụt đầu dòng", async () => {
    const input = await fixture(`<w:p><w:pPr><w:ind w:firstLine="2401" w:firstLineChars="750"/><w:jc w:val="both"/></w:pPr><w:r><w:t>BỘ GIÁO DỤC</w:t></w:r></w:p>
      <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>TRƯỜNG</w:t></w:r></w:p><w:p><w:r><w:t>Nguyễn An</w:t></w:r></w:p><w:p><w:r><w:t>${text}</w:t></w:r></w:p>`);
    const file = await applyOps(input, [body, number]);
    const rows = all(await documentOf(file), "p");
    expect(attr(all(rows[0], "jc")[0])).toBe("center");
    expect(attr(all(rows[0], "ind")[0], "firstLine")).toBe("0");
    expect(attr(all(rows[2], "ind")[0], "firstLine")).toBe("0");
    expect(attr(all(rows[3], "ind")[0], "firstLine")).toBe("567");
    expect(all(await documentOf(file), "titlePg")).toHaveLength(1);
  });

  it("bìa không ngắt trang vẫn đứng riêng, dòng trống cuối trang không sinh trang trắng", async () => {
    const line = (t: string) => `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const doc = await documentOf(await applyOps(await fixture(["TRƯỜNG", "KHOA", "BÁO CÁO", "Nhóm 1", "GVHD: An", "Tháng 12 năm 2026"].map(line).join("")
      + `<w:p/><w:p><w:r><w:t>${text}</w:t></w:r></w:p><w:p/><w:p><w:r><w:br w:type="page"/></w:r></w:p>`), [body]));
    const rows = all(doc, "p");
    expect(rows.map(p => all(p, "pageBreakBefore").length)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
    expect(attr(all(rows[8], "spacing")[0], "lineRule")).toBe("exact");
    const letter = await documentOf(await applyOps(await fixture(line("ĐƠN XIN NGHỈ PHÉP") + `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`), [body]));
    expect(all(letter, "pageBreakBefore")).toHaveLength(0);
  });

  it("giữ lề của gạch đầu dòng gõ tay và khối chữ ký", async () => {
    const line = (left: number, t: string) => `<w:p><w:pPr><w:ind w:left="${left}" w:hanging="360"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const doc = await documentOf(await applyOps(await fixture(line(720, "· Ý thứ nhất") + line(5760, "Nguyễn An")), [body]));
    expect(all(doc, "ind").map(el => [attr(el, "left"), attr(el, "hanging")])).toEqual([["720", "360"], ["5760", "360"]]);
    expect(all(doc, "sz").map(el => attr(el))).toEqual(["26", "26"]);
  });

  it("nhận kiểu tiêu đề của Word tiếng Việt theo tên", async () => {
    const zip = await unpack(await fixture('<w:p><w:pPr><w:pStyle w:val="u1"/></w:pPr><w:r><w:t>Mở đầu</w:t></w:r></w:p><w:p><w:r><w:t>Chương 2</w:t></w:r></w:p>'));
    zip.file("word/styles.xml", `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="u1"><w:name w:val="heading 1"/></w:style></w:styles>`);
    zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="${REL}"><Relationship Id="s" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
    const file = await zip.generateAsync({ type: "blob" });
    const doc = await documentOf(await applyOps(file, [body, { ...heading, paragraphIds: [2] }]));
    expect(all(doc, "pStyle").map(el => attr(el))).toEqual(["u1", "u1"]);
    expect(all(doc, "sz").map(el => attr(el))).toEqual(["32", "32"]);
  });

  it("tệp đã định dạng không giữ số trang cũ để tính tiền", async () => {
    const app = (inner: string) => `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${inner}</Properties>`;
    // Có số trang, có app.xml nhưng thiếu số trang, không có app.xml (Google Docs)
    for (const [stored, before] of [[app("<Pages>10</Pages>"), 10], [app(""), 2], [app("").replace("></Properties>", "/>"), 2], ["<Properties><Pages>10</Pages></Properties>", 10], [null, 2]] as const) {
      const zip = await unpack(await fixture());
      if (stored) zip.file("docProps/app.xml", stored);
      else zip.remove("docProps/app.xml");
      const doc = await zip.file("word/document.xml")!.async("string");
      zip.file("word/document.xml", doc.replace(/(<w:body>)/, '$1<w:p><w:r><w:br w:type="page"/></w:r></w:p>'));
      const input = await zip.generateAsync({ type: "blob" });
      expect((await countFilePages(new File([input], "a.docx"))).pages).toBe(before);
      expect((await countFilePages(new File([await applyOps(input, [body])], "a.docx"))).pages).toBeNull();
    }
  });

  it("từ chối XML lỗi, tệp mã hóa và tệp lớn ở cả hai đầu vào", async () => {
    for (const run of [readDocx, (file: Blob) => applyOps(file, [page])]) {
      await expect(run(await fixture("<w:p>"))).rejects.toThrow("hỏng");
      await expect(run(new Blob([new Uint8Array([208, 207, 17, 224])]))).rejects.toThrow("mật khẩu");
      await expect(run({ size: 50 * 1024 * 1024 + 1 } as Blob)).rejects.toThrow("50 MB");
    }
  });
});
