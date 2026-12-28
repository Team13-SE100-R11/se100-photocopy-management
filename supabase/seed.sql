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
-- Mã đơn theo dạng DH-YYMMDD-NNN (ràng buộc chk_print_orders_code_format ở #13).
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
   'admin@printflow.test',  extensions.crypt('Test@12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000002', 'authenticated', 'authenticated',
   'staff1@printflow.test', extensions.crypt('Test@12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000003', 'authenticated', 'authenticated',
   'staff2@printflow.test', extensions.crypt('Test@12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-000000000004', 'authenticated', 'authenticated',
   'khach1@printflow.test', extensions.crypt('Test@12345', extensions.gen_salt('bf')), now(),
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
   cancelled_at, completed_at, delivered_at, created_at, cancel_reason)
values
  ('55555555-5555-4555-8555-000000000001', 'DH-261222-001', '33333333-3333-4333-8333-000000000001', null,
   'online',  'pending',   false,  45000, now() + interval '1 day',   'Đơn mới chờ báo giá', null, null, null, now() - interval '30 minutes', null),
  ('55555555-5555-4555-8555-000000000002', 'DH-261222-002', '33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-000000000002',
   'counter', 'quoted',    false, 120000, now() + interval '1 day',   'Đã báo giá, chờ khách xác nhận', null, null, null, now() - interval '2 hours', null),
  ('55555555-5555-4555-8555-000000000003', 'DH-261222-003', '33333333-3333-4333-8333-000000000001', null,
   'online',  'confirmed', false, 250000, now() + interval '2 days',  'Đã xác nhận và cọc 50%', null, null, null, now() - interval '5 hours', null),
  ('55555555-5555-4555-8555-000000000004', 'DH-261222-004', '33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-000000000002',
   'counter', 'queued',    false,  80000, now() + interval '6 hours', 'Trong hàng đợi', null, null, null, now() - interval '3 hours', null),
  ('55555555-5555-4555-8555-000000000005', 'DH-261222-005', '33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-000000000003',
   'counter', 'printing',  true,  300000, now() + interval '3 hours', 'Đơn in lại, ưu tiên', null, null, null, now() - interval '1 day', null),
  ('55555555-5555-4555-8555-000000000006', 'DH-261222-006', '33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-000000000002',
   'counter', 'completed', false,  60000, now() - interval '1 hour',  'Đã in xong, chờ khách nhận', null, now() - interval '2 hours', null, now() - interval '1 day', null),
  ('55555555-5555-4555-8555-000000000007', 'DH-261222-007', '33333333-3333-4333-8333-000000000001', null,
   'online',  'delivered', false,  95000, now() - interval '2 days',  'Đã giao', null, now() - interval '3 days', now() - interval '2 days', now() - interval '4 days', null),
  ('55555555-5555-4555-8555-000000000008', 'DH-261222-008', '33333333-3333-4333-8333-000000000004', null,
   'online',  'cancelled', false,  70000, now() + interval '1 day',   'Khách hủy đơn', now() - interval '1 hour', null, null, now() - interval '1 day', 'Khách đổi ý trước khi in')
on conflict (id) do nothing;

-- =============================================================================
-- 6. Bảng giá, báo giá, thanh toán (#14)
-- =============================================================================
insert into public.price_versions (id, version_no, status, effective_from, note, created_by) values
  ('66666666-6666-4666-8666-000000000001', 1, 'draft', current_date - 30, 'Bảng giá khởi tạo', '22222222-2222-4222-8222-000000000001')
on conflict (id) do nothing;

-- Quy tắc chỉ thêm được khi phiên bản còn draft; thêm xong mới chuyển active.
insert into public.price_rules (price_version_id, rule_type, rule_key, value, unit, qty_min, qty_max, description)
select '66666666-6666-4666-8666-000000000001', v.t, v.k, v.val, v.u, v.qmin, v.qmax, v.d
from (values
  ('base',      'A4:color',           2000::numeric, 'đ/trang',  null::int, null::int, 'A4 in màu, giấy thường'),
  ('base',      'A4:bw',               300,          'đ/trang',  null, null, 'A4 trắng đen, giấy thường'),
  ('base',      'A3:color',           4000,          'đ/trang',  null, null, 'A3 in màu, giấy thường'),
  ('base',      'A3:bw',               600,          'đ/trang',  null, null, 'A3 trắng đen, giấy thường'),
  ('paper',     'ford80',                1,          'hệ số',    null, null, 'Giấy thường 70gsm'),
  ('paper',     'couche150',           1.5,          'hệ số',    null, null, 'Giấy dày 100gsm'),
  ('paper',     'couche300',           2.5,          'hệ số',    null, null, 'Giấy bìa 160gsm'),
  ('finishing', 'spiral',            10000,          'đ/cuốn',   null, null, 'Đóng gáy lò xo'),
  ('finishing', 'glue',              15000,          'đ/cuốn',   null, null, 'Đóng gáy keo'),
  ('finishing', 'plastic',            4000,          'đ/tờ',     null, null, 'Ép plastic'),
  ('finishing', 'trim',                  0,          'đ/tờ',     null, null, 'Cắt viền (miễn phí)'),
  ('qty_tier',  'tier1',                 1,          'hệ số',    1,    99,   'Dưới 100 trang'),
  ('qty_tier',  'tier2',              0.95,          'hệ số',    100,  499,  '100–499 trang'),
  ('qty_tier',  'tier3',               0.9,          'hệ số',    500,  null, 'Từ 500 trang'),
  ('surcharge', 'urgent_pct',           20,          '%',        null, null, 'Phụ phí đơn gấp'),
  ('surcharge', 'file_edit_fee',     20000,          'đ/tệp',    null, null, 'Phí chỉnh định dạng tệp'),
  ('setting',   'rounding_unit',       100,          'đ',        null, null, 'Làm tròn đơn giá'),
  ('setting',   'quote_hold_minutes',   30,          'phút',     null, null, 'Hiệu lực báo giá')
) as v(t, k, val, u, qmin, qmax, d)
where not exists (select 1 from public.price_rules r where r.price_version_id = '66666666-6666-4666-8666-000000000001');

update public.price_versions set status = 'active'
where id = '66666666-6666-4666-8666-000000000001' and status = 'draft';

-- Báo giá: DH0002 đang chờ khách (còn hạn), DH0003 đã chấp nhận và cọc 50%
insert into public.quotes (id, quote_code, order_id, price_version_id, status, subtotal, total_amount, deposit_required, valid_until, accepted_at, created_by) values
  ('77777777-7777-4777-8777-000000000001', 'BG0002', '55555555-5555-4555-8555-000000000002', '66666666-6666-4666-8666-000000000001',
   'sent', 120000, 120000, 0, now() + interval '20 minutes', null, '22222222-2222-4222-8222-000000000002'),
  ('77777777-7777-4777-8777-000000000002', 'BG0003', '55555555-5555-4555-8555-000000000003', '66666666-6666-4666-8666-000000000001',
   'accepted', 250000, 250000, 125000, now() + interval '1 hour', now() - interval '4 hours', '22222222-2222-4222-8222-000000000002')
on conflict (id) do nothing;

insert into public.quote_lines (quote_id, line_type, description, quantity, unit_price, amount, sort_order)
select * from (values
  ('77777777-7777-4777-8777-000000000001'::uuid, 'print',     'In A4 trắng đen 2 mặt, giấy thường', 400::numeric, 300::numeric, 120000::numeric, 1),
  ('77777777-7777-4777-8777-000000000002'::uuid, 'print',     'In A4 màu, giấy dày 100gsm',          75,  3000, 225000, 1),
  ('77777777-7777-4777-8777-000000000002'::uuid, 'finishing', 'Đóng gáy lò xo',                       2.5, 10000, 25000, 2)
) as v(quote_id, line_type, description, quantity, unit_price, amount, sort_order)
where not exists (select 1 from public.quote_lines);

insert into public.payments (id, payment_code, order_id, quote_id, kind, method, amount, external_txn_id, received_by) values
  ('88888888-8888-4888-8888-000000000001', 'TT0003', '55555555-5555-4555-8555-000000000003', '77777777-7777-4777-8777-000000000002',
   'deposit', 'bank_transfer', 125000, 'FT26120000001', '22222222-2222-4222-8222-000000000002'),
  ('88888888-8888-4888-8888-000000000002', 'TT0007', '55555555-5555-4555-8555-000000000007', null,
   'full', 'cash', 95000, null, '22222222-2222-4222-8222-000000000002'),
  ('88888888-8888-4888-8888-000000000003', 'TT0008', '55555555-5555-4555-8555-000000000008', null,
   'deposit', 'cash', 30000, null, '22222222-2222-4222-8222-000000000002')
on conflict (id) do nothing;

insert into public.invoices (id, invoice_code, order_id, status, buyer_name, total_amount, issued_by) values
  ('99999999-9999-4999-8999-000000000001', 'HD0007', '55555555-5555-4555-8555-000000000007', 'issued', 'Phạm Minh Khách', 95000, '22222222-2222-4222-8222-000000000002')
on conflict (id) do nothing;

update public.payments set invoice_id = '99999999-9999-4999-8999-000000000001'
where id = '88888888-8888-4888-8888-000000000002' and invoice_id is null;

insert into public.refund_requests (id, refund_code, order_id, payment_id, amount, reason, status, requested_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'HT0008', '55555555-5555-4555-8555-000000000008', null,
   30000, 'Khách hủy đơn trước khi in, hoàn tiền cọc', 'pending', '22222222-2222-4222-8222-000000000002')
on conflict (id) do nothing;

-- =============================================================================
-- 7. Máy in mở rộng, hàng đợi, bảo trì, ca làm việc (#15)
-- =============================================================================
update public.printers set asset_code = 'TS-' || code, supports_color = (printer_type in ('color_laser', 'inkjet', 'large_format')),
  supports_a3 = (printer_type in ('color_laser', 'inkjet', 'large_format', 'photocopier'))
where asset_code is null;

-- Một máy tạm dừng để đủ 6 trạng thái
insert into public.printers (id, code, name, printer_type, status, location, asset_code, supports_color, supports_a3) values
  ('44444444-4444-4444-8444-000000000006', 'MAY06', 'Brother HL-L2366 (dự phòng)', 'mono_laser', 'paused', 'Quầy 2', 'TS-MAY06', false, false)
on conflict (id) do nothing;

-- Tài liệu của các đơn đang sản xuất. Đơn 004 ở 'queued' nên tự có lệnh in khi thêm print_configs.
insert into public.print_files (id, file_code, order_id, source_type, original_name, file_format, external_url, page_count, page_count_source) values
  ('dddddddd-dddd-4ddd-8ddd-000000000003', 'FL-SEED-003', '55555555-5555-4555-8555-000000000003', 'external_link', 'Slide_bai_giang.pdf',   'pdf', 'https://example.com/slide.pdf',   75, 'customer_declared'),
  ('dddddddd-dddd-4ddd-8ddd-000000000004', 'FL-SEED-004', '55555555-5555-4555-8555-000000000004', 'external_link', 'De_cuong_on_tap.pdf',   'pdf', 'https://example.com/de-cuong.pdf', 40, 'customer_declared'),
  ('dddddddd-dddd-4ddd-8ddd-000000000005', 'FL-SEED-005', '55555555-5555-4555-8555-000000000005', 'external_link', 'Bao_cao_thuc_tap.pdf',  'pdf', 'https://example.com/bao-cao.pdf',  50, 'customer_declared')
on conflict (id) do nothing;

insert into public.print_configs (id, config_code, order_id, file_id, color_mode, print_side, selected_page_count, copies, binding_type, unit_price, line_total) values
  ('eeeeeeee-eeee-4eee-8eee-000000000003', 'CF-SEED-003', '55555555-5555-4555-8555-000000000003', 'dddddddd-dddd-4ddd-8ddd-000000000003', 'color', 'single', 75, 1, 'spiral', 2000, 250000),
  ('eeeeeeee-eeee-4eee-8eee-000000000004', 'CF-SEED-004', '55555555-5555-4555-8555-000000000004', 'dddddddd-dddd-4ddd-8ddd-000000000004', 'bw',    'double', 40, 6, 'none',   300,  80000),
  ('eeeeeeee-eeee-4eee-8eee-000000000005', 'CF-SEED-005', '55555555-5555-4555-8555-000000000005', 'dddddddd-dddd-4ddd-8ddd-000000000005', 'color', 'double', 50, 3, 'none',   2000, 300000)
on conflict (id) do nothing;

insert into public.queue_entries (id, queue_id, order_id, config_id, printer_id, status, is_reprint, is_urgent, awaiting_printer, due_at, estimated_minutes, started_at)
select v.id, q.id, v.order_id, v.config_id, v.printer_id, v.status, v.is_reprint, v.is_urgent, v.awaiting, v.due_at, v.est, v.started
from public.print_queues q
cross join (values
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000002'::uuid, '55555555-5555-4555-8555-000000000005'::uuid, 'eeeeeeee-eeee-4eee-8eee-000000000005'::uuid,
   '44444444-4444-4444-8444-000000000002'::uuid, 'printing', true, true, false, now() + interval '3 hours', 10, now() - interval '20 minutes'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000003', '55555555-5555-4555-8555-000000000003', 'eeeeeeee-eeee-4eee-8eee-000000000003',
   null, 'waiting', false, false, true,  now() + interval '2 days', 6, null)
) as v(id, order_id, config_id, printer_id, status, is_reprint, is_urgent, awaiting, due_at, est, started)
where q.is_default
on conflict (id) do nothing;

insert into public.print_progresses (progress_code, order_id, config_id, queue_entry_id, printer_id, operator_id, planned_qty, completed_qty, status, started_at)
select 'PI-SEED-005', '55555555-5555-4555-8555-000000000005', 'eeeeeeee-eeee-4eee-8eee-000000000005', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002',
       '44444444-4444-4444-8444-000000000002', '22222222-2222-4222-8222-000000000003', 3, 1, 'printing', now() - interval '20 minutes'
where not exists (select 1 from public.print_progresses);

insert into public.dispatch_logs (entry_id, action, from_printer_id, to_printer_id, remaining_qty, reason, actor_id)
select 'bbbbbbbb-bbbb-4bbb-8bbb-000000000003', 'wait', '44444444-4444-4444-8444-000000000003', null, 1,
       'Máy MAY03 gặp sự cố kẹt giấy, chờ máy thay thế', '22222222-2222-4222-8222-000000000003'
where not exists (select 1 from public.dispatch_logs);

insert into public.maintenance_schedules (printer_id, assignee_id, kind, status, starts_at, ends_at, note, created_by)
select '44444444-4444-4444-8444-000000000004', e.id, 'routine', 'in_progress', now() - interval '1 hour', now() + interval '3 hours',
       'Vệ sinh đầu in, thay hộp mực', '22222222-2222-4222-8222-000000000001'
from public.employees e where e.employee_code = 'NV003'
and not exists (select 1 from public.maintenance_schedules);

insert into public.maintenance_schedules (printer_id, kind, status, starts_at, ends_at, note, created_by)
select '44444444-4444-4444-8444-000000000001', 'routine', 'scheduled', now() + interval '2 days', now() + interval '2 days 2 hours',
       'Bảo dưỡng định kỳ', '22222222-2222-4222-8222-000000000001'
where (select count(*) from public.maintenance_schedules) = 1;

insert into public.shifts (id, shift_date, name, starts_at, ends_at) values
  ('cccccccc-cccc-4ccc-8ccc-000000000001', current_date, 'Ca sáng',  current_date + time '07:30', current_date + time '12:00'),
  ('cccccccc-cccc-4ccc-8ccc-000000000002', current_date, 'Ca chiều', current_date + time '13:00', current_date + time '18:00')
on conflict (id) do nothing;

insert into public.operator_assignments (shift_id, employee_id, printer_id, assigned_by)
select 'cccccccc-cccc-4ccc-8ccc-000000000001', e.id, p.id, '22222222-2222-4222-8222-000000000001'
from public.employees e, public.printers p
where (e.employee_code, p.code) in (('NV002', 'MAY01'), ('NV003', 'MAY02'))
on conflict do nothing;

-- Phiếu sự cố đang mở của MAY03, để máy đóng được sự cố trên giao diện (#89)
insert into public.print_incidents (incident_code, printer_id, printer_status_before_incident, severity, description, reported_by)
select 'SC-261222-001', '44444444-4444-4444-8444-000000000003', 'ready', 'critical', 'Kẹt giấy khay 2', '22222222-2222-4222-8222-000000000003'
where not exists (select 1 from public.print_incidents);
