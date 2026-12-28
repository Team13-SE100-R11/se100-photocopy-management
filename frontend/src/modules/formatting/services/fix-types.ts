import { FIX_EXTRAS, type ExtraId } from "./fix-extras";
import { REVIEW_LIMITS } from "./review-limits";
import { cleanRules, type Rules } from "./rules";

export type FixTask = { title: string; found: string; where: string[] };
export type FixInput = { rules: Partial<Rules>; tasks: FixTask[]; extras: ExtraId[]; note: string };

/** Kiểm yêu cầu sửa gửi lên; trả câu báo lỗi nếu sai. */
export function parseFixRequest(body: unknown): FixInput | string {
  const data = body as { rules?: unknown; tasks?: unknown; extras?: unknown; note?: unknown; consent?: unknown } | null;
  if (data?.consent !== true) return "Bạn cần đồng ý gửi tệp cho dịch vụ AI.";
  const chosen: unknown[] = Array.isArray(data.extras) ? data.extras : [];
  const extras = FIX_EXTRAS.map((e) => e.id).filter((id) => chosen.includes(id));
  const note = typeof data.note === "string" ? data.note.trim() : "";
  if (note.length > REVIEW_LIMITS.noteChars) return `Yêu cầu tối đa ${REVIEW_LIMITS.noteChars} ký tự.`;
  if (!Array.isArray(data.tasks) || data.tasks.length > 20 || (!data.tasks.length && !extras.length && !note)) return "Chọn ít nhất 1 việc cần sửa.";
  const tasks: FixTask[] = [];
  for (const t of data.tasks) {
    if (typeof t?.title !== "string" || typeof t.found !== "string" || !Array.isArray(t.where)) return "Danh sách lỗi không hợp lệ.";
    tasks.push({
      title: t.title.slice(0, 120),
      found: t.found.slice(0, 500),
      where: t.where.slice(0, REVIEW_LIMITS.paragraphs).map((w: unknown) => String(w).slice(0, 120)),
    });
  }
  return { rules: cleanRules(data.rules), tasks, extras, note };
}
