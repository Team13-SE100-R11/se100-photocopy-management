import type {
  ColorMode,
  Customer,
  FinishingId,
  OrderFile,
  PaperSize,
  PrintConfig,
  Quote,
} from "../dto";
import { formatVnd } from "@/lib/format";
import { maxRedeemable, pointsEarned, pointsToVnd } from "@/modules/accounts/loyalty";

// Bảng giá mẫu – thay bằng dữ liệu từ phân hệ pricing khi nối Supabase.
export const VAT_PCT = 0;

export const paperSizes: PaperSize[] = ["A4", "A3"];

/** Đơn giá cơ bản đ/trang theo khổ và chế độ màu */
const basePerPage: Record<PaperSize, Record<ColorMode, number>> = {
  A4: { color: 2_000, bw: 300 },
  A3: { color: 4_000, bw: 600 },
  A1: { color: 0, bw: 0 },
  Decal: { color: 0, bw: 0 },
};

/** Cùng hệ số giấy với trang đặt in của khách để giá ở quầy và giá online luôn khớp */
export const papers = [
  { id: "plain70", label: "Giấy thường 70gsm", mult: 1 },
  { id: "plain80", label: "Giấy dày 100gsm", mult: 1.5 },
  { id: "couche150", label: "Giấy bìa 160gsm", mult: 2.5 },
];

export const finishings: {
  id: FinishingId;
  label: string;
  price: number;
  unit: "cuốn" | "tờ" | "lô";
}[] = [
  { id: "spiral", label: "Đóng gáy lò xo", price: 10_000, unit: "cuốn" },
  { id: "glue", label: "Đóng gáy keo", price: 15_000, unit: "cuốn" },
  { id: "laminate", label: "Ép plastic", price: 4_000, unit: "tờ" },
  { id: "trim", label: "Cắt viền", price: 0, unit: "tờ" },
];

export const defaultConfig: PrintConfig = {
  size: "A4",
  paperId: "plain70",
  color: "bw",
  sides: 1,
  copies: 1,
  finishing: [],
};

export const customers: Customer[] = [
  { id: "c1", name: "Trần Thị Mai", phone: "0912 345 678", email: "mai.tran@gmail.com", invoice: false, points: 0, noShowCount: 0 },
  { id: "c2", name: "Lê Quốc Bảo", phone: "0905 112 233", email: "bao.lq@gmail.com", invoice: false, points: 0, noShowCount: 0 },
  { id: "c3", name: "Phạm Gia Hân", phone: "0938 445 566", email: "", invoice: false, points: 0, noShowCount: 2 },
];

export const sampleFiles: OrderFile[] = [
  {
    id: "f1",
    name: "Bao_cao_thuc_tap.pdf",
    sizeMb: 3.2,
    pages: 45,
    nativeSize: "A4 (210×297mm)",
    kind: "pdf",
    config: { size: "A4", paperId: "plain70", color: "bw", sides: 2, copies: 1, finishing: ["spiral"] },
  },
  {
    id: "f2",
    name: "Bia_bao_cao.docx",
    sizeMb: 0.4,
    pages: 1,
    nativeSize: "A4 (210×297mm)",
    kind: "doc",
    config: { size: "A4", paperId: "couche150", color: "color", sides: 1, copies: 1, finishing: [] },
  },
];

const colorLabel: Record<ColorMode, string> = { color: "màu", bw: "trắng đen" };

/** Tóm tắt cấu hình của một tài liệu, ví dụ "A4 • Giấy thường 70gsm • Trắng đen • 2 mặt" */
export const configLabel = (c: PrintConfig) =>
  [c.size, papers.find((p) => p.id === c.paperId)?.label, c.color === "color" ? "In màu" : "Trắng đen", c.sides === 2 ? "2 mặt" : "1 mặt"].join(" • ");

export function unitPrice(config: PrintConfig) {
  const paper = papers.find((p) => p.id === config.paperId);
  return Math.round((basePerPage[config.size][config.color] * (paper?.mult ?? 1)) / 100) * 100;
}

export function computeQuote(
  files: OrderFile[],
  /** points: điểm hiện có của khách; usePoints: khách muốn dùng điểm để giảm giá */
  loyalty: { points: number; usePoints: boolean },
): Quote {
  const lines = files.map((f) => {
    const c = f.config;
    const price = unitPrice(c);
    const paper = papers.find((p) => p.id === c.paperId);
    const sheetsPerCopy = Math.ceil(f.pages / c.sides);
    const printAmount = f.pages * c.copies * price;

    const finishing = c.finishing.map((id) => {
      const fin = finishings.find((x) => x.id === id)!;
      const qty =
        fin.unit === "cuốn" ? c.copies : fin.unit === "tờ" ? sheetsPerCopy * c.copies : 1;
      return {
        label: `Gia công: ${fin.label}`,
        detail: `${qty} ${fin.unit} × ${formatVnd(fin.price)}`,
        amount: qty * fin.price,
      };
    });

    return {
      fileId: f.id,
      title: `In ${f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ")} (${f.pages} trang × ${c.copies} bản)`,
      detail: `${c.size} • ${paper?.label.split(" (")[0] ?? ""} • In ${colorLabel[c.color]} • ${c.sides} mặt • ${price.toLocaleString("vi-VN")}đ/trang`,
      amount: printAmount,
      finishing,
    };
  });

  const subtotal = lines.reduce(
    (s, l) => s + l.amount + l.finishing.reduce((a, x) => a + x.amount, 0),
    0,
  );
  const redeemablePoints = maxRedeemable(loyalty.points, subtotal);
  const pointsUsed = loyalty.usePoints ? redeemablePoints : 0;
  const pointsDiscount = pointsToVnd(pointsUsed);
  // Làm tròn tới 1.000đ như trang đặt in của khách
  const total = Math.ceil((subtotal - pointsDiscount) / 1000) * 1000;
  return {
    lines,
    subtotal,
    redeemablePoints,
    pointsUsed,
    pointsDiscount,
    pointsEarned: pointsEarned(total),
    total,
    vatIncluded: Math.round(total - total / (1 + VAT_PCT / 100)),
    totalPages: files.reduce((s, f) => s + f.pages, 0),
  };
}
