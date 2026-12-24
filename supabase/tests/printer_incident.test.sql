-- #89: máy còn phiếu sự cố chưa đóng thì không được đưa về Sẵn sàng, dù đang tạm dừng, bảo trì hay ngừng dùng
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'admin@printflow.test'), 'role', 'authenticated')::text, true);
create function pg_temp.printer(p_code text) returns public.printers language sql as $$ select * from public.printers where code = p_code $$;

update public.maintenance_schedules set status = 'cancelled' where status = 'in_progress';
update public.printers set status = 'paused' where code = 'MAY01';
update public.printers set status = 'maintenance' where code = 'MAY04';
update public.printers set status = 'offline' where code = 'MAY05';

create temp table cases (code text, after_incident text) on commit drop;
insert into cases values ('MAY01', 'incident'), ('MAY04', 'maintenance'), ('MAY05', 'offline');

select lives_ok(
  format($$ select public.create_print_incident('SC-TEST-%s', %L, 'Kẹt giấy', '22222222-2222-4222-8222-000000000001') $$, code, (pg_temp.printer(code)).id),
  code || ': lập được phiếu sự cố') from cases;
select is((pg_temp.printer(code)).status::text, after_incident, code || ': trạng thái sau khi lập phiếu') from cases;
select throws_ok(
  format('select public.change_printer_status(%L, ''ready'')', (pg_temp.printer(code)).id),
  'P0001', 'Máy đang có sự cố. Hãy đóng phiếu sự cố trước.', code || ': Dùng lại bị chặn khi còn phiếu') from cases;

do $$
declare i record;
begin
  for i in select * from public.print_incidents where incident_code like 'SC-TEST-%' loop
    perform public.resolve_print_incident(i.id, i.version, '22222222-2222-4222-8222-000000000001', null, 'Đã khắc phục');
  end loop;
end $$;
select is(public.change_printer_status((pg_temp.printer(code)).id, 'ready'), 'ready', code || ': Dùng lại được sau khi đóng phiếu') from cases;

select * from finish();
rollback;
