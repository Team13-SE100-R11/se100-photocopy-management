-- Run after the local seed. All fixture changes roll back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'admin@printflow.test'), 'role', 'authenticated')::text, true);

do $$
declare
  entry uuid := (select id from public.queue_entries where config_id = 'eeeeeeee-eeee-4eee-8eee-000000000004');
  a uuid := (select id from public.printers where code = 'MAY01');
  b uuid := (select id from public.printers where code = 'MAY06');
  c uuid := (select id from public.printers where code = 'MAY05');
  g public.print_progresses%rowtype;
  prev uuid;
  result jsonb;
begin
  update public.print_configs set copies = 100, binding_type = 'spiral' where config_code = 'CF-SEED-004';
  update public.printers set status = 'ready' where id = b;
  perform public.start_queue_entry(entry, a);
  select * into strict g from public.print_progresses where queue_entry_id = entry and status = 'printing';
  assert g.planned_qty = 100;
  begin
    perform public.record_queue_output(entry, -1, 0, g.id, g.version);
    raise exception 'negative accepted' using errcode = '22000';
  exception when sqlstate 'P0001' then null; end;
  begin
    perform public.record_queue_output(entry, 101, 0, g.id, g.version);
    raise exception 'overproduction accepted' using errcode = '22000';
  exception when sqlstate 'P0001' then null; end;
  perform public.record_queue_output(entry, 40, 3, g.id, g.version);
  begin
    perform public.record_queue_output(entry, 40, 3, g.id, g.version);
    raise exception 'stale version accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.advance_queue_entry(entry);
    raise exception 'early finish' using errcode = '22000';
  exception when sqlstate 'P0001' then null; end;
  perform public.report_queue_incident('SC-WARN', a, 'Mực sắp hết', 'minor', 'Kiểm tra', true);
  assert (select status = 'busy' from public.printers where id = a);
  result := public.report_queue_incident('SC-A', a, 'Kẹt giấy', 'critical', 'Kiểm tra', true);
  assert jsonb_array_length(result->'moved') = 1;
  assert (select status = 'incident' from public.printers where id = a);
  assert (select completed_qty_at_interruption = 40 from public.incident_impacts where progress_id = g.id);
  assert (select wasted_qty = 3 from public.print_progresses where id = g.id);
  prev := g.id;
  select * into strict g from public.print_progresses where queue_entry_id = entry and status = 'printing';
  assert g.planned_qty = 60 and g.printer_id = b and g.transferred_from_progress_id = prev;
  assert exists (select 1 from public.dispatch_logs where entry_id = entry and remaining_qty = 60 and reason like '%Kẹt giấy%');
  begin
    perform public.record_queue_output(entry, 1, 0, prev, g.version);
    raise exception 'stale progress accepted';
  exception when serialization_failure then null; end;
  perform public.record_queue_output(entry, 20, 0, g.id, g.version);
  -- A compatible target exists, but the order now requires an unpaid deposit.
  update public.printers set status = 'ready' where id = c;
  update public.print_orders set deposit_required = 1, deposit_state = 'unpaid' where id = g.order_id;
  result := public.report_queue_incident('SC-B', b, 'Kẹt giấy', 'critical', 'Kiểm tra', true);
  assert jsonb_array_length(result->'moved') = 0;
  assert (select awaiting_printer and status = 'waiting' from public.queue_entries where id = entry);
  assert exists (select from public.print_incidents where incident_code = 'SC-B' and printer_id = b);
  assert (select status = 'incident' from public.printers where id = b);
  assert (select status = 'ready' from public.printers where id = c);
  update public.print_orders set deposit_required = 0, deposit_state = 'none' where id = g.order_id;
  perform public.start_queue_entry(entry, c, 'Đã có máy');
  begin
    perform public.start_queue_entry(entry, c, 'Thử lại');
    raise exception 'double transfer' using errcode = '22000';
  exception when sqlstate 'P0001' then null; end;
  prev := g.id;
  select * into strict g from public.print_progresses where queue_entry_id = entry and status = 'printing';
  assert g.planned_qty = 40 and g.printer_id = c and g.transferred_from_progress_id = prev;
  perform public.record_queue_output(entry, 40, 0, g.id, g.version);
  assert public.advance_queue_entry(entry) = 'finishing';
  assert public.advance_queue_entry(entry) = 'done';
  assert (select status = 'completed' from public.print_orders where id = g.order_id);
end $$;
select pass('Production output, incidents, automatic and manual transfers, finishing');
select * from finish();
rollback;
