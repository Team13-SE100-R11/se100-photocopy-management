-- #74: chỉ nhận bảng giá đủ quy tắc, vì trang đặt in dừng lại nếu thiếu một mục
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'admin@printflow.test'), 'role', 'authenticated')::text, true);
create temp table rules on commit drop as
select jsonb_agg(jsonb_build_object('type', rule_type, 'key', rule_key, 'value', value, 'unit', unit, 'min', qty_min, 'max', qty_max)) as r
  from public.price_rules where price_version_id = (select id from public.price_versions where status = 'active');
create function pg_temp.publish(p_rules jsonb) returns uuid language sql as $$ select public.create_price_version(public.vn_today() + 400, p_rules) $$;
create function pg_temp.without(p_type text, p_key text default null) returns jsonb language sql as $$
  select jsonb_agg(e) from rules, jsonb_array_elements(r) e where not (e ->> 'type' = p_type and (p_key is null or e ->> 'key' = p_key)) $$;

select throws_ok($$ select pg_temp.publish(null) $$, 'P0001', 'Bảng giá không hợp lệ.', 'không gửi quy tắc');
select throws_ok($$ select pg_temp.publish('{"type":"base"}') $$, 'P0001', 'Bảng giá không hợp lệ.', 'không phải mảng');
select throws_ok($$ select pg_temp.publish(pg_temp.without('base', 'A3:bw')) $$, 'P0001', 'Bảng giá thiếu quy tắc: base/A3:bw.', 'thiếu một đơn giá');
select throws_ok($$ select pg_temp.publish(pg_temp.without('setting')) $$, 'P0001', 'Bảng giá thiếu quy tắc: setting/quote_hold_minutes, setting/rounding_unit.', 'thiếu cả nhóm');
select throws_ok($$ select pg_temp.publish(pg_temp.without('qty_tier')) $$, 'P0001', 'Bảng giá thiếu bậc số lượng.', 'thiếu bậc số lượng');
select lives_ok($$ select pg_temp.publish((select r from rules)) $$, 'đủ quy tắc thì lập được');

select * from finish();
rollback;
