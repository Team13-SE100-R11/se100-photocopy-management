-- #255. Giới hạn lượt dùng trợ lý AI định dạng. Chỉ lưu số liệu, không lưu nội dung tài liệu.
create table public.format_ai_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  outcome text,
  input_tokens integer,
  output_tokens integer
);
create index format_ai_requests_account_idx on public.format_ai_requests (account_id, created_at desc);
alter table public.format_ai_requests enable row level security;
revoke all on public.format_ai_requests from anon, authenticated;

-- Giữ một lượt trước khi gọi AI: 5 lượt trong 60 phút, 20 lượt mỗi ngày (giờ Việt Nam), mỗi lúc một lượt.
-- Khóa theo tài khoản để hai yêu cầu cùng lúc không cùng lọt qua.
create function public.claim_format_request(p_account uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh';
  new_id uuid;
begin
  perform 1 from public.accounts where id = p_account and is_active for update;
  if not found then raise insufficient_privilege; end if;
  -- Lượt quá 2 phút chưa xong coi như đã đứt
  if exists (select from public.format_ai_requests
              where account_id = p_account and finished_at is null and created_at > now() - interval '2 minutes') then
    return jsonb_build_object('status', 'busy');
  end if;
  if (select count(*) from public.format_ai_requests where account_id = p_account and created_at >= day_start) >= 20 then
    return jsonb_build_object('status', 'day');
  end if;
  if (select count(*) from public.format_ai_requests
       where account_id = p_account and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('status', 'hour');
  end if;
  insert into public.format_ai_requests(account_id) values (p_account) returning id into new_id;
  return jsonb_build_object('status', 'ok', 'id', new_id);
end;
$$;

create function public.finish_format_request(p_id uuid, p_outcome text, p_input_tokens integer, p_output_tokens integer)
returns void language sql security definer set search_path = '' as $$
  update public.format_ai_requests
     set finished_at = now(), outcome = left(p_outcome, 40), input_tokens = p_input_tokens, output_tokens = p_output_tokens
   where id = p_id and finished_at is null;
$$;

revoke all on function public.claim_format_request(uuid) from public, anon, authenticated;
revoke all on function public.finish_format_request(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_format_request(uuid) to service_role;
grant execute on function public.finish_format_request(uuid, text, integer, integer) to service_role;
