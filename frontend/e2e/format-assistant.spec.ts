import JSZip from "jszip";
import { expect, test } from "@playwright/test";

async function docx(name: string) {
  const zip = new JSZip();
  zip.file("word/document.xml", "<w:document/>");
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
    expect((await download).suggestedFilename()).toBe("Bao_cao-dinh-dang.docx");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);

    await page.getByRole("button", { name: "Đưa vào đơn in" }).click();
    await expect(page).toHaveURL(/\/order$/);
    await expect(page.getByText("Bao_cao-dinh-dang.docx").first()).toBeVisible();
  });
});
