-- Run after migrations as postgres with service-role JWT claims.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
create function pg_temp.fail_confirmation() returns trigger language plpgsql as $$
begin
  if current_setting('test.fail_confirmation',true) = 'on' then
    raise exception 'Simulated confirmation failure' using errcode = 'P0102';
  end if;
  return new;
end;
$$;
create trigger fail_confirmation before update on public.deliveries
  for each row when (new.status = 'delivered') execute function pg_temp.fail_confirmation();
do $$
declare
  actor uuid;
  customer uuid;
  ord uuid;
  printer uuid;
  file_id uuid;
  cfg uuid;
  request uuid := gen_random_uuid();
  snapshot jsonb;
  receipt text;
begin
  insert into public.accounts(username,role_id)
    select 'test-counter-102',id from public.roles where code='staff' returning id into actor;
  insert into public.customers(customer_code,customer_name,phone)
    values ('TEST102','Test','0900000102') returning id into customer;
  insert into public.print_orders(order_code,channel,customer_id,status,total_amount,completed_at)
    values ('DH-991231-102','counter',customer,'completed',150000,now()) returning id into ord;
  insert into public.printers(code,name,printer_type)
    values ('TEST102','Test','mono_laser') returning id into printer;
  insert into public.print_files(file_code,order_id,source_type,original_name,file_format,external_url)
    values ('TEST102',ord,'external_link','test.pdf','pdf','https://example.org/test.pdf') returning id into file_id;
  insert into public.print_configs(config_code,order_id,file_id,selected_page_count,copies)
    values ('TEST102',ord,file_id,1,3) returning id into cfg;
  insert into public.print_progresses(progress_code,order_id,config_id,printer_id,planned_qty,completed_qty,status,finishing_completed,finished_at)
    values ('TEST102',ord,cfg,printer,3,3,'completed',true,now());
  insert into public.payments(payment_code,order_id,kind,method,amount,status,external_txn_id)
    values ('PENDING102',ord,'deposit','bank_transfer',50000,'pending','PENDING102');
  assert (public.counter_delivery_summary(ord)->>'due')::int=150000;
  perform public.record_order_payment(ord,'deposit','cash',50000,null,null,actor);
  snapshot := public.counter_delivery_summary(ord);
  assert (snapshot->>'due')::int = 100000;
  begin
    perform public.counter_delivery(ord,actor,request,'Test','',array[cfg],array[1],snapshot,0);
    raise exception 'Accepted unpaid delivery';
  exception when serialization_failure then null;
  end;
  assert not exists(select from public.deliveries where order_id=ord);
  begin
    perform set_config('test.fail_confirmation','on',true);
    perform public.counter_delivery(ord,actor,request,'Test','',array[cfg],array[1],snapshot,100000);
    raise exception 'Expected confirmation failure';
  exception when sqlstate 'P0102' then null;
  end;
  assert not exists(select from public.deliveries where order_id=ord);
  assert (select sum(amount)=50000 from public.payments where order_id=ord and status='confirmed');
  receipt := public.counter_delivery(ord,actor,request,'Test','',array[cfg],array[1],snapshot,100000);
  assert receipt = public.counter_delivery(ord,actor,request,'Test','',array[cfg],array[1],snapshot,100000);
  begin
    perform public.counter_delivery(ord,actor,gen_random_uuid(),'Test','',array[cfg],array[1],snapshot,100000);
    raise exception 'Accepted stale handover';
  exception when serialization_failure then null;
  end;
  assert (select status='completed' from public.print_orders where id=ord);
  assert (select count(*)=2 and sum(amount)=150000 from public.payments where order_id=ord and status='confirmed');
  snapshot := public.counter_delivery_summary(ord);
  assert (snapshot#>>'{items,0,remaining}')::int=2 and (snapshot->>'due')::int=0;
  perform public.counter_delivery(ord,actor,gen_random_uuid(),'Test','',array[cfg],array[2],snapshot,0);
  assert (select status='delivered' from public.print_orders where id=ord);
  assert (select count(*)=2 from public.deliveries where order_id=ord);
end;
$$;
select pass('counter delivery');
select * from finish();
rollback;
