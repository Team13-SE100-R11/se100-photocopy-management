import {
  portalFinishings,
  portalPapers,
  portalSizes,
  unitPricePerPage,
} from "@/modules/orders/services";

// Cấu hình bảng giá theo phiên bản (4.4.1): đơn giá theo khổ giấy, loại giấy, màu, gia công, phí gấp, hệ số theo số lượng.
export type SizeKey = (typeof portalSizes)[number]["id"];
export type PaperKey = (typeof portalPapers)[number]["id"];
export type FinishKey = (typeof portalFinishings)[number]["id"];

export interface QtyTier {
  min: number;
  /** null = không giới hạn trên */
  max: number | null;
  factor: number;
}

export interface PriceConfig {
  /** Đơn giá một trang giấy Ford 80gsm, theo khổ và chế độ màu */
  base: Record<SizeKey, { color: number; bw: number }>;
  /** Hệ số theo loại giấy (Ford 80gsm = 1) */
  paperFactor: Record<PaperKey, number>;
  finishing: Record<FinishKey, number>;
  qtyTiers: QtyTier[];
  /** Phụ phí đơn gấp (% trên thành tiền) */
  urgentFeePct: number;
  /** Phí chỉnh định dạng tệp, đ mỗi tệp */
  fileEditFee: number;
  roundingUnit: number;
  quoteHoldMinutes: number;
}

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

const sizeIds = portalSizes.map((s) => s.id) as SizeKey[];
const paperIds = portalPapers.map((p) => p.id) as PaperKey[];
const finishIds = portalFinishings.map((f) => f.id) as FinishKey[];

export const roundTo = (n: number, unit: number) => (unit > 0 ? Math.round(n / unit) * unit : n);

/** Phiên bản hiện hành dựng từ bảng giá đang chạy trên cổng khách hàng */
function currentConfig(): PriceConfig {
  const sample = (size: SizeKey, color: "color" | "bw") =>
    unitPricePerPage({ size, paper: "ford80", color, sides: 1, copies: 1, finishing: [] });
  return {
    base: Object.fromEntries(sizeIds.map((s) => [s, { color: sample(s, "color"), bw: sample(s, "bw") }])) as PriceConfig["base"],
    paperFactor: Object.fromEntries(paperIds.map((p) => [p, portalPapers.find((x) => x.id === p)!.mult])) as PriceConfig["paperFactor"],
    finishing: Object.fromEntries(finishIds.map((f) => [f, portalFinishings.find((x) => x.id === f)!.price])) as PriceConfig["finishing"],
    qtyTiers: [
      { min: 1, max: 99, factor: 1 },
      { min: 100, max: 499, factor: 0.95 },
      { min: 500, max: null, factor: 0.9 },
    ],
    urgentFeePct: 20,
    fileEditFee: 20_000,
    roundingUnit: 100,
    quoteHoldMinutes: 30,
  };
}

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
    config: currentConfig(),
  },
  {
    id: "pv2",
    versionNo: 2,
    effectiveFrom: "2025-01-01",
    status: "retired",
    createdBy: "Phạm Minh Quân",
    createdAt: "27/12/2024 16:40",
    ordersUsing: 412,
    config: scale(currentConfig(), 1.1),
  },
];

/** Tính giá một trang để Admin thử trước khi lưu */
export function trialPrice(
  c: PriceConfig,
  v: { size: SizeKey; paper: PaperKey; color: "color" | "bw"; pages: number; copies: number },
) {
  const perPage = c.base[v.size][v.color] * c.paperFactor[v.paper];
  const qty = v.pages * v.copies;
  const tier = c.qtyTiers.find((t) => qty >= t.min && (t.max === null || qty <= t.max));
  const factor = tier?.factor ?? 1;
  const unit = roundTo(perPage * factor, c.roundingUnit);
  return { unit, factor, qty, total: unit * qty };
}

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

export const sizeLabels: Record<SizeKey, string> = Object.fromEntries(portalSizes.map((s) => [s.id, s.label])) as Record<SizeKey, string>;
export const paperLabels: Record<PaperKey, string> = Object.fromEntries(portalPapers.map((p) => [p.id, p.label])) as Record<PaperKey, string>;
export const finishLabels: Record<FinishKey, string> = Object.fromEntries(portalFinishings.map((f) => [f.id, f.label])) as Record<FinishKey, string>;
export const SIZE_IDS = sizeIds;
export const PAPER_IDS = paperIds;
export const FINISH_IDS = finishIds;
