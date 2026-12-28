import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { countFilePages } from "@/modules/orders/services/page-count";
import { forgetPageCount, keepsObjects, alignLists } from "./fixed-file";

const docx = async (body: string, app?: string) => {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", "<Types></Types>");
  zip.file("_rels/.rels", "<Relationships></Relationships>");
  zip.file("word/document.xml", `<w:document><w:body>${body}</w:body></w:document>`);
  if (app) zip.file("docProps/app.xml", app);
  return zip.generateAsync({ type: "uint8array" });
};
const pages = async (data: Uint8Array) => countFilePages(new File([Buffer.from(data)], "a.docx"));

describe("tệp AI trả về", () => {
  it("bắt khách xác nhận lại số trang, dù tệp có lưu số trang hay không", async () => {
    for (const app of ["<Properties><Pages>2</Pages></Properties>", "<Properties/>", undefined]) {
      const result = await pages(await forgetPageCount(await docx('<w:p><w:r><w:br w:type="page"/></w:r></w:p>', app)));
      expect(result).toMatchObject({ pages: null, source: "manual" });
    }
  });

  it("từ chối bản làm mất hình, bảng hoặc chú thích chân trang", async () => {
    const full = '<w:drawing></w:drawing><w:tbl><w:tblPr/></w:tbl><w:footnoteReference w:id="1"/>';
    const before = await docx(full);
    expect(await keepsObjects(before, await docx(full + "<w:tbl></w:tbl>"))).toBe(true);
    for (const lost of ["<w:drawing></w:drawing>", "<w:tbl><w:tblPr/></w:tbl>", '<w:footnoteReference w:id="1"/>']) {
      expect(await keepsObjects(before, await docx(full.replace(lost, "")))).toBe(false);
    }
  });
});

it("bỏ lề ghi đè của mục gạch đầu dòng, giữ lề của đoạn thường", async () => {
  const zip = new JSZip();
  const p = (pPr: string) => `<w:p><w:pPr>${pPr}<w:ind w:firstLine="0"/></w:pPr><w:r><w:t>a</w:t></w:r></w:p>`;
  zip.file("word/document.xml", `<w:body>${p('<w:numPr><w:numId w:val="2"/></w:numPr>')}${p("")}</w:body>`);
  const out = await JSZip.loadAsync(await alignLists(await zip.generateAsync({ type: "uint8array" })));
  expect((await out.file("word/document.xml")!.async("string")).match(/<w:ind /g)).toHaveLength(1);
});
