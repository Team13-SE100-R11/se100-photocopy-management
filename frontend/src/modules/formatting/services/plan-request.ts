import type { DocOutline } from "../types";
import { getPreset, type FormatPreset } from "./presets";

/** Giới hạn đầu vào của POST /api/format/plan (#255) */
export const PLAN_LIMITS = { bodyBytes: 2_000_000, paragraphs: 5000, textChars: 120, styleChars: 80, noteChars: 500 } as const;

export type PlanRequest = { outline: DocOutline; preset: FormatPreset; note: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const inRange = (v: unknown, min: number, max: number): v is number => typeof v === "number" && v >= min && v <= max;

function parseOutline(value: unknown): DocOutline | string {
  if (!isRecord(value) || !isRecord(value.page) || !isRecord(value.page.marginsCm) || !Array.isArray(value.paragraphs)) {
    return "Dàn ý tài liệu không hợp lệ.";
  }
  const { widthCm, heightCm, marginsCm } = value.page;
  const { top, bottom, left, right } = marginsCm as Record<string, unknown>;
  if (!inRange(widthCm, 1, 200) || !inRange(heightCm, 1, 200)) return "Khổ giấy của tài liệu không hợp lệ.";
  if (!inRange(top, 0, 100) || !inRange(bottom, 0, 100) || !inRange(left, 0, 100) || !inRange(right, 0, 100)) {
    return "Lề trang của tài liệu không hợp lệ.";
  }
  if (!value.paragraphs.length) return "Tài liệu không có đoạn văn nào.";
  if (value.paragraphs.length > PLAN_LIMITS.paragraphs) {
    return `Tài liệu có hơn ${PLAN_LIMITS.paragraphs} đoạn, trợ lý chưa xử lý được.`;
  }

  const ids = new Set<number>();
  const paragraphs: DocOutline["paragraphs"] = [];
  for (const p of value.paragraphs as unknown[]) {
    if (
      !isRecord(p) || !Number.isSafeInteger(p.id) || (p.id as number) < 0 || ids.has(p.id as number) ||
      typeof p.text !== "string" || p.text.length > PLAN_LIMITS.textChars ||
      typeof p.style !== "string" || p.style.length > PLAN_LIMITS.styleChars || typeof p.inTable !== "boolean"
    ) {
      return "Dàn ý tài liệu có đoạn không hợp lệ.";
    }
    ids.add(p.id as number);
    paragraphs.push({ id: p.id as number, text: p.text, style: p.style, inTable: p.inTable });
  }
  return { page: { widthCm, heightCm, marginsCm: { top, bottom, left, right } }, paragraphs };
}

/** Kiểm tra yêu cầu từ trình duyệt; trả về câu báo lỗi nếu không dùng được. */
export function parsePlanRequest(body: unknown): PlanRequest | string {
  if (!isRecord(body)) return "Yêu cầu không hợp lệ.";
  if (body.consent !== true) return "Bạn cần đồng ý gửi nội dung rút gọn cho dịch vụ AI.";
  const preset = typeof body.presetId === "string" ? getPreset(body.presetId) : undefined;
  if (!preset) return "Mẫu định dạng không tồn tại.";
  const note = body.note ?? "";
  if (typeof note !== "string") return "Yêu cầu thêm không hợp lệ.";
  if (note.length > PLAN_LIMITS.noteChars) return `Yêu cầu thêm tối đa ${PLAN_LIMITS.noteChars} ký tự.`;
  const outline = parseOutline(body.outline);
  return typeof outline === "string" ? outline : { outline, preset, note: note.trim() };
}
