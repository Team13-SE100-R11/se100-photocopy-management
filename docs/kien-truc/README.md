# Thiết kế kiến trúc hệ thống (#142)

Công nghệ đã chốt ở [ADR-001](../adr/ADR-001-chot-cong-nghe.md): Next.js (App Router) + TypeScript, Supabase (PostgreSQL, Auth, RLS, Storage, Realtime), Vercel, GitHub Actions.

| Issue | Tài liệu | Nội dung |
| --- | --- | --- |
| #143 | [01-tong-the.md](01-tong-the.md) | Sơ đồ kiến trúc tổng thể: trình duyệt, Next.js, Supabase, Vercel |
| #144 | [02-ba-tang.md](02-ba-tang.md) | 3 tầng GUI/BUS/DAO/DTO và ánh xạ sang thư mục code |
| #145 | [03-thanh-phan.md](03-thanh-phan.md) | Sơ đồ thành phần theo phân hệ và phụ thuộc giữa các phân hệ |
| #146 | [04-quy-uoc-api.md](04-quy-uoc-api.md) | Quy ước API route, xử lý lỗi, đặt tên service/repository/DTO |
| #147 | [05-phan-quyen.md](05-phan-quyen.md) | Vai trò, proxy, Row Level Security |
| #148 | [06-luu-tep-realtime.md](06-luu-tep-realtime.md) | Lưu tệp (Storage) và realtime cho hàng đợi, thông báo |
| #149 | [07-trien-khai.md](07-trien-khai.md) | Sơ đồ triển khai: dev, demo, link xem thử |

Các tài liệu mô tả **hiện trạng** của repo và đánh dấu rõ phần **chưa làm** (đề xuất). Khi code thay đổi, cập nhật tài liệu cùng PR.
