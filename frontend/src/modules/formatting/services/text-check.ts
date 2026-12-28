import JSZip from "jszip";

export type TextChange = { before: string; after: string };

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

/** Chữ của từng đoạn, đọc được cả trên server (không cần DOMParser). */
export async function paragraphTexts(data: Uint8Array): Promise<string[]> {
  const xml = await (await JSZip.loadAsync(data)).file("word/document.xml")?.async("string");
  if (!xml) throw new Error("thiếu word/document.xml");
  return xml.split(/<\/w:p>/).map((p) => decode([...p.matchAll(/<w:t(?:\s[^>]*)?(?<!\/)>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))).filter((t) => t.trim());
}

// Số đề mục ở đầu đoạn được thêm, bỏ hoặc đổi khi đánh số lại
const NUMBER_LABEL = /^\s*(chương\s+\d+\.?|\d+(\.\d+)+\.?)\s+/i;
const words = (s: string) => s.replace(NUMBER_LABEL, "").replace(/\d+/g, "#").replace(/\s+/g, " ").trim();

/** Chỉ lệch vài ký tự (sửa chính tả), không phải viết lại. Từ ngắn như "Hoá" → "Hóa" được lệch 2 ký tự. */
function similar(a: string, b: string) {
  const row = Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1, diagonal = 0; j <= b.length; j++) {
      const above = row[j];
      row[j] = a[i - 1] === b[j - 1] ? diagonal + 1 : Math.max(above, row[j - 1]);
      diagonal = above;
    }
  }
  const length = Math.max(a.length, b.length);
  const different = length - row[b.length];
  return different <= length * 0.2 || (length >= 6 && different <= 2);
}

/**
 * Không đoạn nào của khách được mất hay bị viết lại. Đoạn cũ chỉ được đổi chữ số, hoặc sửa vài ký tự
 * khi khách nhờ sửa chính tả. Đoạn mới thêm (mục lục, chú thích) được liệt kê cho khách xem.
 * Trả về danh sách thay đổi, hoặc null nếu vi phạm.
 */
export function checkText(before: string[], after: string[], allow: { spelling?: boolean; add?: boolean } = {}): TextChange[] | null {
  const same = (a: string, b: string) => words(a) === words(b) || (!!allow.spelling && similar(a.normalize("NFC"), b.normalize("NFC")));
  const changes: TextChange[] = [];
  let j = 0;
  for (const text of before) {
    let k = j;
    while (k < after.length && !same(text, after[k])) k++;
    if (k === after.length) return null;
    for (; j < k; j++) changes.push({ before: "", after: after[j] });
    if (text !== after[k]) changes.push({ before: text, after: after[k] });
    j = k + 1;
  }
  for (; j < after.length; j++) changes.push({ before: "", after: after[j] });
  return !allow.add && changes.some((c) => !c.before) ? null : changes;
}
