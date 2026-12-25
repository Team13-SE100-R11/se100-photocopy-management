-- #90: quét lịch bảo trì không ghi đè máy đang bắt đầu in, và không mở máy còn phiếu sự cố
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(14);

-- 1. Hai giao dịch cùng lúc: một bên cho MAY01 bắt đầu in, một bên quét lịch.
--    Hai kết nối riêng nên dữ liệu phải commit thật, cuối phần này có dọn lại.
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres', host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['printing', 'cron']) c;
select dblink_exec('printing', 'begin');
select dblink_exec('printing', $$ update public.printers set status = 'busy' where code = 'MAY01' $$);
select dblink_exec('cron', $$
  insert into public.maintenance_schedules (printer_id, starts_at, ends_at, note)
  select id, now() - interval '1 minute', now() + interval '1 hour', 'test đồng thời' from public.printers where code = 'MAY01' $$);
select dblink_send_query('cron', 'select count(*) from public.apply_due_maintenance()');
select pg_sleep(1);
select dblink_exec('printing', 'commit');
select * from dblink_get_result('cron') as r(n bigint);
select * from dblink_get_result('cron') as r(n bigint);

select is((select status::text from public.printers where code = 'MAY01'), 'busy', 'quét cùng lúc: máy vẫn đang in');
select is((select status::text from public.maintenance_schedules where note = 'test đồng thời'), 'scheduled', 'quét cùng lúc: lịch vẫn chờ');
select * from dblink('cron', 'select count(*) from public.apply_due_maintenance()') as r(n bigint);
select is((select status::text from public.maintenance_schedules where note = 'test đồng thời'), 'scheduled', 'quét lại khi máy còn bận: lịch vẫn chờ');
select dblink_exec('printing', $$ update public.printers set status = 'ready' where code = 'MAY01' $$);
select * from dblink('cron', 'select count(*) from public.apply_due_maintenance()') as r(n bigint);
select is((select status::text from public.printers where code = 'MAY01'), 'maintenance', 'máy rảnh: lần quét sau chuyển sang Bảo trì');

select dblink_exec('cron', $$ delete from public.maintenance_schedules where note = 'test đồng thời' $$);
select dblink_exec('cron', $$ update public.printers set status = 'ready' where code = 'MAY01' $$);
select dblink_disconnect(c) from unnest(array['printing', 'cron']) c;

-- 2. Máy đang bảo trì mà có phiếu sự cố
select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'admin@printflow.test'), 'role', 'authenticated')::text, true);
update public.maintenance_schedules set status = 'cancelled' where status in ('scheduled', 'in_progress');
insert into public.maintenance_schedules (printer_id, starts_at, ends_at, status, note)
select id, now() - interval '2 hours', now() + interval '1 hour', 'in_progress', 'test sự cố' from public.printers where code = 'MAY04';
update public.printers set status = 'maintenance' where code = 'MAY04';
select public.create_print_incident('SC-TEST-BT', id, 'Hỏng trống', '22222222-2222-4222-8222-000000000001') from public.printers where code = 'MAY04';

select throws_ok(
  format('select public.finish_maintenance(%L, ''Đã thay linh kiện'')', (select id from public.maintenance_schedules where note = 'test sự cố')),
  'P0001', 'Máy đang có sự cố. Hãy đóng phiếu sự cố trước.', 'không kết thúc bảo trì khi còn phiếu sự cố');
update public.maintenance_schedules set ends_at = now() where note = 'test sự cố';
select is((select count(*) from public.apply_due_maintenance()), 0::bigint, 'hết giờ: không mở máy nào');
select is((select status::text from public.maintenance_schedules where note = 'test sự cố'), 'done', 'hết giờ: lịch vẫn kết thúc');
select is((select status::text from public.printers where code = 'MAY04'), 'maintenance', 'hết giờ: máy giữ Bảo trì');
select public.resolve_print_incident(id, version, '22222222-2222-4222-8222-000000000001', null, 'Đã thay trống') from public.print_incidents where incident_code = 'SC-TEST-BT';
select is(public.change_printer_status((select id from public.printers where code = 'MAY04'), 'ready'), 'ready', 'đóng phiếu xong thì Dùng lại được');

-- 3. Lịch lặp đã hết giờ mà cron chưa quét: không bắt đầu được, cron ghi lỡ lịch và lập đúng một kỳ sau
insert into public.maintenance_schedules (printer_id, starts_at, ends_at, repeat_days, note)
select id, now() - interval '1 hour', now() - interval '5 seconds', 7, 'test hết giờ' from public.printers where code = 'MAY04';
select throws_ok(
  format('select public.start_maintenance(%L)', (select id from public.maintenance_schedules where note = 'test hết giờ')),
  'P0001', 'Lịch bảo trì này đã hết giờ nên không bắt đầu được.', 'không bắt đầu lịch đã hết giờ');
select is((select status::text from public.printers where code = 'MAY04'), 'ready', 'lịch hết giờ: máy vẫn Sẵn sàng');
select is((select count(*) from public.apply_due_maintenance()), 0::bigint, 'lịch hết giờ: quét không đổi máy nào');
select is((select status::text from public.maintenance_schedules where note = 'test hết giờ' and starts_at < now()), 'cancelled', 'lịch hết giờ: ghi là lỡ lịch');
select results_eq(
  $$ select status::text, starts_at from public.maintenance_schedules where note = 'test hết giờ' and starts_at > now() $$,
  $$ values ('scheduled', now() - interval '1 hour' + interval '7 days') $$, 'lịch hết giờ: có đúng một kỳ sau');

select * from finish();
rollback;
