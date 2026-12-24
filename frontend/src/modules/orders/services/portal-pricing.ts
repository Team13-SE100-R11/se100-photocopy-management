import { formatVnd } from "@/lib/format";
import {
  DEFAULT_PRICE_CONFIG,
  pagePrice,
  printPrice,
  qtyDiscountLabel,
  type FinishKey,
  type PriceConfig,
  type SizeKey,
} from "@/modules/pricing/services/price-engine";
import { maxRedeemable, pointsEarned, pointsToVnd } from "@/modules/accounts/loyalty";
import type {
  PortalConfig,
  PortalFile,
  PortalPaper,
  PortalQuote,
  PortalQuoteLine,
} from "../dto/portal";

export const PORTAL_VAT_PCT = 0;
export const DEPOSIT_PCT = 50;
/** Đơn có tổng tiền trên ngưỡng này mới phải đặt cọc */
export const DEPOSIT_THRESHOLD = 200_000;

export const portalSizes: { id: SizeKey; label: string; sub: string; tag?: boolean }[] = [
  { id: "A4", label: "A4", sub: "" },
  { id: "A3", label: "A3", sub: "" },
];

export const portalPapers: {
  id: PortalPaper;
  label: string;
  tag?: string;
  sub: string;
  desc: string;
}[] = [
  { id: "ford80", label: "Giấy thường 70gsm", sub: "", desc: "" },
  { id: "couche150", label: "Giấy dày 100gsm", sub: "", desc: "" },
  { id: "couche300", label: "Giấy bìa 160gsm", sub: "", desc: "" },
];

export const portalFinishings: {
  id: FinishKey;
  label: string;
  desc: string;
  /** Cùng cách đếm với quầy (pricing.ts): "tờ" là số tờ giấy của mọi bản in */
  unit: "cuốn" | "tờ";
  badge?: string;
}[] = [
  { id: "spiral", label: "Đóng gáy lò xo", unit: "cuốn", desc: "" },
  { id: "glue", label: "Đóng gáy keo", unit: "cuốn", desc: "" },
  { id: "plastic", label: "Ép plastic", unit: "tờ", desc: "" },
  { id: "trim", label: "Cắt viền", unit: "tờ", desc: "" },
];

export const defaultPortalConfig: PortalConfig = {
  size: "A4",
  paper: "ford80",
  color: "bw",
  sides: 2,
  copies: 1,
  finishing: [],
};

export const samplePortalFiles: PortalFile[] = [
  {
    id: "p1",
    name: "Giao_trinh_CTDL_GT.pdf",
    kind: "pdf",
    pages: 120,
    sizeMb: 4.8,
    nativeSize: "A4",
    verdict: "Hợp lệ",
    config: { size: "A4", paper: "ford80", color: "bw", sides: 2, copies: 1, finishing: ["spiral"] },
  },
  {
    id: "p2",
    name: "Slide_OOP_Chuong3.pdf",
    kind: "pdf",
    pages: 24,
    sizeMb: 2.1,
    nativeSize: "A4",
    verdict: "Hợp lệ",
    config: { size: "A4", paper: "ford80", color: "bw", sides: 1, copies: 1, finishing: [] },
  },
];

/** Cổng khách chỉ cho chọn khổ có trong bảng giá (portalSizes) */
const specOf = (c: Pick<PortalConfig, "size" | "paper" | "color">) => ({ size: c.size as SizeKey, paper: c.paper, color: c.color });

export const unitPricePerPage = (c: Pick<PortalConfig, "size" | "paper" | "color">, prices: PriceConfig = DEFAULT_PRICE_CONFIG) =>
  pagePrice(prices, specOf(c));

/** Giá gia công để hiện cho khách, ví dụ "10.000đ / cuốn" */
export function finishPriceLabel(id: FinishKey, prices: PriceConfig = DEFAULT_PRICE_CONFIG) {
  const price = prices.finishing[id];
  const { unit } = portalFinishings.find((f) => f.id === id)!;
  return price ? `${formatVnd(price)} / ${unit}` : "Miễn phí";
}

const colorLabel = { color: "màu", bw: "trắng đen" } as const;

export function computePortalQuote(
  files: PortalFile[],
  /** points: điểm hiện có; usePoints: dùng điểm để giảm giá; noShowCount: số lần bỏ đơn của khách */
  opts: { points: number; usePoints: boolean; noShowCount: number },
  prices: PriceConfig = DEFAULT_PRICE_CONFIG,
): PortalQuote {
  const printLines: PortalQuoteLine[] = [];
  const finishLines: PortalQuoteLine[] = [];

  for (const f of files) {
    const c = f.config;
    const paper = portalPapers.find((p) => p.id === c.paper)!;
    const { unit, qty: total, factor, total: amount } = printPrice(prices, { ...specOf(c), pages: f.pages, copies: c.copies });
    const discount = qtyDiscountLabel(factor);
    const shortName = f.name.replace(/\.[^.]+$/, "");
    printLines.push({
      key: f.id,
      title: shortName,
      detail: `${f.pages} trang x ${c.copies} ${c.size === "A4" ? "cuốn" : "bản"} = ${total} ${c.size === "A4" ? "trang" : "lượt in"} ${c.size} ${colorLabel[c.color]} ${paper.label}${c.sides === 2 ? " (2 mặt)" : ""}${discount && ` • ${discount}`}`,
      unit: `${unit.toLocaleString("vi-VN")}đ/${c.size === "A4" ? "trang" : "lượt"}`,
      amount,
    });

    for (const id of c.finishing) {
      const fin = portalFinishings.find((x) => x.id === id)!;
      const price = prices.finishing[fin.id];
      const qty = fin.unit === "tờ" ? Math.ceil(f.pages / c.sides) * c.copies : c.copies;
      finishLines.push({
        key: `${f.id}-${id}`,
        title: fin.label,
        detail: `${shortName} • ${qty.toLocaleString("vi-VN")} ${fin.unit}`,
        unit: price ? `${formatVnd(price)}/${fin.unit}` : undefined,
        amount: qty * price,
        free: price === 0,
      });
    }
  }

  const subtotal = [...printLines, ...finishLines].reduce((s, l) => s + l.amount, 0);
  const redeemablePoints = maxRedeemable(opts.points, subtotal);
  const pointsUsed = opts.usePoints ? redeemablePoints : 0;
  const pointsDiscount = pointsToVnd(pointsUsed);
  // Công thức thuế: VAT tính trên (tạm tính − giảm giá từ điểm), cộng thêm vào tổng.
  const taxable = subtotal - pointsDiscount;
  const vat = Math.round((taxable * PORTAL_VAT_PCT) / 100);
  // Làm tròn lên 1.000đ để thu tiền mặt không phải thối tiền lẻ
  const round = (v: number) => Math.ceil(v / 1000) * 1000;
  const total = round(taxable + vat);
  const prepayAll = opts.noShowCount >= 2;
  // Đơn trên 200.000đ đặt cọc 50%; khách đã bỏ đơn từ 2 lần trả trước 100%
  const deposit = total <= DEPOSIT_THRESHOLD ? 0 : prepayAll ? total : round((total * DEPOSIT_PCT) / 100);

  return {
    printLines,
    finishLines,
    subtotal,
    redeemablePoints,
    pointsUsed,
    pointsDiscount,
    pointsEarned: pointsEarned(total),
    prepayAll,
    vat,
    total,
    deposit,
    totalPages: files.reduce((s, f) => s + f.pages, 0),
  };
}
