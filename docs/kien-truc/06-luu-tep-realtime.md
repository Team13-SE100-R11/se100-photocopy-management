# Lưu tệp và realtime (#148)

> Bucket `print-files` có ở migration `20261223000000_orders.sql`. Publication `supabase_realtime` gồm `notifications` (`20261221…`) và năm bảng của hàng đợi in (`20261227040000_queue_realtime.sql`).

## 1. Lưu tệp in (Supabase Storage)

| Mục | Quyết định |
| --- | --- |
| Bucket | `print-files`, **private** |
| Đường dẫn | `<order_id>/<file_id>-<tên-tệp-đã-làm-sạch>` |
| Giới hạn | ≤ 50 MB mỗi tệp (khớp ràng buộc `print_files` ở `docs/data/orders.md`); định dạng PDF, DOCX, PPTX |
| Metadata | Bảng `print_files`: `source_type`, `storage_bucket`, `storage_path`, `file_size_bytes`, số trang |
| Link ngoài | Drive/OneDrive lưu `external_url`, không sao chép vào Storage |

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant A as Route Handler
  participant S as Storage
  participant DB as PostgreSQL
  B->>A: POST /api/orders/[code]/files (tên, kích thước, loại)
  A->>A: Kiểm quyền, kiểm giới hạn
  A->>DB: Tạo print_files (trạng thái chờ tải)
  A-->>B: Signed upload URL
  B->>S: PUT tệp
  B->>A: POST xác nhận tải xong
  A->>S: Kiểm tệp tồn tại, đọc số trang
  A->>DB: Cập nhật print_files
```

**Truy cập:** không bao giờ để bucket công khai. Nhân viên đọc qua phiên của họ (policy storage kiểm `is_staff_or_admin()`); khách đọc tệp của đơn mình (policy so khớp `<order_id>` với `is_own_order`); khách vãng lai chỉ upload bằng signed URL do server cấp.

**Dọn dẹp:** tệp của đơn đã giao hoặc hủy quá hạn lưu giữ bị xóa bằng cron; dòng `print_files` giữ lại metadata.

## 2. Realtime

| Kênh | Bảng | Ai nghe | Dùng cho |
| --- | --- | --- | --- |
| `print-queue:<uuid>` | `queue_entries`, `printers`, `print_progresses`, `print_incidents`, `print_orders` | Nhân viên | Màn hình hàng đợi và trạng thái máy cập nhật không cần tải lại (#91) |
| `order:<id>` | `print_orders`, `print_progresses` | Khách đang đăng nhập | Theo dõi đơn trực tiếp |
| `notifications` | `notifications` | Khách đang đăng nhập | Thông báo nhận hàng |

Nguyên tắc:

1. Thêm bảng vào publication `supabase_realtime` bằng migration; mặc định không thêm bảng nhạy cảm.
2. Realtime tuân RLS: khách chỉ nhận thay đổi của dòng mình đọc được, nên không cần lọc ở client.
3. Realtime chỉ **báo có thay đổi**; client nhận sự kiện rồi tải lại dữ liệu qua service, tránh dựng trạng thái từ payload.
4. Mất kết nối thì client tải lại toàn bộ khi nối lại và vẫn có nút làm mới.
5. Gọi `supabase.realtime.setAuth()` trước khi `subscribe()`. Nối trước khi có token thì kênh mang quyền `anon` và RLS chặn mọi thay đổi mà không báo lỗi.
6. Khách vãng lai không dùng Realtime; trang theo dõi dùng polling 30 giây qua Route Handler.

## 3. Thông báo ra ngoài

Thông báo gửi SMS/email đi qua bảng `notification_outbox` (đã có), xử lý bởi `POST /api/cron/delivery`: chạy lại an toàn, mỗi dòng gửi tối đa một lần thành công.
