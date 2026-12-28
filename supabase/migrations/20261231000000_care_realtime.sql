-- Màn hình hỗ trợ của nhân viên tự cập nhật khi khách gửi yêu cầu hoặc trao đổi mới.
-- Realtime vẫn áp RLS: nhân viên và Admin nhận mọi thay đổi, khách chỉ nhận yêu cầu của mình.
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['customer_care_requests', 'customer_care_interactions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
