import type { DocOutline, FormatOp, FormatPlan } from "../types";
import { presetPlan, type FormatPreset } from "./presets";

/** Phông AI được chọn: có sẵn trên Word và đủ dấu tiếng Việt */
export const ALLOWED_FONTS = ["Times New Roman", "Arial", "Calibri", "Cambria", "Tahoma", "Verdana"] as const;
export const STYLES = ["heading1", "heading2", "heading3", "body", "caption"] as const;

const RANGES = { margin: [0.5, 5], sizePt: [8, 20], lineSpacing: [1, 3], indent: [0, 3] } as const;
const MAX_REASON = 200;
const MAX_SUMMARY = 400;
const MAX_STYLE_GROUPS = 20;

export type PlanCheck = { ok: true; plan: FormatPlan } | { ok: false; errors: string[] };

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {});
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => list.includes(v as T);

/**
 * Kiểm tra đề xuất của AI (#255). Không tin dữ liệu AI trả về: chỉ dựng lại từng thao tác từ các trường đã biết,
 * số đo phải trong khoảng, đoạn phải có thật. Lỗi trả về dạng câu để AI tự sửa ở vòng sau.
 */
export function checkProposal(input: unknown, outline: DocOutline, preset: FormatPreset, note: string): PlanCheck {
  const errors: string[] = [];
  const data = rec(input);
  const [presetPage, presetBody, presetNumber] = presetPlan(preset).ops;

  const num = (v: unknown, [min, max]: readonly [number, number], name: string): number => {
    if (typeof v === "number" && v >= min && v <= max) return v;
    errors.push(`${name} phải là số từ ${min} đến ${max}.`);
    return min;
  };
  const text = (v: unknown, max: number, name: string): string => {
    const clean = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
    if (!clean || clean.length > max) errors.push(`${name} phải có nội dung và không quá ${max} ký tự.`);
    return clean;
  };

  const ops: FormatPlan["ops"] = [];

  // Khách không ghi yêu cầu thêm thì khổ giấy, chữ và số trang lấy đúng theo mẫu, không để AI tự đổi
  if (!note) {
    ops.push(presetPage, presetBody);
  } else {
    const page = rec(data.page);
    if (page.apply === true) {
      if (!oneOf(page.paper, ["A4", "A3"])) errors.push("page.paper phải là A4 hoặc A3.");
      if (!oneOf(page.orientation, ["portrait", "landscape"])) errors.push("page.orientation phải là portrait hoặc landscape.");
      const op: FormatOp = {
        type: "setPage",
        paper: page.paper as "A4" | "A3",
        orientation: page.orientation as "portrait" | "landscape",
        marginsCm: {
          top: num(page.top_cm, RANGES.margin, "page.top_cm"),
          bottom: num(page.bottom_cm, RANGES.margin, "page.bottom_cm"),
          left: num(page.left_cm, RANGES.margin, "page.left_cm"),
          right: num(page.right_cm, RANGES.margin, "page.right_cm"),
        },
      };
      ops.push({ op, reason: text(page.reason, MAX_REASON, "page.reason") });
    } else if (page.apply !== false) errors.push("Thiếu page.apply.");

    const body = rec(data.body);
    if (body.apply === true) {
      if (!oneOf(body.font, ALLOWED_FONTS)) errors.push(`body.font phải là một trong: ${ALLOWED_FONTS.join(", ")}.`);
      if (!oneOf(body.align, ["left", "justify"])) errors.push("body.align phải là left hoặc justify.");
      const op: FormatOp = {
        type: "setBody",
        font: body.font as string,
        sizePt: num(body.size_pt, RANGES.sizePt, "body.size_pt"),
        lineSpacing: num(body.line_spacing, RANGES.lineSpacing, "body.line_spacing"),
        align: body.align as "left" | "justify",
        firstLineIndentCm: num(body.first_line_indent_cm, RANGES.indent, "body.first_line_indent_cm"),
      };
      ops.push({ op, reason: text(body.reason, MAX_REASON, "body.reason") });
    } else if (body.apply !== false) errors.push("Thiếu body.apply.");
  }

  const known = new Map(outline.paragraphs.map((p) => [p.id, p]));
  const used = new Set<number>();
  if (!Array.isArray(data.styles)) errors.push("styles phải là danh sách.");
  else if (data.styles.length > MAX_STYLE_GROUPS) errors.push(`styles tối đa ${MAX_STYLE_GROUPS} nhóm.`);
  else {
    data.styles.forEach((raw, i) => {
      const group = rec(raw);
      const ids: unknown[] = Array.isArray(group.paragraph_ids) ? group.paragraph_ids : [];
      if (!oneOf(group.style, STYLES)) errors.push(`styles[${i}].style không hợp lệ.`);
      if (!ids.length) errors.push(`styles[${i}].paragraph_ids đang trống.`);
      const bad = { missing: [] as unknown[], locked: [] as number[], repeated: [] as number[] };
      for (const id of ids) {
        const p = typeof id === "number" ? known.get(id) : undefined;
        if (!p) bad.missing.push(id);
        else if (p.inTable || !p.text.trim()) bad.locked.push(p.id);
        else if (used.has(p.id)) bad.repeated.push(p.id);
        else used.add(p.id);
      }
      const list = (v: unknown[]) => v.slice(0, 20).map(String).join(", ").slice(0, 200);
      if (bad.missing.length) errors.push(`styles[${i}]: không có đoạn ${list(bad.missing)}.`);
      if (bad.locked.length) errors.push(`styles[${i}]: đoạn ${list(bad.locked)} trống hoặc nằm trong bảng, không được đổi.`);
      if (bad.repeated.length) errors.push(`styles[${i}]: đoạn ${list(bad.repeated)} đã có ở nhóm khác.`);
      ops.push({
        op: { type: "setStyle", paragraphIds: ids as number[], style: group.style as (typeof STYLES)[number] },
        reason: text(group.reason, MAX_REASON, `styles[${i}].reason`),
      });
    });
  }

  if (!note) ops.push(presetNumber);
  else {
    const number = rec(data.page_number);
    if (number.apply === true) {
      if (!oneOf(number.position, ["center", "right"])) errors.push("page_number.position phải là center hoặc right.");
      ops.push({
        op: { type: "pageNumber", position: number.position as "center" | "right" },
        reason: text(number.reason, MAX_REASON, "page_number.reason"),
      });
    } else if (number.apply !== false) errors.push("Thiếu page_number.apply.");
  }

  const summary = text(data.summary, MAX_SUMMARY, "summary");
  return errors.length ? { ok: false, errors: errors.slice(0, 20) } : { ok: true, plan: { ops, summary } };
}
