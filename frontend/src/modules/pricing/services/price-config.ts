import { portalFinishings, portalPapers, portalSizes } from "@/modules/orders/services";
import { DEFAULT_PRICE_CONFIG, roundTo, type FinishKey, type PaperKey, type PriceConfig, type SizeKey } from "./price-engine";

// Cấu hình bảng giá theo phiên bản (4.4.1). Cách tính tiền nằm ở price-engine.ts.
export { FINISH_IDS, PAPER_IDS, SIZE_IDS, printPrice, roundTo } from "./price-engine";
export type { FinishKey, PaperKey, PriceConfig, QtyTier, SizeKey } from "./price-engine";

export type PriceVersionStatus = "active" | "scheduled" | "retired";

export interface PriceVersion {
  id: string;
  versionNo: number;
  /** yyyy-MM-dd */
  effectiveFrom: string;
  status: PriceVersionStatus;
  createdBy: string;
  createdAt: string;
  /** Số đơn đã chốt theo phiên bản này: không được xóa hoặc sửa */
  ordersUsing: number;
  config: PriceConfig;
}

/** Ngày hiện tại của dữ liệu mẫu */
export const DEMO_TODAY = "2025-05-24";

const scale = (c: PriceConfig, k: number): PriceConfig => ({
  ...c,
  base: Object.fromEntries(Object.entries(c.base).map(([s, v]) => [s, { color: roundTo(v.color * k, 100), bw: roundTo(v.bw * k, 100) }])) as PriceConfig["base"],
});

export const initialPriceVersions: PriceVersion[] = [
  {
    id: "pv3",
    versionNo: 3,
    effectiveFrom: "2025-05-01",
    status: "active",
    createdBy: "Phạm Minh Quân",
    createdAt: "28/04/2025 09:10",
    ordersUsing: 156,
    config: DEFAULT_PRICE_CONFIG,
  },
  {
    id: "pv2",
    versionNo: 2,
    effectiveFrom: "2025-01-01",
    status: "retired",
    createdBy: "Phạm Minh Quân",
    createdAt: "27/12/2024 16:40",
    ordersUsing: 412,
    config: scale(DEFAULT_PRICE_CONFIG, 1.1),
  },
];

/** Kiểm tra cấu hình; trả về danh sách lỗi (rỗng nếu hợp lệ) */
export function validateConfig(c: PriceConfig): string[] {
  const errors: string[] = [];
  const nums = [
    ...Object.values(c.base).flatMap((v) => [v.color, v.bw]),
    ...Object.values(c.paperFactor),
    ...Object.values(c.finishing),
    c.urgentFeePct,
    c.fileEditFee,
    c.roundingUnit,
    c.quoteHoldMinutes,
    ...c.qtyTiers.flatMap((t) => [t.min, t.factor]),
  ];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) errors.push("Đơn giá, hệ số và phí không được âm hoặc để trống.");
  if (c.qtyTiers.some((t) => t.factor <= 0)) errors.push("Hệ số theo số lượng phải lớn hơn 0.");
  const tiers = c.qtyTiers;
  if (tiers.length === 0) errors.push("Cần ít nhất một bậc số lượng.");
  tiers.forEach((t, i) => {
    if (t.max !== null && t.max < t.min) errors.push(`Bậc ${i + 1}: số lượng tối đa nhỏ hơn tối thiểu.`);
    const next = tiers[i + 1];
    if (next) {
      if (t.max === null) errors.push(`Bậc ${i + 1}: chỉ bậc cuối được để trống giới hạn trên.`);
      else if (next.min <= t.max) errors.push(`Bậc ${i + 1} và ${i + 2} chồng nhau (bậc sau phải bắt đầu từ ${t.max + 1}).`);
      else if (next.min > t.max + 1) errors.push(`Giữa bậc ${i + 1} và ${i + 2} còn khoảng trống số lượng.`);
    }
  });
  if (tiers[0] && tiers[0].min !== 1) errors.push("Bậc đầu tiên phải bắt đầu từ 1.");
  if (tiers.length && tiers[tiers.length - 1].max !== null) errors.push("Bậc cuối cùng phải không giới hạn trên.");
  return errors;
}

const labelsOf = <K extends string>(list: { id: string; label: string }[]) => Object.fromEntries(list.map((x) => [x.id, x.label])) as Record<K, string>;
export const sizeLabels = labelsOf<SizeKey>(portalSizes);
export const paperLabels = labelsOf<PaperKey>(portalPapers);
export const finishLabels = labelsOf<FinishKey>(portalFinishings);
