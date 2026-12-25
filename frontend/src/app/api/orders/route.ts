import { NextResponse } from "next/server";
import { isLive } from "@/lib/mock-config";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createOrderInDb,
  listOrdersFromDb,
  type CreateOrderFileInput,
} from "@/modules/orders/repositories/supabase";
import {
  MAX_FILE_SIZE_BYTES,
  MAX_ORDER_FILES,
  countRange,
  inferFileFormat,
  canAttachStoragePath,
} from "@/modules/orders/services";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

const ALLOWED_PAPER_SIZES = new Set(["A5", "A4", "A3", "A2", "A1", "A0", "custom"]);

interface RawFilePayload {
  sourceType?: unknown;
  originalName?: unknown;
  mimeType?: unknown;
  fileSizeBytes?: unknown;
  storageBucket?: unknown;
  storagePath?: unknown;
  externalUrl?: unknown;
  pageCount?: unknown;
  pageCountSource?: unknown;
  config?: {
    paperSize?: unknown;
    printSide?: unknown;
    colorMode?: unknown;
    paperType?: unknown;
    paperGsm?: unknown;
    pageRange?: unknown;
    pagesPerSheet?: unknown;
    selectedPageCount?: unknown;
    copies?: unknown;
    bindingType?: unknown;
    coverType?: unknown;
    finishingOptions?: unknown;
    unitPrice?: unknown;
    lineTotal?: unknown;
    note?: unknown;
  };
}

export async function GET(request: Request) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return json({ error: "Vui lòng đăng nhập." }, 401);

  const { data: role } = await db.rpc("current_role_code");
  const { data: accountId } = await db.rpc("current_account_id");
  if (!role || !accountId) return json({ error: "Tài khoản không hợp lệ." }, 403);

  const limitParam = Number(new URL(request.url).searchParams.get("limit") ?? 100);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.trunc(limitParam)), 200) : 100;

  try {
    const orders = await listOrdersFromDb(db, {
      limit,
      customerAccountId: role === "customer" ? (accountId as string) : undefined,
    });
    return json({ orders });
  } catch (e) {
    console.error("[GET /api/orders]", e);
    return json({ error: "Không tải được danh sách đơn hàng." }, 500);
  }
}

export async function POST(request: Request) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return json({ error: "Chưa cấu hình Supabase." }, 503);
  }

  const body = (await request.json().catch(() => null)) as {
    channel?: unknown;
    customerName?: unknown;
    phone?: unknown;
    email?: unknown;
    note?: unknown;
    dueAt?: unknown;
    isPriority?: unknown;
    totalAmount?: unknown;
    depositAmount?: unknown;
    copyrightAgreed?: unknown;
    files?: unknown;
  } | null;

  const channel = body?.channel === "counter" ? "counter" : "online";
  const customerName = typeof body?.customerName === "string" ? body.customerName.trim() : "";
  const phone = typeof body?.phone === "string" ? normalizeVietnamesePhone(body.phone) : null;
  const email = typeof body?.email === "string" && body.email.trim() ? body.email.trim() : null;
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim() : null;
  const dueAt = typeof body?.dueAt === "string" && body.dueAt.trim() ? body.dueAt.trim() : null;
  const rawFiles = Array.isArray(body?.files) ? (body.files as RawFilePayload[]) : [];

  if (channel === "online" && body?.copyrightAgreed !== true) {
    return json({ error: "Vui lòng cam kết về bản quyền tài liệu trước khi gửi đơn." }, 400);
  }
  if (customerName.length < 2) {
    return json({ error: "Vui lòng nhập họ tên khách hàng (tối thiểu 2 ký tự)." }, 400);
  }
  if (!phone) {
    return json({ error: "Số điện thoại Việt Nam chưa hợp lệ." }, 400);
  }
  if (rawFiles.length < 1 || rawFiles.length > MAX_ORDER_FILES) {
    return json({ error: `Đơn in cần từ 1 đến ${MAX_ORDER_FILES} tệp.` }, 400);
  }
  if (dueAt && Number.isNaN(Date.parse(dueAt))) {
    return json({ error: "Mốc giờ hẹn lấy không hợp lệ." }, 400);
  }

  const db = await createClient();
  const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));
  let role: string | null = null;
  let accountId: string | null = null;
  if (auth?.user) {
    const [rRes, aRes] = await Promise.all([
      db.rpc("current_role_code"),
      db.rpc("current_account_id"),
    ]);
    role = (rRes.data as string | null) ?? null;
    accountId = (aRes.data as string | null) ?? null;
  }

  if (channel === "counter" && role !== "staff" && role !== "admin") {
    return json({ error: "Chỉ nhân viên hoặc quản trị viên mới tạo được đơn tại quầy." }, 403);
  }

  const files: CreateOrderFileInput[] = [];
  for (const rf of rawFiles) {
    const originalName = typeof rf.originalName === "string" ? rf.originalName.trim() : "";
    if (!originalName) return json({ error: "Tên tệp không hợp lệ." }, 400);

    const sourceType = rf.sourceType === "external_link" ? "external_link" : "storage";
    const storagePath = typeof rf.storagePath === "string" ? rf.storagePath.trim() : "";
    const externalUrl = typeof rf.externalUrl === "string" ? rf.externalUrl.trim() : "";
    const fileSizeBytes =
      typeof rf.fileSizeBytes === "number" && Number.isFinite(rf.fileSizeBytes)
        ? Math.trunc(rf.fileSizeBytes)
        : null;

    if (sourceType === "storage") {
      if (!storagePath || !fileSizeBytes || fileSizeBytes <= 0 || fileSizeBytes > MAX_FILE_SIZE_BYTES) {
        return json({ error: `Thông tin tệp "${originalName}" không hợp lệ hoặc vượt quá 50 MB.` }, 400);
      }
      if (!canAttachStoragePath(storagePath, accountId)) {
        return json({ error: `Không nhận được tệp "${originalName}". Vui lòng tải tệp lên lại.` }, 400);
      }
    } else if (!/^https?:\/\//i.test(externalUrl)) {
      return json({ error: `Đường dẫn ngoài của tệp "${originalName}" không hợp lệ.` }, 400);
    }

    const pageCount = Math.max(1, Math.trunc(Number(rf.pageCount ?? 1) || 1));
    const cfg = rf.config ?? {};
    const pageRange =
      typeof cfg.pageRange === "string" && cfg.pageRange.trim() ? cfg.pageRange.trim() : "all";
    let selectedPages = Math.max(1, Math.trunc(Number(cfg.selectedPageCount ?? pageCount) || pageCount));
    if (pageRange !== "all") {
      const counted = countRange(pageRange, pageCount);
      if (counted === null) {
        return json({ error: `Khoảng trang "${pageRange}" của tệp "${originalName}" không hợp lệ.` }, 400);
      }
      selectedPages = counted;
    }

    const paperSizeRaw = typeof cfg.paperSize === "string" ? cfg.paperSize : "A4";
    const paperSize = ALLOWED_PAPER_SIZES.has(paperSizeRaw) ? paperSizeRaw : "custom";

    files.push({
      source_type: sourceType,
      original_name: originalName,
      file_format: inferFileFormat(originalName),
      mime_type: typeof rf.mimeType === "string" ? rf.mimeType : null,
      file_size_bytes: sourceType === "storage" ? fileSizeBytes : null,
      storage_bucket: sourceType === "storage" ? "print-files" : null,
      storage_path: sourceType === "storage" ? storagePath : null,
      external_url: sourceType === "external_link" ? externalUrl : null,
      page_count: pageCount,
      page_count_source:
        rf.pageCountSource === "manual_staff" || rf.pageCountSource === "customer_declared"
          ? rf.pageCountSource
          : "auto",
      config: {
        paper_size: paperSize,
        print_side: cfg.printSide === "single" ? "single" : "double",
        color_mode: cfg.colorMode === "color" ? "color" : "bw",
        paper_type: typeof cfg.paperType === "string" ? cfg.paperType : "normal",
        paper_gsm: Math.max(1, Math.trunc(Number(cfg.paperGsm ?? 70) || 70)),
        page_range: pageRange,
        pages_per_sheet: [1, 2, 4, 6, 8].includes(Number(cfg.pagesPerSheet))
          ? Number(cfg.pagesPerSheet)
          : 1,
        selected_page_count: selectedPages,
        copies: Math.max(1, Math.trunc(Number(cfg.copies ?? 1) || 1)),
        binding_type: typeof cfg.bindingType === "string" ? cfg.bindingType : "none",
        cover_type: typeof cfg.coverType === "string" ? cfg.coverType : "none",
        finishing_options:
          cfg.finishingOptions && typeof cfg.finishingOptions === "object"
            ? (cfg.finishingOptions as Record<string, unknown>)
            : {},
        unit_price: Math.max(0, Math.round(Number(cfg.unitPrice ?? 0) || 0)),
        line_total: Math.max(0, Math.round(Number(cfg.lineTotal ?? 0) || 0)),
        note: typeof cfg.note === "string" ? cfg.note.trim() : null,
      },
    });
  }

  const totalAmount = Math.max(0, Math.round(Number(body?.totalAmount ?? 0) || 0));
  const rawDeposit = Math.max(0, Math.round(Number(body?.depositAmount ?? 0) || 0));
  const depositRequired = Math.min(rawDeposit, totalAmount);

  const admin = createAdminClient();
  let customerId: string | null = null;
  if (channel === "online" && role === "customer" && accountId) {
    const { data: ownCustomer } = await admin
      .from("customers")
      .select("id")
      .eq("account_id", accountId)
      .maybeSingle();
    customerId = ownCustomer?.id ?? null;
  }

  try {
    const created = await createOrderInDb(admin, {
      channel,
      customer_id: customerId,
      created_by: accountId,
      customer_name: customerName,
      phone,
      email,
      note,
      due_at: dueAt,
      is_priority: body?.isPriority === true,
      total_amount: totalAmount,
      deposit_required: depositRequired,
      // Khách online không được tự đánh dấu đã xác nhận cọc
      deposit_state:
        depositRequired === 0
          ? "none"
          : channel === "counter"
            ? "confirmed"
            : "unpaid",
      change_source:
        role === "admin" ? "admin" : role === "staff" ? "staff" : "customer",
      files,
    }, body?.copyrightAgreed === true);
    return json({ order: created }, 201);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Không tạo được đơn hàng.";
    console.error("[POST /api/orders]", e);
    return json({ error: msg }, 400);
  }
}
