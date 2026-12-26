alter table public.print_orders
  add column reprint_of uuid references public.print_orders(id),
  add column reprint_source text unique;

-- A reprint references the same immutable object. Keep uniqueness for actual uploads.
alter table public.print_files add column copied_from uuid references public.print_files(id);
drop index public.uq_print_files_storage_path;
create unique index uq_print_files_storage_path on public.print_files(storage_bucket, storage_path)
  where storage_path is not null and copied_from is null;

create function public.validate_reprint_file() returns trigger language plpgsql
set search_path = '' as $$
begin
  if new.copied_from is not null and not exists (
    select from public.print_files f join public.print_orders o on o.reprint_of = f.order_id
    join public.print_orders original on original.id = f.order_id and original.customer_id = o.customer_id
    where f.id = new.copied_from and o.id = new.order_id and o.order_type = 'reprint'
      and f.storage_bucket is not distinct from new.storage_bucket
      and f.storage_path is not distinct from new.storage_path
      and f.external_url is not distinct from new.external_url
  ) then raise exception 'Tệp in lại không khớp đơn gốc'; end if;
  return new;
end;
$$;
create trigger validate_reprint_file before insert or update on public.print_files
for each row execute function public.validate_reprint_file();

-- The trusted caller derives the source and price from a locked incident or claim.
create function public.create_reprint_order(p_config uuid, p_qty integer, p_source text,
  p_actor uuid, p_reason text, p_amount numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.print_configs;
  f public.print_files;
  o public.print_orders;
  new_id uuid;
  new_code text;
  free boolean := p_amount = 0;
begin
  select * into strict c from public.print_configs where id = p_config for update;
  select * into strict o from public.print_orders where id = c.order_id;
  if p_qty not between 1 and c.copies or o.status = 'cancelled' then raise exception 'Hạng mục không hợp lệ'; end if;
  select id into new_id from public.print_orders where reprint_source = p_source;
  if found then
    if not exists(select from public.print_configs where order_id=new_id and copies=p_qty) then
      raise exception 'Nguồn này đã được in bù với số lượng khác';
    end if;
    return new_id;
  end if;
  new_code := public.next_order_code();
  insert into public.print_orders(order_code,customer_id,created_by,channel,order_type,status,is_priority,
    total_amount,due_at,note,confirmed_at,reprint_of,reprint_source)
  values(new_code,o.customer_id,p_actor,'counter','reprint',case when free then 'queued' else 'quoted' end,
    free,p_amount,greatest(now(),o.due_at),p_reason,case when free then now() end,o.id,p_source)
  returning id into new_id;

  select * into strict f from public.print_files where id=c.file_id and order_id=o.id;
  f.copied_from := f.id;
  f.id := gen_random_uuid();
  f.order_id := new_id;
  f.file_code := 'F-' || new_code;
  f.created_at := now();
  f.updated_at := now();
  insert into public.print_files select f.*;
  c.id := gen_random_uuid();
  c.order_id := new_id;
  c.file_id := f.id;
  c.config_code := 'C-' || new_code;
  c.copies := p_qty;
  c.unit_price := round(p_amount / p_qty / c.selected_page_count);
  c.line_total := p_amount;
  c.created_at := now();
  c.updated_at := now();
  insert into public.print_configs select c.*;
  -- Compatible with the automatic enqueue trigger in #218.
  if free then
    insert into public.queue_entries(queue_id,order_id,config_id,is_reprint,is_urgent,due_at)
    select id,new_id,c.id,true,true,greatest(now(),o.due_at) from public.print_queues
    where is_default and not exists(select from public.queue_entries where config_id=c.id);
  end if;
  insert into public.order_status_history(order_id,to_status,changed_by,change_source,reason)
    select new_id,status,p_actor,'system',p_reason from public.print_orders where id=new_id;
  return new_id;
end;
$$;
revoke all on function public.create_reprint_order(uuid,integer,text,uuid,text,numeric) from public,anon,authenticated;

create function public.reprint_incident(p_incident uuid,p_progress uuid,p_qty integer,p_actor uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  impact record;
  new_id uuid;
  source_key text := 'incident:'||p_incident||':'||p_progress;
  prior_qty integer;
begin
  if not exists(select from public.accounts a join public.roles r on r.id=a.role_id
    where a.id=p_actor and a.is_active and r.code in ('admin','staff')) then raise insufficient_privilege; end if;
  select p.config_id, i.description, x.completed_qty_at_interruption as qty into strict impact
    from public.incident_impacts x join public.print_incidents i on i.id=x.incident_id
    join public.print_progresses p on p.id=x.progress_id
    where x.incident_id=p_incident and x.progress_id=p_progress for update of p,x;
  select coalesce(sum(c.copies),0) into prior_qty from public.incident_impacts x
    join public.print_orders o on o.reprint_source='incident:'||x.incident_id||':'||x.progress_id
    join public.print_configs c on c.order_id=o.id
    where x.progress_id=p_progress and x.incident_id<>p_incident and o.status<>'cancelled';
  if p_qty + prior_qty > impact.qty and not exists (
    select from public.print_orders where reprint_source=source_key
  ) then raise exception 'Vượt số bản chưa được in bù'; end if;
  new_id := public.create_reprint_order(impact.config_id,p_qty,source_key,p_actor,impact.description,0);
  return (select order_code from public.print_orders where id=new_id);
end;
$$;


revoke all on function public.reprint_incident(uuid,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.reprint_incident(uuid,uuid,integer,uuid) to service_role;

-- Only the staff server action reads this projection. The write RPC rechecks under lock.
create view public.incident_reprint_limits with (security_invoker = true) as
select x.incident_id, x.progress_id, p.progress_code, original.order_code,
  greatest(0, x.completed_qty_at_interruption - coalesce((
    select sum(c.copies) from public.incident_impacts prior
    join public.print_orders o on o.reprint_source = 'incident:'||prior.incident_id||':'||prior.progress_id
    join public.print_configs c on c.order_id = o.id
    where prior.progress_id = x.progress_id and o.status <> 'cancelled'
  ), 0)) as remaining
from public.incident_impacts x
join public.print_progresses p on p.id = x.progress_id
join public.print_orders original on original.id = p.order_id;
revoke all on public.incident_reprint_limits from public, anon, authenticated;
grant select on public.incident_reprint_limits to service_role;
