import type { AgentFailure, AgentUsage } from "./agent";
import type { HeadingKind } from "./report";
import { REVIEW_LIMITS } from "./review-limits";
import type { Rules } from "./rules";

export type ReviewInput = { paragraphs: { id: number; text: string }[]; note: string };
export type ReviewResult = { rules: Partial<Rules>; headings: { id: number; kind: HeadingKind }[] };
export type AgentResultUsage = AgentUsage & { cacheReadTokens?: number };
export type ReviewAnswer = { usage: AgentResultUsage } & (({ ok: true } & ReviewResult) | { ok: false; reason: AgentFailure });

/** Kiểm dữ liệu gửi lên; trả câu báo lỗi nếu sai. */
export function parseReviewRequest(body: unknown): ReviewInput | string {
  const data = body as { paragraphs?: unknown; note?: unknown; consent?: unknown } | null;
  if (data?.consent !== true) return "Bạn cần đồng ý gửi nội dung rút gọn cho dịch vụ AI.";
  const note = typeof data.note === "string" ? data.note.trim() : "";
  if (note.length > REVIEW_LIMITS.noteChars) return `Phần quy định tối đa ${REVIEW_LIMITS.noteChars} ký tự.`;
  const list = data.paragraphs;
  if (!Array.isArray(list) || !list.length || list.length > REVIEW_LIMITS.paragraphs) return "Tài liệu không hợp lệ hoặc quá dài.";
  const paragraphs: ReviewInput["paragraphs"] = [];
  for (const p of list) {
    if (!Number.isSafeInteger(p?.id) || typeof p.text !== "string" || p.text.length > 120) return "Tài liệu không hợp lệ.";
    paragraphs.push({ id: p.id, text: p.text });
  }
  return { paragraphs, note };
}
