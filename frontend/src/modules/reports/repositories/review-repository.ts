import type { SupabaseClient } from "@supabase/supabase-js";
import type { Restriction } from "../services/copyright";
import type { CopyrightReview, ReviewDecision, ReviewResult, SourceType } from "../services/copyright-review";

interface Row {
  id: string;
  order_code: string;
  file_name: string;
  material_title: string | null;
  restriction: Restriction | null;
  max_ratio: number | null;
  requested_pages: number;
  ratio: number | null;
  license_ref: string | null;
  result: ReviewResult;
  note: string | null;
}

export interface ReviewInput {
  id: string;
  result: ReviewDecision;
  source: SourceType;
  totalPages: number | null;
  license: string;
  note: string;
}

const COLUMNS = "id, order_code, file_name, material_title, restriction, max_ratio, requested_pages, ratio, license_ref, result, note";
const num = (v: number | null) => (v === null ? null : Number(v));

export const reviewRepository = {
  /** Mọi tài liệu còn chờ (cũ trước để xử lý đúng thứ tự) và 50 kết quả gần nhất */
  async list(db: SupabaseClient): Promise<CopyrightReview[]> {
    const [open, done] = await Promise.all([
      db.from("v_copyright_reviews").select(COLUMNS).eq("is_open", true).order("created_at"),
      db.from("v_copyright_reviews").select(COLUMNS).eq("is_open", false).order("created_at", { ascending: false }).limit(50),
    ]);
    if (open.error) throw open.error;
    if (done.error) throw done.error;
    return ([...open.data, ...done.data] as Row[]).map((r) => ({
      id: r.id,
      orderCode: r.order_code,
      fileName: r.file_name,
      materialTitle: r.material_title,
      restriction: r.restriction,
      maxRatio: num(r.max_ratio),
      requestedPages: r.requested_pages,
      ratio: num(r.ratio),
      license: r.license_ref,
      result: r.result,
      note: r.note,
    }));
  },

  /** Database kiểm tra quyền và ngưỡng trong cùng một giao dịch */
  async decide(db: SupabaseClient, v: ReviewInput) {
    return db.rpc("decide_copyright_review", {
      p_review_id: v.id,
      p_result: v.result,
      p_source_type: v.source,
      p_total_pages: v.totalPages,
      p_license_ref: v.license,
      p_note: v.note,
    });
  },
};
