import { PDFDocument, type PDFImage } from "pdf-lib";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 18;
const MAX_PDF_BYTES = 50 * 1024 * 1024;

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function isJpegBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function normalizeImageToJpegBytes(file: File): Promise<Uint8Array> {
  if (typeof createImageBitmap === "undefined" || typeof document === "undefined") {
    throw new Error(`Không thể chuyển đổi ảnh "${file.name}" trong môi trường hiện tại.`);
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(`Không khởi tạo được canvas để xử lý ảnh "${file.name}".`);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!blob) throw new Error(`Không xuất được ảnh "${file.name}" sang JPEG.`);
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

async function embedImage(doc: PDFDocument, file: File): Promise<PDFImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    if (isPngBytes(bytes) || file.type === "image/png") return await doc.embedPng(bytes);
    if (isJpegBytes(bytes) || file.type === "image/jpeg") return await doc.embedJpg(bytes);
  } catch {
    // Fallback vẽ lại qua canvas nếu ảnh bị sai header/mã hóa đặc biệt (VD: JPEG CMYK hoặc WebP đổi đuôi)
  }
  const normalized = await normalizeImageToJpegBytes(file);
  return doc.embedJpg(normalized);
}

/**
 * Gộp nhiều ảnh chụp (JPG/PNG) thành một tệp PDF A4 thật (#174).
 * Mỗi ảnh được đặt vào một trang riêng, tự xoay dọc/ngang và giữ nguyên tỷ lệ khung hình.
 */
export async function mergeImagesToPdf(
  files: File[],
  outputName = "Anh_chup_tai_lieu.pdf",
): Promise<File> {
  if (!files.length) {
    throw new Error("Cần ít nhất một ảnh để tạo tệp PDF.");
  }

  const pdfDoc = await PDFDocument.create();

  for (const file of files) {
    const img = await embedImage(pdfDoc, file);
    const landscape = img.width > img.height * 1.15;
    const pageW = landscape ? A4_HEIGHT : A4_WIDTH;
    const pageH = landscape ? A4_WIDTH : A4_HEIGHT;
    const maxW = pageW - PAGE_MARGIN * 2;
    const maxH = pageH - PAGE_MARGIN * 2;

    const scale = Math.min(maxW / img.width, maxH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const page = pdfDoc.addPage([pageW, pageH]);
    page.drawImage(img, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  const pdfBytes = await pdfDoc.save();
  if (pdfBytes.byteLength > MAX_PDF_BYTES) {
    throw new Error("Tệp PDF sau khi gộp vượt quá 50MB. Vui lòng tách thành nhiều nhóm ảnh nhỏ hơn.");
  }

  const safeName = /\.pdf$/i.test(outputName) ? outputName : `${outputName}.pdf`;
  return new File([new Uint8Array(pdfBytes)], safeName, { type: "application/pdf" });
}
