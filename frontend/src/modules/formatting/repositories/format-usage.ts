import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AgentUsage } from "../services/agent";

export type ClaimResult = { status: "ok"; id: string } | { status: "hour" | "day" | "busy" };

/** Giữ một lượt dùng trước khi gọi AI. Đếm trong database vì mỗi lần gọi trên Vercel có thể chạy ở máy khác nhau. */
export async function claimFormatRequest(accountId: string): Promise<ClaimResult> {
  const { data, error } = await createAdminClient().rpc("claim_format_request", { p_account: accountId });
  if (error) throw new Error(`claim_format_request: ${error.code}`);
  const result = data as { status?: string; id?: string } | null;
  if (result?.status === "ok" && result.id) return { status: "ok", id: result.id };
  if (result?.status === "hour" || result?.status === "day" || result?.status === "busy") return { status: result.status };
  throw new Error("claim_format_request: kết quả lạ");
}

/** Chỉ ghi số liệu, không ghi nội dung tài liệu hay yêu cầu của khách. */
export async function finishFormatRequest(id: string, outcome: string, usage: AgentUsage): Promise<void> {
  const { error } = await createAdminClient().rpc("finish_format_request", {
    p_id: id,
    p_outcome: outcome,
    p_input_tokens: usage.inputTokens,
    p_output_tokens: usage.outputTokens,
  });
  if (error) console.error("[format/plan] không ghi được kết quả lượt dùng", error.code);
}
