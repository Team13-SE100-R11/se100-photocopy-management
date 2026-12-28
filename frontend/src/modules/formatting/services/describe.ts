import type { DocOutline, FormatOp } from "../types";

const cm = (n: number) => `${String(Math.round(n * 100) / 100).replace(".", ",")} cm`;
const margins = (m: DocOutline["page"]["marginsCm"]) => `trên ${cm(m.top)}, dưới ${cm(m.bottom)}, trái ${cm(m.left)}, phải ${cm(m.right)}`;
const styleNames = { heading1: "Tiêu đề 1", heading2: "Tiêu đề 2", heading3: "Tiêu đề 3", body: "Nội dung", caption: "Chú thích" };

/** Một thao tác viết thành câu cho khách đọc */
export function describeOp(op: FormatOp): { title: string; detail: string } {
  switch (op.type) {
    case "setPage":
      return { title: "Khổ giấy và lề", detail: `${op.paper} ${op.orientation === "portrait" ? "đứng" : "ngang"}; lề ${margins(op.marginsCm)}` };
    case "setBody":
      return {
        title: "Chữ và đoạn văn",
        detail: `${op.font} cỡ ${op.sizePt}, giãn dòng ${String(op.lineSpacing).replace(".", ",")}, ${op.align === "justify" ? "canh đều hai bên" : "canh trái"}, thụt đầu dòng ${cm(op.firstLineIndentCm)}. Tiêu đề, chú thích, bảng và mục lục đổi cùng phông, tiêu đề và chú thích chuyển màu đen`,
      };
    case "setStyle":
      return { title: `Đặt kiểu ${styleNames[op.style]}`, detail: `Áp dụng cho ${op.paragraphIds.length} đoạn` };
    case "pageNumber":
      return { title: "Số trang", detail: op.position === "center" ? "Ở giữa cuối trang" : "Ở góc phải cuối trang" };
  }
}

export { margins as describeMargins };
