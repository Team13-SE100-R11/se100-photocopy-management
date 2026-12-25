# Lưu tệp và realtime (#148)

> Bucket `print-files` có ở migration `20261223000000_orders.sql`. Publication `supabase_realtime` gồm `notifications` (`20261221…`) và năm bảng của hàng đợi in (`20261227040000_queue_realtime.sql`).

## 1. Lưu tệp in (Supabase Storage)

| Mục | Quyết định |
| --- | --- |
| Bucket | `print-files`, **private** |
| Đường dẫn | `customers/<account_id>/<thời-điểm>-<mã-ngẫu-nhiên>-<tên-tệp-đã-làm-sạch>` khi đã đăng nhập; `guests/<thời-điểm>-<mã-ngẫu-nhiên>-<tên-tệp-đã-làm-sạch>` cho khách vãng lai |
| Giới hạn | ≤ 50 MB mỗi tệp (khớp ràng buộc `print_files` ở `docs/data/orders.md`); định dạng PDF, DOCX, PPTX, JPG, PNG |
| Metadata | Bảng `print_files`: `source_type`, `storage_bucket`, `storage_path`, `file_size_bytes`, số trang |
| Link ngoài | Drive/OneDrive lưu `external_url`, không sao chép vào Storage |

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant A as Route Handler
  participant S as Storage
  participant DB as PostgreSQL
  B->>A: POST /api/orders/upload-url (tên, loại, kích thước)
  A->>A: Kiểm định dạng, dung lượng, số tệp
  A-->>B: Signed upload URL và đường dẫn tệp
  B->>S: Tải tệp lên
  B->>A: POST /api/orders (đơn, cấu hình in, đường dẫn các tệp)
  A->>DB: Tạo print_orders, print_files, print_configs trong một giao dịch
  A-->>B: Mã đơn
```

**Truy cập:** không bao giờ để bucket công khai. Nhân viên đọc qua phiên của họ (policy storage kiểm `is_staff_or_admin()`); khách đọc tệp trong thư mục `customers/<account_id>` của mình (policy so khớp với `current_account_id()`); khách vãng lai chỉ upload bằng signed URL do server cấp. Mở tệp qua `GET /api/files/[id]`: link có hạn 5 phút, chỉ cấp khi người gọi đọc được dòng `print_files`.

**Dọn dẹp (chưa có):** dự kiến xóa tệp của đơn đã giao hoặc hủy quá hạn lưu giữ bằng cron; dòng `print_files` giữ lại metadata.

## 2. Realtime

| Kênh | Bảng | Ai nghe | Dùng cho |
| --- | --- | --- | --- |
| `print-queue:<uuid>` | `queue_entries`, `printers`, `print_progresses`, `print_incidents`, `print_orders` | Nhân viên | Màn hình hàng đợi và trạng thái máy cập nhật không cần tải lại (#91) |
| `customer-orders:<customerId>` | `print_orders` | Khách đang đăng nhập | Theo dõi đơn trực tiếp |
| `customer-notices:<customerId>` | `notifications` | Khách đang đăng nhập | Thông báo về đơn của khách |
| `account-notices:<accountId>` | `notifications` | Nhân viên, Admin | Thông báo gửi cho tài khoản nội bộ |

Nguyên tắc:

1. Thêm bảng vào publication `supabase_realtime` bằng migration; mặc định không thêm bảng nhạy cảm.
2. Realtime tuân RLS: khách chỉ nhận thay đổi của dòng mình đọc được, nên không cần lọc ở client.
3. Realtime chỉ **báo có thay đổi**; client nhận sự kiện rồi tải lại dữ liệu qua service, tránh dựng trạng thái từ payload.
4. Mất kết nối thì client tải lại toàn bộ khi nối lại và vẫn có nút làm mới.
5. Gọi `supabase.realtime.setAuth()` trước khi `subscribe()`. Nối trước khi có token thì kênh mang quyền `anon` và RLS chặn mọi thay đổi mà không báo lỗi.
6. Khách vãng lai không dùng Realtime: tra cứu bằng mã đơn và số điện thoại qua `POST /api/orders/lookup`. Tự làm mới định kỳ **chưa có**, khách bấm tra cứu lại để xem trạng thái mới.

## 3. Thông báo ra ngoài

Thông báo gửi SMS/email đi qua bảng `notification_outbox` (đã có), xử lý bởi `POST /api/cron/delivery`: chạy lại an toàn, mỗi dòng gửi tối đa một lần thành công.
