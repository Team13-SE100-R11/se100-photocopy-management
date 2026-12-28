import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { claimAiTurn } from "@/modules/formatting/repositories/claim-ai-turn";
import { finishFormatRequest } from "@/modules/formatting/repositories/format-usage";
import { aiConfig } from "@/modules/formatting/services/agent-client";
import { runFix } from "@/modules/formatting/services/fix-ai";
import { parseFixRequest } from "@/modules/formatting/services/fix-types";
import { REVIEW_LIMITS } from "@/modules/formatting/services/review-limits";

export const maxDuration = 200;

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const config = aiConfig();
  if (!config) return json({ error: "AI chưa được bật." }, 503);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !/\.docx$/i.test(file.name)) return json({ error: "Thiếu tệp .docx." }, 400);
  if (file.size > REVIEW_LIMITS.fixMb * 1024 * 1024) return json({ error: `AI chỉ sửa tệp tối đa ${REVIEW_LIMITS.fixMb} MB.` }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(String(form?.get("request")));
  } catch {
    // parseFixRequest báo lỗi chung
  }
  const input = parseFixRequest(body);
  if (typeof input === "string") return json({ error: input }, 400);

  const turn = await claimAiTurn();
  if ("error" in turn) return json({ error: turn.error }, turn.status);

  const client = new Anthropic({ apiKey: config.apiKey, maxRetries: 0 });
  const result = await runFix(new Uint8Array(await file.arrayBuffer()), input, client, config.model);
  if (turn.claimId) await finishFormatRequest(turn.claimId, result.ok ? "ok" : result.reason, result.usage);
  console.info("[format/fix]", result.ok ? "ok" : result.reason, JSON.stringify(result.usage));
  if (!result.ok) return json({ error: "AI chưa sửa được tệp này. Tệp gốc vẫn giữ nguyên." }, 502);
  return json({ file: Buffer.from(result.file).toString("base64"), summary: result.summary, changes: result.changes });
}
