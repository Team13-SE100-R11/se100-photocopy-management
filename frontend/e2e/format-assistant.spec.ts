import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { expect, test } from "@playwright/test";

async function docx(name: string, pages = 0) {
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
  if (pages) zip.file("docProps/app.xml", `<Properties><Pages>${pages}</Pages></Properties>`);
  return {
    name,
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  };
}

test.describe("Trợ lý định dạng (#256)", () => {
  test("đi hết luồng trên điện thoại: đồng ý, bỏ chọn, áp dụng, tải về, đưa vào đơn in", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/order/format", { waitUntil: "networkidle" });
    const input = page.getByLabel("Chọn tệp Word");
    const submit = page.getByRole("button", { name: "Xem đề xuất" });

    await input.setInputFiles({ name: "hong.docx", mimeType: "application/octet-stream", buffer: Buffer.from("hỏng") });
    await expect(submit).toBeDisabled(); // chưa tick đồng ý
    await page.getByLabel(/Tôi đồng ý gửi nội dung/).check();
    await submit.click();
    await expect(page.locator('p[role="alert"]')).toContainText("Không mở được tệp");

    await input.setInputFiles(await docx("Bao_cao.docx"));
    await submit.click();
    const changes = page.getByRole("region", { name: "Thay đổi được đề xuất" });
    await expect(changes.getByRole("checkbox")).toHaveCount(4);
    await changes.getByRole("checkbox").first().uncheck();
    await page.getByRole("button", { name: "Áp dụng 3 thay đổi" }).click();

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Tải tệp mới" }).click();
    const result = await download;
    expect(result.suggestedFilename()).toBe("Bao_cao-dinh-dang.docx");
    const zip = await JSZip.loadAsync(await readFile(await result.path()));
    const documentXml = await zip.file("word/document.xml")!.async("string");
    expect(documentXml).toContain("Nội dung gốc");
    expect(documentXml).toContain("Heading1");
    expect(documentXml).toContain("rFonts");
    expect(documentXml).not.toContain("pgSz");
    expect(await zip.file("word/footer1.xml")!.async("string")).toContain("PAGE");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);

    await page.getByRole("button", { name: "Đưa vào đơn in" }).click();
    await expect(page).toHaveURL(/\/order$/);
    await expect(page.getByText("Bao_cao-dinh-dang.docx").first()).toBeVisible();
  });

  test("mở từ đơn in rồi quay về: giữ các tệp khác, chỉ thay tệp đã định dạng", async ({ page }) => {
    await page.goto("/order", { waitUntil: "networkidle" });
    await page.getByLabel("Chọn tệp tài liệu").setInputFiles([await docx("Bao_cao.docx"), await docx("Phu_luc.docx")]);
    await page.getByRole("button", { name: "Định dạng Bao_cao.docx" }).click();
    await expect(page).toHaveURL(/\/order\/format$/);
    await expect(page.locator("form").getByText("Bao_cao.docx", { exact: true })).toBeVisible();
    await page.getByLabel(/Tôi đồng ý gửi nội dung/).check();
    await page.getByRole("button", { name: "Xem đề xuất" }).click();
    await page.getByRole("button", { name: /^Áp dụng \d+ thay đổi$/ }).click();
    await page.getByRole("button", { name: "Đưa vào đơn in" }).click();
    await expect(page).toHaveURL(/\/order$/);
    await expect(page.getByRole("button", { name: "Xóa Bao_cao-dinh-dang.docx" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Xóa Phu_luc.docx" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Xóa Bao_cao.docx" })).toHaveCount(0);
  });

  test("số trang phải xác nhận lại, khoảng trang cũ được báo là đã bỏ", async ({ page }) => {
    await page.goto("/order", { waitUntil: "networkidle" });
    await page.getByLabel("Chọn tệp tài liệu").setInputFiles(await docx("Bao_cao.docx", 10));
    await page.getByLabel("In trang").first().fill("2-5");
    await page.getByRole("button", { name: "Định dạng Bao_cao.docx" }).click();
    await page.getByLabel(/Tôi đồng ý gửi nội dung/).check();
    await page.getByRole("button", { name: "Xem đề xuất" }).click();
    await page.getByRole("button", { name: /^Áp dụng \d+ thay đổi$/ }).click();
    await page.getByRole("button", { name: "Đưa vào đơn in" }).click();
    await expect(page.getByText(/Số trang có thể đã đổi.*Khoảng trang 2-5 đã bỏ/)).toBeVisible();
    await page.getByRole("button", { name: "Xác nhận 10 trang" }).click();
    await expect(page.getByLabel("In trang").first()).toHaveValue("");
    await expect(page.getByText(/Số trang có thể đã đổi/)).toHaveCount(0);
  });

  test("đổi sang tệp khác trong trợ lý thì thêm vào đơn, không thay tệp cũ", async ({ page }) => {
    await page.goto("/order", { waitUntil: "networkidle" });
    await page.getByLabel("Chọn tệp tài liệu").setInputFiles(await docx("A.docx", 3));
    await page.getByRole("button", { name: "Định dạng A.docx" }).click();
    await expect(page.locator("form").getByText("A.docx", { exact: true })).toBeVisible();
    await page.getByLabel("Chọn tệp Word").setInputFiles(await docx("C.docx", 4));
    await page.getByRole("button", { name: "Dùng tệp gốc" }).click();
    await expect(page.getByRole("button", { name: "Xóa A.docx" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Xóa C.docx" })).toBeVisible();
  });
});
