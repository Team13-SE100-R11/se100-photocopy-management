/** Đếm số trang PDF ngay trên trình duyệt (đọc các đối tượng /Type /Page). Trả về null nếu không đọc được. */
export async function countPdfPages(file: File): Promise<number | null> {
  try {
    const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const n = text.match(/\/Type\s*\/Page(?![a-z])/g)?.length ?? 0;
    return n > 0 ? n : null;
  } catch {
    return null;
  }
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
