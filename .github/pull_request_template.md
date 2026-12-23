## Issue

Closes #

## Thay đổi

<!-- Mô tả ngắn: làm gì, vì sao. Không liệt kê lại diff. -->

## Cách kiểm thử

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (trong `frontend/`) đều qua
- [ ] Nếu đổi DB: `npm run db:reset` chạy sạch, `seed.sql` vẫn chạy, đã thử RLS với tài khoản nhân viên và khách
- [ ] Nếu đổi giao diện: đã xem trên PC và mobile

<!-- Ghi kết quả hoặc ảnh chụp màn hình nếu có. -->

## Kiểm tra trước khi xin review

- [ ] Đạt từng dòng tiêu chí của issue
- [ ] Không có thay đổi ngoài phạm vi issue
- [ ] Không commit khóa bí mật, `.env.local`
- [ ] Migration mới là file mới, không sửa migration đã merge
