import { formatVnd } from "@/lib/format";
import { maxRedeemable, pointsEarned, pointsToVnd } from "@/modules/accounts/loyalty";
import type {
  PortalConfig,
  PortalFile,
  PortalFinishId,
  PortalPaper,
  PortalQuote,
  PortalQuoteLine,
  PortalSize,
} from "../dto/portal";

// Bảng giá mẫu cho cổng khách hàng – thay bằng dữ liệu từ phân hệ pricing khi nối Supabase.
export const PORTAL_VAT_PCT = 0;
export const DEPOSIT_PCT = 50;
/** Đơn có tổng tiền trên ngưỡng này mới phải đặt cọc */
export const DEPOSIT_THRESHOLD = 200_000;

/** Giá in màu A4 giấy thường (đ/trang); khổ và giấy khác nhân hệ số. Trắng đen = 15% giá màu (300đ/trang). */
const BASE_A4_COLOR = 2_000;
const BW_FACTOR = 0.15;

export const portalSizes: { id: PortalSize; label: string; sub: string; mult: number; tag?: boolean }[] = [
  { id: "A4", label: "A4", sub: "", mult: 1 },
  { id: "A3", label: "A3", sub: "", mult: 2 },
];

export const portalPapers: {
  id: PortalPaper;
  label: string;
  tag?: string;
  sub: string;
  desc: string;
  mult: number;
}[] = [
  { id: "ford80", label: "Giấy thường 70gsm", sub: "", desc: "", mult: 1 },
  { id: "couche150", label: "Giấy dày 100gsm", sub: "", desc: "", mult: 1.5 },
  { id: "couche300", label: "Giấy bìa 160gsm", sub: "", desc: "", mult: 2.5 },
];

export const portalFinishings: {
  id: PortalFinishId;
  label: string;
  priceLabel: string;
  desc: string;
  /** Đơn giá; 0 là miễn phí */
  price: number;
  unit: "cuốn" | "trang" | "bản";
  badge?: string;
}[] = [
  { id: "spiral", label: "Đóng gáy lò xo", priceLabel: "10.000đ / cuốn", price: 10_000, unit: "cuốn", desc: "" },
  { id: "glue", label: "Đóng gáy keo", priceLabel: "15.000đ / cuốn", price: 15_000, unit: "cuốn", desc: "" },
  { id: "plastic", label: "Ép plastic", priceLabel: "4.000đ / tờ", price: 4_000, unit: "bản", desc: "" },
  { id: "trim", label: "Cắt viền", priceLabel: "Miễn phí", price: 0, unit: "bản", desc: "" },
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

export function unitPricePerPage(c: PortalConfig) {
  const size = portalSizes.find((s) => s.id === c.size)!;
  const paper = portalPapers.find((p) => p.id === c.paper)!;
  const raw = BASE_A4_COLOR * size.mult * paper.mult * (c.color === "bw" ? BW_FACTOR : 1);
  return Math.round(raw / 100) * 100;
}

const colorLabel = { color: "màu", bw: "trắng đen" } as const;

export function computePortalQuote(
  files: PortalFile[],
  /** points: điểm hiện có; usePoints: dùng điểm để giảm giá; noShowCount: số lần bỏ đơn của khách */
  opts: { points: number; usePoints: boolean; noShowCount: number },
): PortalQuote {
  const printLines: PortalQuoteLine[] = [];
  const finishLines: PortalQuoteLine[] = [];

  for (const f of files) {
    const c = f.config;
    const unit = unitPricePerPage(c);
    const paper = portalPapers.find((p) => p.id === c.paper)!;
    const total = f.pages * c.copies;
    const shortName = f.name.replace(/\.[^.]+$/, "");
    printLines.push({
      key: f.id,
      title: shortName,
      detail: `${f.pages} trang x ${c.copies} ${c.size === "A4" ? "cuốn" : "bản"} = ${total} ${c.size === "A4" ? "trang" : "lượt in"} ${c.size} ${colorLabel[c.color]} ${paper.label}${c.sides === 2 ? " (2 mặt)" : ""}`,
      unit: `${unit.toLocaleString("vi-VN")}đ/${c.size === "A4" ? "trang" : "lượt"}`,
      amount: total * unit,
    });

    for (const id of c.finishing) {
      const fin = portalFinishings.find((x) => x.id === id)!;
      const qty = fin.unit === "trang" ? total : c.copies;
      finishLines.push({
        key: `${f.id}-${id}`,
        title: fin.label,
        detail: `${shortName} • ${qty.toLocaleString("vi-VN")} ${fin.unit}`,
        unit: fin.price ? `${formatVnd(fin.price)}/${fin.unit}` : undefined,
        amount: qty * fin.price,
        free: fin.price === 0,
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
