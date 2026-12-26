-- Run after migrations, with psql -v ON_ERROR_STOP=1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
do $$
declare
  staff uuid;
  manager uuid;
  customer uuid;
  other_customer uuid;
  ord uuid;
  cfg uuid;
  file_id uuid;
  reprinted uuid;
  code text;
  delivered timestamptz;
  accepted boolean;
begin
  insert into public.accounts(username,role_id) select 'staff115',id from public.roles r where r.code='staff' returning id into staff;
  insert into public.accounts(username,role_id) select 'admin115',id from public.roles r where r.code='admin' returning id into manager;
  insert into public.customers(customer_code,customer_name,phone) values ('TEST115','Test','0900000115') returning id into customer;
  insert into public.customers(customer_code,customer_name,phone) values ('TEST115B','Other','0900000116') returning id into other_customer;
  foreach delivered in array array[now()-interval '47 hours 59 minutes',now()-interval '48 hours 1 second',now()-interval '48 hours'] loop
    insert into public.print_orders(order_code,channel,customer_id,status,total_amount,completed_at,delivered_at,created_at)
      values (public.next_order_code(),'counter',customer,'delivered',200000,delivered,delivered,delivered) returning id into ord;
    insert into public.print_files(file_code,order_id,source_type,original_name,file_format,storage_bucket,storage_path,file_size_bytes)
      values (left(ord::text,24),ord,'storage','test.pdf','pdf','print-files',ord::text,1000) returning id into file_id;
    insert into public.print_configs(config_code,order_id,file_id,selected_page_count,copies,line_total,color_mode)
      values (left(ord::text,24),ord,file_id,2,100,200000,'color') returning id into cfg;
    accepted := true;
    begin
      insert into public.quality_claims(claim_code,order_id,customer_id,config_id,description,defect_qty)
        values(left(ord::text,24),ord,customer,cfg,'Lệch màu',3);
    exception when sqlstate 'P0001' then accepted := false;
    end;
    assert accepted = (delivered >= now()-interval '48 hours');
  end loop;
  begin
    insert into public.quality_claims(claim_code,order_id,customer_id,config_id,description,defect_qty)
      values('BAD115',ord,other_customer,cfg,'Lệch màu',3);
    assert false, 'wrong customer';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.quality_claims(claim_code,order_id,customer_id,config_id,description,defect_qty)
      values('BAD115',ord,customer,cfg,'Lệch màu',101);
    assert false, 'too many copies';
  exception when sqlstate 'P0001' then null;
  end;
  code := left(ord::text,24);
  perform public.decide_quality_claim(code,staff,'shop_error','free_reprint');
  perform public.decide_quality_claim(code,staff,'shop_error','free_reprint');
  select reprint_order_id into strict reprinted from public.quality_claims where claim_code=code;
  assert (select count(*)=1 from public.print_orders where reprint_of=ord and total_amount=0 and status='queued');
  assert (select copies=3 and line_total=0 and color_mode='color' from public.print_configs where order_id=reprinted);
  assert (select copied_from=file_id and storage_path=ord::text from public.print_files where order_id=reprinted);
  assert (select count(*)=1 from public.queue_entries where order_id=reprinted and is_reprint);
  insert into public.payments(payment_code,order_id,kind,method,amount) values('PAY115',ord,'full','cash',200000);
  insert into public.quality_claims(claim_code,order_id,customer_id,config_id,description,defect_qty)
    values('REF115',ord,customer,cfg,'Sai khổ giấy',30);
  assert public.decide_quality_claim('REF115',staff,'shop_error','refund')='pending_admin';
  assert not exists(select from public.refund_requests where order_id=ord);
  perform public.decide_quality_claim('REF115',manager,'shop_error','refund');
  assert (select amount=60000 and status='pending' from public.refund_requests where order_id=ord);
end;
$$;
select pass('quality reprints');
select * from finish();
rollback;
