/** Việc khó mà code không tự làm được, khách tick để giao cho AI */
export const FIX_EXTRAS = [
  { id: "toc", label: "Thêm mục lục tự động", task: "Chèn một trang mục lục trước chương đầu tiên: dòng tiêu đề 'MỤC LỤC' và trường TOC cấp 1-3 của Word, đặt updateFields trong settings.xml để Word tự cập nhật." },
  { id: "table", label: "Trình bày lại bảng", task: "Trình bày mọi bảng cho gọn: kẻ viền, hàng đầu in đậm, có nền nhạt và lặp lại khi sang trang, chữ trong bảng cùng phông nội dung, không thụt đầu dòng. Bảng chưa có chú thích thì thêm một dòng chú thích 'Bảng n: ...' ngắn phía trên." },
  { id: "chapter", label: "Mỗi chương sang trang mới", task: "Mỗi tiêu đề cấp 1 (chương, phần) bắt đầu ở trang mới bằng thuộc tính pageBreakBefore." },
  { id: "spelling", label: "Sửa lỗi chính tả", task: "Sửa lỗi chính tả, gõ sai dấu, lặp từ và dấu cách thừa. Chỉ sửa chỗ sai rõ ràng, giữ nguyên câu và ý, giữ định dạng của đoạn." },
] as const;

export type ExtraId = (typeof FIX_EXTRAS)[number]["id"];
