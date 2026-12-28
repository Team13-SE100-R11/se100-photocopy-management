-- Run against an isolated, migrated PostgreSQL database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);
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

  perform run_pickup_reminders(ready+interval '23 hours 59 minutes',100);
  assert not exists (select from delivery_contact_logs where order_id=job);
  perform run_pickup_reminders(ready+interval '24 hours',100);
  assert (select count(*) from delivery_contact_logs where order_id=job)=1;
  perform run_pickup_reminders(ready+interval '72 hours',100);
  perform run_pickup_reminders(ready+interval '168 hours',100);
  assert (select count(*) from delivery_contact_logs where order_id=job)=2;
  perform run_pickup_reminders(ready+interval '168 hours 1 second',100);
  perform run_pickup_reminders(now(),100);
  assert (select count(*) from delivery_contact_logs where order_id=job)=3;
  for i in 1..3 loop
    perform process_notification_outbox(100);
    update notification_outbox set status='PENDING',processed_at=null where order_id=job and i<3;
  end loop;
  assert (select count(*) from notifications where order_id=job and customer_id=customer)=7;
  assert (select count(*) from notifications where order_id=job and recipient_account_id in (employee,manager))=2;
end $$;
select pass('pickup reminders');

-- In xong từ 8 ngày trước nhưng khách hẹn lấy sau đó 7 ngày: mốc đếm từ ngày hẹn.
do $$
declare
  job uuid;
  ready timestamptz := now() - interval '8 days';
  due timestamptz := now() - interval '1 day';
begin
  insert into print_orders(order_code,customer_id,channel,created_at,due_at)
    select 'DH-261201-91235', id, 'counter', ready, due from customers where customer_code='test-pickup' returning id into job;
  update print_orders set status='printing' where id=job;
  update print_orders set status='completed',completed_at=ready where id=job;
  perform run_pickup_reminders(due+interval '23 hours 59 minutes',100);
  assert not exists (select from delivery_contact_logs where order_id=job);
  perform run_pickup_reminders(due+interval '24 hours',100);
  assert (select count(*) from delivery_contact_logs where order_id=job)=1;
end $$;
select pass('pickup window starts at the appointment');
select * from finish();
rollback;
