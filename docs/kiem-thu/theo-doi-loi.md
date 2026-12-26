# Tổng hợp lỗi và theo dõi khắc phục

- **Issue theo dõi chính:** #134 — Tổng hợp lỗi thành issue và theo dõi sửa
- **Thuộc epic:** #129 — `[Phase 3][Test] Kiểm thử trọn luồng và sửa lỗi`
- **Tài liệu kịch bản đối chiếu:** [kich-ban-kiem-thu.md](kich-ban-kiem-thu.md)

## 1. Bảng theo dõi lỗi

| STT | Issue | Mô tả ngắn | Mức độ | Phân hệ | Nguồn phát hiện | PR / Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | #212 | Khách tự sửa được giá đơn của mình qua `transition_print_order` (`update_config`) | Cao (Bảo mật tiền) | `orders`, `pricing` | Review PR #194 | Đã sửa tại **PR #221** (chờ áp migration & merge) |
| 2 | #213 | `POST /api/orders` lưu thẳng giá/cọc trình duyệt gửi thay vì tính lại phía server | Cao (Bảo mật tiền) | `orders`, `pricing` | Review PR #194 | Đã sửa tại **PR #221** (chờ áp migration & merge) |
| 3 | #225 | Nút "Xác nhận đã nhận đủ" ở `Thanh toán & Giao nhận` chưa lưu DB khi bật Supabase thật (`inventory-workspace.tsx`) | Cao | `delivery`, `pricing` | Rà soát luồng `#130` / `#131` | Mở — chưa sửa |
| 4 | #222 | Cổng khách chưa yêu cầu trả trước 100% với khách bỏ đơn ≥ 2 lần khi đơn ≤ 200.000đ (`portal-pricing.ts`) | Trung bình | `orders`, `pricing` | Đối chiếu UC 4.4.4 / `#132` | Mở — chưa sửa |
| 5 | #211 | Khiếu nại: chọn hoàn tiền thì tạo yêu cầu hoàn tiền thật | Trung bình | `accounts`, `pricing` | Review sau gộp | Mở — đang giao Xuyến |
| 6 | #210 | Đặt lịch chạy tự động cho thông báo, nhắc nhận hàng và tự hủy đơn | Trung bình | `delivery`, `orders` | Review sau gộp | Mở — đang giao Xuyến |
| 7 | #209 | Theo dõi đơn của khách chưa cập nhật tức thời | Trung bình | `orders`, `delivery` | Review sau gộp | Mở — đang giao Xuyến |
| 8 | #223 | Số liệu Tổng quan (`debtOverdueOrders`), Chốt ca (`transfer_total`) và Chốt kỳ (`counted` null) lệch nhẹ sau PR #208 | Thấp | `reports` | Review PR #208 | Mở — chưa sửa |
| 9 | #224 | Tệp in khách vãng lai ở thư mục `guests/` không mở lại được bằng tài khoản khách sau khi gắn đơn (`#62`) | Thấp | `orders`, Storage | Review PR #208 | Mở — chưa sửa |

## 2. Kết quả chạy kiểm thử tự động hiện tại

- **Unit test (Vitest):** `5/5` tệp, `43/43` test đạt trên `main` (và `6/6` tệp, `53/53` test trên **PR #221**).
- **Playwright E2E (`#131`, `#132`, chế độ mock):** `7/7` kịch bản đạt trên Chromium (`remote-to-delivery`: `3/3`, `guest-and-tracking`: `4/4`).
- **SQL smoke test `#212` (PR #221):** `5/5` đạt trên PostgreSQL cục bộ (`BEGIN ... ROLLBACK`).

## 3. Quy ước cập nhật trạng thái
1. Mỗi lỗi mới phát hiện (bao gồm kiểm thử mobile thật `#133` và thử tài khoản thật trên Supabase Dev/Demo) phải tạo issue gắn nhãn `bug`, đính kèm bước tái hiện / ảnh chụp nếu có.
2. Khi mở PR sửa lỗi, ghi `Closes #<số-issue>` trong mô tả PR và cập nhật cột **PR / Trạng thái** trong bảng trên.
3. Chỉ đóng **#134** khi tất cả lỗi mức **Cao** đã merge vào `main` và kiểm chứng lại trên Supabase Dev/Demo.
