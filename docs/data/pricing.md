# Thiết kế dữ liệu phân hệ Bảng giá, Báo giá, Thanh toán, Hoàn tiền (`pricing`)

- **Issue:** #14 — Bảng phân hệ bảng giá, báo giá, thanh toán, hoàn tiền
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/pricing/` (GUI / BUS / DAO / DTO)
- **Migration:** [`20261222000000_pricing.sql`](../../supabase/migrations/20261222000000_pricing.sql), `20261227000000_price_publishing.sql` (#74)
- **Liên quan:** #5 (bảng dùng chung), #13 (`print_configs`), #19 (`policy_applications`), #73–#78 (UC bảng giá, báo giá), #147 (RLS)

## 1. Danh sách bảng

| STT | Bảng | Lớp phân tích | Vai trò |
| --- | --- | --- | --- |
| 1 | `price_versions` | `PriceVersion` | Phiên bản bảng giá; chỉ một phiên bản `active` tại một thời điểm |
| 2 | `price_rules` | `PriceRule` | Đơn giá, hệ số, phụ phí của một phiên bản |
| 3 | `quotes` | `Quote` | Báo giá của đơn, hiệu lực theo `quote_hold_minutes` (30 phút) |
| 4 | `quote_lines` | `QuoteLine` | Dòng báo giá, lưu đơn giá tại thời điểm báo |
| 5 | `invoices` | `Invoice` | Hóa đơn; hóa đơn điều chỉnh trỏ về hóa đơn gốc |
| 6 | `payments` | `Payment` | Khoản thu: cọc, thu nốt, thu đủ; tiền mặt hoặc chuyển khoản |
| 7 | `refund_requests` | `RefundRequest` | Yêu cầu hoàn tiền kèm duyệt |

## 2. Quyết định thiết kế

1. **Phiên bản bất biến.** Mỗi lần đổi giá tạo `price_versions` mới. Trigger `trg_price_rules_frozen` chặn sửa/xóa quy tắc của phiên bản `active` hoặc `retired`, để đơn cũ luôn tra cứu đúng giá. Quy trình: tạo `draft` → thêm `price_rules` → chuyển `active`.
2. **Quy tắc dạng dòng, không dạng cột.** `price_rules(rule_type, rule_key, value)` khớp cấu trúc `PriceConfig` ở `price-config.ts` (đơn giá theo khổ/màu, hệ số giấy, gia công, bậc số lượng, phụ phí đơn gấp, phí chỉnh tệp, đơn vị làm tròn, thời hạn báo giá). Thêm loại phí mới không cần đổi schema.

   | `rule_type` | `rule_key` | `value` |
   | --- | --- | --- |
   | `base` | `A4:color`, `A4:bw`, `A3:color`, `A3:bw` | Đơn giá một trang giấy thường (đ) |
   | `paper` | `ford80`, `couche150`, `couche300` | Hệ số theo loại giấy |
   | `finishing` | `spiral`, `glue`, `plastic`, `trim` | Đơn giá gia công (đ) |
   | `qty_tier` | `tier1`…`tierN` | Hệ số; khoảng `qty_min`–`qty_max` |
   | `surcharge` | `urgent_pct`, `file_edit_fee` | % phụ phí gấp; phí chỉnh tệp (đ/tệp) |
   | `setting` | `rounding_unit`, `quote_hold_minutes` | Đơn vị làm tròn (đ); phút hiệu lực báo giá |
3. **Một báo giá mở cho mỗi đơn.** Chỉ mục duy nhất một phần trên `quotes(order_id)` với `status in ('draft','sent')`. Báo giá mới phải chuyển báo giá cũ sang `superseded` trước. Hết hạn (`valid_until`) được chuyển `expired` ở tầng service.
3. **`quote_lines` chép lại đơn giá** (`unit_price`, `amount`), không tính lại từ `price_rules`, nên đổi bảng giá sau này không làm lệch báo giá đã gửi. `rule_id` chỉ để truy vết.
4. **Cọc.** `quotes.deposit_required` do service tính theo chính sách: đơn trên 200.000đ cọc 50%; khách bỏ đơn từ 2 lần phải trả trước 100% (cờ `customers.is_prepay_required`). Ràng buộc `deposit_required <= total_amount`.
5. **Thanh toán.** Chỉ có `cash` và `bank_transfer`. Chuyển khoản bắt buộc `external_txn_id` (mã giao dịch ngân hàng nhân viên nhập) và mã này duy nhất, tránh ghi trùng một giao dịch.
6. **Hoàn tiền.** Nhân viên được duyệt đến 50.000đ; trên mức đó cần quyền `payments.refund` (chỉ Admin). Hạn mức kiểm ở tầng service. DB bắt buộc `approved_by` và `decided_at` khi `status` khác `pending`.
7. **Khóa ngoại treo.** `quote_lines.config_id` là `uuid` không FK vì `print_configs` (#13) chưa có migration. Nối ở migration `*_cross_module_fks.sql` (#20).
8. **Áp dụng giá theo ngày (#74).** Admin tạo phiên bản bằng `create_price_version()`; ngày áp dụng trong tương lai thì phiên bản chờ, `pg_cron` gọi `apply_due_price_versions()` mỗi phút để kích hoạt. App đọc giá qua `current_price_rules()`, hàm này chọn đúng phiên bản theo ngày kể cả khi cron chưa chạy.
9. **Một hàm tính tiền (#75).** `services/price-engine.ts` dùng chung cho trang đặt in, quầy và tính thử của Admin. Giảm theo số lượng tính trên số trang × số bản của từng tệp và làm tròn ở thành tiền, không làm tròn đơn giá.

## 3. Sơ đồ quan hệ

```mermaid
erDiagram
    accounts ||--o{ price_versions : "created_by"
    price_versions ||--o{ price_rules : "price_version_id"
    print_orders ||--o{ quotes : "order_id"
    price_versions ||--o{ quotes : "price_version_id"
    accounts ||--o{ quotes : "created_by"
    quotes ||--o{ quote_lines : "quote_id"
    price_rules ||--o{ quote_lines : "rule_id"
    print_orders ||--o{ payments : "order_id"
    quotes ||--o{ payments : "quote_id"
    invoices ||--o{ payments : "invoice_id"
    accounts ||--o{ payments : "received_by"
    print_orders ||--o{ invoices : "order_id"
    invoices ||--o{ invoices : "adjusts_invoice_id"
    print_orders ||--o{ refund_requests : "order_id"
    payments ||--o{ refund_requests : "payment_id"
    policy_applications ||--o{ refund_requests : "policy_application_id"
    accounts ||--o{ refund_requests : "requested_by / approved_by"
```

## 4. Row Level Security

| Bảng | Nhân viên | Admin | Khách hàng |
| --- | --- | --- | --- |
| `price_versions`, `price_rules` | Đọc | Toàn quyền | Đọc |
| `quotes`, `quote_lines` | Toàn quyền | Toàn quyền | Chỉ đọc của đơn mình (hàm `is_own_order`) |
| `invoices`, `payments`, `refund_requests` | Đọc; ghi qua RPC | Đọc; ghi qua RPC | Chỉ đọc của đơn mình |

Tổng tiền hoàn của một đơn không được vượt số đã thu (trigger `trg_refund_requests_within_paid`).

Khách vãng lai (`anon`) không truy cập trực tiếp bảng nào, chỉ gọi được `current_price_rules()` để xem giá hiện hành; mọi thao tác đi qua Route Handler phía server (xem #147).

## 5. Ánh xạ sang tầng nghiệp vụ (#10, #73–#78)

| Service (BUS) | Việc | Bảng chính |
| --- | --- | --- |
| `PriceVersionService` | Tạo bản nháp, thêm quy tắc, kích hoạt, ngừng áp dụng | `price_versions`, `price_rules` |
| `QuoteService` | Tính báo giá, kiểm hiệu lực 30 phút, tính cọc | `quotes`, `quote_lines` |
| `PaymentService` | Ghi thu, chống trùng mã giao dịch, xuất hóa đơn | `payments`, `invoices` |
| `RefundService` | Tạo, duyệt, ghi chi hoàn tiền theo hạn mức | `refund_requests` |

## 6. Kiểm thử đã chạy

- `npm run db:reset` áp migration và seed không lỗi.
- Sửa quy tắc của phiên bản `active` bị trigger từ chối.
- Chuyển khoản thiếu `external_txn_id` bị ràng buộc từ chối.
- RLS: nhân viên thấy toàn bộ; khách chỉ thấy báo giá, thanh toán, hóa đơn của đơn mình.
