import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { claimFormatRequest } from "./format-usage";

const QUOTA_MESSAGE = {
  hour: "Bạn đã nhờ AI 5 lần trong một giờ. Vui lòng thử lại sau.",
  day: "Bạn đã dùng hết 20 lượt AI của hôm nay.",
  busy: "AI đang xử lý yêu cầu trước của bạn. Vui lòng đợi một chút.",
} as const;

// TẠM TẮT giới hạn 5 lượt/giờ, 20 lượt/ngày để thử. Đổi lại thành true trước khi mở cho khách.
const QUOTA_ON: boolean = false;

/** Kiểm đăng nhập và giữ một lượt dùng AI. */
export async function claimAiTurn(): Promise<{ claimId: string | null } | { error: string; status: number }> {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return { error: "Bạn cần đăng nhập để nhờ AI.", status: 401 };
  // Đăng nhập mẫu ở máy không có tài khoản trong database nên không đếm lượt
  if (!QUOTA_ON || (!AUTH_ENABLED && !process.env.VERCEL)) return { claimId: null };
  try {
    const claim = await claimFormatRequest(user.id);
    if (claim.status !== "ok") return { error: QUOTA_MESSAGE[claim.status], status: 429 };
    return { claimId: claim.id };
  } catch (e) {
    console.error("[format]", e instanceof Error ? e.message : "lỗi đếm lượt");
    return { error: "Không đếm được lượt dùng AI. Vui lòng thử lại sau.", status: 503 };
  }
}
