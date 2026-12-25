-- #102. Read and validate the same snapshot when committing the handover.
create or replace function public.counter_delivery_summary(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'due', greatest(0, o.total_amount - coalesce((
      select sum(amount) from public.payments where order_id = o.id and status = 'confirmed'
    ), 0)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'label', c.config_code || ' · ' || f.original_name,
        'remaining', c.copies - coalesce((
          select sum(i.quantity) from public.delivery_items i
          join public.deliveries d on d.id = i.delivery_id
          where d.order_id = o.id and i.config_id = c.id and d.status <> 'cancelled'
        ), 0)
      ) order by c.id)
      from public.print_configs c join public.print_files f on f.id = c.file_id
      where c.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.print_orders o
  where o.id = p_order and o.status = 'completed' and o.abandoned_at is null
    -- confirm_delivery determines completion from actual production totals.
    and not exists (
      select 1 from public.print_configs c where c.order_id = o.id
      and c.copies <> coalesce((select sum(p.completed_qty) from public.print_progresses p
                               where p.order_id = o.id and p.config_id = c.id), 0)
    );
$$;

create or replace function public.counter_delivery(
  p_order uuid, p_actor uuid, p_request uuid, p_receiver text, p_phone text,
  p_configs uuid[], p_quantities integer[], p_expected jsonb, p_cash numeric
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_order public.print_orders%rowtype;
  v_delivery public.deliveries%rowtype;
  v_key text := 'counter:' || p_request;
  v_summary jsonb;
begin
  select * into strict v_order from public.print_orders where id = p_order for update;
  v_summary := public.counter_delivery_summary(p_order);
  -- Existing RPC validates staff, order, quantities and matching retries.
  v_delivery := public.create_delivery_with_items(
    p_order, 'GN-' || left(replace(p_request::text, '-', ''), 24),
    p_actor, p_receiver, nullif(btrim(p_phone), ''), p_configs, p_quantities, v_key
  );
  if v_delivery.status = 'delivered' then
    return v_delivery.delivery_code;
  end if;

  if v_summary is null or p_expected is distinct from v_summary
     or p_cash is distinct from (v_summary->>'due')::numeric
     or exists (select 1 from unnest(p_configs) as u(config_id) where not exists (
       select 1 from public.print_configs c where c.id = u.config_id and c.order_id = p_order
     )) then
    raise exception 'Đơn đã thay đổi. Hãy tải lại trước khi giao.' using errcode = '40001';
  end if;
  if p_cash > 0 then
    perform public.record_order_payment(p_order, case when p_cash = v_order.total_amount then 'full' else 'balance' end,
      'cash', p_cash, null, v_key, p_actor);
  end if;
  perform public.confirm_delivery(v_delivery.id, v_delivery.version, v_key, 'staff_verified', p_actor, true);
  return v_delivery.delivery_code;
end;
$$;

revoke all on function public.counter_delivery_summary(uuid),
  public.counter_delivery(uuid,uuid,uuid,text,text,uuid[],integer[],jsonb,numeric) from public, anon, authenticated;
grant execute on function public.counter_delivery_summary(uuid),
  public.counter_delivery(uuid,uuid,uuid,text,text,uuid[],integer[],jsonb,numeric) to service_role;
