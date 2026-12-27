/** Điều kiện tìm khách: gõ toàn số thì tìm theo SĐT, còn lại tìm theo tên. Chuỗi trống trả null (lấy khách mới nhất). */
export function customerSearchFilter(query: string): { column: "phone" | "customer_name"; pattern: string } | null {
  const text = query.trim();
  if (!text) return null;
  if (/^[+\d\s().-]+$/.test(text)) {
    const digits = text.replace(/\D/g, "");
    if (!digits) return null;
    // Database lưu SĐT dạng 0xxxxxxxxx nên đổi đầu +84 về 0
    return { column: "phone", pattern: `%${text.startsWith("+84") ? `0${digits.slice(2)}` : digits}%` };
  }
  return { column: "customer_name", pattern: `%${text.replace(/[\\%_]/g, "\\$&")}%` };
}
