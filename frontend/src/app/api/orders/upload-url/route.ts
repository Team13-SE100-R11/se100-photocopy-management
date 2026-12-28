import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { createClient } from "@/lib/supabase/server";
import { createPrintFileSignedUpload } from "@/modules/orders/repositories/supabase";
import { validateUploadRequest } from "@/modules/orders/services";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return json({ error: "Chưa cấu hình Supabase Storage." }, 503);
  }

  const body = (await request.json().catch(() => null)) as {
    fileName?: unknown;
    mimeType?: unknown;
    sizeBytes?: unknown;
    existingFileCount?: unknown;
  } | null;

  const fileName = typeof body?.fileName === "string" ? body.fileName : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType : undefined;
  const sizeBytes = typeof body?.sizeBytes === "number" ? body.sizeBytes : NaN;
  const existingFileCount =
    typeof body?.existingFileCount === "number" ? body.existingFileCount : undefined;

  const invalid = validateUploadRequest({ fileName, mimeType, sizeBytes, existingFileCount });
  if (invalid) return json({ error: invalid }, 400);

  try {
    // Cùng cách xác định tài khoản như POST /api/orders, nếu không tệp vừa tải sẽ bị từ chối khi tạo đơn
    const db = await createClient();
    const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));
    const accountId = auth?.user ? ((await db.rpc("current_account_id")).data as string | null) : null;
    const ownerFolder = accountId ? `customers/${accountId}` : "guests";
    const result = await createPrintFileSignedUpload({
      fileName,
      mimeType,
      sizeBytes,
      existingFileCount,
      ownerFolder,
    });
    return json(result, 200);
  } catch (e) {
    console.error("[api/orders/upload-url]", e);
    return json({ error: "Không tạo được đường dẫn tải tệp lên." }, 500);
  }
}
