import { roundCash } from "@/lib/format";
import { NextResponse } from "next/server";
import { dbErrorMessage } from "@/lib/action-result";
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
  isAllowedDocumentLink,
  isUnsafeFileName,
  canAttachStoragePath,
} from "@/modules/orders/services";
import { inspectStoredFile } from "@/modules/orders/services/stored-file";
import { loadDepositPolicy } from "@/modules/pricing/repositories/policy-repository";
import { recordPaymentInDb } from "@/modules/pricing/repositories/supabase";
import { needsPrepay } from "@/modules/pricing/services/quote-rules";
import {
  PriceConfigUnavailableError,
  loadActivePriceConfig,
} from "@/modules/pricing/repositories/active-price";
import {
  OrderPricingValidationError,
  SUPPORTED_BINDING_TYPES,
  SUPPORTED_COVER_TYPES,
  SUPPORTED_PAPER_SIZES,
  SUPPORTED_PAPER_TYPES,
  priceOrder,
  type OrderFilePricingInput,
  type OrderSizeKey,
} from "@/modules/pricing/services/order-pricing";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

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

  const params = new URL(request.url).searchParams;
  const limitParam = Number(params.get("limit") ?? 100);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.trunc(limitParam)), 200) : 100;

  try {
    const orders = await listOrdersFromDb(db, {
      limit,
      activeOnly: params.get("active") === "1",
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
  // Cho lệch vài phút giữa đồng hồ của khách và server
  if (dueAt && Date.parse(dueAt) < Date.now() - 5 * 60_000) {
    return json({ error: "Giờ hẹn lấy đã qua. Vui lòng chọn giờ khác." }, 400);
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
  if (channel === "counter") {
    const { data: allowed } = await db.rpc("has_permission", { p_code: "orders.create" });
    if (allowed !== true) return json({ error: "Tài khoản của bạn chưa được cấp quyền tạo đơn tại quầy." }, 403);
  }

  const admin = createAdminClient();

  const files: CreateOrderFileInput[] = [];
  const pricingInputs: OrderFilePricingInput[] = [];
  for (const rf of rawFiles) {
    const originalName = typeof rf.originalName === "string" ? rf.originalName.trim() : "";
    if (!originalName || isUnsafeFileName(originalName)) {
      return json({ error: "Tên hoặc định dạng tệp không hợp lệ." }, 400);
    }

    const sourceType = rf.sourceType === "external_link" ? "external_link" : "storage";
    const storagePath = typeof rf.storagePath === "string" ? rf.storagePath.trim() : "";
    const externalUrl = typeof rf.externalUrl === "string" ? rf.externalUrl.trim() : "";
    let fileSizeBytes =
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
    } else if (!isAllowedDocumentLink(externalUrl)) {
      return json({ error: `Link của tệp "${originalName}" không hợp lệ. Chỉ nhận link https của Google Drive hoặc OneDrive.` }, 400);
    }

    let pageCount = Math.max(1, Math.trunc(Number(rf.pageCount ?? 1) || 1));
    const staffCount = channel === "counter" && rf.pageCountSource === "manual_staff";
    let pageCountSource: CreateOrderFileInput["page_count_source"] = staffCount ? "manual_staff" : "customer_declared";
    if (sourceType === "storage") {
      // Dung lượng và số trang lấy từ tệp đã lưu, không tin số trình duyệt gửi
      const stored = await inspectStoredFile(admin, storagePath, originalName);
      if (!stored || stored.sizeBytes <= 0 || stored.sizeBytes > MAX_FILE_SIZE_BYTES) {
        return json({ error: `Không đọc được tệp "${originalName}". Vui lòng tải tệp lên lại.` }, 400);
      }
      fileSizeBytes = stored.sizeBytes;
      if (stored.pages && !staffCount) {
        pageCount = stored.pages;
        pageCountSource = "auto";
      }
    }
    const cfg = rf.config ?? {};
    const pageRange =
      typeof cfg.pageRange === "string" && cfg.pageRange.trim() ? cfg.pageRange.trim() : "all";
    // Không tin selectedPageCount từ trình duyệt (#213): "all" lấy đúng pageCount, khoảng trang tự đếm lại
    let selectedPages = pageCount;
    if (pageRange !== "all") {
      const counted = countRange(pageRange, pageCount);
      if (counted === null) {
        return json({ error: `Khoảng trang "${pageRange}" của tệp "${originalName}" không hợp lệ.` }, 400);
      }
      selectedPages = counted;
    }

    const paperSizeRaw = cfg.paperSize;
    let paperSize: OrderSizeKey = "A4";
    if (paperSizeRaw !== undefined && paperSizeRaw !== null) {
      if (typeof paperSizeRaw !== "string" || !SUPPORTED_PAPER_SIZES.has(paperSizeRaw as OrderSizeKey)) {
        return json(
          { error: `Khổ giấy "${String(paperSizeRaw)}" không có trong bảng giá hiện hành (chỉ hỗ trợ A4, A3).` },
          400,
        );
      }
      paperSize = paperSizeRaw as OrderSizeKey;
    }
    const printSide = cfg.printSide === "single" ? "single" : "double";
    const colorMode = cfg.colorMode === "color" ? "color" : "bw";
    const paperTypeRaw = cfg.paperType;
    let paperType = "normal";
    if (paperTypeRaw !== undefined && paperTypeRaw !== null) {
      if (typeof paperTypeRaw !== "string" || !SUPPORTED_PAPER_TYPES.has(paperTypeRaw)) {
        return json(
          { error: `Loại giấy "${String(paperTypeRaw)}" không có trong bảng giá hiện hành.` },
          400,
        );
      }
      paperType = paperTypeRaw;
    }
    const paperGsm = Math.max(1, Math.trunc(Number(cfg.paperGsm ?? 70) || 70));
    const copies = cfg.copies === undefined || cfg.copies === null ? 1 : Number(cfg.copies);
    if (!Number.isInteger(copies) || copies < 1 || copies > 10_000) {
      return json({ error: `Số bản in của tệp "${originalName}" phải là số nguyên từ 1 đến 10.000.` }, 400);
    }
    const bindingTypeRaw = cfg.bindingType;
    let bindingType = "none";
    if (bindingTypeRaw !== undefined && bindingTypeRaw !== null) {
      if (typeof bindingTypeRaw !== "string" || !SUPPORTED_BINDING_TYPES.has(bindingTypeRaw)) {
        return json(
          { error: `Kiểu đóng gáy "${String(bindingTypeRaw)}" không có trong bảng giá hiện hành.` },
          400,
        );
      }
      bindingType = bindingTypeRaw;
    }
    const coverTypeRaw = cfg.coverType;
    let coverType = "none";
    if (coverTypeRaw !== undefined && coverTypeRaw !== null) {
      if (typeof coverTypeRaw !== "string" || !SUPPORTED_COVER_TYPES.has(coverTypeRaw)) {
        return json(
          { error: `Loại bìa "${String(coverTypeRaw)}" không có trong bảng giá hiện hành.` },
          400,
        );
      }
      coverType = coverTypeRaw;
    }
    const finishingOptions =
      cfg.finishingOptions && typeof cfg.finishingOptions === "object" && !Array.isArray(cfg.finishingOptions)
        ? (cfg.finishingOptions as Record<string, unknown>)
        : {};

    pricingInputs.push({
      paperSize,
      printSide,
      colorMode,
      paperType,
      paperGsm,
      selectedPages,
      copies,
      bindingType,
      coverType,
      finishingOptions,
    });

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
      page_count_source: pageCountSource,
      config: {
        paper_size: paperSize,
        print_side: printSide,
        color_mode: colorMode,
        paper_type: paperType,
        paper_gsm: paperGsm,
        page_range: pageRange,
        pages_per_sheet: [1, 2, 4, 6, 8].includes(Number(cfg.pagesPerSheet))
          ? Number(cfg.pagesPerSheet)
          : 1,
        selected_page_count: selectedPages,
        copies,
        binding_type: bindingType,
        cover_type: coverType,
        finishing_options: finishingOptions,
        // Sẽ ghi đè bằng giá tính phía server ngay bên dưới
        unit_price: 0,
        line_total: 0,
        note: typeof cfg.note === "string" ? cfg.note.trim() : null,
      },
    });
  }

  const isStaff = role === "staff" || role === "admin";
  let customerId: string | null = null;
  let prepayRequired = false;

  let priced: ReturnType<typeof priceOrder>;
  try {
    const ownAccount = channel === "online" && role === "customer" && accountId;
    const customers = admin.from("customers").select("id, no_show_count, is_prepay_required");
    const [priceConfig, policy, customerRes] = await Promise.all([
      loadActivePriceConfig(admin),
      loadDepositPolicy(admin),
      ownAccount ? customers.eq("account_id", accountId) : customers.eq("phone", phone),
    ]);
    if (customerRes.error) throw customerRes.error;
    if (ownAccount) customerId = customerRes.data[0]?.id ?? null;
    prepayRequired = customerRes.data.some((c) => needsPrepay(c, policy));

    // Server tự tính lại toàn bộ đơn giá, thành tiền, tổng tiền, tiền cọc và chuẩn hóa gia công (#213)
    priced = priceOrder(priceConfig, pricingInputs, { prepayRequired, policy });
  } catch (e) {
    if (e instanceof PriceConfigUnavailableError) {
      return json({ error: e.message }, 503);
    }
    if (e instanceof OrderPricingValidationError) {
      return json({ error: e.message }, 400);
    }
    throw e;
  }

  files.forEach((file, i) => {
    file.config.unit_price = priced.files[i].unitPrice;
    file.config.line_total = priced.files[i].lineTotal;
    file.config.binding_type = priced.files[i].canonicalFinishing.bindingType;
    file.config.cover_type = priced.files[i].canonicalFinishing.coverType;
    file.config.finishing_options = priced.files[i].canonicalFinishing.finishingOptions;
  });

  const totalAmount = priced.totalAmount;
  const rawCounterDeposit = Math.max(0, Math.round(Number(body?.depositAmount ?? 0) || 0));
  const depositRequired =
    channel === "counter" && isStaff
      // Thu trước bằng tiền mặt nên làm tròn ở đây, để số ghi trên đơn khớp số ghi vào sổ thu
      ? Math.min(roundCash(rawCounterDeposit), totalAmount)
      : priced.depositRequired;

  if (channel === "counter" && prepayRequired && depositRequired < totalAmount) {
    return json({
      error: `Khách đã nhiều lần không đến nhận đơn nên phải trả trước toàn bộ. Hãy thu đủ ${totalAmount.toLocaleString("vi-VN")}đ rồi tạo đơn.`,
    }, 400);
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
      is_priority: isStaff && body?.isPriority === true,
      total_amount: totalAmount,
      deposit_required: depositRequired,
      // Chỉ khoản thu ghi trong payments mới xác nhận được cọc
      deposit_state: depositRequired === 0 ? "none" : "unpaid",
      change_source:
        role === "admin" ? "admin" : role === "staff" ? "staff" : "customer",
      files,
    }, body?.copyrightAgreed === true);
    if (channel === "counter" && depositRequired > 0 && accountId) {
      try {
        await recordPaymentInDb(db, {
          orderId: created.id,
          kind: depositRequired >= totalAmount ? "full" : "deposit",
          method: "cash",
          amount: depositRequired,
          note: "Thu trước khi tạo đơn tại quầy",
          actorId: accountId,
        });
      } catch (e) {
        console.error("[POST /api/orders] deposit", e);
        return json({
          order: created,
          warning: `Đã tạo đơn nhưng chưa ghi được khoản thu trước: ${dbErrorMessage(e, "lỗi kết nối")} Hãy thu lại ở mục Thanh toán.`,
        }, 201);
      }
    }
    return json({ order: created, guest: !accountId }, 201);
  } catch (e) {
    console.error("[POST /api/orders]", e);
    return json({ error: dbErrorMessage(e, "Không tạo được đơn hàng. Vui lòng thử lại.") }, 400);
  }
}
