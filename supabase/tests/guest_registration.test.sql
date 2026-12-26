-- Run on a migrated local database with psql -v ON_ERROR_STOP=1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$
declare
  uid uuid := gen_random_uuid();
  guest uuid;
  profile record;
  phone_local text := '0906235814';
  international text := '+84906235814';
begin
  insert into auth.users(id) values (uid);
  guest := public.upsert_guest_customer('Walk in', phone_local);
  if public.upsert_guest_customer('Walk in', international) is distinct from guest then
    raise exception 'Phone normalization created a second guest';
  end if;
  update public.customers set no_show_count = 2 where id = guest;
  insert into public.print_orders(order_code, customer_id, channel)
    values ('DH-261225-62001', guest, 'counter'), ('DH-261225-62002', guest, 'online');

  insert into public.phone_otp_verifications(phone, otp_hash, created_at, expires_at)
    values (phone_local, 'expired', now() - interval '12 min', now() - interval '2 min');
  if public.verify_phone_otp(international, 'expired', 'register') then
    raise exception 'Expired OTP accepted';
  end if;
  insert into public.phone_otp_verifications(phone, otp_hash, expires_at)
    values (phone_local, 'valid', now() + interval '10 min');
  if public.verify_phone_otp(international, 'incorrect', 'register') then
    raise exception 'Wrong OTP accepted';
  end if;
  begin
    perform public.create_customer_account_profile(uid, phone_local, 'guest62@example.test', 'Guest test', international);
    raise exception 'Claimed without verification';
  exception when raise_exception then
    if sqlerrm <> 'A verified, unused registration OTP is required' then raise; end if;
  end;
  if not public.verify_phone_otp(international, 'valid', 'register') then
    raise exception 'Valid OTP rejected';
  end if;
  select * into strict profile from public.create_customer_account_profile(
    uid, phone_local, 'guest62@example.test', 'Guest test', international);
  if profile.customer_id is distinct from guest or (
    select count(*) from public.print_orders o join public.customers c on c.id = o.customer_id
      join public.accounts a on a.id = c.account_id join public.roles r on r.id = a.role_id
    where a.auth_user_id = uid and r.code = 'customer' and not c.is_guest
      and c.no_show_count = 2 and c.is_prepay_required and o.order_code in ('DH-261225-62001', 'DH-261225-62002')
  ) <> 2 then raise exception 'Lost guest orders or prepayment history'; end if;
  if public.verify_phone_otp(phone_local, 'valid', 'register') then
    raise exception 'Reused a consumed OTP';
  end if;
  begin
    perform public.create_customer_account_profile(uid, phone_local, 'guest62@example.test', 'Guest test', international);
    raise exception 'Reused verification';
  exception when raise_exception then
    if sqlerrm <> 'A verified, unused registration OTP is required' then raise; end if;
  end;
end;
$$;
select pass('guest registration');
select * from finish();
rollback;
