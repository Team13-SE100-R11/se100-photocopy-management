-- Run against an isolated, migrated PostgreSQL database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$
declare
  customer uuid;
  manager uuid;
  employee uuid;
  job uuid;
  machine uuid;
  document uuid;
  config uuid;
  ready timestamptz := now() - interval '8 days';
begin
  insert into accounts(username, role_id) select 'delivery-admin', id from roles where code='admin' returning id into manager;
  insert into accounts(username, role_id) select 'delivery-staff', id from roles where code='staff' returning id into employee;
  insert into customers(customer_code,customer_name,phone,no_show_count)
    values ('test-pickup','Pickup','0901193921',1) returning id into customer;
  insert into print_orders(order_code,customer_id,channel,created_at)
    values ('DH-261201-91234',customer,'counter',ready) returning id into job;
  update print_orders set status='completed',completed_at=ready where id=job;
  perform run_pickup_reminders(ready+interval '168 hours 1 second',100);
  insert into printers(code,name,printer_type) values ('test-pickup','Test','mono_laser') returning id into machine;
  insert into print_files(file_code,order_id,source_type,original_name,file_format,external_url)
    values ('test-pickup',job,'external_link','test.pdf','pdf','https://example.com/test.pdf') returning id into document;
  insert into print_configs(config_code,order_id,file_id,selected_page_count)
    values ('test-pickup',job,document,1) returning id into config;
  insert into print_progresses(progress_code,order_id,config_id,printer_id,planned_qty,completed_qty,finishing_completed,finished_at,status)
    values ('test-pickup',job,config,machine,1,1,true,ready,'completed');
  begin
    perform confirm_abandoned_order(job,manager,'No call yet');
    raise exception 'Automatic reminders counted as calls';
  exception when raise_exception then
    if sqlerrm not like 'A staff contact%' then raise; end if;
  end;
  perform record_pickup_contact(job,employee,'no_answer','No answer',null,'test-pickup');
  update print_orders set due_at = now() - interval '1 day' where id=job;
  begin
    perform confirm_abandoned_order(job,manager,'Appointment was yesterday');
    raise exception 'Abandoned before 7 days after the appointment';
  exception when raise_exception then
    if sqlerrm <> 'The order has not been waiting for pickup for 168 hours' then raise; end if;
  end;
  update print_orders set due_at = null where id=job;
  begin
    perform confirm_abandoned_order(job,employee,'No answer');
    raise exception 'Staff could confirm no-show';
  exception when raise_exception then
    if sqlerrm not like 'An active admin%' then raise; end if;
  end;
  perform confirm_abandoned_order(job,manager,'No answer');
  perform confirm_abandoned_order(job,manager,'No answer');
  assert (select no_show_count=2 and is_prepay_required from customers where id=customer);
  assert (select count(*) from delivery_contact_logs where order_id=job and action_type='confirm_abandoned')=1;
end $$;
select pass('confirm no show');
select * from finish();
rollback;
