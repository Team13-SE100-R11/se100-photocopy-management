-- Bật Realtime cho print_orders để trang theo dõi đơn của khách tự cập nhật.
alter table public.print_orders replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'print_orders'
     ) then
    alter publication supabase_realtime add table public.print_orders;
  end if;
end;
$$;
