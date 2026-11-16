# ADR-001: Chốt công nghệ – Next.js, Supabase, Vercel

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 2026-11-14
- **Liên quan:** #1, #2

## Bối cảnh

Nhóm cần xây hệ thống quản lý tiệm photocopy (đơn in, bảng giá, hàng đợi máy in, giao nhận, vật tư, báo cáo) trong khoảng 2 tuần, 5 người code song song. Yêu cầu:

- Có giao diện web cho khách và nhân viên, có link demo công khai để chấm bài.
- Có CSDL quan hệ, đăng nhập theo vai trò, lưu tệp in, cập nhật hàng đợi gần thời gian thực.
- Ít việc vận hành server; chi phí 0đ (gói miễn phí).
- Code theo kiến trúc 3 tầng GUI / BUS / DAO / DTO như môn học yêu cầu.

## Quyết định

| Hạng mục        | Chọn                                          |
| --------------- | --------------------------------------------- |
| Framework       | Next.js (App Router) + TypeScript             |
| Giao diện       | Tailwind CSS + shadcn/ui                      |
| CSDL, Auth      | Supabase (PostgreSQL, Auth, Row Level Security) |
| Lưu tệp, realtime | Supabase Storage, Supabase Realtime         |
| Hosting         | Vercel (deploy nhánh `main`, link xem thử cho PR) |
| CI              | GitHub Actions                                |

Một repo duy nhất: frontend và API route cùng nằm trong Next.js. Code nghiệp vụ tổ chức theo `src/modules/<phân-hệ>/{components,services,repositories,dto}`.

## Phương án đã cân nhắc

- **React SPA + backend riêng (Express/NestJS) + PostgreSQL tự host:** linh hoạt nhưng phải dựng và deploy hai dự án, tự làm auth, tự làm upload tệp — quá nhiều việc so với thời gian.
- **Firebase:** dễ dùng, nhưng NoSQL không hợp với dữ liệu nhiều quan hệ (đơn – tệp – thanh toán – hoàn tiền) và khó vẽ sơ đồ ERD cho báo cáo.
- **Laravel / Spring Boot:** quen với một số thành viên nhưng nhóm không đồng đều, hosting miễn phí kém hơn Vercel.

## Hệ quả

**Tích cực**
- Một ngôn ngữ (TypeScript) cho cả giao diện và nghiệp vụ; kiểu dữ liệu sinh từ schema Supabase.
- Auth, RLS, Storage, Realtime có sẵn; không phải vận hành server.
- Mỗi PR có link xem thử trên Vercel, tiện review và demo.

**Tiêu cực / rủi ro**
- Gói miễn phí Supabase giới hạn dung lượng (DB 500 MB, Storage 1 GB) và tạm dừng dự án khi không dùng 7 ngày → dùng 2 dự án (dev, demo), mở lại demo trước khi chấm.
- Phụ thuộc nhà cung cấp; logic nghiệp vụ đặt ở tầng service (BUS) để giảm phụ thuộc trực tiếp vào Supabase.
- Next.js bản mới có thay đổi lớn; thành viên cần đọc tài liệu đi kèm trong `node_modules/next/dist/docs/`.
