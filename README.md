# SE100 – Quản lý tiệm photocopy (PrintFlow)

Hệ thống quản lý tiệm photocopy và in ấn một chi nhánh: đơn in, hàng đợi và máy in, vật tư, khách hàng, thanh toán và giao nhận, báo cáo.

## Cấu trúc repo

| Thư mục | Nội dung |
| ------- | -------- |
| [`frontend/`](frontend/) | Ứng dụng Next.js (giao diện, và về sau cả API route theo ADR-001) |
| [`docs/`](docs/) | ADR và thiết kế dữ liệu từng phân hệ |

## Chạy giao diện

```bash
cd frontend
npm install     # lần đầu, hoặc khi package.json thay đổi
npm run dev     # http://localhost:3000
```

Các lệnh khác (đều chạy trong `frontend/`): `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`.

Chưa có backend nên **không cần đăng nhập**: mở http://localhost:3000 rồi chọn khu vực, hoặc vào thẳng:

| Khu vực | Đường dẫn |
| ------- | --------- |
| Khách hàng (đặt in, báo giá, chuyển khoản, theo dõi đơn) | `/order` |
| Nhân viên | `/staff` |
| Quản trị viên | `/admin` |

Toàn bộ dữ liệu là dữ liệu mẫu. Trong menu avatar có mục chuyển nhanh giữa các khu vực.

## Bật đăng nhập (khi đã có backend)

Code đăng nhập và phân quyền theo vai trò đã có sẵn nhưng đang tắt. Bật bằng biến môi trường, **đặt cả lúc build lẫn lúc chạy**:

| Biến | Ý nghĩa |
| ---- | ------- |
| `AUTH_ENABLED=true` | Bật bắt buộc đăng nhập; mỗi vai trò chỉ vào được khu vực của mình |
| `AUTH_SECRET` | Khóa ký phiên, tối thiểu 16 ký tự. Bắt buộc ở production khi bật đăng nhập |

Khi bật, trang `/login` có tài khoản demo (chỉ dev; xóa khi nối Supabase Auth):

| Vai trò | Email | Mật khẩu |
| ------- | ----- | -------- |
| Khách | `khach@printflow.vn` | `Khach@123` |
| Nhân viên | `nhanvien@printflow.vn` | `Staff@123` |
| Quản trị | `admin@printflow.vn` | `Admin@123` |

Chi tiết cấu trúc mã nguồn xem [`frontend/src/modules/README.md`](frontend/src/modules/README.md).
