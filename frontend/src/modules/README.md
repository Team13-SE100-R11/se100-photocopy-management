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

Code dùng chung giữa các phân hệ: `src/components/ui` (shadcn/ui), `src/lib`.
