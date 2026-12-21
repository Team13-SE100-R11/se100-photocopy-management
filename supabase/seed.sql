-- =============================================================================
-- #6 – Dữ liệu mẫu cho môi trường dev/demo (chạy tự động sau `npm run db:reset`).
-- CHỈ dùng cho local/dev/demo, KHÔNG chạy trên production.
--
-- Tài khoản test (mật khẩu chung cho cả 4 tài khoản: Test@12345):
--   admin@printflow.test  – Admin
--   staff1@printflow.test – Nhân viên
--   staff2@printflow.test – Nhân viên
--   khach1@printflow.test – Khách hàng có tài khoản
--
-- Chưa có trong seed (chờ migration của phân hệ tương ứng):
--   bảng giá, báo giá, thanh toán (#14); hàng đợi, bảo trì (#15).
-- Seed idempotent ở mức `on conflict do nothing`; muốn nạp lại sạch dùng db:reset.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. auth.users + auth.identities (đăng nhập email/mật khẩu)
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000001', 'authenticated', 'authenticated',
   'admin@printflow.test',  crypt('Test@12345', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000002', 'authenticated', 'authenticated',
   'staff1@printflow.test', crypt('Test@12345', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000003', 'authenticated', 'authenticated',
   'staff2@printflow.test', crypt('Test@12345', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000004', 'authenticated', 'authenticated',
   'khach1@printflow.test', crypt('Test@12345', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select u.id, u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.email like '%@printflow.test'
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. accounts + employees
-- -----------------------------------------------------------------------------
insert into public.accounts (id, auth_user_id, username, email, role_id)
select v.id, v.auth_user_id, v.username, v.email, r.id
from (values
  ('22222222-2222-4222-8222-000000000001'::uuid, '11111111-1111-4111-8111-000000000001'::uuid, 'admin',  'admin@printflow.test',  'admin'),
  ('22222222-2222-4222-8222-000000000002'::uuid, '11111111-1111-4111-8111-000000000002'::uuid, 'staff1', 'staff1@printflow.test', 'staff'),
  ('22222222-2222-4222-8222-000000000003'::uuid, '11111111-1111-4111-8111-000000000003'::uuid, 'staff2', 'staff2@printflow.test', 'staff'),
  ('22222222-2222-4222-8222-000000000004'::uuid, '11111111-1111-4111-8111-000000000004'::uuid, 'khach1', 'khach1@printflow.test', 'customer')
) as v(id, auth_user_id, username, email, role_code)
join public.roles r on r.code = v.role_code
on conflict (id) do nothing;

insert into public.employees (employee_code, account_id, full_name, phone, position) values
  ('NV001', '22222222-2222-4222-8222-000000000001', 'Nguyễn Quản Trị',  '0900000001', 'Chủ cửa hàng'),
  ('NV002', '22222222-2222-4222-8222-000000000002', 'Trần Thu Ngân',    '0900000002', 'Nhân viên quầy'),
  ('NV003', '22222222-2222-4222-8222-000000000003', 'Lê Vận Hành',      '0900000003', 'Nhân viên vận hành máy in')
on conflict (employee_code) do nothing;

-- -----------------------------------------------------------------------------
-- 3. customers: 1 khách có tài khoản, 3 khách vãng lai (1 khách hay bỏ đơn)
-- -----------------------------------------------------------------------------
insert into public.customers (id, customer_code, account_id, customer_name, phone, email, is_guest, no_show_count) values
  ('33333333-3333-4333-8333-000000000001', 'KH001', '22222222-2222-4222-8222-000000000004', 'Phạm Minh Khách', '0911000001', 'khach1@printflow.test', false, 0),
  ('33333333-3333-4333-8333-000000000002', 'KH002', null, 'Võ Thị Sinh Viên',  '0911000002', null, true, 0),
  ('33333333-3333-4333-8333-000000000003', 'KH003', null, 'Đặng Văn Văn Phòng', '0911000003', null, true, 0),
  ('33333333-3333-4333-8333-000000000004', 'KH004', null, 'Hồ Hay Bỏ Đơn',     '0911000004', null, true, 2)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 4. printers: đủ các trạng thái hiện có trong schema (ready/busy/incident/maintenance/offline)
-- -----------------------------------------------------------------------------
insert into public.printers (id, code, name, printer_type, status, location) values
  ('44444444-4444-4444-8444-000000000001', 'MAY01', 'Canon iR2625 (đen trắng)',   'mono_laser',   'ready',       'Quầy 1'),
  ('44444444-4444-4444-8444-000000000002', 'MAY02', 'Ricoh MP C3004 (màu)',       'color_laser',  'busy',        'Quầy 1'),
  ('44444444-4444-4444-8444-000000000003', 'MAY03', 'Epson L15150 (phun màu A3)', 'inkjet',       'incident',    'Quầy 2'),
  ('44444444-4444-4444-8444-000000000004', 'MAY04', 'HP DesignJet T630 (khổ lớn)','large_format', 'maintenance', 'Kho'),
  ('44444444-4444-4444-8444-000000000005', 'MAY05', 'Xerox WorkCentre (photo)',   'photocopier',  'offline',     'Kho')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 5. print_orders: đủ các trạng thái và cả 2 kênh
-- -----------------------------------------------------------------------------
insert into public.print_orders
  (id, order_code, customer_id, created_by, channel, status, is_priority, total_amount, due_at, note,
   cancelled_at, completed_at, delivered_at, created_at)
values
  ('55555555-5555-4555-8555-000000000001', 'DH0001', '33333333-3333-4333-8333-000000000001', null,
   'online',  'pending',   false,  45000, now() + interval '1 day',   'Đơn mới chờ báo giá', null, null, null, now() - interval '30 minutes'),
  ('55555555-5555-4555-8555-000000000002', 'DH0002', '33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-000000000002',
   'counter', 'quoted',    false, 120000, now() + interval '1 day',   'Đã báo giá, chờ khách xác nhận', null, null, null, now() - interval '2 hours'),
  ('55555555-5555-4555-8555-000000000003', 'DH0003', '33333333-3333-4333-8333-000000000001', null,
   'online',  'confirmed', false, 250000, now() + interval '2 days',  'Đã xác nhận và cọc 50%', null, null, null, now() - interval '5 hours'),
  ('55555555-5555-4555-8555-000000000004', 'DH0004', '33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-000000000002',
   'counter', 'queued',    false,  80000, now() + interval '6 hours', 'Trong hàng đợi', null, null, null, now() - interval '3 hours'),
  ('55555555-5555-4555-8555-000000000005', 'DH0005', '33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-000000000003',
   'counter', 'printing',  true,  300000, now() + interval '3 hours', 'Đơn in lại, ưu tiên', null, null, null, now() - interval '1 day'),
  ('55555555-5555-4555-8555-000000000006', 'DH0006', '33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-000000000002',
   'counter', 'completed', false,  60000, now() - interval '1 hour',  'Đã in xong, chờ khách nhận', null, now() - interval '2 hours', null, now() - interval '1 day'),
  ('55555555-5555-4555-8555-000000000007', 'DH0007', '33333333-3333-4333-8333-000000000001', null,
   'online',  'delivered', false,  95000, now() - interval '2 days',  'Đã giao', null, now() - interval '3 days', now() - interval '2 days', now() - interval '4 days'),
  ('55555555-5555-4555-8555-000000000008', 'DH0008', '33333333-3333-4333-8333-000000000004', null,
   'online',  'cancelled', false,  70000, now() + interval '1 day',   'Khách hủy đơn', now() - interval '1 hour', null, null, now() - interval '1 day')
on conflict (id) do nothing;
