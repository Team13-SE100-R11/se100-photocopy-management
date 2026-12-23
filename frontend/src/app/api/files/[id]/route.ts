import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import { getPrintFileUrl } from "@/modules/orders/repositories/supabase";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const text = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Mở tệp in: chuyển tới link có hạn 5 phút, chỉ khi người gọi có quyền đọc tệp */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isLive("orders")) return text("Phân hệ đơn hàng chưa bật kết nối Supabase.", 503);
  if (!UUID.test(id)) return text("Không tìm thấy tệp.", 404);
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return text("Vui lòng đăng nhập để mở tệp.", 401);
  try {
    const url = await getPrintFileUrl(db, id);
    if (!url) return text("Không tìm thấy tệp.", 404);
    const res = NextResponse.redirect(url, 302);
    res.headers.set("cache-control", "no-store");
    return res;
  } catch (e) {
    console.error("[GET /api/files/[id]]", e);
    return text("Không mở được tệp. Vui lòng thử lại.", 500);
  }
}
