-- Run after migrations, with psql -v ON_ERROR_STOP=1.
begin;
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
  printer uuid;
  progress uuid;
  incident uuid;
  code text;
  delivered timestamptz;
  accepted boolean;
begin
  insert into public.accounts(username,role_id) select 'staff115',id from public.roles r where r.code='staff' returning id into staff;
  insert into public.accounts(username,role_id) select 'admin115',id from public.roles r where r.code='admin' returning id into manager;
  insert into public.customers(customer_code,customer_name,phone) values ('TEST115','Test','0900000115') returning id into customer;
  insert into public.customers(customer_code,customer_name,phone) values ('TEST115B','Other','0900000116') returning id into other_customer;
  delivered := now();
    insert into public.print_orders(order_code,channel,customer_id,status,total_amount,completed_at,delivered_at,created_at)
      values (public.next_order_code(),'counter',customer,'delivered',200000,delivered,delivered,delivered) returning id into ord;
    insert into public.print_files(file_code,order_id,source_type,original_name,file_format,storage_bucket,storage_path,file_size_bytes)
      values (left(ord::text,24),ord,'storage','test.pdf','pdf','print-files',ord::text,1000) returning id into file_id;
    insert into public.print_configs(config_code,order_id,file_id,selected_page_count,copies,line_total,color_mode)
      values (left(ord::text,24),ord,file_id,2,100,200000,'color') returning id into cfg;
  insert into public.printers(code,name,printer_type) values ('TEST115','Test','mono_laser') returning id into printer;
  insert into public.print_progresses(progress_code,order_id,config_id,printer_id,planned_qty,completed_qty)
    values ('TEST115',ord,cfg,printer,100,10) returning id into progress;
  insert into public.print_incidents(incident_code,printer_id,printer_status_before_incident,description,reported_by)
    values('TEST115',printer,'busy','Lỗi mực',staff) returning id into incident;
  insert into public.incident_impacts(incident_id,progress_id,completed_qty_at_interruption) values(incident,progress,10);
  code := public.reprint_incident(incident,progress,2,staff);
  assert public.reprint_incident(incident,progress,2,staff)=code;
  update public.print_incidents set status='resolved',handler_id=staff,resolution='Đã sửa',resolved_at=now() where id=incident;
  insert into public.print_incidents(incident_code,printer_id,printer_status_before_incident,description,reported_by)
    values('TEST115B',printer,'busy','Lỗi mực',staff) returning id into incident;
  insert into public.incident_impacts(incident_id,progress_id,completed_qty_at_interruption) values(incident,progress,10);
  begin
    perform public.reprint_incident(incident,progress,9,staff);
    assert false, 'double compensation of the same progress';
  exception when sqlstate 'P0001' then null;
  end;
  assert (select count(*)=1 from public.print_orders where reprint_of=ord);
end;
$$;
rollback;
