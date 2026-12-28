export const MAX_DOCX_MB = 50;

export class FormatError extends Error {
  constructor(message: string, readonly code: "invalid" | "disabled" | "login" | "failed" = "failed") {
    super(message);
  }
}

/** Kiểm tra trước khi đọc: trả về câu báo lỗi, hoặc null nếu dùng được */
export function checkDocxFile(file: { name: string; size: number }): string | null {
  if (!/\.docx$/i.test(file.name)) return "Chỉ nhận tệp Word đuôi .docx. Tệp .doc hãy mở bằng Word rồi lưu lại thành .docx.";
  if (file.size === 0) return "Tệp đang trống.";
  if (file.size > MAX_DOCX_MB * 1024 * 1024) return `Tệp lớn hơn ${MAX_DOCX_MB} MB.`;
  return null;
}
