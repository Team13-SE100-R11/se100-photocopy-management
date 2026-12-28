# Modules (phân hệ)

Mỗi phân hệ là một thư mục, chia theo kiến trúc 3 tầng GUI / BUS / DAO / DTO:

| Thư mục          | Tầng | Vai trò                                                       |
| ---------------- | ---- | ------------------------------------------------------------- |
| `components/`    | GUI  | Component React riêng của phân hệ (form, bảng, dialog…)       |
| `services/`      | BUS  | Nghiệp vụ, kiểm tra quy tắc; chỉ gọi repository, không gọi DB |
| `repositories/`  | DAO  | Truy cập Supabase (query, insert, update)                     |
| `dto/`           | DTO  | Kiểu dữ liệu vào/ra giữa các tầng và với API route            |

Trang (route) nằm ở `src/app/`, chỉ ghép component và gọi service.
Phân hệ khác chỉ được import qua `index.ts` của `services/` hoặc `dto/`, không import thẳng `repositories/`.

| Thư mục       | Phân hệ                                   |
| ------------- | ----------------------------------------- |
| `accounts`    | Tài khoản, khách hàng, khiếu nại          |
| `orders`      | Đơn in, tệp in, cấu hình in               |
| `pricing`     | Bảng giá, báo giá, thanh toán, hoàn tiền  |
| `printers`    | Hàng đợi, máy in, bảo trì                 |
| `production`  | Tiến trình in, sự cố                      |
| `delivery`    | Giao nhận, thông báo                      |
| `inventory`   | Vật tư, nhập kho                          |
| `reports`     | Chính sách, bản quyền, báo cáo            |
| `formatting`  | Kiểm tra định dạng tệp Word, nhờ AI đọc và sửa |

Code dùng chung giữa các phân hệ: `src/components/ui` (shadcn/ui), `src/lib`.

## Hợp đồng giữa các tầng (#10)

Mỗi phân hệ có `dto/contracts.ts` (kiểu vào/ra) và `services/contracts.ts` (interface `…Service`, `…Repository`), khớp với `docs/data/<phân-hệ>.md` và `docs/kien-truc/04-quy-uoc-api.md`. Đây mới là **khai báo kiểu**; phần cài đặt thay dần dữ liệu mẫu khi nối Supabase. Kết quả trả về dùng `Result` và `BusinessError` ở `src/lib/service-result.ts`.
