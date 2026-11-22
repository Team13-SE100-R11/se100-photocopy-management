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
export const PORTAL_VAT_PCT = 8;
export const DEPOSIT_PCT = 50;
/** Đơn có tổng tiền trên ngưỡng này mới phải đặt cọc (QĐ thanh toán) */
export const DEPOSIT_THRESHOLD = 200_000;

/** Giá A4 màu giấy Ford 80gsm (đ/trang); các khổ và giấy khác nhân hệ số */
const BASE_A4_COLOR = 1_000;
const BW_FACTOR = 0.3;

export const portalSizes: { id: PortalSize; label: string; sub: string; mult: number; tag?: boolean }[] = [
  { id: "A4", label: "A4", sub: "210×297", mult: 1 },
  { id: "A3", label: "A3", sub: "297×420", mult: 1.8 },
  { id: "A2", label: "A2", sub: "420×594", mult: 2.5 },
  { id: "A1", label: "A1", sub: "Khuyên dùng", mult: 3.5, tag: true },
  { id: "A0", label: "A0", sub: "841×1189", mult: 6 },
  { id: "Decal", label: "Decal", sub: "Có keo dán", mult: 2.5 },
  { id: "Photo", label: "Giấy ảnh", sub: "RC Glossy", mult: 4 },
];

export const portalPapers: {
  id: PortalPaper;
  label: string;
  tag?: string;
  sub: string;
  desc: string;
  mult: number;
}[] = [
  { id: "ford80", label: "Ford Trắng 80gsm", sub: "Tiêu chuẩn bản vẽ & Văn phòng", desc: "Mịn, thấm mực nhanh, không lòa mắt, tối ưu đường nét kỹ thuật CAD.", mult: 1 },
  { id: "couche150", label: "Couche 150gsm", sub: "Bóng mịn cho Catalogue / Hồ sơ", desc: "Độ bắt sáng cao, hiển thị màu sắc tươi sáng, láng mịn hai bề mặt.", mult: 1.5 },
  { id: "couche300", label: "Couche 300gsm Cao Cấp", sub: "Dày dặn làm bìa hoặc namecard", desc: "Cứng cáp, sang trọng, cầm chắc tay, thích hợp cho gia công màng.", mult: 2.5 },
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
  { id: "spiral", label: "Đóng gáy xoắn lò xo", priceLabel: "+12.000đ / cuốn", price: 12_000, unit: "cuốn", desc: "Bao gồm 2 bìa mika kiếng trong suốt bảo vệ chống trầy xước, cong vênh góc." },
  { id: "glue", label: "Gáy keo nhiệt sách", priceLabel: "+15.000đ / cuốn", price: 15_000, unit: "cuốn", desc: "Dán nhiệt chuẩn sách xuất bản, gáy vuông phẳng, bền chắc qua nhiều năm." },
  { id: "laminate", label: "Cán màng nhiệt Mờ/Bóng", priceLabel: "+3.000đ / trang A4", price: 3_000, unit: "trang", desc: "Chống thấm nước tuyệt đối, giữ màu mực in sắc nét không phai theo thời gian." },
  { id: "plastic", label: "Ép Plastic bảo quản", priceLabel: "+4.000đ / bản", price: 4_000, unit: "bản", desc: "Màng dẻo dày dặn, viền ép nhiệt kín khít, chống nhàu nát giấy tờ văn phòng." },
  { id: "fold", label: "Cấn gấp, bế thành phẩm", priceLabel: "+500đ / bản", price: 500, unit: "bản", desc: "Tạo đường gấp chuẩn xác không vỡ gân giấy, thích hợp tờ gấp đôi/gấp ba." },
  { id: "trim", label: "Xén biên theo yêu cầu", priceLabel: "Miễn phí 100%", price: 0, unit: "bản", badge: "Miễn phí", desc: "Xén lẻ trắng tự động bằng máy dao lập trình độ chính xác sai số dưới 0.2mm." },
];

export const defaultPortalConfig: PortalConfig = {
  size: "A4",
  paper: "ford80",
  color: "color",
  sides: 1,
  copies: 1,
  finishing: [],
};

export const samplePortalFiles: PortalFile[] = [
  {
    id: "p1",
    name: "Ban_ve_thi_cong_biet_thu_A1.pdf",
    kind: "pdf",
    pages: 16,
    sizeMb: 18.2,
    nativeSize: "A1 (594 × 841 mm)",
    verdict: "Hợp lệ để in khổ lớn",
    config: { size: "A1", paper: "ford80", color: "color", sides: 1, copies: 5, finishing: ["trim"] },
  },
  {
    id: "p2",
    name: "Ho_so_nang_luc_Cong_ty_2025.pdf",
    kind: "pdf",
    pages: 32,
    sizeMb: 34.5,
    nativeSize: "A4 tiêu chuẩn",
    verdict: "Chuẩn màu CMYK sắc nét",
    config: { size: "A4", paper: "couche150", color: "color", sides: 2, copies: 10, finishing: ["spiral"] },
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
  const total = taxable + vat;
  const prepayAll = opts.noShowCount >= 2;
  // Đơn trên 200.000đ đặt cọc 50%; khách đã bỏ đơn từ 2 lần trả trước 100%
  const deposit = total <= DEPOSIT_THRESHOLD ? 0 : prepayAll ? total : Math.round((total * DEPOSIT_PCT) / 100);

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
