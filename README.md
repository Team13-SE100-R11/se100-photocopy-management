# SE100 – Quản lý tiệm photocopy (PrintFlow)

Hệ thống quản lý tiệm photocopy và in ấn một chi nhánh: đơn in, hàng đợi và máy in, vật tư, khách hàng, thanh toán và giao nhận, báo cáo.

## Cấu trúc repo

| Thư mục | Nội dung |
| ------- | -------- |
| [`frontend/`](frontend/) | Ứng dụng Next.js (giao diện, và về sau cả API route theo ADR-001) |
| [`docs/`](docs/) | ADR, thiết kế dữ liệu từng phân hệ, quy trình làm việc |
| [`supabase/`](supabase/) | Migration, `seed.sql` và cấu hình Supabase local |

## Chạy giao diện

```bash
cd frontend
npm install     # lần đầu, hoặc khi package.json thay đổi
npm run dev     # http://localhost:3000
```

Các lệnh khác (đều chạy trong `frontend/`): `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`.

Mặc định app chạy dữ liệu mẫu. Mở http://localhost:3000 rồi chọn khu vực, hoặc vào thẳng:

| Khu vực | Đường dẫn |
| ------- | --------- |
| Khách hàng (đặt in, báo giá, chuyển khoản, theo dõi đơn) | `/order` |
| Nhân viên | `/staff` |
| Quản trị viên | `/admin` |

Toàn bộ dữ liệu là dữ liệu mẫu. Trong menu avatar có mục chuyển nhanh giữa các khu vực.

## Kiểm tra trước khi tạo PR

Trong `frontend/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. CI chạy đúng các lệnh này, kèm một job áp toàn bộ migration và `supabase/seed.sql` lên Postgres cục bộ. Quy trình nhánh, PR và migration xem [docs/quy-trinh.md](docs/quy-trinh.md).

## Chạy dữ liệu mẫu và bật Supabase

Sao chép `frontend/.env.example` thành `frontend/.env.local`. Mặc định `NEXT_PUBLIC_USE_MOCK=true`, các màn hình dùng dữ liệu mẫu. Auth demo yêu cầu `AUTH_ENABLED=false`.

Để bật Supabase Auth, đặt `AUTH_ENABLED=true`, điền URL, publishable key, secret key và `AUTH_SECRET` (tối thiểu 32 ký tự). Cấu hình URL callback/email trong Supabase Auth, gồm `/auth/callback` và `/reset-password`. Đặt `NEXT_PUBLIC_SITE_URL` bằng origin đang chạy.

| Biến | Ý nghĩa |
| ---- | ------- |
| `AUTH_ENABLED=true` | Bật bắt buộc đăng nhập; mỗi vai trò chỉ vào được khu vực của mình |
| `AUTH_SECRET` | Khóa ký xác minh OTP, tối thiểu 32 ký tự |
| `NEXT_PUBLIC_USE_MOCK=false` | Tắt dữ liệu giả; chỉ bật sau khi dịch vụ live tương ứng đã sẵn sàng |
| `NEXT_PUBLIC_LIVE_MODULES` | Danh sách phân hệ live cách nhau bằng dấu phẩy; ví dụ `accounts,delivery` |
| `PHONE_OTP_PROVIDER_URL`, `PHONE_OTP_PROVIDER_TOKEN` | Webhook SMS OTP, cần khi tắt mock |
| `CRON_SECRET` | Bearer secret cho `POST /api/cron/delivery`, tối thiểu 32 ký tự |

Khi dùng mock, mã OTP thử là `123456` (chỉ development). Tạo tài khoản thật cần nhà cung cấp SMS OTP được cấu hình.

Áp dụng migration bằng Supabase CLI từ thư mục repo sau khi cấu hình local Supabase:

```bash
cd frontend
npm run db:start
npm run db:reset
```

Đặt lịch gọi `POST /api/cron/delivery` mỗi giờ với header `Authorization: Bearer <CRON_SECRET>` để chạy nhắc nhận và xử lý notification outbox.

Các phân hệ live đang phụ thuộc schema của những nhánh/module khác:

- Tạo đơn trực tuyến và file cần #13 cùng API orders #65–67. Khi `orders` live, nút gửi đơn bị khóa để không lưu nhầm vào localStorage.
- Hàng đợi/tiến trình in cần `print_configs` #13 và `queue_entries` #15. Server actions và RPC có sẵn, nhưng workspace hàng đợi hiện vẫn ở chế độ mock.
- Thu tiền/giao cần PaymentService/schema #14, cùng hạng mục in #13. Chế độ live chưa cho xác nhận giao.
- In lại thật cần #13/#15; hoàn tiền thật cần #14. Khi thiếu các phần đó, khiếu nại vẫn được giữ mở.

Tài khoản demo chỉ dùng khi mock mode:

| Vai trò | Email | Mật khẩu |
| ------- | ----- | -------- |
| Khách | `khach@printflow.vn` | `Khach@123` |
| Nhân viên | `nhanvien@printflow.vn` | `Staff@123` |
| Quản trị | `admin@printflow.vn` | `Admin@123` |

Chi tiết cấu trúc mã nguồn xem [`frontend/src/modules/README.md`](frontend/src/modules/README.md).
