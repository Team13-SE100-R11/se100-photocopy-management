/**
 * Kiểu kết quả và lỗi dùng chung cho tầng BUS/DAO (quy ước ở docs/kien-truc/04-quy-uoc-api.md).
 * Service trả `Result` hoặc ném `BusinessError`; Server Action/Route Handler đổi sang phản hồi HTTP.
 */
export type ErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL"
  // Mã nghiệp vụ riêng của phân hệ, ví dụ QUOTE_EXPIRED, PRINTER_NOT_READY
  | (string & {});

export interface ServiceError {
  code: ErrorCode;
  /** Tiếng Việt, hiển thị được cho người dùng */
  message: string;
  /** Lỗi theo trường, khi code là VALIDATION_FAILED */
  fields?: Record<string, string>;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: ErrorCode, message: string, fields?: Record<string, string>): Result<never> => ({
  ok: false,
  error: { code, message, fields },
});

/** Lỗi nghiệp vụ đoán trước (hết hạn báo giá, máy chưa sẵn sàng…) */
export class BusinessError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "BusinessError";
  }
}

/** Lỗi truy cập dữ liệu; giữ mã gốc của PostgreSQL để ghi log, không hiển thị cho người dùng */
export class DataAccessError extends Error {
  constructor(
    message: string,
    readonly pgCode?: string,
  ) {
    super(message);
    this.name = "DataAccessError";
  }
}

export const toResult = (e: unknown): Result<never> => {
  if (e instanceof BusinessError) return fail(e.code, e.message, e.fields);
  console.error(e);
  return fail("INTERNAL", "Hệ thống gặp lỗi, vui lòng thử lại sau");
};

/** Phân trang chung cho danh sách */
export interface Page<T> {
  items: T[];
  total: number;
}
