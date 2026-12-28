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
import {
  DEFAULT_PRICE_CONFIG,
  printPrice,
  qtyDiscountLabel,
  type FinishKey,
  type PaperKey,
  type PriceConfig,
  type SizeKey,
} from "@/modules/pricing/services/price-engine";
import { maxRedeemable, pointsEarned, pointsToVnd } from "@/modules/accounts/loyalty";

export const VAT_PCT = 0;

export const paperSizes: PaperSize[] = ["A4", "A3"];

/** priceKey: mã giấy tương ứng trong bảng giá, dùng chung với trang đặt in của khách */
export const papers: { id: string; label: string; priceKey: PaperKey }[] = [
  { id: "plain70", label: "Giấy thường 70gsm", priceKey: "ford80" },
  { id: "plain80", label: "Giấy dày 100gsm", priceKey: "couche150" },
  { id: "couche150", label: "Giấy bìa 160gsm", priceKey: "couche300" },
];

export const finishings: {
  id: FinishingId;
  label: string;
  priceKey: FinishKey;
  unit: "cuốn" | "tờ" | "lô";
}[] = [
  { id: "spiral", label: "Đóng gáy lò xo", priceKey: "spiral", unit: "cuốn" },
  { id: "glue", label: "Đóng gáy keo", priceKey: "glue", unit: "cuốn" },
  { id: "laminate", label: "Ép plastic", priceKey: "plastic", unit: "tờ" },
  { id: "trim", label: "Cắt viền", priceKey: "trim", unit: "tờ" },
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

export function computeQuote(
  files: OrderFile[],
  /** points: điểm hiện có của khách; usePoints: khách muốn dùng điểm để giảm giá */
  loyalty: { points: number; usePoints: boolean },
  prices: PriceConfig = DEFAULT_PRICE_CONFIG,
): Quote {
  const lines = files.map((f) => {
    const c = f.config;
    const paper = papers.find((p) => p.id === c.paperId) ?? papers[0];
    // Quầy chỉ cho chọn khổ có trong bảng giá (paperSizes)
    const { unit: price, factor, total: printAmount } = printPrice(prices, { size: c.size as SizeKey, paper: paper.priceKey, color: c.color, pages: f.pages, copies: c.copies });
    const discount = qtyDiscountLabel(factor);
    const sheetsPerCopy = Math.ceil(f.pages / c.sides);

    const finishing = c.finishing.map((id) => {
      const fin = finishings.find((x) => x.id === id)!;
      const finPrice = prices.finishing[fin.priceKey];
      const qty =
        fin.unit === "cuốn" ? c.copies : fin.unit === "tờ" ? sheetsPerCopy * c.copies : 1;
      return {
        label: `Gia công: ${fin.label}`,
        detail: `${qty} ${fin.unit} × ${formatVnd(finPrice)}`,
        amount: qty * finPrice,
      };
    });

    return {
      fileId: f.id,
      title: `In ${f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ")} (${f.pages} trang × ${c.copies} bản)`,
      detail: `${c.size} • ${paper.label} • In ${colorLabel[c.color]} • ${c.sides} mặt • ${price.toLocaleString("vi-VN")}đ/trang${discount && ` • ${discount}`}`,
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
    rounding: total - (subtotal - pointsDiscount),
    redeemablePoints,
    pointsUsed,
    pointsDiscount,
    pointsEarned: pointsEarned(total),
    total,
    vatIncluded: Math.round(total - total / (1 + VAT_PCT / 100)),
    totalPages: files.reduce((s, f) => s + f.pages, 0),
  };
}
