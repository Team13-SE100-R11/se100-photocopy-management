// Bộ xử lý tạm bằng dữ liệu mẫu, đúng chữ ký ở #253. #254 thay readDocx/applyOps, #255 thêm API.
import JSZip from "jszip";
import { isLive } from "@/lib/mock-config";
import type { DocOutline, FormatOp, FormatPlan } from "../types";
import { getPreset, presetPlan, type PresetId } from "./presets";

export const MAX_DOCX_MB = 50;

/** Khi còn dùng bộ xử lý mẫu thì tệp tải về chưa được chỉnh, giao diện phải nói rõ */
export const SAMPLE_ENGINE = true;

/** Chạy dữ liệu thật mà chưa có bộ đọc tệp thật thì coi như tính năng chưa bật */
export const formattingEnabled = () => !(SAMPLE_ENGINE && isLive("formatting"));

export class FormatError extends Error {
  constructor(message: string, readonly code: "invalid" | "disabled" | "login" | "failed" = "failed") {
    super(message);
  }
}

/** Kiểm tra trước khi đọc: trả về câu báo lỗi, hoặc null nếu dùng được */
export function checkDocxFile(file: { name: string; size: number }): string | null {
  if (!/\.docx$/i.test(file.name)) return "Chỉ nhận tệp Word đuôi .docx. Tệp .doc hãy mở bằng Word rồi lưu lại thành .docx.";
  if (file.size === 0) return "Tệp đang trống.";
  if (file.size > MAX_DOCX_MB * 1024 * 1024) return `Tệp lớn hơn ${MAX_DOCX_MB} MB.`;
  return null;
}

const sampleOutline: DocOutline = {
  page: { widthCm: 21.6, heightCm: 27.9, marginsCm: { top: 2.54, bottom: 2.54, left: 2.54, right: 2.54 } },
  paragraphs: [
    { id: 1, text: "CHƯƠNG 1. TỔNG QUAN", style: "Normal", inTable: false },
    { id: 2, text: "Đề tài khảo sát quy trình nhận và xử lý đơn in tại một tiệm photocopy gần trường đại học.", style: "Normal", inTable: false },
    { id: 3, text: "1.1. Lý do chọn đề tài", style: "Normal", inTable: false },
  ],
};

export async function readDocx(file: Blob): Promise<DocOutline> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new FormatError("Không mở được tệp. Tệp có thể bị hỏng hoặc đang đặt mật khẩu.", "invalid");
  }
  if (!zip.file("word/document.xml")) throw new FormatError("Tệp này không phải tài liệu Word.", "invalid");
  return structuredClone(sampleOutline);
}

/** Bản mẫu trả về bản sao nguyên vẹn của tệp gốc */
export async function applyOps(file: Blob, ops: FormatOp[]): Promise<Blob> {
  if (!ops.length) throw new FormatError("Hãy chọn ít nhất một thay đổi.", "invalid");
  return file.slice(0, file.size, file.type);
}

export async function requestPlan(input: { outline: DocOutline; presetId: PresetId; note: string }): Promise<FormatPlan> {
  const preset = getPreset(input.presetId);
  if (!preset) throw new FormatError("Mẫu định dạng không tồn tại.", "invalid");

  if (!isLive("formatting")) {
    const plan = presetPlan(preset);
    plan.ops.splice(2, 0, {
      op: { type: "setStyle", paragraphIds: [1], style: "heading1" },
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
