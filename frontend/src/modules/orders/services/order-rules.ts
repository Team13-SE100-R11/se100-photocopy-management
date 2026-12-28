import type { DepositState, OrderItem, TrackedOrder } from "./tracking-mock";

export const MAX_ORDER_FILES = 10;
export const MAX_FILE_SIZE_BYTES = 52_428_800; // 50 MB

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".pdf",
  ".docx",
  ".pptx",
  ".jpg",
  ".jpeg",
  ".png",
]);

export const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/png",
]);

export type OrderDbStatus =
  | "pending"
  | "quoted"
  | "confirmed"
  | "queued"
  | "printing"
  | "completed"
  | "delivered"
  | "cancelled";

export function validateUploadRequest(input: {
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  existingFileCount?: number;
}): string | null {
  const name = input.fileName.trim();
  if (!name) return "Tên tệp không hợp lệ.";

  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return "Định dạng tệp không được hỗ trợ. Chỉ nhận PDF, DOCX, PPTX, JPG, PNG.";
  }

  if (input.mimeType && !ALLOWED_UPLOAD_MIMES.has(input.mimeType)) {
    return "Loại MIME của tệp không được hỗ trợ.";
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return "Dung lượng tệp không hợp lệ.";
  }
  if (input.sizeBytes > MAX_FILE_SIZE_BYTES) {
    return "Dung lượng tệp vượt quá giới hạn 50 MB.";
  }

  if (
    input.existingFileCount !== undefined &&
    input.existingFileCount >= MAX_ORDER_FILES
  ) {
    return `Mỗi đơn in chỉ được đính kèm tối đa ${MAX_ORDER_FILES} tệp.`;
  }

  return null;
}

export function inferFileFormat(fileName: string): "pdf" | "docx" | "pptx" | "image" | "other" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".pptx")) return "pptx";
  if (/\.(jpe?g|png)$/.test(lower)) return "image";
  return "other";
}

const LINK_HOSTS = ["drive.google.com", "docs.google.com", "onedrive.live.com", "1drv.ms"];
const UNSAFE_NAME = /\.(exe|msi|bat|cmd|scr|jse?|vbs?|ps1|jar|apk|sh|lnk|dll|hta)$/i;

/** Chỉ nhận link https của Google Drive, OneDrive và SharePoint */
export function isAllowedDocumentLink(raw: string): boolean {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && !url.username && (LINK_HOSTS.includes(host) || host.endsWith(".sharepoint.com"));
  } catch {
    return false;
  }
}

export const isUnsafeFileName = (name: string) => UNSAFE_NAME.test(name.trim());

/** Số tiền khách đã trả: các khoản thu đã xác nhận trừ phần đã hoàn */
export function paidOf(row: {
  payments?: { amount: number | string; status: string }[] | null;
  refund_requests?: { amount: number | string; status: string }[] | null;
}): number {
  const sum = (list: { amount: number | string; status: string }[] | null | undefined, status: string) =>
    (list ?? []).filter((x) => x.status === status).reduce((s, x) => s + Number(x.amount), 0);
  return Math.max(0, sum(row.payments, "confirmed") - sum(row.refund_requests, "paid"));
}

export function sanitizeStorageFileName(fileName: string): string {
  const base = fileName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return (base || "file.bin").slice(0, 120);
}

/** Tên tệp do server đặt trong createPrintFileSignedUpload: <thời điểm>-<8 ký tự ngẫu nhiên>-<tên đã làm sạch> */
const STORED_NAME = /^\d+-[0-9a-f]{8}-[A-Za-z0-9._-]+$/;

/** Tệp khách vãng lai: đúng một tầng trong guests/, không nhận ".." vì Storage rút gọn thành thư mục khác */
export function isGuestStoragePath(path: string): boolean {
  return path.startsWith("guests/") && STORED_NAME.test(path.slice("guests/".length));
}

/** Đường dẫn trình duyệt gửi lên khi tạo đơn: tệp vãng lai hoặc tệp trong thư mục của tài khoản đang gọi */
export function canAttachStoragePath(path: string, accountId: string | null): boolean {
  if (isGuestStoragePath(path)) return true;
  const own = `customers/${accountId}/`;
  return !!accountId && path.startsWith(own) && STORED_NAME.test(path.slice(own.length));
}

export function mapOrderStatusToStep(status: string): number {
  switch (status) {
    case "pending":
      return 0;
    case "quoted":
      return 1;
    case "confirmed":
    case "queued":
      return 2;
    case "printing":
      return 3;
    case "completed":
      return 4;
    case "delivered":
      return 5;
    default:
      return 0;
  }
}

export function canUpdateOrderConfig(status: string): boolean {
  return status === "pending" || status === "quoted";
}

export function canPauseOrder(status: string, isPaused: boolean): boolean {
  if (isPaused) return false;
  return status === "pending" || status === "quoted" || status === "confirmed" || status === "queued";
}

export function canCancelOrder(status: string, role: "customer" | "staff" | "admin"): boolean {
  if (status === "completed" || status === "delivered" || status === "cancelled") {
    return false;
  }
  if (role === "customer") {
    return status === "pending" || status === "quoted";
  }
  return true;
}

export interface DbOrderRow {
  id: string;
  order_code: string;
  channel: "online" | "counter";
  status: OrderDbStatus;
  total_amount: number | string;
  due_at: string | null;
  note: string | null;
  version: number;
  is_paused: boolean;
  pause_reason: string | null;
  cancel_reason: string | null;
  deposit_required: number | string;
  deposit_state: "none" | DepositState;
  deposit_reported_at: string | null;
  deposit_txn_id: string | null;
  created_at: string;
  copyright_pledged_at?: string | null;
  copyright_reviews?: { result: "pending" | "need_approval" | "allowed" | "rejected"; note: string | null }[];
  customers?: {
    id?: string;
    account_id?: string | null;
    customer_name?: string;
    phone?: string;
  } | null;
  print_files?: {
    id: string;
    original_name: string;
    page_count: number | null;
    page_count_source?: "auto" | "manual_staff" | "customer_declared" | null;
    print_configs?: {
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
      line_total: number | string;
    }[];
  }[];
  payments?: { amount: number | string; status: string }[];
  refund_requests?: { amount: number | string; status: string }[];
  order_status_history?: {
    to_status: string;
    created_at: string;
  }[];
}

function formatShortStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("day")}/${get("month")} ${get("hour")}:${get("minute")}`;
}

export function mapDbOrderToTracked(row: DbOrderRow): TrackedOrder {
  const files = row.print_files ?? [];
  const items: OrderItem[] = files.map((f) => {
    const cfg = f.print_configs?.[0];
    const sideLabel = cfg?.print_side === "single" ? "1 mặt" : "2 mặt";
    const colorLabel = cfg?.color_mode === "color" ? "In màu" : "Trắng đen";
    const paperSize = cfg?.paper_size ?? "A4";
    const finishingList = Array.isArray(cfg?.finishing_options?.labels)
      ? (cfg!.finishing_options!.labels as string[])
      : cfg?.binding_type && cfg.binding_type !== "none"
        ? [cfg.binding_type]
        : [];
    return {
      fileId: f.id,
      name: f.original_name,
      pages: cfg?.selected_page_count ?? f.page_count ?? 1,
      ...(f.page_count_source === "customer_declared" ? { pagesDeclared: true } : {}),
      range: cfg?.page_range && cfg.page_range !== "all" ? cfg.page_range : undefined,
      copies: cfg?.copies ?? 1,
      size: paperSize,
      color: cfg?.color_mode === "color",
      spec: `${paperSize} • ${cfg?.paper_gsm ?? 70}gsm • ${colorLabel} • ${sideLabel}`,
      finishing: finishingList,
      amount: cfg ? Number(cfg.line_total) : undefined,
    };
  });

  const step = mapOrderStatusToStep(row.status);
  const sortedHistory = [...(row.order_status_history ?? [])].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const times: string[] = [];
  for (let i = 0; i <= step; i++) {
    const match = sortedHistory.find((h) => mapOrderStatusToStep(h.to_status) === i);
    times.push(formatShortStamp(match?.created_at ?? row.created_at));
  }

  const deposit = Number(row.deposit_required ?? 0);
  const paperLabel = [...new Set(items.map((i) => `${i.size} ${i.spec.includes("1 mặt") ? "1 mặt" : "2 mặt"}`))].join(", ");
  const totalPages = items.reduce((s, i) => s + i.pages * i.copies, 0);

  const reviews = row.copyright_reviews ?? [];
  const rejected = reviews.find((r) => r.result === "rejected");
  const copyright = rejected
    ? ("rejected" as const)
    : reviews.some((r) => r.result !== "allowed")
      ? ("review" as const)
      : ("allowed" as const);

  return {
    id: row.id,
    code: row.order_code,
    ownerId: row.customers?.account_id ?? "guest",
    source: row.channel === "counter" ? "counter" : "remote",
    phone: row.customers?.phone,
    customer: row.customers?.customer_name,
    title:
      items.length > 0
        ? items.map((i) => i.name.replace(/\.[^.]+$/, "")).join(", ")
        : `Đơn in ${row.order_code}`,
    quantityLabel: `${totalPages} trang in`,
    paperLabel: paperLabel || "A4 2 mặt",
    finishing: items.flatMap((i) => i.finishing),
    items,
    step,
    dbStatus: row.status,
    version: row.version,
    isPaused: row.is_paused,
    pauseReason: row.pause_reason ?? undefined,
    cancelReason: row.cancel_reason ?? undefined,
    eta: row.due_at ? formatShortStamp(row.due_at) : "Đang cập nhật",
    dueAt: row.due_at ?? undefined,
    receive: "Nhận tại quầy Chi nhánh Trung tâm",
    total: Number(row.total_amount ?? 0),
    amountPaid: paidOf(row),
    copyrightAgreedAt: row.copyright_pledged_at ? formatShortStamp(row.copyright_pledged_at) : undefined,
    ...(reviews.length ? { copyright, copyrightNote: rejected?.note ?? undefined } : {}),
    ...(deposit > 0 && row.deposit_state !== "none"
      ? {
          deposit,
          depositState: row.deposit_state,
          depositAt: row.deposit_reported_at ? formatShortStamp(row.deposit_reported_at) : undefined,
          depositTxn: row.deposit_txn_id ?? undefined,
        }
      : {}),
    times,
  };
}

/** Đơn online đang chờ nhân viên kiểm tra tệp rồi xác nhận. Đơn chưa xác nhận cọc xử lý ở trang Thanh toán. */
export const needsConfirm = (o: TrackedOrder) =>
  (o.dbStatus === "pending" || o.dbStatus === "quoted") && !o.isPaused && (!o.deposit || o.depositState === "confirmed");

/** Lý do chưa đưa đơn vào hàng đợi được, null là xác nhận được */
export function confirmBlocker(o: TrackedOrder): string | null {
  if (o.dbStatus !== "pending" && o.dbStatus !== "quoted") return "Đơn này đã được xử lý";
  if (o.isPaused) return "Đơn đang tạm dừng";
  if (o.deposit && o.depositState !== "confirmed") return "Đơn chưa xác nhận đặt cọc";
  if (o.copyright === "rejected") return "Tài liệu bị từ chối vì bản quyền";
  if (o.copyright === "review") return "Tài liệu đang chờ duyệt bản quyền";
  return null;
}
