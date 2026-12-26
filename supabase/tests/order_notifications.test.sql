-- Run against an isolated, migrated PostgreSQL database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
do $$
declare
  customer uuid;
  manager uuid;
  employee uuid;
  job uuid;
  ready timestamptz := now() - interval '8 days';
begin
  insert into accounts(username, role_id) select 'delivery-admin', id from roles where code='admin' returning id into manager;
  insert into accounts(username, role_id) select 'delivery-staff', id from roles where code='staff' returning id into employee;
  insert into customers(customer_code,customer_name,phone,no_show_count)
    values ('test-pickup','Pickup','0901193921',1) returning id into customer;
  insert into print_orders(order_code,customer_id,channel,created_at)
    values ('DH-261201-91234',customer,'counter',ready) returning id into job;
  begin
    update print_orders set status='quoted' where id=job;
    raise exception 'test rollback';
  exception when raise_exception then
    if sqlerrm <> 'test rollback' then raise; end if;
  end;
  assert not exists (select from notification_outbox where order_id=job);
  update print_orders set status='printing' where id=job;
  update print_orders set status='queued' where id=job;
  update print_orders set status='printing' where id=job;
  update print_orders set status='completed',completed_at=ready where id=job;
  assert (select count(*) from notification_outbox where order_id=job)=4;
  for i in 1..3 loop
    perform process_notification_outbox(100);
    update notification_outbox set status='PENDING',processed_at=null where order_id=job and i<3;
  end loop;
  assert (select count(*) from notifications where order_id=job and customer_id=customer)=4;
end $$;
select pass('order notifications');
select * from finish();
rollback;
