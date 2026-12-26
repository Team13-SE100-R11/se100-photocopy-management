-- Keep the browser clock out of read receipts.
create or replace function public.timestamp_notification_read()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.read_at := case when new.is_read then coalesce(old.read_at, clock_timestamp()) end;
  return new;
end;
$$;

create trigger trg_timestamp_notification_read before update of is_read, read_at on public.notifications
for each row execute function public.timestamp_notification_read();

do $$
begin
  if exists (select from pg_publication where pubname = 'supabase_realtime')
     and not exists (select from pg_publication_tables where pubname = 'supabase_realtime'
                      and schemaname = 'public' and tablename = 'print_orders') then
    alter publication supabase_realtime add table public.print_orders;
  end if;
end;
$$;
