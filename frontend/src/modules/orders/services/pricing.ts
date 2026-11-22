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

// Bảng giá mẫu (BM3) – thay bằng dữ liệu từ phân hệ pricing khi nối Supabase.
export const VAT_PCT = 8;

export const paperSizes: PaperSize[] = ["A4", "A3", "A1", "Decal"];

/** Đơn giá cơ bản đ/trang theo khổ và chế độ màu */
const basePerPage: Record<PaperSize, Record<ColorMode, number>> = {
  A4: { color: 1_000, bw: 300 },
  A3: { color: 1_800, bw: 600 },
  A1: { color: 2_500, bw: 1_000 },
  Decal: { color: 3_000, bw: 1_500 },
};

export const papers = [
  { id: "plain70", label: "Giấy thường 70gsm", surcharge: 0 },
  { id: "plain80", label: "Giấy thường 80gsm", surcharge: 50 },
  { id: "couche150", label: "Couche 150gsm (Bóng đẹp - Catalogue)", surcharge: 100 },
  { id: "couche200", label: "Couche 200gsm (Bìa, Brochure)", surcharge: 200 },
];

export const finishings: {
  id: FinishingId;
  label: string;
  price: number;
  unit: "cuốn" | "tờ" | "lô";
}[] = [
  { id: "spiral", label: "Đóng gáy xoắn", price: 12_000, unit: "cuốn" },
  { id: "staple", label: "Bấm kim giữa", price: 5_000, unit: "cuốn" },
  { id: "laminate", label: "Ép plastic", price: 8_000, unit: "tờ" },
  { id: "diecut", label: "Cán bế", price: 20_000, unit: "lô" },
];

export const defaultConfig: PrintConfig = {
  size: "A4",
  paperId: "plain80",
  color: "bw",
  sides: 1,
  copies: 1,
  finishing: [],
};

export const customers: Customer[] = [
  {
    id: "c1",
    name: "Công ty Kiến trúc Á Châu",
    phone: "0909 123 456",
    email: "thietke@achau-arch.vn",
    invoice: true,
    points: 2_480,
    noShowCount: 0,
  },
  {
    id: "c2",
    name: "Nguyễn Thị Lan Anh",
    phone: "0912 345 678",
    email: "lananh.nguyen@gmail.com",
    invoice: false,
    points: 640,
    noShowCount: 0,
  },
  {
    id: "c3",
    name: "Văn phòng Luật An Bình",
    phone: "0987 654 321",
    email: "contact@anbinh-law.vn",
    invoice: true,
    points: 120,
    noShowCount: 2,
  },
];

export const sampleFiles: OrderFile[] = [
  {
    id: "f1",
    name: "Ban_ve_ket_cau_A1.pdf",
    sizeMb: 18.4,
    pages: 24,
    nativeSize: "A1 (594×841mm)",
    kind: "pdf",
    config: {
      size: "A1",
      paperId: "plain80",
      color: "color",
      sides: 1,
      copies: 10,
      finishing: [],
    },
  },
  {
    id: "f2",
    name: "Catalogue_San_Pham_2025.pdf",
    sizeMb: 42.1,
    pages: 48,
    nativeSize: "A4 (210×297mm)",
    kind: "doc",
    config: {
      size: "A4",
      paperId: "couche150",
      color: "color",
      sides: 2,
      copies: 10,
      finishing: ["spiral"],
    },
  },
];

const colorLabel: Record<ColorMode, string> = { color: "màu", bw: "trắng đen" };

export function unitPrice(config: PrintConfig) {
  const paper = papers.find((p) => p.id === config.paperId);
  return basePerPage[config.size][config.color] + (paper?.surcharge ?? 0);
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
  const total = subtotal - pointsDiscount;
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
