-- Khách hẹn ngày lấy xa thì chưa tính là chờ nhận: mốc nhắc, quá hạn và bỏ nhận
-- đếm từ lúc muộn hơn giữa in xong (completed_at) và ngày hẹn (due_at; greatest bỏ qua null).
create or replace function public.confirm_abandoned_order(
  p_order_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns public.delivery_contact_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_existing public.delivery_contact_logs%rowtype;
  v_log public.delivery_contact_logs%rowtype;
  v_completed_at timestamptz;
  v_no_show_count integer;
  v_event_key text := 'order:' || p_order_id::text || ':confirm_abandoned';
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'admin' then
    raise exception 'An active admin account is required to confirm an abandoned order';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required to confirm an abandoned order';
  end if;

  select o.* into v_order from public.print_orders o where o.id = p_order_id for update;
  if not found then raise exception 'Print order not found'; end if;
  select l.* into v_existing from public.delivery_contact_logs l where l.event_key = v_event_key;
  if found then return v_existing; end if;
  if v_order.status <> 'completed' then
    raise exception 'Only a completed order still waiting for pickup may be abandoned';
  end if;

  perform p.id from public.print_progresses p where p.order_id = p_order_id order by p.id for update;
  if not exists (
    select 1 from public.print_progresses p
     where p.order_id = p_order_id and p.status = 'completed'
  ) then
    raise exception 'At least one completed print session is required';
  end if;
  if exists (
    select 1 from public.print_progresses p
     where p.order_id = p_order_id and p.status not in ('completed', 'transferred', 'cancelled')
  ) then
    raise exception 'All print sessions must be finished before confirming no-show';
  end if;
  if v_order.completed_at is null then raise exception 'Completed print timestamp is missing'; end if;
  v_completed_at := greatest(v_order.completed_at, v_order.due_at);
  if v_completed_at >= clock_timestamp() - interval '168 hours' then
    raise exception 'The order has not been waiting for pickup for 168 hours';
  end if;
  if exists (
    select 1 from public.deliveries d
     where d.order_id = p_order_id and d.status = 'delivered'
  ) and not exists (
    select 1
      from (
        select p.config_id, sum(p.completed_qty)::bigint as completed_qty
          from public.print_progresses p where p.order_id = p_order_id group by p.config_id
      ) progress_by_config
     where progress_by_config.completed_qty > coalesce((
       select sum(di.quantity)::bigint from public.delivery_items di
       join public.deliveries d on d.id = di.delivery_id
       where d.order_id = p_order_id and di.config_id = progress_by_config.config_id
         and d.status = 'delivered'
     ), 0)
  ) then
    raise exception 'All printed copies have already been delivered';
  end if;

  update public.print_orders
     set abandoned_at = coalesce(abandoned_at, clock_timestamp())
   where id = p_order_id;
  update public.customers c
     set no_show_count = c.no_show_count + 1
   where c.id = v_order.customer_id
   returning c.no_show_count into v_no_show_count;

  insert into public.delivery_contact_logs (
    order_id, customer_id, overdue_kind, action_type, attempt_no,
    contact_result, note, acted_by, event_key
  ) values (
    p_order_id, v_order.customer_id, 'pickup_overdue', 'confirm_abandoned',
    v_no_show_count, 'abandoned', btrim(p_reason), p_actor_id, v_event_key
  ) returning * into v_log;

  perform public.enqueue_notification_outbox(
    v_event_key, 'delivery.order_abandoned', p_order_id, v_order.customer_id,
    jsonb_build_object(
      'notification_type', 'system',
      'title', 'Đơn in đã được ghi nhận bỏ nhận',
      'content', 'Cửa hàng đã cập nhật trạng thái quá hạn nhận của đơn hàng.'
    )
  );
  return v_log;
end;
$$;

create or replace function public.run_pickup_reminders(
  p_now timestamptz default clock_timestamp(),
  p_limit integer default 100
)
returns table (reminders_created integer, orders_marked_overdue integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.print_orders%rowtype;
  v_event_key text;
  v_rows integer;
  v_reminders integer := 0;
  v_overdue integer := 0;
begin
  if p_now is null or p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'A scan time and batch size from 1 to 1000 are required';
  end if;

  for v_order in
    select o.* from public.print_orders o
     where o.status = 'completed' and o.completed_at is not null and o.abandoned_at is null
       and (
         (greatest(o.completed_at, o.due_at) <= p_now - interval '24 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':reminder_day_1'
         ))
         or (greatest(o.completed_at, o.due_at) <= p_now - interval '72 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':reminder_day_3'
         ))
         or (greatest(o.completed_at, o.due_at) < p_now - interval '168 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':mark_overdue_7d'
         ))
       )
     order by greatest(o.completed_at, o.due_at), o.id
     limit p_limit
     for update skip locked
  loop
    if greatest(v_order.completed_at, v_order.due_at) <= p_now - interval '24 hours' then
      v_event_key := 'order:' || v_order.id::text || ':reminder_day_1';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'reminder_day_1', 1, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_reminders := v_reminders + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.reminder_1d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Đơn in đã sẵn sàng nhận',
            'content', 'Đơn in của bạn đã đến hạn nhận được 24 giờ và đang chờ tại cửa hàng.'
          )
        );
      end if;
    end if;

    if greatest(v_order.completed_at, v_order.due_at) <= p_now - interval '72 hours' then
      v_event_key := 'order:' || v_order.id::text || ':reminder_day_3';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'reminder_day_3', 2, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_reminders := v_reminders + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.reminder_3d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Nhắc nhận đơn in lần hai',
            'content', 'Đơn in của bạn đã đến hạn nhận được 72 giờ và vẫn đang chờ.'
          )
        );
      end if;
    end if;

    if greatest(v_order.completed_at, v_order.due_at) < p_now - interval '168 hours' then
      v_event_key := 'order:' || v_order.id::text || ':mark_overdue_7d';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'mark_overdue_7d', 3, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_overdue := v_overdue + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.overdue_7d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Đơn in đã quá hạn nhận',
            'content', 'Đơn in đã chờ nhận quá 7 ngày; cửa hàng sẽ liên hệ để xử lý.'
          )
        );
      end if;
    end if;
  end loop;

  return query select v_reminders, v_overdue;
end;
$$;
