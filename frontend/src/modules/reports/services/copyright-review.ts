import type { Restriction } from "./copyright";

export type SourceType = "own" | "lecture" | "book" | "exam" | "other";
export type ReviewDecision = "allowed" | "need_approval" | "rejected";
export type ReviewResult = "pending" | ReviewDecision;

/** Kết quả kiểm tra bản quyền của một tệp trong đơn (view v_copyright_reviews) */
export interface CopyrightReview {
  id: string;
  orderCode: string;
  fileName: string;
  materialTitle: string | null;
  restriction: Restriction | null;
  maxRatio: number | null;
  requestedPages: number;
  ratio: number | null;
  license: string | null;
  result: ReviewResult;
  note: string | null;
}

export const sourceLabel: Record<SourceType, string> = {
  book: "Sách, giáo trình đã xuất bản",
  exam: "Đề thi",
  lecture: "Bài giảng của giảng viên",
  own: "Tài liệu khách tự soạn",
  other: "Khác",
};

export const resultLabel: Record<ReviewResult, { text: string; tone: "green" | "amber" | "red" | "sky" }> = {
  pending: { text: "Chờ duyệt", tone: "amber" },
  allowed: { text: "Được in", tone: "green" },
  need_approval: { text: "Chờ Admin duyệt", tone: "sky" },
  rejected: { text: "Từ chối", tone: "red" },
};

const DEFAULT_MAX_RATIO = 10;

/**
 * Nhân viên phải chuyển Admin khi không có giấy phép và tài liệu cần giấy phép, chưa rõ hoặc vượt tỷ lệ trang.
 * Cùng quy tắc với decide_copyright_review() trong database; ở đây chỉ để báo sớm trên màn hình.
 */
export function needsAdmin(r: Pick<CopyrightReview, "restriction" | "maxRatio" | "requestedPages">, source: SourceType, total: number | null, license: string): boolean {
  if (license.trim() || source === "own" || source === "lecture") return false;
  return r.restriction === "need_license" || !total || (r.requestedPages / total) * 100 > (r.maxRatio ?? DEFAULT_MAX_RATIO);
}
