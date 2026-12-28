import JSZip from "jszip";
import { expect, test } from "@playwright/test";

async function docx(name: string) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  </Types>`);
  zip.file("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  </Relationships>`);
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body><w:p><w:r><w:t>Chương 1</w:t></w:r></w:p><w:p><w:r><w:t>Nội dung gốc</w:t></w:r></w:p></w:body>
  </w:document>`);
  return {
    name,
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  };
}

test.describe("Kiểm tra định dạng", () => {
  test("tải tệp trên điện thoại thì có báo cáo, sửa tiêu chí thì báo cáo đổi theo", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/order/format", { waitUntil: "networkidle" });
    await page.getByLabel("Chọn tệp Word").setInputFiles(await docx("Bao_cao.docx"));
    const report = page.getByRole("region", { name: "Báo cáo" });
    await expect(report.getByText("Lề trang", { exact: true })).toBeVisible();
    await expect(report.getByText("Tiêu đề chưa đặt kiểu Heading 1")).toBeVisible();
    await page.getByLabel("Có số trang").uncheck();
    await expect(report.getByText("Số trang", { exact: true })).toHaveCount(0);
  });

  test("mở từ đơn in rồi quay về: các tệp vẫn còn", async ({ page }) => {
    await page.goto("/order", { waitUntil: "networkidle" });
    await page.getByLabel("Chọn tệp tài liệu").setInputFiles([await docx("Bao_cao.docx"), await docx("Phu_luc.docx")]);
    await page.getByRole("button", { name: "Kiểm tra định dạng Bao_cao.docx" }).click();
    await expect(page.getByRole("region", { name: "Báo cáo" }).getByText("Lề trang", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Quay lại đặt in" }).click();
    await expect(page.getByRole("button", { name: "Xóa Bao_cao.docx" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Xóa Phu_luc.docx" })).toBeVisible();
  });
});
