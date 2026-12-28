import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

export interface PageCountResult {
  pages: number | null;
  source: "auto" | "manual";
  note?: string;
}

/**
 * Đếm số trang tài liệu ngay trên trình duyệt (#67):
 * - PDF: dùng pdf-lib (đọc đúng cả PDF nén object stream); fallback regex nếu cấu trúc lạ.
 * - DOCX: đọc docProps/app.xml (<Pages>), fallback đếm dấu ngắt trang trong word/document.xml.
 * - PPTX: đếm trực tiếp số ppt/slides/slide*.xml, fallback docProps/app.xml (<Slides>).
 * - Ảnh JPG/PNG: luôn 1 trang.
 */
export async function countFilePages(file: File): Promise<PageCountResult> {
  const name = file.name.toLowerCase();

  if (/\.(jpe?g|png)$/.test(name)) {
    return { pages: 1, source: "auto" };
  }

  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    return { pages: null, source: "manual", note: "Không đọc được nội dung tệp, vui lòng nhập số trang thủ công." };
  }

  if (/\.pdf$/.test(name)) {
    try {
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      if (doc.isEncrypted) {
        return { pages: null, source: "manual", note: "Tệp PDF có mật khẩu, vui lòng nhập số trang thủ công." };
      }
      const n = doc.getPageCount();
      if (n > 0) return { pages: n, source: "auto" };
    } catch {
      // Fallback sang regex khi PDF bị lỗi metadata nhưng vẫn còn cây đối tượng /Type /Page
    }
    try {
      const text = new TextDecoder("latin1").decode(buf);
      const n = text.match(/\/Type\s*\/Page(?![a-z])/g)?.length ?? 0;
      if (n > 0) return { pages: n, source: "auto" };
    } catch {
      /* bỏ qua */
    }
    return { pages: null, source: "manual", note: "Không tự đếm được số trang PDF, vui lòng kiểm tra và nhập thủ công." };
  }

  if (/\.docx$/.test(name)) {
    try {
      const zip = await JSZip.loadAsync(buf);
      const appXml = await zip.file("docProps/app.xml")?.async("string");
      if (appXml) {
        const m = /<(?:[a-z0-9_]+:)?Pages>\s*(\d+)\s*<\/(?:[a-z0-9_]+:)?Pages>/i.exec(appXml);
        const n = m ? Number(m[1]) : 0;
        if (n > 0) return { pages: n, source: "auto" };
        // Trợ lý định dạng đặt 0 vì số trang cũ không còn đúng
        if (m) return { pages: null, source: "manual", note: "Số trang có thể đã đổi sau khi định dạng. Mở tệp bằng Word để xem rồi xác nhận." };
      }
      const docXml = await zip.file("word/document.xml")?.async("string");
      if (docXml) {
        const breaks =
          docXml.match(/<w:lastRenderedPageBreak\b|<w:br\b[^>]*w:type="page"/gi)?.length ?? 0;
        if (breaks > 0) {
          return {
            pages: breaks + 1,
            source: "auto",
            note: "Ước tính từ dấu ngắt trang DOCX; nên kiểm tra lại trước khi in.",
          };
        }
      }
      return {
        pages: null,
        source: "manual",
        note: "DOCX chưa lưu sẵn số trang, vui lòng kiểm tra và nhập thủ công.",
      };
    } catch {
      return {
        pages: null,
        source: "manual",
        note: "Không đọc được tệp DOCX, vui lòng nhập số trang thủ công.",
      };
    }
  }

  if (/\.pptx$/.test(name)) {
    try {
      const zip = await JSZip.loadAsync(buf);
      const slideCount = Object.keys(zip.files).filter((p) =>
        /^ppt\/slides\/slide\d+\.xml$/i.test(p),
      ).length;
      if (slideCount > 0) return { pages: slideCount, source: "auto" };

      const appXml = await zip.file("docProps/app.xml")?.async("string");
      if (appXml) {
        const m = /<(?:[a-z0-9_]+:)?Slides>\s*(\d+)\s*<\/(?:[a-z0-9_]+:)?Slides>/i.exec(appXml);
        const n = m ? Number(m[1]) : 0;
        if (n > 0) return { pages: n, source: "auto" };
      }
      return {
        pages: null,
        source: "manual",
        note: "Không tự đếm được số slide PPTX, vui lòng nhập thủ công.",
      };
    } catch {
      return {
        pages: null,
        source: "manual",
        note: "Không đọc được tệp PPTX, vui lòng nhập số slide thủ công.",
      };
    }
  }

  return { pages: null, source: "manual" };
}

/** Hàm tương thích ngược: chỉ trả về số trang tự động đọc được (hoặc null). */
export async function countPdfPages(file: File): Promise<number | null> {
  const res = await countFilePages(file);
  return res.pages;
}

/**
 * Đọc khoảng trang dạng "2-5, 8" và trả về số trang sẽ in.
 * Trả về null nếu sai cú pháp hoặc vượt quá số trang của tệp.
 */
export function countRange(range: string, max?: number): number | null {
  const parts = range.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const pages = new Set<number>();
  for (const p of parts) {
    const m = /^(\d+)\s*(?:[-–]\s*(\d+))?$/.exec(p);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || (max && b > max) || b - a > 5000) return null;
    for (let i = a; i <= b; i++) pages.add(i);
  }
  return pages.size;
}
