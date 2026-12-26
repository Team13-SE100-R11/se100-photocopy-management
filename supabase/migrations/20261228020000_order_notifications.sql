-- Each transition has its own version even when now() is identical in one transaction.
create or replace function public.enqueue_print_order_status_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform public.enqueue_notification_outbox(
      'order:' || new.id::text || ':status:' || new.version || ':customer:' || new.customer_id,
      'order.status_changed', new.id, new.customer_id,
      jsonb_build_object(
        'notification_type', 'order_status',
        'title', case new.status
          when 'confirmed' then 'Đơn in đã được xác nhận'
          when 'queued' then 'Đơn in đang chờ sản xuất'
          when 'printing' then 'Đơn in đang được thực hiện'
          when 'completed' then 'Đơn in đã hoàn thành'
          when 'delivered' then 'Đơn in đã được giao'
          when 'cancelled' then 'Đơn in đã bị hủy'
          else 'Trạng thái đơn in đã cập nhật'
        end,
        'content', 'Trạng thái đơn ' || new.order_code || ' đã chuyển từ ' || old.status || ' sang ' || new.status || '.'
      )
    );
  end if;
  return new;
end;
$$;

select cron.schedule('notification-outbox', '5 seconds', 'select public.process_notification_outbox(100)');
