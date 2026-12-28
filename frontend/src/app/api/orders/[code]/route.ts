import { NextResponse } from "next/server";
import { dbErrorMessage } from "@/lib/action-result";
import { isLive } from "@/lib/mock-config";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getOrderByCodeFromDb,
  transitionOrderInDb,
} from "@/modules/orders/repositories/supabase";
import { LOOKUP_LIMITED, lookupOrderLimited } from "@/modules/orders/repositories/lookup";
import { countRange } from "@/modules/orders/services";
import { loadDepositPolicy } from "@/modules/pricing/repositories/policy-repository";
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
  sanitizeCustomerUpdatePatch,
} from "@/modules/pricing/services/order-pricing";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

const ALLOWED_ACTIONS = new Set([
  "update_config",
  "pause",
  "resume",
  "cancel",
  "confirm",
  "report_deposit",
]);

const ALLOWED_PAPER_SIZES = new Set<string>(SUPPORTED_PAPER_SIZES);
const ALLOWED_PRINT_SIDES = new Set(["single", "double"]);
const ALLOWED_COLOR_MODES = new Set(["bw", "color"]);
const ALLOWED_PAPER_TYPES = SUPPORTED_PAPER_TYPES;
const ALLOWED_BINDING_TYPES = SUPPORTED_BINDING_TYPES;
const ALLOWED_COVER_TYPES = SUPPORTED_COVER_TYPES;

interface ExistingOrderConfigRow {
  id: string;
  paper_size: string;
  print_side: string;
  color_mode: string;
  paper_type: string;
  paper_gsm: number;
  page_range: string;
  selected_page_count: number;
  copies: number;
  binding_type: string;
  cover_type: string;
  finishing_options: Record<string, unknown> | null;
}

interface ExistingOrderForReprice {
  id: string;
  order_code: string;
  status: string;
  version: number;
  customers:
    | { no_show_count?: number | null; is_prepay_required?: boolean | null }
    | { no_show_count?: number | null; is_prepay_required?: boolean | null }[]
    | null;
  print_files: {
    id: string;
    page_count: number | null;
    print_configs: ExistingOrderConfigRow[];
  }[];
}

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  const { code } = await context.params;
  const db = await createClient();
  const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));

  if (auth?.user) {
    try {
      const order = await getOrderByCodeFromDb(db, code);
      if (!order) return json({ error: "Không tìm thấy đơn hàng." }, 404);
      return json({ order });
    } catch (e) {
      console.error("[GET /api/orders/[code]]", e);
      return json({ error: "Không tải được đơn hàng." }, 500);
    }
  }

  const phone = new URL(request.url).searchParams.get("phone") ?? "";
  if (!normalizeVietnamesePhone(phone)) {
    return json({ error: "Vui lòng đăng nhập hoặc cung cấp số điện thoại đặt đơn." }, 401);
  }

  try {
    const order = await lookupOrderLimited(request, code, phone);
    if (order === "limited") return json({ error: LOOKUP_LIMITED }, 429);
    if (!order) return json({ error: "Không tìm thấy đơn hàng khớp thông tin." }, 404);
    return json({ order });
  } catch (e) {
    console.error("[GET /api/orders/[code] guest]", e);
    return json({ error: "Không tra cứu được đơn hàng." }, 500);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  if (!isLive("orders")) {
    return json({ error: "Phân hệ đơn hàng chưa bật kết nối Supabase." }, 503);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return json({ error: "Chưa cấu hình Supabase." }, 503);
  }

  const { code } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    expectedVersion?: unknown;
    reason?: unknown;
    phone?: unknown;
    patch?: unknown;
  } | null;

  const action = typeof body?.action === "string" ? body.action : "";
  if (!ALLOWED_ACTIONS.has(action)) {
    return json({ error: "Thao tác không hợp lệ." }, 400);
  }
  const expectedVersion =
    typeof body?.expectedVersion === "number" ? Math.trunc(body.expectedVersion) : null;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : null;
  const patch =
    body?.patch && typeof body.patch === "object"
      ? (body.patch as Record<string, unknown>)
      : null;

  const db = await createClient();
  const { data: auth } = await db.auth.getUser().catch(() => ({ data: { user: null } }));

  try {
    if (auth?.user) {
      const [rRes, aRes] = await Promise.all([
        db.rpc("current_role_code"),
        db.rpc("current_account_id"),
      ]);
      const role = rRes.data as "admin" | "staff" | "customer" | null;
      const accountId = aRes.data as string | null;
      if (!role || !accountId) return json({ error: "Tài khoản không hợp lệ." }, 403);

      if (role === "customer" && action === "update_config") {
        const { hasSpecChanges, sanitizedTopPatch, configSpecPatches } =
          sanitizeCustomerUpdatePatch(patch);

        // Khách gửi trường tiền mà không đổi thông số in: bỏ qua trường tiền, giữ nguyên giá cũ (#212)
        if (!hasSpecChanges) {
          const order = await transitionOrderInDb(db, {
            orderCode: code,
            action: "update_config",
            expectedVersion,
            reason,
            actorId: accountId,
            changeSource: "customer",
            patch: sanitizedTopPatch,
          });
          return json({ order });
        }

        // Khách đổi thông số in: đọc đơn bằng RLS của khách, xác thực rồi tính lại giá phía server
        const cleanCode = code.trim().toUpperCase().replace(/^#/, "");
        const { data: rawExisting, error: fetchErr } = await db
          .from("print_orders")
          .select(`
            id, order_code, status, version,
            customers ( no_show_count, is_prepay_required ),
            print_files (
              id, page_count,
              print_configs (
                id, paper_size, print_side, color_mode, paper_type, paper_gsm,
                page_range, selected_page_count, copies, binding_type, cover_type,
                finishing_options
              )
            )
          `)
          .eq("order_code", cleanCode)
          .maybeSingle();

        if (fetchErr) throw fetchErr;
        if (!rawExisting) {
          return json({ error: "Không tìm thấy đơn hàng." }, 404);
        }

        const existing = rawExisting as unknown as ExistingOrderForReprice;
        if (existing.status !== "pending" && existing.status !== "quoted") {
          return json(
            { error: "Chỉ được sửa cấu hình khi đơn ở trạng thái chờ kiểm tra hoặc đã báo giá." },
            400,
          );
        }

        const configMap = new Map<string, { filePageCount: number; cfg: ExistingOrderConfigRow }>();
        const allConfigs: { filePageCount: number; cfg: ExistingOrderConfigRow }[] = [];
        for (const f of existing.print_files ?? []) {
          const filePageCount = Math.max(1, f.page_count ?? 1);
          for (const cfg of f.print_configs ?? []) {
            const entry = { filePageCount, cfg };
            configMap.set(cfg.id, entry);
            allConfigs.push(entry);
          }
        }

        const mergedById = new Map<string, ExistingOrderConfigRow>();
        for (const item of configSpecPatches) {
          const found = configMap.get(item.config_id);
          if (!found) {
            return json({ error: "Cấu hình cần sửa không thuộc đơn hàng này." }, 400);
          }
          const current = mergedById.get(item.config_id) ?? { ...found.cfg };
          const s = item.spec;

          if ("paper_size" in s) {
            if (typeof s.paper_size !== "string" || !ALLOWED_PAPER_SIZES.has(s.paper_size)) {
              return json({ error: "Khổ giấy không hợp lệ." }, 400);
            }
            current.paper_size = s.paper_size;
          }
          if ("print_side" in s) {
            if (typeof s.print_side !== "string" || !ALLOWED_PRINT_SIDES.has(s.print_side)) {
              return json({ error: "Chế độ mặt in không hợp lệ." }, 400);
            }
            current.print_side = s.print_side;
          }
          if ("color_mode" in s) {
            if (typeof s.color_mode !== "string" || !ALLOWED_COLOR_MODES.has(s.color_mode)) {
              return json({ error: "Chế độ màu không hợp lệ." }, 400);
            }
            current.color_mode = s.color_mode;
          }
          if ("paper_type" in s) {
            if (typeof s.paper_type !== "string" || !ALLOWED_PAPER_TYPES.has(s.paper_type)) {
              return json({ error: "Loại giấy không hợp lệ." }, 400);
            }
            current.paper_type = s.paper_type;
          }
          if ("paper_gsm" in s) {
            const gsm = Number(s.paper_gsm);
            if (!Number.isInteger(gsm) || gsm < 1 || gsm > 32767) {
              return json({ error: "Định lượng giấy không hợp lệ." }, 400);
            }
            current.paper_gsm = gsm;
          }
          if ("copies" in s) {
            const copies = Number(s.copies);
            if (!Number.isInteger(copies) || copies < 1) {
              return json({ error: "Số bản in không hợp lệ." }, 400);
            }
            current.copies = copies;
          }
          if ("binding_type" in s) {
            if (typeof s.binding_type !== "string" || !ALLOWED_BINDING_TYPES.has(s.binding_type)) {
              return json({ error: "Kiểu đóng gáy không hợp lệ." }, 400);
            }
            current.binding_type = s.binding_type;
          }
          if ("cover_type" in s) {
            if (typeof s.cover_type !== "string" || !ALLOWED_COVER_TYPES.has(s.cover_type)) {
              return json({ error: "Loại bìa không hợp lệ." }, 400);
            }
            current.cover_type = s.cover_type;
          }
          if ("finishing_options" in s) {
            if (
              !s.finishing_options ||
              typeof s.finishing_options !== "object" ||
              Array.isArray(s.finishing_options)
            ) {
              return json({ error: "Tùy chọn gia công không hợp lệ." }, 400);
            }
            current.finishing_options = s.finishing_options as Record<string, unknown>;
          }
          if ("page_range" in s) {
            const nextRange = typeof s.page_range === "string" ? s.page_range.trim() : "";
            if (!nextRange) {
              return json({ error: "Khoảng trang không hợp lệ." }, 400);
            }
            if (nextRange === "all") {
              current.page_range = "all";
              current.selected_page_count = found.filePageCount;
            } else {
              const counted = countRange(nextRange, found.filePageCount);
              if (counted === null) {
                return json({ error: `Khoảng trang "${nextRange}" không hợp lệ.` }, 400);
              }
              current.page_range = nextRange;
              current.selected_page_count = counted;
            }
          }

          mergedById.set(item.config_id, current);
        }

        const cust = Array.isArray(existing.customers) ? existing.customers[0] : existing.customers;
        const mergedList = allConfigs.map((entry) => mergedById.get(entry.cfg.id) ?? entry.cfg);
        const admin = createAdminClient();
        const [priceConfig, policy] = await Promise.all([loadActivePriceConfig(admin), loadDepositPolicy(admin)]);
        const priced = priceOrder(
          priceConfig,
          mergedList.map((c) => ({
            paperSize: c.paper_size,
            printSide: c.print_side,
            colorMode: c.color_mode,
            paperType: c.paper_type,
            paperGsm: c.paper_gsm,
            selectedPages: c.selected_page_count,
            copies: c.copies,
            bindingType: c.binding_type,
            coverType: c.cover_type,
            finishingOptions: c.finishing_options,
          })),
          { prepayRequired: needsPrepay(cust, policy), policy },
        );

        const serverPatch: Record<string, unknown> = {
          ...(sanitizedTopPatch ?? {}),
          total_amount: priced.totalAmount,
          deposit_required: priced.depositRequired,
          configs: mergedList.map((c, idx) => ({
            config_id: c.id,
            paper_size: c.paper_size,
            print_side: c.print_side,
            color_mode: c.color_mode,
            paper_type: c.paper_type,
            paper_gsm: c.paper_gsm,
            page_range: c.page_range,
            selected_page_count: c.selected_page_count,
            copies: c.copies,
            binding_type: priced.files[idx].canonicalFinishing.bindingType,
            cover_type: priced.files[idx].canonicalFinishing.coverType,
            finishing_options: priced.files[idx].canonicalFinishing.finishingOptions,
            unit_price: priced.files[idx].unitPrice,
            line_total: priced.files[idx].lineTotal,
          })),
        };

        const order = await transitionOrderInDb(admin, {
          orderCode: code,
          action: "update_config",
          expectedVersion: expectedVersion ?? existing.version,
          reason,
          actorId: accountId,
          changeSource: "customer",
          patch: serverPatch,
        });
        return json({ order });
      }

      const order = await transitionOrderInDb(db, {
        orderCode: code,
        action: action as Parameters<typeof transitionOrderInDb>[1]["action"],
        expectedVersion,
        reason,
        actorId: accountId,
        changeSource: role,
        patch,
      });
      return json({ order });
    }

    // Khách vãng lai chỉ được báo đã chuyển cọc hoặc hủy đơn khi chưa vào in (khớp mã + SĐT)
    const phone = typeof body?.phone === "string" ? body.phone : "";
    if (!phone || (action !== "report_deposit" && action !== "cancel")) {
      return json({ error: "Cần đăng nhập hoặc xác thực số điện thoại đặt đơn." }, 401);
    }
    const matched = await lookupOrderLimited(request, code, phone);
    if (matched === "limited") return json({ error: LOOKUP_LIMITED }, 429);
    if (!matched) {
      return json({ error: "Không tìm thấy đơn hàng khớp mã đơn và số điện thoại." }, 404);
    }

    const admin = createAdminClient();
    const order = await transitionOrderInDb(admin, {
      orderCode: code,
      action: action as "report_deposit" | "cancel",
      expectedVersion,
      reason,
      actorId: null,
      changeSource: "customer",
      patch: null,
    });
    return json({ order });
  } catch (e) {
    if (e instanceof PriceConfigUnavailableError) {
      return json({ error: e.message }, 503);
    }
    if (e instanceof OrderPricingValidationError) {
      return json({ error: e.message }, 400);
    }
    const pgCode = (e as { code?: string } | null)?.code;
    const msg = dbErrorMessage(e, "Không cập nhật được đơn hàng. Vui lòng thử lại.");
    if (pgCode === "40001") {
      return json({ error: msg }, 409);
    }
    if (pgCode === "42501") return json({ error: msg }, 403);
    console.error("[PATCH /api/orders/[code]]", e);
    return json({ error: msg }, 400);
  }
}
