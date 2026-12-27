-- Run on a migrated local database with psql -v ON_ERROR_STOP=1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
create temp table t as select a.id, row_number() over () as n from public.accounts a where a.is_active limit 2;

select is(public.claim_format_request((select id from t where n=1))->>'status', 'ok', 'lượt đầu được nhận');
select is(public.claim_format_request((select id from t where n=1))->>'status', 'busy', 'đang chạy thì chưa nhận lượt mới');
select public.finish_format_request((select id from public.format_ai_requests where account_id=(select id from t where n=1)), 'ok', 10, 5);
select is((select outcome || input_tokens || output_tokens from public.format_ai_requests where account_id=(select id from t where n=1)), 'ok105', 'ghi số liệu');

insert into public.format_ai_requests(account_id, finished_at) select (select id from t where n=1), now() from generate_series(1,4);
select is(public.claim_format_request((select id from t where n=1))->>'status', 'hour', 'đủ 5 lượt trong một giờ');
select is(public.claim_format_request((select id from t where n=2))->>'status', 'ok', 'tài khoản khác không bị ảnh hưởng');

insert into public.format_ai_requests(account_id, finished_at) select (select id from t where n=1), now() from generate_series(1,15);
select is(public.claim_format_request((select id from t where n=1))->>'status', 'day', 'đủ 20 lượt trong ngày');

select throws_ok($$select public.claim_format_request(gen_random_uuid())$$, '42501', null, 'tài khoản lạ bị từ chối');
select ok(not has_function_privilege('authenticated', 'public.claim_format_request(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.claim_format_request(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.finish_format_request(uuid,text,integer,integer)', 'execute'), 'khách không tự gọi được hàm');
select ok(not has_table_privilege('authenticated', 'public.format_ai_requests', 'select')
      and has_function_privilege('service_role', 'public.claim_format_request(uuid)', 'execute'), 'chỉ server đọc và ghi');
select * from finish();
rollback;
