-- =============================================================================
-- #91 – Màn hình hàng đợi cập nhật tức thời qua Supabase Realtime
-- Realtime vẫn áp RLS: chỉ nhân viên và Admin nhận thay đổi của hàng đợi, máy và phiên in;
-- khách chỉ nhận thay đổi của đơn mình.
-- =============================================================================
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['printers', 'queue_entries', 'print_progresses', 'print_incidents', 'print_orders'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
