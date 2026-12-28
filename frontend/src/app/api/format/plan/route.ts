import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { claimFormatRequest, finishFormatRequest } from "@/modules/formatting/repositories/format-usage";
import { runFormatAgent } from "@/modules/formatting/services/agent";
import { aiConfig, createModelClient } from "@/modules/formatting/services/agent-client";
import { PLAN_LIMITS, parsePlanRequest } from "@/modules/formatting/services/plan-request";
import { planWithoutAi } from "@/modules/formatting/services/guess-styles";

/** Dài hơn hạn 60 giây của vòng lặp AI để còn kịp trả lời khách */
export const maxDuration = 90;

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

const QUOTA_MESSAGE = {
  hour: "Bạn đã dùng trợ lý định dạng 5 lần trong một giờ. Vui lòng thử lại sau.",
  day: "Bạn đã dùng hết 20 lần định dạng của hôm nay. Vui lòng quay lại ngày mai.",
  busy: "Trợ lý đang xử lý yêu cầu trước của bạn. Vui lòng đợi một chút.",
} as const;

export async function POST(request: Request) {
  const config = aiConfig();
  const onVercel = Boolean(process.env.VERCEL);
  if (!config && onVercel) return json({ error: "Trợ lý định dạng chưa được bật." }, 503);

  const user = await getCurrentUser().catch(() => null);
  if (!user) return json({ error: "Bạn cần đăng nhập để dùng trợ lý định dạng." }, 401);

  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw) > PLAN_LIMITS.bodyBytes) return json({ error: "Tài liệu quá dài, trợ lý chưa xử lý được." }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // parsePlanRequest báo lỗi chung
  }
  const input = parsePlanRequest(body);
  if (typeof input === "string") return json({ error: input }, 400);

  // Chạy ở máy khi chưa có key: trả kế hoạch lấy từ mẫu để làm giao diện
  if (!config) return json({ ...planWithoutAi(input.preset, input.outline), source: "preset" });

  // Đăng nhập mẫu ở máy không có tài khoản trong database nên không đếm lượt
  let claimId: string | null = null;
  if (AUTH_ENABLED || onVercel) {
    try {
      const claim = await claimFormatRequest(user.id);
      if (claim.status !== "ok") return json({ error: QUOTA_MESSAGE[claim.status] }, 429);
      claimId = claim.id;
    } catch (e) {
      console.error("[format/plan]", e instanceof Error ? e.message : "lỗi đếm lượt");
      return json({ error: "Trợ lý định dạng đang gặp lỗi. Vui lòng thử lại sau." }, 503);
    }
  }

  const result = await runFormatAgent(input, createModelClient(config.apiKey), config.model);
  if (claimId) await finishFormatRequest(claimId, result.ok ? "ok" : result.reason, result.usage);
  if (result.ok) return json({ ...result.plan, source: "ai" });

  // Không ghi nội dung tài liệu vào log, chỉ ghi mã lỗi và số liệu
  console.error("[format/plan]", result.reason, result.status ?? "", JSON.stringify(result.usage));
  const fallback = planWithoutAi(input.preset, input.outline);
  return json({
    ...fallback,
    summary: `Trợ lý AI chưa trả lời được. Dưới đây là đề xuất lấy từ mẫu ${input.preset.name.toLowerCase()}, chưa xét yêu cầu thêm của bạn.`,
    source: "preset",
  });
}
