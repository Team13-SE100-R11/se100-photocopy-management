import { isLive } from "@/lib/mock-config";
import type { DocOutline, FormatPlan } from "../types";
import { FormatError } from "./docx-file";
import { getPreset, presetPlan, type PresetId } from "./presets";

export { checkDocxFile, FormatError, MAX_DOCX_MB } from "./docx-file";
export { readDocx } from "./docx-read";
export { applyOps } from "./docx-apply";

export const SAMPLE_PLAN = !isLive("formatting");

export async function requestPlan(input: { outline: DocOutline; presetId: PresetId; note: string }): Promise<FormatPlan> {
  const preset = getPreset(input.presetId);
  if (!preset) throw new FormatError("Mẫu định dạng không tồn tại.", "invalid");

  if (SAMPLE_PLAN) {
    const plan = presetPlan(preset);
    const first = input.outline.paragraphs.find(p => !p.inTable && !/^TOC/i.test(p.style) && p.text.trim());
    if (first) plan.ops.splice(2, 0, {
      op: { type: "setStyle", paragraphIds: [first.id], style: "heading1" },
      reason: "Đoạn mở đầu chương đang dùng kiểu chữ thường, đặt thành tiêu đề để làm được mục lục.",
    });
    return plan;
  }

  const res = await fetch("/api/format/plan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...input, consent: true }),
  }).catch(() => null);
  if (!res) throw new FormatError("Lỗi kết nối. Vui lòng thử lại.");
  if (res.status === 404 || res.status === 503) throw new FormatError("Trợ lý định dạng chưa được bật.", "disabled");
  if (res.status === 401) throw new FormatError("Bạn cần đăng nhập để dùng trợ lý định dạng.", "login");
  const body = (await res.json().catch(() => null)) as (Partial<FormatPlan> & { error?: string }) | null;
  if (!res.ok || !Array.isArray(body?.ops)) throw new FormatError(body?.error ?? "Không nhận được đề xuất. Vui lòng thử lại.");
  return { ops: body.ops, summary: body.summary ?? "" };
}

/** Tên tệp sau định dạng */
export const formattedName = (name: string) => `${name.replace(/\.docx$/i, "")}-dinh-dang.docx`;
