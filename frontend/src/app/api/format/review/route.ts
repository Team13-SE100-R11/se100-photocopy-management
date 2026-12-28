import { NextResponse } from "next/server";
import { claimAiTurn } from "@/modules/formatting/repositories/claim-ai-turn";
import { finishFormatRequest } from "@/modules/formatting/repositories/format-usage";
import { aiConfig, createModelClient } from "@/modules/formatting/services/agent-client";
import { runReview } from "@/modules/formatting/services/review-ai";
import { parseReviewRequest } from "@/modules/formatting/services/review-types";

export const maxDuration = 60;

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const config = aiConfig();
  if (!config) return json({ error: "AI chưa được bật. Báo cáo theo mẫu vẫn dùng được." }, 503);

  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > 200_000) return json({ error: "Tài liệu quá dài." }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // parseReviewRequest báo lỗi chung
  }
  const input = parseReviewRequest(body);
  if (typeof input === "string") return json({ error: input }, 400);

  const turn = await claimAiTurn();
  if ("error" in turn) return json({ error: turn.error }, turn.status);
  const { claimId } = turn;

  const client = createModelClient(config.apiKey);
  const result = await runReview(input, client, config.model);
  if (claimId) await finishFormatRequest(claimId, result.ok ? "ok" : result.reason, result.usage);
  // Không ghi nội dung tài liệu vào log, chỉ ghi số liệu
  console.info("[format/review]", result.ok ? "ok" : result.reason, JSON.stringify(result.usage));
  if (!result.ok) return json({ error: "AI chưa trả lời được. Báo cáo theo mẫu vẫn dùng được." }, 502);
  return json({ rules: result.rules, headings: result.headings });
}
