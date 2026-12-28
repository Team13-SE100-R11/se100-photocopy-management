# SE100 – Quản lý tiệm photocopy (Printora)

Hệ thống quản lý tiệm photocopy và in ấn một chi nhánh: đơn in, hàng đợi và máy in, vật tư, khách hàng, thanh toán và giao nhận, báo cáo.

**Bản web:** https://se100-photocopy-management.vercel.app (trang giới thiệu tại `/`, khách đặt in tại `/order`; nhân viên và Admin đăng nhập tại `/login`). Nhánh `main` được Vercel tự deploy.

## Cấu trúc repo

| Thư mục | Nội dung |
| ------- | -------- |
| [`frontend/`](frontend/) | Ứng dụng Next.js (giao diện, server action và API route) |
| [`docs/`](docs/) | ADR, kiến trúc, thiết kế dữ liệu từng phân hệ, quy trình làm việc, [hướng dẫn sử dụng](docs/huong-dan-su-dung.md) |
| [`supabase/`](supabase/) | Migration, `seed.sql` và cấu hình Supabase local |

## Chạy giao diện

```bash
cd frontend
npm install     # lần đầu, hoặc khi package.json thay đổi
npm run dev     # http://localhost:3000
```

Các lệnh khác (đều chạy trong `frontend/`): `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`.

Chưa có `frontend/.env.local` thì app chạy bằng dữ liệu mẫu, không cần Supabase:

| Khu vực | Đường dẫn |
| ------- | --------- |
| Trang giới thiệu | `/` |
| Khách hàng | `/order` |
| Nhân viên | `/staff` |
| Admin | `/admin` |

## Kiểm tra trước khi tạo PR

Trong `frontend/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. CI chạy đúng các lệnh này, kèm một job áp toàn bộ migration và `supabase/seed.sql` lên Postgres cục bộ. Quy trình nhánh, PR và migration xem [docs/quy-trinh.md](docs/quy-trinh.md).

## Chạy dữ liệu mẫu và bật Supabase

Sao chép `frontend/.env.example` thành `frontend/.env.local`. Mặc định `NEXT_PUBLIC_USE_MOCK=true`, các màn hình dùng dữ liệu mẫu. Auth demo yêu cầu `AUTH_ENABLED=false`.

Để bật Supabase Auth, đặt `AUTH_ENABLED=true`, điền URL, publishable key, secret key và `AUTH_SECRET` (tối thiểu 32 ký tự). Cấu hình URL callback/email trong Supabase Auth, gồm `/auth/callback` và `/reset-password`. Đặt `NEXT_PUBLIC_SITE_URL` bằng origin đang chạy.

| Biến | Ý nghĩa |
| ---- | ------- |
| `AUTH_ENABLED=true` | Bật bắt buộc đăng nhập; mỗi vai trò chỉ vào được khu vực của mình |
| `AUTH_SECRET` | Khóa ký phiên, tối thiểu 32 ký tự |
| `NEXT_PUBLIC_USE_MOCK=false` | Tắt dữ liệu giả; chỉ bật sau khi dịch vụ live tương ứng đã sẵn sàng |
| `NEXT_PUBLIC_LIVE_MODULES` | Danh sách phân hệ live cách nhau bằng dấu phẩy; ví dụ `accounts,delivery` |
| `AI_FORMAT_ENABLED=true`, `AI_API_KEY` | Bật phần AI của trang Kiểm tra định dạng. Khóa chỉ dùng phía server, không đặt vào biến `NEXT_PUBLIC_*` và không commit |
| `AI_MODEL` | Model AI, để trống thì dùng `claude-haiku-5-5` |
| `CRON_SECRET` | Bearer secret cho `POST /api/cron/delivery`, tối thiểu 32 ký tự |

Đăng ký chỉ cần điền đủ thông tin, không có mã OTP. Số điện thoại đã có hồ sơ tại tiệm sẽ không tự đăng ký được. Chạy `npm run dev` khi chưa cấu hình Supabase thì tự vào sẵn tài khoản mẫu, không cần đăng nhập.

Áp dụng migration bằng Supabase CLI từ thư mục repo sau khi cấu hình local Supabase:

```bash
cd frontend
npm run db:start
npm run db:reset
```

Đặt lịch gọi mỗi giờ, kèm header `Authorization: Bearer <CRON_SECRET>`: `POST /api/cron/delivery` để nhắc nhận hàng và gửi thông báo, `POST /api/cron/auto-cancel-orders` để hủy đơn quá 24 giờ chưa xác nhận. Bảng giá đến ngày áp dụng và lịch bảo trì đến giờ được database tự xử lý mỗi phút bằng `pg_cron`, không cần đặt lịch bên ngoài.

Trạng thái từng phân hệ khi bật trong `NEXT_PUBLIC_LIVE_MODULES`:

| Phân hệ | Đã chạy dữ liệu thật | Còn dữ liệu mẫu |
| ------- | -------------------- | --------------- |
| `accounts` | Đăng nhập, phân quyền, khách hàng, hỗ trợ | Đăng ký không cần OTP |
| `orders` | Tạo đơn, tải và mở tệp, xác nhận, tạm dừng, hủy, theo dõi | |
| `pricing` | Bảng giá, lịch áp dụng giá mới, giá ở trang đặt in và quầy, báo giá 30 phút, cọc, lưu chính sách theo phiên bản | |
| `printers` | Hàng đợi in, chọn máy, sản lượng, sự cố, máy in, lịch bảo trì, cập nhật tức thời. Bật cùng `orders` | Phân công theo ca |
| `inventory` | Vật tư, nhập kho, cảnh báo tồn | |
| `reports` | Tổng quan, báo cáo, duyệt bản quyền, chốt ca, đối chiếu và chốt kỳ | |
| `delivery` | Thu tiền còn lại, xác nhận giao, nhắc nhận hàng, ghi nhận bỏ đơn | |

Tài khoản demo chỉ dùng khi mock mode:

| Vai trò | Đăng nhập | Mật khẩu |
| ------- | --------- | -------- |
| Khách | `0912345678` | `Khach@123` |
| Nhân viên | `nhanvien01` | `Nhanvien@123` |
| Quản trị | `chutiem` | `Chutiem@123` |

Chi tiết cấu trúc mã nguồn xem [`frontend/src/modules/README.md`](frontend/src/modules/README.md).
