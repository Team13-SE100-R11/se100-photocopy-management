# Tổng hợp lỗi và theo dõi khắc phục

- **Issue theo dõi chính:** #134 — Tổng hợp lỗi thành issue và theo dõi sửa
- **Thuộc epic:** #129 — `[Phase 3][Test] Kiểm thử trọn luồng và sửa lỗi`
- **Tài liệu kịch bản đối chiếu:** [kich-ban-kiem-thu.md](kich-ban-kiem-thu.md)

## 1. Bảng theo dõi lỗi

| STT | Issue | Mô tả ngắn | Mức độ | Phân hệ | Nguồn phát hiện | PR / Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | #212 | Khách tự sửa được giá đơn của mình qua `transition_print_order` (`update_config`) | Cao (Bảo mật tiền) | `orders`, `pricing` | Review PR #194 | Đã sửa & đóng (**PR #221**, đã merge vào `main`) |
| 2 | #213 | `POST /api/orders` lưu thẳng giá/cọc trình duyệt gửi thay vì tính lại phía server | Cao (Bảo mật tiền) | `orders`, `pricing` | Review PR #194 | Đã sửa & đóng (**PR #221**, đã merge vào `main`) |
| 3 | #225 | Nút "Xác nhận đã nhận đủ" ở `Thanh toán & Giao nhận` chưa lưu DB khi bật Supabase thật (`inventory-workspace.tsx`) | Cao | `delivery`, `pricing` | Rà soát luồng `#130` / `#131` | Đã sửa & đóng (**PR #229**, đã merge vào `main`) |
| 4 | #222 | Cổng khách chưa yêu cầu trả trước 100% với khách bỏ đơn ≥ 2 lần khi đơn ≤ 200.000đ (`portal-pricing.ts`) | Trung bình | `orders`, `pricing` | Đối chiếu UC 4.4.4 / `#132` | Đã sửa & đóng (**PR #227**, đã merge vào `main`; bổ sung E2E đơn nhỏ `20.000đ`) |
| 5 | #211 | Khiếu nại: chọn hoàn tiền thì tạo yêu cầu hoàn tiền thật | Trung bình | `accounts`, `pricing` | Review sau gộp | Đã xử lý đầy đủ bằng `decide_quality_claim` ở **PR #237** (đã merge vào `main`); PR #244 đóng do trùng phạm vi; issue #211 đã đóng tham chiếu #237 |
| 6 | #210 | Đặt lịch chạy tự động cho thông báo, nhắc nhận hàng và tự hủy đơn | Trung bình | `delivery`, `orders` | Review sau gộp | Đã sửa & đóng (**PR #243**, đã merge vào `main`) |
| 7 | #209 | Theo dõi đơn của khách chưa cập nhật tức thời | Trung bình | `orders`, `delivery` | Review sau gộp | Đã sửa & đóng (**PR #242**, đã merge vào `main`) |
| 8 | #223 | Số liệu Tổng quan (`debtOverdueOrders`), Chốt ca (`transfer_total`) và Chốt kỳ (`counted` null) lệch nhẹ sau PR #208 | Thấp | `reports` | Review PR #208 | Đã sửa & đóng (**PR #228**, đã merge vào `main`) |
| 9 | #224 | Tệp in khách vãng lai ở thư mục `guests/` không mở lại được bằng tài khoản khách sau khi gắn đơn (`#62`) | Thấp | `orders`, Storage | Review PR #208 | Đã sửa & đóng (**PR #228**, đã merge vào `main`) |
| 10 | – | 33 lỗi BUG-01 đến BUG-33 và 3 lỗi tìm thêm khi sửa | 4 nghiêm trọng, 11 cao | Tất cả | [Kiểm thử toàn hệ thống 28/12/2026](bao-cao-kiem-thu-2026-12-28.md) | Đã sửa ở nhánh `fix/loi-kiem-thu-2026-12-28`, chờ review |

## 2. Kết quả chạy kiểm thử tự động mới nhất

- **Lint & Typecheck:** `npm run lint` (`0` lỗi), `npm run typecheck` đạt.
- **Unit test (Vitest):** `19/19` tệp, `126/126` test đạt.
- **Migration, seed & pgTAP (`npm run db:test`, chạy cục bộ 28/12/2026):** `29` tệp migration áp sạch, `12/12` tệp pgTAP (`71/71` test) đạt.
- **Playwright E2E (`#131`, `#132`, `#222`, chế độ mock):** `8/8` kịch bản đạt trên Chromium (`remote-to-delivery`: `3/3`, `guest-and-tracking`: `5/5`).
- **SQL smoke test `#212` (PR `#221`):** `5/5` đạt trên PostgreSQL cục bộ (`BEGIN ... ROLLBACK`).

## 3. Quy ước cập nhật & hạng mục còn lại của epic #129
1. Mỗi lỗi mới phát hiện (bao gồm kiểm thử mobile thật `#133` và kiểm tra dữ liệu trên Supabase Demo `#136`) phải tạo issue gắn nhãn `bug`, đính kèm bước tái hiện / ảnh chụp nếu có.
2. Khi mở PR sửa lỗi, ghi `Closes #<số-issue>` trong mô tả PR và cập nhật cột **PR / Trạng thái** trong bảng trên.
3. **Checklist Supabase Demo (`#136`) trước buổi báo cáo:** đảm bảo áp đủ toàn bộ `29` migration trong `supabase/migrations/` (từ `20261117000000_shared_tables.sql` đến `20261230000000_sua_loi_kiem_thu.sql`, đặc biệt `19` migration từ `20261226000000` trở về sau) và kiểm thử khói với tài khoản thật cho các luồng mức Cao (`#212`, `#213`, `#225`).
4. **Tiến độ epic `#129`:** `#130`, `#131`, `#132` đã `CLOSED`; `#134` đóng khi PR cập nhật này được merge; giữ `#129` mở cho đến khi `#133` (*Kiểm thử giao diện mobile trên điện thoại thật*, `ngocxuyen0629`) hoàn tất.
