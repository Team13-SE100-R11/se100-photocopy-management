import type { SupabaseClient } from "@supabase/supabase-js";
import type { NewMaterial, Restriction, RestrictedMaterial } from "../services/copyright";

interface Row {
  id: string;
  title: string;
  keywords: string[];
  restriction: Restriction;
  max_ratio: number | null;
  is_active: boolean;
}

const toMaterial = (r: Row): RestrictedMaterial => ({
  id: r.id,
  title: r.title,
  keywords: r.keywords,
  restriction: r.restriction,
  maxRatio: r.max_ratio === null ? undefined : Number(r.max_ratio),
  active: r.is_active,
});

/** Truy cập bảng restricted_materials. Nhận client từ ngoài để RLS áp theo người đang gọi. */
export const materialRepository = {
  async list(db: SupabaseClient): Promise<RestrictedMaterial[]> {
    const { data, error } = await db
      .from("restricted_materials")
      .select("id, title, keywords, restriction, max_ratio, is_active")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data as Row[]).map(toMaterial);
  },

  async create(db: SupabaseClient, m: NewMaterial, accountId: string): Promise<void> {
    const { error } = await db.from("restricted_materials").insert({
      title: m.title.trim(),
      keywords: m.keywords.map((k) => k.trim()),
      restriction: m.restriction,
      max_ratio: m.restriction === "limited_ratio" ? m.maxRatio : null,
      created_by: accountId,
    });
    if (error) throw error;
  },

  /** select() để phát hiện trường hợp RLS chặn: không báo lỗi nhưng cũng không sửa dòng nào */
  async setActive(db: SupabaseClient, id: string, active: boolean): Promise<void> {
    const { data, error } = await db.from("restricted_materials").update({ is_active: active }).eq("id", id).select("id");
    if (error) throw error;
    if (!data.length) throw new Error("restricted_materials: không có dòng nào được sửa");
  },

  async remove(db: SupabaseClient, id: string): Promise<void> {
    const { data, error } = await db.from("restricted_materials").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data.length) throw new Error("restricted_materials: không có dòng nào bị xóa");
  },
};
