-- Tiền mặt làm tròn lên 1.000đ, chuyển khoản/QR giữ nguyên số tiền.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);

create temp table t (k text primary key, v uuid);

do $$
declare
  uid uuid := gen_random_uuid();
  acc uuid;
  cus uuid;
  k text;
  n int := 0;
  v uuid;
begin
  insert into auth.users(id, email) values (uid, 'cash-rounding@example.test');
  insert into public.accounts(username, role_id, auth_user_id)
    select 'cash-rounding', r.id, uid from public.roles r where r.code = 'admin' returning id into acc;
  insert into t values ('admin', acc);
  insert into public.customers(customer_code, customer_name, phone)
    values ('CASH1', 'Khách thử', '0900000992') returning id into cus;
  foreach k in array array['cash', 'qr', 'mix', 'over'] loop
    n := n + 1;
    insert into public.print_orders(order_code, channel, customer_id, status, total_amount, deposit_required, deposit_state)
      values ('DH-991230-00' || n, 'counter', cus, 'pending', 28500, 0, 'none') returning id into v;
    insert into t values (k, v);
  end loop;
end;
$$;

create function pg_temp.id(p_key text) returns uuid language sql as $$ select v from t where k = p_key $$;
create function pg_temp.pay(p_order text, p_method text, p_amount numeric) returns numeric language sql as $$
  select amount from public.record_order_payment(pg_temp.id(p_order), 'balance', p_method, p_amount,
    case when p_method = 'bank_transfer' then 'FT-' || p_order || p_amount end, null, pg_temp.id('admin'));
$$;

select is(pg_temp.pay('cash', 'cash', 28500), 29000::numeric, 'thu tiền mặt được làm tròn lên');
select throws_like($$ select pg_temp.pay('cash', 'cash', 1) $$, 'Số tiền thu%vượt quá%', 'đã thu đủ thì không thu thêm');
select throws_like($$ select pg_temp.pay('qr', 'bank_transfer', 29000) $$, 'Số tiền thu%vượt quá%', 'chuyển khoản không được thu dư');
select is(pg_temp.pay('qr', 'bank_transfer', 28500), 28500::numeric, 'chuyển khoản giữ nguyên số tiền');
select is(pg_temp.pay('mix', 'bank_transfer', 10250), 10250::numeric, 'cọc qua QR giữ số lẻ');
select is(pg_temp.pay('mix', 'cash', 18250), 19000::numeric, 'phần còn lại thu tiền mặt được làm tròn');
select throws_like($$ select pg_temp.pay('over', 'cash', 29001) $$, 'Số tiền thu%vượt quá%', 'không thu dư quá phần làm tròn');
select is((select count(*) from public.payments where order_id = pg_temp.id('over')), 0::bigint, 'khoản bị từ chối không được ghi');

select * from finish();
rollback;
