import type { Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

/** Tạo tệp PDF hợp lệ có đúng số trang để bộ đếm trang trên trình duyệt đọc tự động. */
export async function createPdfFile(name: string, pageCount: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([595, 842]); // A4
  }
  const bytes = await doc.save();
  return {
    name,
    mimeType: "application/pdf",
    buffer: Buffer.from(bytes),
  };
}

/** Xóa toàn bộ dữ liệu mock trong localStorage để mỗi test bắt đầu từ trạng thái sạch. */
export async function clearMockStorage(page: Page) {
  await page.evaluate(() => {
    localStorage.clear();
  });
}
