import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { claimAiTurn } from "@/modules/formatting/repositories/claim-ai-turn";
import { finishFormatRequest } from "@/modules/formatting/repositories/format-usage";
import { aiConfig } from "@/modules/formatting/services/agent-client";
import { runPdf } from "@/modules/formatting/services/pdf-ai";
import { REVIEW_LIMITS } from "@/modules/formatting/services/review-limits";

export const maxDuration = 120;

// Vercel chỉ trả được khoảng 4,5 MB
const MAX_PDF_BYTES = 4 * 1024 * 1024;

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const config = aiConfig();
  if (!config) return json({ error: "AI chưa được bật." }, 503);

  const form = await request.formData().catch(() => null);
  if (form?.get("consent") !== "true") return json({ error: "Bạn cần đồng ý gửi tệp cho dịch vụ AI." }, 400);
  const file = form.get("file");
  if (!(file instanceof File) || !/\.docx$/i.test(file.name)) return json({ error: "Thiếu tệp .docx." }, 400);
  if (file.size > REVIEW_LIMITS.fixMb * 1024 * 1024) return json({ error: `Chỉ xuất PDF cho tệp tối đa ${REVIEW_LIMITS.fixMb} MB.` }, 413);

  const turn = await claimAiTurn();
  if ("error" in turn) return json({ error: turn.error }, turn.status);

  const client = new Anthropic({ apiKey: config.apiKey, maxRetries: 0 });
  const result = await runPdf(new Uint8Array(await file.arrayBuffer()), client, config.model);
  if (turn.claimId) await finishFormatRequest(turn.claimId, result.ok ? "ok" : result.reason, result.usage);
  console.info("[format/pdf]", result.ok ? "ok" : result.reason, JSON.stringify(result.usage));
  if (!result.ok) return json({ error: "Chưa xuất được PDF. Bạn có thể mở tệp Word và lưu thành PDF." }, 502);
  if (result.pdf.length > MAX_PDF_BYTES) return json({ error: "PDF quá lớn để tải về. Hãy mở tệp Word và lưu thành PDF." }, 413);
  return new NextResponse(Buffer.from(result.pdf), { headers: { "content-type": "application/pdf", "cache-control": "no-store" } });
}
