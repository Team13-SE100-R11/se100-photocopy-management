-- Preserve the existing transaction and idempotent replay in confirm_abandoned_order.
-- An automatic reminder is not proof of a call by a staff member.
create or replace function public.check_pickup_contact()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.delivery_contact_logs
                 where order_id = new.order_id and action_type = 'staff_contact'
                   and acted_by is not null) then
    raise exception 'A staff contact must be recorded before confirming no-show';
  end if;
  return new;
end;
$$;

create trigger trg_check_pickup_contact before insert on public.delivery_contact_logs
for each row when (new.action_type = 'confirm_abandoned')
execute function public.check_pickup_contact();
