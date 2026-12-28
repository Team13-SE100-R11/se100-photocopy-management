# Quy ước API, xử lý lỗi, đặt tên (#146)

## 1. Chọn Server Action hay Route Handler

| Dùng | Khi nào |
| --- | --- |
| **Server Action** (`modules/<pm>/actions.ts`) | Thao tác từ giao diện của người dùng đã đăng nhập: form, nút. Là cách mặc định |
| **Route Handler** (`app/api/<nhóm>/<tài-nguyên>/route.ts`) | Khách vãng lai, webhook, cron, tải/xuất tệp, bất kỳ nơi nào cần URL công khai |

Mỗi hàm đều tự kiểm đăng nhập và vai trò ở server, không dựa vào việc proxy đã chặn.

## 2. Route Handler

- URL: số nhiều, chữ thường, gạch ngang: `/api/orders`, `/api/orders/[code]/quotes`.
- Động từ HTTP: `GET` đọc, `POST` tạo hoặc thực hiện hành động, `PATCH` sửa một phần, `DELETE` xóa/hủy.
- Tác vụ định kỳ: `POST /api/cron/<tên>`, bắt buộc header `Authorization: Bearer <CRON_SECRET>`.
- Dữ liệu vào được kiểm tra ở đầu hàm; sai trả `400` kèm danh sách lỗi theo trường.

## 3. Dạng phản hồi

Thành công:

```json
{ "data": { "...": "..." } }
```

Lỗi (mọi mã khác 2xx):

```json
{ "error": { "code": "QUOTE_EXPIRED", "message": "Báo giá đã hết hạn, vui lòng lấy báo giá mới", "fields": { "...": "..." } } }
```

`code` là chuỗi `UPPER_SNAKE_CASE` ổn định để giao diện rẽ nhánh; `message` tiếng Việt hiển thị được cho người dùng; `fields` chỉ có khi lỗi theo trường.

| HTTP | Dùng khi | Ví dụ `code` |
| --- | --- | --- |
| 400 | Dữ liệu vào sai | `VALIDATION_FAILED` |
| 401 | Chưa đăng nhập | `UNAUTHENTICATED` |
| 403 | Không đủ quyền | `FORBIDDEN` |
| 404 | Không tìm thấy | `NOT_FOUND` |
| 409 | Vi phạm quy tắc nghiệp vụ hoặc xung đột phiên bản | `QUOTE_EXPIRED`, `PRINTER_NOT_READY`, `VERSION_CONFLICT` |
| 429 | Gọi quá nhiều (OTP, tra cứu) | `RATE_LIMITED` |
| 500 | Lỗi không lường trước | `INTERNAL` |

Server Action trả cùng cấu trúc `{ ok: true, data } | { ok: false, error }` thay vì ném ngoại lệ ra giao diện.

> **Hiện trạng (12/2026):** Route Handler đang trả lỗi dạng rút gọn `{ "error": "<câu tiếng Việt>" }`, chưa có `code` và `fields`; vi phạm quy tắc nghiệp vụ trả 400, xung đột phiên bản trả 409, tra cứu sai quá 10 lần trong 15 phút trả 429. Server Action dùng `ActionResult` trong `src/lib/action-result.ts`.

## 4. Xử lý lỗi theo tầng

| Tầng | Việc |
| --- | --- |
| DAO | Bắt lỗi Supabase, ném `DataAccessError` (giữ `code` PostgreSQL, không lộ ra người dùng) |
| BUS | Kiểm quy tắc, ném `BusinessError(code, message)` cho lỗi nghiệp vụ đoán trước |
| GUI / Route | Đổi `BusinessError` thành mã HTTP ở bảng trên; mọi lỗi khác ghi log phía server và trả `500 INTERNAL` với thông điệp chung |

Không trả `error.message` của PostgreSQL cho người dùng, trừ câu tiếng Việt do hàm và trigger của mình tự báo (`dbErrorMessage` lọc theo mã lỗi). Ràng buộc DB (check, unique) là chốt cuối; service kiểm trước để có thông điệp tiếng Việt rõ ràng.

## 5. Đặt tên

| Loại | Quy ước | Ví dụ |
| --- | --- | --- |
| Thư mục phân hệ | số nhiều hoặc danh từ chung, chữ thường | `orders`, `printers` |
| Service | `<Tên>Service` (lớp) hoặc hàm động từ + danh từ trong `<tên>.ts` | `QuoteService`, `calculateQuote` |
| Repository | `<Tên>Repository`, hàm `find…`, `list…`, `insert…`, `update…` | `QuoteRepository.findOpenByOrder` |
| DTO | `<Tên>Dto`; vào: `Create<Tên>Input`, `Update<Tên>Input`; ra: `<Tên>View` | `CreateQuoteInput`, `QuoteView` |
| Tệp | `kebab-case`; kiểm thử `<tên>.test.ts` cạnh tệp | `price-config.test.ts` |
| Cột DB trong code | `snake_case` ở DAO, đổi sang `camelCase` trong DTO | `valid_until` → `validUntil` |
| Mã nghiệp vụ | cột `<tên>_code` riêng, UNIQUE | `order_code`, `quote_code` |

Kiểu dữ liệu DAO lấy từ `npm run db:types` (`lib/supabase/database.types.ts`), không viết tay lại.

## 6. Phiên bản và đồng thời

- Bảng cần chống ghi đè đồng thời có cột `version`; cập nhật phải kèm `where version = :đọc_được`, không khớp thì trả `409 VERSION_CONFLICT`.
- Tác vụ cron và webhook phải idempotent (chạy lại không gây tác dụng phụ lần hai).
