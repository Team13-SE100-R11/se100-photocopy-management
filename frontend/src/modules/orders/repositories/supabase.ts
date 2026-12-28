import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  mapDbOrderToTracked,
  sanitizeStorageFileName,
  isGuestStoragePath,
  validateUploadRequest,
  type DbOrderRow,
  type TrackedOrder,
} from "../services";

const ORDER_SELECT = `
  id, order_code, channel, status, total_amount, due_at, note, version,
  is_paused, pause_reason, cancel_reason,
  deposit_required, deposit_state, deposit_reported_at, deposit_txn_id,
  created_at, copyright_pledged_at,
  customers ( id, account_id, customer_name, phone ),
  print_files (
    id, original_name, page_count, page_count_source,
    print_configs (
      id, paper_size, print_side, color_mode, paper_type, paper_gsm,
      page_range, selected_page_count, copies, binding_type, cover_type,
      finishing_options, line_total
    )
  ),
  payments ( amount, status ),
  refund_requests ( amount, status ),
  order_status_history ( to_status, created_at ),
  copyright_reviews ( result, note )
`;

export interface CreateOrderFileInput {
  source_type: "storage" | "external_link";
  original_name: string;
  file_format: "pdf" | "docx" | "pptx" | "image" | "other";
  mime_type?: string | null;
  file_size_bytes?: number | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
  external_url?: string | null;
  page_count: number;
  page_count_source?: "auto" | "manual_staff" | "customer_declared";
  config: {
    paper_size: string;
    print_side: "single" | "double";
    color_mode: "bw" | "color";
    paper_type?: string;
    paper_gsm?: number;
    page_range?: string;
    pages_per_sheet?: number;
    selected_page_count: number;
    copies: number;
    binding_type?: string;
    cover_type?: string;
    finishing_options?: Record<string, unknown>;
    unit_price: number;
    line_total: number;
    note?: string | null;
  };
}

export interface CreateOrderPayload {
  channel: "online" | "counter";
  customer_id?: string | null;
  created_by?: string | null;
  customer_name: string;
  phone: string;
  email?: string | null;
  note?: string | null;
  due_at?: string | null;
  is_priority?: boolean;
  total_amount: number;
  deposit_required: number;
  deposit_state?: "none" | "unpaid" | "reported" | "confirmed";
  deposit_txn_id?: string | null;
  change_source?: "customer" | "staff" | "admin" | "system";
  files: CreateOrderFileInput[];
}

export async function createOrderInDb(db: SupabaseClient, payload: CreateOrderPayload, copyrightAgreed: boolean) {
  const { data, error } = await db.rpc("create_print_order_pledged", {
    p_payload: payload,
    p_pledged: copyrightAgreed,
  });
  if (error) throw error;
  return data as {
    id: string;
    order_code: string;
    customer_id: string;
    status: string;
    version: number;
    total_amount: number;
    deposit_required: number;
    deposit_state: string;
    due_at: string | null;
    auto_cancel_at: string | null;
    created_at: string;
  };
}

export async function listOrdersFromDb(
  db: SupabaseClient,
  opts?: { limit?: number; customerAccountId?: string; activeOnly?: boolean },
): Promise<TrackedOrder[]> {
  let query = db
    .from("print_orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .limit(opts?.limit ?? 100);

  // Đơn còn phải xử lý, để đơn cũ không bị các đơn đã xong đẩy khỏi danh sách
  if (opts?.activeOnly) query = query.not("status", "in", "(delivered,cancelled)");
  if (opts?.customerAccountId) {
    const { data: customer } = await db
      .from("customers")
      .select("id")
      .eq("account_id", opts.customerAccountId)
      .maybeSingle();
    if (!customer) return [];
    query = query.eq("customer_id", customer.id);
  }

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as DbOrderRow[]).map(mapDbOrderToTracked);
}

export async function getOrderByCodeFromDb(
  db: SupabaseClient,
  code: string,
): Promise<TrackedOrder | null> {
  const cleanCode = code.trim().toUpperCase().replace(/^#/, "");
  const { data, error } = await db
    .from("print_orders")
    .select(ORDER_SELECT)
    .eq("order_code", cleanCode)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return mapDbOrderToTracked(data as unknown as DbOrderRow);
}

export async function lookupOrderPublic(
  code: string,
  phone: string,
): Promise<TrackedOrder | null> {
  const cleanCode = code.trim().toUpperCase().replace(/^#/, "").replace(/\s+/g, "");
  const normalizedPhone = normalizeVietnamesePhone(phone);
  if (!cleanCode || !normalizedPhone) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("print_orders")
    .select(ORDER_SELECT)
    .eq("order_code", cleanCode)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const row = data as unknown as DbOrderRow;
  const orderPhone = row.customers?.phone ? normalizeVietnamesePhone(row.customers.phone) : null;
  if (!orderPhone || orderPhone !== normalizedPhone) return null;

  const tracked = mapDbOrderToTracked(row);
  // Chỉ trả thông tin an toàn cho khách vãng lai tra cứu (#70)
  return {
    ...tracked,
    ownerId: "guest",
    // Khách vãng lai không mở được tệp
    items: tracked.items?.map((i) => ({ ...i, fileId: undefined })),
  };
}

export interface TransitionOrderParams {
  orderCode: string;
  action:
    | "update_config"
    | "pause"
    | "resume"
    | "cancel"
    | "confirm"
    | "report_deposit";
  expectedVersion?: number | null;
  reason?: string | null;
  actorId?: string | null;
  changeSource: "customer" | "staff" | "admin" | "system";
  patch?: Record<string, unknown> | null;
}

export async function transitionOrderInDb(
  db: SupabaseClient,
  params: TransitionOrderParams,
) {
  const { data, error } = await db.rpc("transition_print_order", {
    p_order_code: params.orderCode,
    p_action: params.action,
    p_expected_version: params.expectedVersion ?? null,
    p_reason: params.reason ?? null,
    p_actor_id: params.actorId ?? null,
    p_change_source: params.changeSource,
    p_patch: params.patch ?? null,
  });
  if (error) throw error;
  return data as {
    id: string;
    order_code: string;
    status: string;
    version: number;
    total_amount: number;
    is_paused: boolean;
    pause_reason: string | null;
    cancel_reason: string | null;
    deposit_required: number;
    deposit_state: string;
    deposit_txn_id: string | null;
    updated_at: string;
  };
}

export async function autoCancelExpiredOrdersInDb() {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("auto_cancel_unconfirmed_orders", {
    p_now: new Date().toISOString(),
  });
  if (error) throw error;
  return (data ?? []) as { order_id: string; order_code: string }[];
}

/**
 * Link mở tệp in. RLS trên print_files của người gọi quyết định đọc được tệp nào; không có quyền thì trả null.
 * Tệp gửi lúc chưa đăng nhập nằm ở guests/, policy Storage không cho chủ đơn đọc nên ký bằng quyền server (#224).
 * Các thư mục khác vẫn theo policy Storage của người gọi.
 */
export async function getPrintFileUrl(db: SupabaseClient, fileId: string): Promise<string | null> {
  const { data, error } = await db
    .from("print_files")
    .select("source_type, storage_bucket, storage_path, external_url")
    .eq("id", fileId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.source_type === "external_link") {
    return /^https?:\/\//i.test(data.external_url ?? "") ? data.external_url : null;
  }
  if (data.storage_bucket !== "print-files" || !data.storage_path) return null;
  const signer = isGuestStoragePath(data.storage_path) ? createAdminClient() : db;
  const signed = await signer.storage.from(data.storage_bucket).createSignedUrl(data.storage_path, 300);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}

export async function createPrintFileSignedUpload(input: {
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  existingFileCount?: number;
  ownerFolder: string;
}) {
  const invalid = validateUploadRequest(input);
  if (invalid) throw new Error(invalid);

  const safeName = sanitizeStorageFileName(input.fileName);
  const path = `${input.ownerFolder}/${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("print-files")
    .createSignedUploadUrl(path);
  if (error) throw error;
  return {
    bucket: "print-files" as const,
    path: data.path,
    token: data.token,
    signedUrl: data.signedUrl,
  };
}
