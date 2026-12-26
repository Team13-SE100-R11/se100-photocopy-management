-- #97, #115. Each request concerns one document, including multi-file orders.
alter table public.quality_claims
  add column refund_request_id uuid unique references public.refund_requests(id),
  add column proposed_refund numeric(12,0);
-- Old forms did not select a document. Only infer it for unambiguous orders.
update public.quality_claims q set config_id=c.id
from public.print_configs c where c.order_id=q.order_id and q.config_id is null
  and q.defect_qty <= c.copies
  and not exists(select from public.print_configs x where x.order_id=c.order_id and x.id<>c.id);

create function public.check_claim_document() returns trigger language plpgsql
set search_path = '' as $$
declare
  delivered timestamptz;
  available integer;
begin
  select o.delivered_at into delivered from public.print_orders o
   where o.id = new.order_id and o.customer_id = new.customer_id
     and o.status = 'delivered' and o.abandoned_at is null;
  if delivered is null or delivered > now() or length(btrim(new.description)) < 5 then
    raise exception 'Đơn chưa giao hoặc mô tả không hợp lệ';
  end if;
  if delivered < (case when tg_op='INSERT' then now() else old.created_at end) - interval '48 hours' and not new.is_overdue_submission then
    raise exception 'Quá hạn 48 giờ';
  end if;
  select copies into available from public.print_configs where id=new.config_id and order_id=new.order_id for update;
  if available is null or new.defect_qty > available then raise exception 'Số bản lỗi vượt số đã giao'; end if;
  return new;
end;
$$;
create trigger check_claim_document before insert or update of config_id, defect_qty, order_id, customer_id
on public.quality_claims for each row execute function public.check_claim_document();

create function public.decide_quality_claim(p_code text,p_actor uuid,p_cause text,p_resolution text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  q public.quality_claims;
  c public.print_configs;
  actor_role text;
  amount numeric;
  paid numeric;
  new_id uuid;
  refund_id uuid;
  outcome text;
begin
  select r.code into actor_role from public.accounts a join public.roles r on r.id=a.role_id
    where a.id=p_actor and a.is_active;
  if actor_role is null or actor_role not in ('staff','admin') then raise insufficient_privilege; end if;
  select * into strict q from public.quality_claims where claim_code=p_code for update;
  if q.status in ('closed','decided') then
    if q.cause is distinct from p_cause or q.resolution_type is distinct from p_resolution then
      raise exception 'Khiếu nại đã được chốt theo phương án khác';
    end if;
    return 'closed';
  end if;
  if (q.status='pending_admin' or q.is_overdue_submission) and actor_role <> 'admin' then
    raise insufficient_privilege;
  end if;
  if p_cause is null or p_resolution is null or (p_cause,p_resolution) not in (
    ('shop_error','free_reprint'),('shop_error','refund'),('customer_file_error','paid_reprint'),('no_error','rejected')
  ) then raise exception 'Phương án không phù hợp nguyên nhân'; end if;
  perform 1 from public.print_orders where id=q.order_id and customer_id=q.customer_id and status='delivered' for update;
  if not found then raise exception 'Đơn không hợp lệ'; end if;
  select * into strict c from public.print_configs where id=q.config_id and order_id=q.order_id for update;
  if p_resolution in ('free_reprint','refund') and q.defect_qty + (
    select coalesce(sum(defect_qty),0) from public.quality_claims
     where config_id=c.id and status='closed' and resolution_type in ('free_reprint','refund')
  ) > c.copies then raise exception 'Vượt số bản được bồi thường'; end if;
  amount := round(c.line_total*q.defect_qty/c.copies);
  if p_resolution='refund' then
    select coalesce(sum(amount_paid),0) into paid from (
      select p.amount as amount_paid from public.payments p where p.order_id=q.order_id and p.status='confirmed'
      union all select -r.amount from public.refund_requests r where r.order_id=q.order_id and r.status <> 'rejected'
    ) balances;
    amount := least(amount,paid);
    if amount <= 0 then raise exception 'Không còn tiền để hoàn'; end if;
    if amount > 50000 and actor_role <> 'admin' then
      update public.quality_claims set status='pending_admin',cause=p_cause,proposed_refund=amount where id=q.id;
      return 'pending_admin';
    end if;
    insert into public.refund_requests(refund_code,order_id,amount,reason,requested_by)
      values('HT-'||left(q.id::text,24),q.order_id,amount,q.description,p_actor) returning id into refund_id;
    outcome := 'Đã lập yêu cầu hoàn '||amount||'đ, chờ xử lý thanh toán.';
  elsif p_resolution in ('free_reprint','paid_reprint') then
    if p_resolution='paid_reprint' and amount <= 0 then raise exception 'Chưa có đơn giá'; end if;
    new_id := public.create_reprint_order(c.id,q.defect_qty,'claim:'||q.id,p_actor,q.description,
      case when p_resolution='free_reprint' then 0 else amount end);
    outcome := 'Đơn in lại '||(select order_code from public.print_orders where id=new_id);
  else
    outcome := 'Không phát hiện lỗi in.';
  end if;
  update public.quality_claims set cause=p_cause, resolution_type=p_resolution, resolution=outcome,
    reprint_order_id=new_id,refund_request_id=refund_id,proposed_refund=case when refund_id is not null then amount end,
    status='closed',decided_by=p_actor,decided_at=now(),closed_at=now() where id=q.id;
  return 'closed';
end;
$$;

revoke all on function public.decide_quality_claim(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.decide_quality_claim(text,uuid,text,text) to service_role;
