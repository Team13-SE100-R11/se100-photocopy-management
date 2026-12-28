import { ALLOWED_FONTS } from "./plan-check";
import type { FormatPreset } from "./presets";

export type Rules = {
  paper: "A4" | "A3";
  topCm: number;
  bottomCm: number;
  leftCm: number;
  rightCm: number;
  font: string;
  sizePt: number;
  lineSpacing: number;
  justify: boolean;
  indentCm: number;
  pageNumber: boolean;
};

export const NUMBER_RANGES = {
  topCm: [0.5, 5], bottomCm: [0.5, 5], leftCm: [0.5, 5], rightCm: [0.5, 5],
  sizePt: [8, 20], lineSpacing: [1, 3], indentCm: [0, 3],
} as const;

export const rulesFrom = ({ page, body }: FormatPreset): Rules => ({
  paper: page.paper,
  topCm: page.marginsCm.top,
  bottomCm: page.marginsCm.bottom,
  leftCm: page.marginsCm.left,
  rightCm: page.marginsCm.right,
  font: body.font,
  sizePt: body.sizePt,
  lineSpacing: body.lineSpacing,
  justify: body.align === "justify",
  indentCm: body.firstLineIndentCm,
  pageNumber: true,
});

/** Chỉ giữ tiêu chí hợp lệ từ dữ liệu AI trả về */
export function cleanRules(input: unknown): Partial<Rules> {
  const data = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, [min, max]] of Object.entries(NUMBER_RANGES)) {
    const v = data[key];
    if (typeof v === "number" && v >= min && v <= max) out[key] = v;
  }
  if (data.paper === "A4" || data.paper === "A3") out.paper = data.paper;
  if (typeof data.font === "string" && (ALLOWED_FONTS as readonly string[]).includes(data.font)) out.font = data.font;
  for (const key of ["justify", "pageNumber"]) if (typeof data[key] === "boolean") out[key] = data[key];
  return out as Partial<Rules>;
}
