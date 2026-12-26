-- Give staff a separate unread state. Only real overdue events are routed to staff.
create or replace function public.notify_pickup_team()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  select order_code into strict v_code from public.print_orders where id = new.order_id;
  perform public.enqueue_notification_outbox(
    new.event_key || ':account:' || a.id, 'pickup.contact_required', new.order_id, null,
    jsonb_build_object('notification_type','pickup_reminder',
      'title','Cần liên hệ khách nhận đơn',
      'content','Đơn ' || v_code || ' đã chờ nhận quá 7 ngày.'), a.id
  )
  from public.accounts a join public.roles r on r.id = a.role_id
  where a.is_active and r.code in ('staff','admin');
  return new;
end;
$$;

create trigger trg_notify_pickup_team after insert on public.delivery_contact_logs
for each row when (new.action_type = 'mark_overdue_7d')
execute function public.notify_pickup_team();

-- pg_cron is installed by the price-publishing migration. The manual endpoint
-- remains available for retries. Both workers lock batches with SKIP LOCKED.
select cron.schedule('pickup-reminders', '* * * * *', 'select public.run_pickup_reminders(now(), 100)');
