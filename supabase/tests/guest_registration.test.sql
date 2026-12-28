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
begin
  insert into auth.users(id) values (uid);
  guest := public.upsert_guest_customer('Walk in', '0906235814');
  begin
    perform public.create_customer_account_profile(uid, '0906235814', 'guest62@example.test', 'Guest test', '+84906235814');
    raise exception 'Claimed an existing customer';
  exception when raise_exception then
    if sqlerrm <> 'Phone number already has a customer profile' then raise; end if;
  end;
  if (select account_id from public.customers where id = guest) is not null then
    raise exception 'Guest history was linked';
  end if;

  select * into strict profile from public.create_customer_account_profile(
    uid, '0906235815', 'new62@example.test', 'New customer', '+84906235815');
  if not exists (
    select 1 from public.customers c join public.accounts a on a.id = c.account_id
    where c.id = profile.customer_id and a.auth_user_id = uid and c.phone = '0906235815' and not c.is_guest
  ) then raise exception 'Profile not created'; end if;
end;
$$;
select pass('registration without OTP');
select * from finish();
rollback;
