# Thiết kế phân quyền: vai trò, proxy, RLS (#147)

## 1. Ba lớp bảo vệ

```mermaid
flowchart LR
  R["Yêu cầu"] --> P["1. proxy.ts\nChuyển hướng theo vai trò"]
  P --> S["2. Server: kiểm tài khoản,\nvai trò, quyền (permissions)"]
  S --> D["3. PostgreSQL RLS\nChốt cuối"]
```

| Lớp | Vị trí | Mục đích | Không được dựa vào để |
| --- | --- | --- | --- |
| 1. Proxy | `src/proxy.ts` | Điều hướng nhanh, tránh người dùng vào nhầm khu vực | Bảo mật dữ liệu |
| 2. Server | Server Action, Route Handler | Kiểm đăng nhập, `is_active`, vai trò, quyền chi tiết, quy tắc nghiệp vụ (hạn mức hoàn tiền…) | Thay cho RLS |
| 3. RLS | `supabase/migrations` | Giới hạn dòng mà mỗi phiên đọc/ghi được | Quy tắc nghiệp vụ phức tạp |

## 2. Vai trò và quyền

Ba vai trò hệ thống (`roles.code`): `admin`, `staff`, `customer`. Quyền chi tiết ở `permissions` + `role_permissions` (ví dụ `pricing.manage`, `payments.refund`, `delivery.confirm_abandoned`).

| Vai trò | Khu vực | Phạm vi |
| --- | --- | --- |
| `admin` | `/admin` | Toàn bộ quyền; trigger `prevent_revoke_admin_rbac` chặn thu hồi quyền của admin |
| `staff` | `/staff` | Đơn, khách, thu tiền, hàng đợi, in, giao nhận, vật tư; không có `pricing.manage`, `payments.refund` (chỉ duyệt hoàn tiền tới hạn mức `staffRefundLimit` của chính sách) |
| `customer` | `/order` | Đơn, báo giá, thanh toán của chính mình; gửi khiếu nại |
| Khách vãng lai | `/order` (chưa đăng nhập) | Không có tài khoản; đặt và tra cứu đơn qua Route Handler xác minh `order_code + số điện thoại` (OTP) |

Tài khoản khóa (`accounts.is_active = false`) mất quyền ở cả ba lớp.

## 3. Hàm hỗ trợ RLS

| Hàm | Trả về |
| --- | --- |
| `current_account_id()` | `accounts.id` của phiên hiện tại (chỉ tài khoản đang hoạt động) |
| `current_role_code()` | `admin`, `staff`, `customer` hoặc `null` |
| `is_staff_or_admin()` | `boolean` |
| `has_permission(code)` | Tài khoản hiện tại có quyền này trong `role_permissions` hay không |
| `my_permissions()` | Danh sách quyền của tài khoản hiện tại, dùng để ẩn menu |
| `is_own_order(order_id)` | Đơn thuộc khách đang đăng nhập (migration #14) |

Các hàm là `security definer` với `search_path = ''` để tránh bị chèn schema, và `stable` để Postgres cache trong một câu lệnh.

## 4. Ma trận RLS hiện có

| Nhóm bảng | `admin` | `staff` | `customer` | `anon` |
| --- | --- | --- | --- | --- |
| `roles`, `printers`, `price_*` | Đọc/ghi (`price_*`, `roles` chỉ admin ghi) | Đọc; `printers` ghi được | Đọc | Không |
| `accounts` | Toàn quyền | Chỉ dòng của mình | Chỉ dòng của mình | Không |
| `customers` | Toàn quyền | Toàn quyền | Chỉ hồ sơ của mình | Không |
| `print_orders`, `print_files`, `print_configs`, `payments`, `invoices`, `refund_requests`, `order_status_history` | Đọc; ghi qua RPC | Đọc; ghi qua RPC | Đọc của mình | Không |
| Kho: `suppliers`, `supplies`, `stock_receipts`, `stock_alerts` | Đọc/ghi | Đọc; ghi khi có `inventory.manage` | Không | Không |
| Hàng đợi, bảo trì, ca, hộp mực | Toàn quyền | Toàn quyền (ca: đọc) | Không | Không |

Chi tiết từng bảng nằm ở mục "Row Level Security" của `docs/data/<phân-hệ>.md`.

Quyền chi tiết Admin gán ở màn hình Tài khoản được kiểm ở ba nơi: menu (`nav-config.ts`), Server Action (`src/lib/action-auth.ts`) và RPC trong database.

## 5. Quy tắc viết RLS mới

1. Bảng mới bật RLS ngay trong migration tạo bảng; mặc định không policy = không ai truy cập.
2. Dùng các hàm ở mục 3, không tự truy vấn `accounts` trong policy (tránh đệ quy RLS).
3. Cột người dùng không được tự sửa (`no_show_count`, `is_prepay_required`, `status`) chỉ cho ghi qua server (service role) hoặc hàm `security definer`, không mở policy `update` cho khách.
4. Kiểm thử RLS bằng ít nhất ba phiên: nhân viên, khách sở hữu, khách khác (không thấy gì).
5. Service role (`lib/supabase/admin.ts`) chỉ dùng trong server cho tác vụ hệ thống (cron, khách vãng lai); mỗi chỗ dùng phải tự kiểm quyền vì RLS không còn bảo vệ.
